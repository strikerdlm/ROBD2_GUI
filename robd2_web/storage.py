"""One local SQLite connection, with all access serialized by the recorder."""

import json
import sqlite3
from pathlib import Path
from uuid import uuid4


class Store:
    def __init__(self, path: Path):
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            PRAGMA foreign_keys=ON;
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, port TEXT NOT NULL,
                started INTEGER NOT NULL, ended INTEGER, status TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS samples (
                session TEXT REFERENCES sessions(id), seq INTEGER, data TEXT NOT NULL,
                PRIMARY KEY(session, seq)
            );
            CREATE TABLE IF NOT EXISTS markers (
                session TEXT REFERENCES sessions(id), ts INTEGER, seq INTEGER, label TEXT
            );
            CREATE INDEX IF NOT EXISTS marker_session ON markers(session);
        """)
        # A crash can leave an unfinished session. Recover committed samples
        # and never append to the previous run after a restart.
        with self.db:
            self.db.execute("""
                UPDATE sessions SET status='interrupted',
                    ended=(SELECT json_extract(data, '$.ts') FROM samples
                           WHERE session=sessions.id ORDER BY seq DESC LIMIT 1)
                WHERE status='recording'
            """)

    def start(self, name: str, port: str, sample: dict) -> str:
        key = uuid4().hex
        with self.db:
            self.db.execute("INSERT INTO sessions VALUES(?,?,?,?,NULL,'recording')",
                            (key, name, port, sample["ts"]))
            self._insert(key, sample)
        return key

    def _insert(self, key: str, sample: dict) -> None:
        self.db.execute("INSERT INTO samples VALUES(?,?,?)",
                        (key, sample["seq"], json.dumps(sample, allow_nan=False)))

    def append(self, key: str, sample: dict) -> None:
        with self.db:
            self._insert(key, sample)

    def mark(self, key: str, ts: int, seq: int, label: str) -> None:
        with self.db:
            self.db.execute("INSERT INTO markers VALUES(?,?,?,?)", (key, ts, seq, label))

    def finish(self, key: str, ts: int, status: str) -> None:
        with self.db:
            self.db.execute("UPDATE sessions SET ended=?, status=? WHERE id=?", (ts, status, key))

    def delete(self, key: str) -> bool:
        with self.db:
            if not self.db.execute(
                "SELECT 1 FROM sessions WHERE id=? AND status!='recording'", (key,)
            ).fetchone():
                return False
            self.db.execute("DELETE FROM markers WHERE session=?", (key,))
            self.db.execute("DELETE FROM samples WHERE session=?", (key,))
            self.db.execute("DELETE FROM sessions WHERE id=?", (key,))
        return True

    def sessions(self, key: str | None = None) -> list[dict]:
        rows = self.db.execute("""
            SELECT *, 'device' AS source,
                (SELECT count(*) FROM samples WHERE session=sessions.id) AS count
            FROM sessions WHERE (? IS NULL OR id=?) ORDER BY started DESC
        """, (key, key))
        return [dict(row) for row in rows]

    def markers(self, key: str) -> list[dict]:
        return [dict(row) for row in self.db.execute(
            "SELECT ts,seq,label FROM markers WHERE session=? ORDER BY rowid", (key,)
        )]

    def samples(self, key: str, after: int) -> list[dict]:
        return [json.loads(row[0]) for row in self.db.execute(
            "SELECT data FROM samples WHERE session=? AND seq>? ORDER BY seq LIMIT 1000",
            (key, after),
        )]

    def close(self):
        self.db.close()
