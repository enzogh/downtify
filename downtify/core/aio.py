"""Waiting on work that several callers share.

A download, a transcode or a live-stream lookup is started once and
awaited by everyone who asked for it. When one caller goes away (the
browser closed the stream, the HTTP request was dropped) the work must
keep running for the others, so cancelling a waiter must not cancel it.

``asyncio.shield`` does that, but since Python 3.14 it reports the
shared work's failure to the loop's exception handler ("exception in
shielded future") as soon as a cancelled caller stops waiting, even
when the failure is read later. :func:`wait_shared` waits without that
noise, and marks the failure as seen once nobody is left to read it.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable
from typing import TypeVar

_T = TypeVar('_T')


def _observe(future: asyncio.Future[object]) -> None:
    """Read a finished future's failure so asyncio doesn't log it as
    "never retrieved" after its last waiter left."""

    if not future.cancelled():
        future.exception()


async def wait_shared(work: Awaitable[_T]) -> _T:
    """The result of *work*, a future or task other callers share.

    Cancelling the caller cancels only this wait; *work* keeps running.
    Its exception, if any, is raised here as ``await`` would.
    """

    future = asyncio.ensure_future(work)
    future.add_done_callback(_observe)
    await asyncio.wait({future})
    return future.result()
