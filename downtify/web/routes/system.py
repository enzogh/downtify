"""HTTP routes: system.

* ``GET  /api/version``
* ``GET  /api/health`` (liveness probe for the Docker ``HEALTHCHECK`` -
  see ``healthcheck.sh``; always ``200`` once the server can answer
  requests, regardless of downloader/monitor readiness)
* ``WS   /api/ws`` (also ``library_changed``, ``playlists_changed``,
  ``device_paired``, ``playback_transferred``, ``playback_command`` and
  ``playback_state``, ``playback_sync`` and ``clock_pong`` /
  ``sync_state`` and ``presence`` messages; clients send ``clock_ping``,
  ``presence`` (``{auto_sync}``: on opening, on a change and every 30 s)
  and the leader's ``sync_state``, see ``downtify/services/playback_sync.py``; a device token, session cookie or ``?ticket=`` is needed)
* ``GET  /api/check_update``
"""

from __future__ import annotations

import asyncio
from typing import (
    Any,
    Optional,
)

from fastapi import (
    APIRouter,
    Depends,
    Query,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import JSONResponse
from loguru import logger

from downtify.core.db import runtime as db_runtime
from downtify.services import activity as activity_service
from downtify.services import playback_sync
from downtify.services.state import state
from downtify.web import deps

router = APIRouter(dependencies=[Depends(deps.library_only_guard)])


@router.get('/api/version')
def get_version() -> str:
    return state.version


@router.get('/api/health')
def get_health() -> Any:
    """Liveness probe: the process is up and FastAPI is serving requests.

    Deliberately doesn't check the downloader/monitor DB — those are
    only set up once ``downtify/web/app.py``'s startup hook finishes, so gating
    health on them would report unhealthy during the brief, normal
    window right after boot. Docker's ``HEALTHCHECK`` already has a
    ``--start-period`` for that.

    The one exception is a PostgreSQL server that cannot be reached:
    then the answer is ``503`` (``database_unavailable``). On SQLite
    ``healthcheck()`` is ``None`` and nothing changes. Runs as a plain
    ``def`` handler, so FastAPI keeps the ``select 1`` off the loop.
    """
    try:
        db_ok = db_runtime.healthcheck()
    except Exception:
        logger.opt(exception=True).debug('Database healthcheck failed')
        db_ok = False
    if db_ok is False:
        return JSONResponse(
            {'status': 'database_unavailable'}, status_code=503
        )
    return {'status': 'ok', 'version': state.version}


@router.get('/api/check_update')
def check_update() -> Optional[dict[str, Any]]:
    """Result of the last hourly GitHub Releases check (see
    ``downtify/core/update_check.py``), or ``None`` before the first one has
    run — briefly, right after startup.
    """
    if state.update_checker is None:
        return None
    return state.update_checker.status(state.version)


@router.websocket('/api/ws')
async def websocket_endpoint(
    ws: WebSocket, client_id: str = Query(...)
) -> None:
    principal = (ws.scope.get('state') or {}).get('principal')
    user_id = getattr(principal, 'user_id', 0) or 0
    label = await asyncio.to_thread(
        activity_service.label_for,
        ws.headers,
        principal,
        '',
        activity_service.scope_ip(ws.scope),
        True,
    )
    await state.connections.connect(
        client_id,
        ws,
        getattr(principal, 'device_id', '') or '',
        user_id,
        bool(getattr(principal, 'is_admin', False)),
        label,
    )
    # The account's other pages list this one as a device now.
    await announce_devices(user_id)
    try:
        while True:
            await playback_sync.handle_message(
                client_id, user_id, await ws.receive_text()
            )
    except WebSocketDisconnect:
        state.connections.disconnect(client_id)
    except Exception:
        state.connections.disconnect(client_id)
    # A web page plays as its client_id: closed or reloaded, it's gone
    # from the device list at once (not 90 s later).
    if user_id and client_id not in state.connections.connected_ids():
        state.now_playing.forget_player(user_id, client_id)
    await playback_sync.socket_closed(client_id, user_id)
    await announce_devices(user_id)


def devices_for_user(user_id: int) -> list[dict[str, Any]]:
    """*user_id*'s own players and open pages, Spotify Connect style.

    The players heard from lately come first (most recent first, see
    :meth:`NowPlaying.for_user`), then every other open page or app of
    the account as an ``idle`` row (no ``track``) - somewhere playback
    can be sent. ``app`` tells a paired app from a browser.
    """

    if not user_id:
        return []
    rows = [
        {**row, 'idle': False, 'app': bool(row.get('device_id'))}
        for row in state.now_playing.for_user(user_id)
    ]
    players = {row['player'] for row in rows}
    devices = {row['device_id'] for row in rows if row.get('device_id')}
    for sock in state.connections.user_sockets(user_id):
        if sock['player'] in players:
            continue
        if sock['device_id'] and sock['device_id'] in devices:
            continue
        rows.append({
            'player': sock['player'],
            'client': sock['client'],
            'device_id': sock['device_id'],
            'track': None,
            'paused': True,
            'position': 0,
            'started_at': None,
            'seconds_ago': 0,
            'idle': True,
            'app': bool(sock['device_id']),
        })
    for row in rows:
        row.pop('device_id', None)
    return rows


async def announce_devices(user_id: int) -> None:
    """Tell every open page and app of *user_id* their device list
    (``now_playing`` frame, same rows as ``GET /api/activity/devices``)."""

    if not user_id:
        return
    try:
        await state.connections.send_user(
            user_id,
            {'type': 'now_playing', 'players': devices_for_user(user_id)},
        )
    except Exception:
        logger.opt(exception=True).debug('Could not announce devices')
