"""HTTP routes: stream.

* ``GET  /api/stream`` (a track's full audio as a fresh,
  short-lived direct URL - ``?video_id=`` - for third-party clients;
  the web player behind a song that isn't downloaded yet uses
  ``/api/stream/file`` below instead - see ``downtify.player.stream``)
* ``GET  /api/stream/file`` (that same audio downloaded once into
  ``/data/stream_cache`` and served from this server with seeking
  support - ``?video_id=``; what the web player streams, so playback
  never depends on the browser reaching YouTube itself)
* ``POST /api/stream/prefetch`` (body ``{video_id}``: start caching
  that audio in the background and answer ``{queued: true}`` at once -
  how the player warms the next track up)
"""

from __future__ import annotations

import asyncio
from typing import (
    Optional,
)

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
)
from fastapi.responses import FileResponse, Response, StreamingResponse
from loguru import logger

from downtify.auth import traffic
from downtify.downloads.downloader import (
    TrackTooLongError,
)
from downtify.library import library_only
from downtify.player import live_stream, stream, stream_plays
from downtify.player.stream import StreamCache
from downtify.services import downloads as download_service
from downtify.services import ownership
from downtify.services import state as app_state
from downtify.services.state import state
from downtify.sources import providers
from downtify.web import deps

router = APIRouter(dependencies=[Depends(deps.library_only_guard)])


