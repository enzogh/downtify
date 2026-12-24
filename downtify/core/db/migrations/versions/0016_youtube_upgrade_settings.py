"""YouTube upgrade: the rules a song was last tried with.

Mirrors the ``settings`` column of
:class:`downtify.upgrade.youtube_store.YoutubeUpgradeStore`.
"""

from __future__ import annotations

from importlib import import_module

from downtify.core.db.core import Connection

# A database migrated by Castify has version 10 recorded for another
# migration (see 1001_castify_listening_history): the table may be missing.
_YOUTUBE_UPGRADE = import_module(
    'downtify.core.db.migrations.versions.0010_youtube_upgrade'
)

DDL: list[str] = [
    *_YOUTUBE_UPGRADE.DDL,
    """
    ALTER TABLE youtube_upgrade_files
        ADD COLUMN IF NOT EXISTS settings TEXT NOT NULL DEFAULT ''
    """,
]


def up(conn: Connection) -> None:
    for stmt in DDL:
        conn.execute(stmt)
