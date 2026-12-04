"""Each user's listening history: one row per song played.

Castify shipped this as migration 0005 before Downtify 3.15 took that
number for storage quotas, so a database migrated by Castify has version 5
recorded without ``user_storage_quotas``. Both are ``IF NOT EXISTS``, so
this migration creates that table too.

Mirrors :class:`downtify.player.listening_history.ListeningHistory`.
"""

from __future__ import annotations

from downtify.core.db.core import Connection

# Same statement as 0005_storage_quotas.
STORAGE_QUOTAS_DDL: list[str] = [
    """
    CREATE TABLE IF NOT EXISTS user_storage_quotas (
        user_id BIGINT PRIMARY KEY,
        quota_bytes BIGINT NOT NULL
    )
    """,
]

DDL: list[str] = [
    """
    CREATE TABLE IF NOT EXISTS listening_history (
        user_id BIGINT NOT NULL DEFAULT 0,
        play_id TEXT NOT NULL,
        played_at TEXT NOT NULL,
        artist TEXT NOT NULL,
        title TEXT NOT NULL,
        album TEXT NOT NULL DEFAULT '',
        file TEXT NOT NULL DEFAULT '',
        video_id TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'library',
        played_s DOUBLE PRECISION NOT NULL DEFAULT 0,
        duration_s DOUBLE PRECISION NOT NULL DEFAULT 0,
        skipped BIGINT NOT NULL DEFAULT 0,
        context TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (user_id, play_id)
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_listening_history_user_at
        ON listening_history (user_id, played_at)
    """,
]


def up(conn: Connection) -> None:
    for stmt in (*STORAGE_QUOTAS_DDL, *DDL):
        conn.execute(stmt)