@router.get('/api/stream')
async def stream_endpoint(
    video_id: str = Query(..., min_length=1, max_length=64),
) -> dict[str, str]:
    """A track's full audio as a fresh direct URL (``?video_id=``).

    What plays in the built-in player when the song behind a row isn't
    downloaded yet: no download, no tags, nothing stored. The URL is
    short-lived and bound to this server's network, so it is fetched
    on demand and never cached or persisted - ask again rather than
    storing it. ``400`` for a malformed id, ``503`` when YouTube can't
    be reached or refuses (including age-gated tracks without usable
    cookies - see Settings > YouTube cookies).
    """

    try:
        vid = stream.clean_video_id(video_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        cookies = await asyncio.to_thread(
            stream.resolve_cookies_file, state.cookies_store
        )
        resolved = await asyncio.to_thread(
            stream.stream_url_for_video, vid, cookies_file=cookies
        )
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {'url': resolved['url']}


@router.get('/api/stream/file')
async def stream_file_endpoint(
    request: Request,
    video_id: str = Query(..., min_length=1, max_length=64),
    duration: float = Query(0, ge=0),
) -> FileResponse:
    """A track's full audio, downloaded once and served from this server.

    ``GET /api/stream/file?video_id=`` is what the web player behind a
    song that isn't downloaded yet plays: the first request downloads
    the audio into ``/data/stream_cache`` (concurrent requests for the
    same video share one download), later ones are served from disk.
    Served with seeking support, pruned least-recently-used past
    ``DOWNTIFY_STREAM_CACHE_MB`` (see ``downtify.player.stream``). ``duration``
    (seconds, when the caller knows it) refuses long tracks before any
    download; the served file is probed either way. ``400`` for a
    malformed id or a track past the duration limit (Settings →
    Downloads), ``503`` when YouTube can't provide the audio.
    """

    try:
        vid = stream.clean_video_id(video_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    limit = app_state.max_track_duration_seconds()
    if limit and duration > limit:
        raise HTTPException(
            status_code=400, detail=stream.too_long_detail(limit)
        )
    cache = state.stream_cache
    if cache is None:
        raise HTTPException(
            status_code=503, detail='Streaming is not ready yet'
        )
    cookies = stream.resolve_cookies_file(state.cookies_store)
    was_cached = await asyncio.to_thread(cache.cached_path, vid) is not None
    try:
        path = await cache.get(vid, cookies_file=cookies, max_seconds=limit)
    except TrackTooLongError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if not was_cached:
        ownership.record_stream_fetch_traffic(
            path, deps.request_user_id(request)
        )
    return FileResponse(
        str(path),
        media_type=stream.media_type_for(path),
        filename=f'{vid}{path.suffix}',
    )


async def _prefetch_stream_video(
    cache: StreamCache,
    video_id: str,
    cookies_file: str,
    max_seconds: Optional[int] = None,
) -> None:
    """Cache one video's audio in the background (never raises)."""

    try:
        await cache.get(
            video_id, cookies_file=cookies_file, max_seconds=max_seconds
        )
    except Exception:
        logger.debug('Stream prefetch failed for videoId={}', video_id)


@router.post('/api/stream/prefetch')
async def stream_prefetch_endpoint(request: Request) -> dict[str, bool]:
    """Start caching a video's audio without waiting for it.

    Body ``{video_id}``; answers ``{queued: true}`` at once while the
    download continues detached, so the player can warm the next track
    up while the current one is still loading. ``400`` for a malformed
    id, ``503`` when streaming isn't ready.
    """

    payload = await deps.json_object(request)
    try:
        vid = stream.clean_video_id(payload.get('video_id'))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    cache = state.stream_cache
    if cache is None:
        raise HTTPException(
            status_code=503, detail='Streaming is not ready yet'
        )
    cookies = stream.resolve_cookies_file(state.cookies_store)
    app_state.spawn_task(
        _prefetch_stream_video(
            cache, vid, cookies, app_state.max_track_duration_seconds()
        ),
        name=f'stream-prefetch-{vid}',
    )
    return {'queued': True}


@router.api_route(
    '/api/stream/live', methods=['GET', 'HEAD'], response_model=None
)
async def stream_live_endpoint(
    request: Request,
    video_id: str = Query(..., min_length=1, max_length=64),
    duration: float = Query(0, ge=0),
) -> Response:
    """A track's full audio relayed live from YouTube (``?video_id=``).

    What the web player plays for a song that isn't downloaded yet:
    playback starts as soon as YouTube's first bytes arrive instead of
    after a whole download (``/api/stream/file``). ``Range`` requests
    are forwarded, so seeking works; nothing is written to disk (see
    ``downtify.live_stream``). ``duration`` (seconds, when the caller
    knows it) refuses long tracks before anything is resolved, and the
    resolved length is checked either way. ``400`` for a malformed id
    or a track past the duration limit, ``416`` for a range past the
    end, ``503`` when YouTube can't provide the audio. Each play is
    counted for *Download after N live plays*
    (``downtify.stream_plays``).
    """

    try:
        vid = stream.clean_video_id(video_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    user_id = deps.request_user_id(request)
    response = await relay_live_audio(request, vid, duration, user_id=user_id)
    if response.status_code in {200, 206} and stream_plays.is_play_start(
        request.method, request.headers.get('range')
    ):
        count_live_play(vid, user_id)
    return response


def count_live_play(vid: str, user_id: int) -> None:
    """Count one live play of *vid*; queue its download once it has
    been played ``auto_download_after_plays`` times (see
    :mod:`downtify.stream_plays`)."""

    threshold = auto_download_threshold()
    if not threshold:
        return
    if state.stream_plays.record(vid, threshold):
        app_state.spawn_task(
            _auto_download_played(vid, user_id),
            name=f'stream-auto-download-{vid}',
        )


def auto_download_threshold() -> int:
    """Live plays before a song is downloaded on its own; ``0`` when
    that is off (the setting, library-only mode, no downloader)."""

    if state.stream_plays is None or state.downloader is None:
        return 0
    if library_only.enabled(state.settings):
        return 0
    return stream_plays.clamp_threshold(
        state.settings.get('auto_download_after_plays', 0)
    )


@router.get('/api/stream/live/plays')
def stream_live_plays_endpoint(
    video_id: str = Query(..., min_length=1, max_length=64),
) -> dict[str, int | bool]:
    """How close a streamed video is to being downloaded on its own.

    ``{plays, threshold, queued}``: its live plays so far, the *Download
    after live plays* setting (``0`` = off) and whether that counter
    already queued it - what the player shows as "saved automatically
    after N more plays". Readable by every account, unlike the
    settings. ``400`` for a malformed id.
    """

    try:
        vid = stream.clean_video_id(video_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    store = state.stream_plays
    plays, queued = store.status(vid) if store is not None else (0, False)
    return {
        'plays': plays,
        'threshold': auto_download_threshold(),
        'queued': queued,
    }


async def _auto_download_played(vid: str, user_id: int) -> None:
    """Download the often-played video *vid* (never raises)."""

    try:
        song = await asyncio.to_thread(providers.song_from_video_id, vid)
        if not song.get('name'):
            return
        song['youtube_id'] = vid
        song['youtube_id_override'] = True
        logger.info('Auto-downloading {} after repeated live plays', vid)
        song_id = download_service.register_job(
            song, status='queued', user_id=user_id
        )
        await download_service.run_download(song, song_id, user_id=user_id)
    except Exception:
        logger.opt(exception=True).warning(
            'Auto-download after live plays failed for {}', vid
        )


async def relay_live_audio(
    request: Request, vid: str, duration: float, *, user_id: int
) -> Response:
    """Relay video *vid*'s audio live from YouTube (see
    ``GET /api/stream/live``), the bytes counted to *user_id* - also what
    a public song link plays for a song that isn't downloaded."""

    limit = app_state.max_track_duration_seconds()
    if limit and duration > limit:
        raise HTTPException(
            status_code=400, detail=stream.too_long_detail(limit)
        )
    live = state.live_streams
    cookies = stream.resolve_cookies_file(state.cookies_store)
    try:
        source = await live.source(vid, cookies_file=cookies)
    except live_stream.NoDirectAudioError:
        # Only fragments (HLS) to relay: download the audio once and
        # serve the file, as ``GET /api/stream/file`` does.
        return await _serve_downloaded_stream(request, vid, cookies, limit)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if limit and source.duration > limit:
        raise HTTPException(
            status_code=400, detail=stream.too_long_detail(limit)
        )

    def count(sent: int) -> None:
        if user_id and state.traffic is not None:
            state.traffic.add(user_id, traffic.DIRECTION_IN, sent)

    try:
        relayed = await live.open(
            vid,
            request.headers.get('range'),
            cookies_file=cookies,
            on_bytes=count,
        )
    except live_stream.RangeNotSatisfiable as exc:
        return Response(
            status_code=416,
            headers={'Content-Range': f'bytes */{exc.total}'},
        )
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if request.method == 'HEAD':
        relayed.body.close()
        return Response(
            status_code=relayed.status,
            headers=relayed.headers,
            media_type=relayed.media_type,
        )
    return StreamingResponse(
        relayed.body,
        status_code=relayed.status,
        headers=relayed.headers,
        media_type=relayed.media_type,
    )


async def _serve_downloaded_stream(
    request: Request, vid: str, cookies: str, limit: Optional[int]
) -> Response:
    """*vid*'s audio from the stream cache, downloaded first when needed."""

    cache = state.stream_cache
    if cache is None:
        raise HTTPException(
            status_code=503, detail='Streaming is not ready yet'
        )
    logger.info('Live stream: no direct file for {}, downloading it', vid)
    was_cached = await asyncio.to_thread(cache.cached_path, vid) is not None
    try:
        path = await cache.get(vid, cookies_file=cookies, max_seconds=limit)
    except TrackTooLongError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if not was_cached:
        ownership.record_stream_fetch_traffic(
            path, deps.request_user_id(request)
        )
    return FileResponse(str(path), media_type=stream.media_type_for(path))


async def _prefetch_live_stream(video_id: str, cookies_file: str) -> None:
    """Resolve one video's live source in the background (never raises)."""

    try:
        await state.live_streams.source(video_id, cookies_file=cookies_file)
    except Exception:
        logger.debug('Live stream prefetch failed for videoId={}', video_id)


@router.post('/api/stream/live/prefetch')
async def stream_live_prefetch_endpoint(request: Request) -> dict[str, bool]:
    """Resolve a video's live audio URL without waiting for it.

    Body ``{video_id}``; answers ``{queued: true}`` at once, so the
    player's next track starts as fast as a cached one. ``400`` for a
    malformed id.
    """

    payload = await deps.json_object(request)
    try:
        vid = stream.clean_video_id(payload.get('video_id'))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    cookies = stream.resolve_cookies_file(state.cookies_store)
    app_state.spawn_task(
        _prefetch_live_stream(vid, cookies),
        name=f'stream-live-prefetch-{vid}',
    )
    return {'queued': True}
