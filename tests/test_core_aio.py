"""``wait_shared``: one caller leaving doesn't stop shared work, and a
failure nobody reads any more isn't reported as unhandled."""

from __future__ import annotations

import asyncio
import gc
from typing import Any

import pytest

from downtify.core.aio import wait_shared


def _collect_loop_errors() -> list[dict[str, Any]]:
    errors: list[dict[str, Any]] = []
    asyncio.get_running_loop().set_exception_handler(
        lambda _loop, context: errors.append(context)
    )
    return errors


def test_returns_the_shared_result():
    async def scenario() -> None:
        work = asyncio.ensure_future(asyncio.sleep(0, result='done'))
        assert await wait_shared(work) == 'done'
        assert await wait_shared(work) == 'done'

    asyncio.run(scenario())


def test_a_cancelled_caller_leaves_the_work_running():
    async def scenario() -> None:
        release = asyncio.Event()

        async def job() -> str:
            await release.wait()
            return 'audio'

        work = asyncio.ensure_future(job())
        leaving = asyncio.ensure_future(wait_shared(work))
        staying = asyncio.ensure_future(wait_shared(work))
        await asyncio.sleep(0)
        leaving.cancel()
        with pytest.raises(asyncio.CancelledError):
            await leaving
        assert not work.cancelled()
        release.set()
        assert await staying == 'audio'

    asyncio.run(scenario())


def test_a_failure_after_every_caller_left_is_not_reported():
    async def scenario() -> None:
        errors = _collect_loop_errors()
        release = asyncio.Event()

        async def job() -> str:
            await release.wait()
            raise ValueError('YouTube did not answer')

        work = asyncio.ensure_future(job())
        caller = asyncio.ensure_future(wait_shared(work))
        await asyncio.sleep(0)
        caller.cancel()
        with pytest.raises(asyncio.CancelledError):
            await caller
        release.set()
        with pytest.raises(ValueError, match='did not answer'):
            await work
        del work, caller
        gc.collect()
        await asyncio.sleep(0)
        assert errors == []

    asyncio.run(scenario())


def test_the_failure_reaches_a_caller_still_waiting():
    async def scenario() -> None:
        async def job() -> str:
            raise ValueError('nothing to stream')

        with pytest.raises(ValueError, match='nothing to stream'):
            await wait_shared(asyncio.ensure_future(job()))

    asyncio.run(scenario())
