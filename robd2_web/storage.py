"""One encrypted research store. Recorder serializes main connection use."""

import json
from pathlib import Path
from uuid import uuid4

import sqlcipher3 as sql

from .vault import Vault, VaultError, verify


def encode(value):
    return json.dumps(value, allow_nan=False, separators=(",", ":"))


class Store:
    def __init__(self, path: Path):
        self.vault = Vault(path)
        self.db = self.vault.db
        self.db.row_factory = sql.Row
        try:
            self._initialize()
        except Exception:
            self.close()
            raise

    def _initialize(self):
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, port TEXT NOT NULL,
                started INTEGER NOT NULL, ended INTEGER, status TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS samples (
                session TEXT REFERENCES sessions(id), seq INTEGER, data TEXT NOT NULL,
                PRIMARY KEY(session, seq)
            );
            CREATE TABLE IF NOT EXISTS markers (
                session TEXT REFERENCES sessions(id), ts INTEGER, seq INTEGER, label TEXT,
                kind TEXT DEFAULT 'live'
            );
            CREATE INDEX IF NOT EXISTS marker_session ON markers(session);
            CREATE TABLE IF NOT EXISTS details (
                session TEXT PRIMARY KEY REFERENCES sessions(id), data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS frames (
                session TEXT REFERENCES sessions(id), n INTEGER, data TEXT NOT NULL,
                PRIMARY KEY(session,n)
            );
            CREATE TABLE IF NOT EXISTS signals (
                session TEXT REFERENCES sessions(id), stream INTEGER, data TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS signal_session ON signals(session, stream);
            CREATE TABLE IF NOT EXISTS preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS maintenance (
                id TEXT PRIMARY KEY, data TEXT NOT NULL
            );
        """)
        if "kind" not in {r[1] for r in self.db.execute("PRAGMA table_info(markers)")}:
            self.db.execute("ALTER TABLE markers ADD COLUMN kind TEXT DEFAULT 'live'")
        if "audit" not in {r[1] for r in self.db.execute("PRAGMA table_info(markers)")}:
            self.db.execute("ALTER TABLE markers ADD COLUMN audit TEXT")
        if self._interrupt() or self.vault.migrated:
            self.vault.schedule()

    def _interrupt(self):
        with self.db:
            return self.db.execute("""
                UPDATE sessions SET status='interrupted',
                    ended=(SELECT json_extract(data, '$.ts') FROM samples
                           WHERE session=sessions.id ORDER BY seq DESC LIMIT 1)
                WHERE status='recording'
            """).rowcount

    def start(self, name: str, port: str, sample: dict, details=None, frame=None) -> str:
        key = uuid4().hex
        with self.db:
            self.db.execute("INSERT INTO sessions VALUES(?,?,?,?,NULL,'recording')",
                            (key, name, port, sample["ts"]))
            self._insert(key, sample)
            self._put(key, details or {})
            if frame:
                self._frame(key, frame)
        return key

    def _insert(self, key: str, sample: dict) -> None:
        self.db.execute("INSERT INTO samples VALUES(?,?,?)", (key, sample["seq"], encode(sample)))

    def _frame(self, key, frame):
        self.db.execute("INSERT INTO frames VALUES(?,?,?)", (key, frame["n"], encode(frame)))

    def append(self, key: str, sample: dict | None, frame=None) -> None:
        with self.db:
            if sample:
                self._insert(key, sample)
            if frame:
                self._frame(key, frame)

    def signals(self, key: str, chunks):
        with self.db:
            self.db.executemany("INSERT INTO signals VALUES(?,?,?)",
                                ((key, index, encode(chunk)) for index, chunk in chunks))

    def mark(self, key: str, ts: int, seq: int, label: str, kind="live", audit=None) -> dict:
        with self.db:
            self.db.execute("INSERT INTO markers(session,ts,seq,label,kind,audit) VALUES(?,?,?,?,?,?)",
                            (key, ts, seq, label, kind, encode(audit) if audit else None))
        return {"ts": ts, "seq": seq, "label": label, "kind": kind, **(audit or {})}

    def task(self, key: str, task: dict):
        # Only the active recorder calls this. Keep completed runs append-only,
        # separate from the editable debrief and its optimistic revision.
        with self.db:
            details = self.sessions(key)[0]["details"]
            runs = details.setdefault("tasks", [])
            if len(runs) >= 40 or (runs and task["started"] < runs[-1]["ended"]):
                raise VaultError("invalid_request")
            runs.append(task)
            self._put(key, details)

    def review(self, key: str, seq: int, label: str) -> dict:
        row = self.db.execute("""
            SELECT data FROM samples JOIN sessions ON session=id
            WHERE session=? AND seq=? AND status!='recording'
        """, (key, seq)).fetchone()
        if not row:
            raise VaultError("session_missing")
        marker = self.mark(key, json.loads(row[0])["ts"], seq, label, "review")
        self.vault.schedule()
        return marker

    def _put(self, key, details):
        self.db.execute("INSERT OR REPLACE INTO details VALUES(?,?)", (key, encode(details)))

    def update(self, key, changes):
        with self.db:
            row = self.sessions(key)
            if not row:
                raise VaultError("session_missing")
            details = row[0]["details"]
            if changes.get("revision", 0) != details.get("revision", 0):
                raise VaultError("edit_conflict")
            details.update(changes)
            details["revision"] = details.get("revision", 0) + 1
            self._put(key, details)
        self.vault.schedule()
        return details

    def finish(self, key: str, ts: int, status: str, stream_stats=None) -> None:
        with self.db:
            if stream_stats:
                details = self.sessions(key)[0]["details"]
                details["streamStats"] = stream_stats
                self._put(key, details)
            self.db.execute("UPDATE sessions SET ended=?, status=? WHERE id=?", (ts, status, key))
        self.vault.schedule()

    def delete(self, key: str) -> bool:
        with self.db:
            if not self.db.execute(
                "SELECT 1 FROM sessions WHERE id=? AND status!='recording'", (key,)
            ).fetchone():
                return False
            for table in ("markers", "samples", "details", "frames", "signals"):
                self.db.execute(f"DELETE FROM {table} WHERE session=?", (key,))
            self.db.execute("DELETE FROM sessions WHERE id=?", (key,))
        return True

    def sessions(self, key: str | None = None) -> list[dict]:
        rows = self.db.execute("""
            SELECT sessions.*, 'device' AS source, details.data AS details,
                (SELECT count(*) FROM samples WHERE session=sessions.id) AS count
            FROM sessions LEFT JOIN details ON sessions.id=details.session
            WHERE (? IS NULL OR id=?) ORDER BY started DESC
        """, (key, key))
        return [{**dict(row), "details": json.loads(row["details"] or "{}")} for row in rows]

    def markers(self, key: str) -> list[dict]:
        events = []
        for row in self.db.execute(
            "SELECT ts,seq,label,kind,audit FROM markers WHERE session=? ORDER BY ts,rowid", (key,)
        ):
            event = dict(row)
            audit = event.pop("audit")
            if audit:
                event.update(json.loads(audit))
            events.append(event)
        return events

    def samples(self, key: str, after: int) -> list[dict]:
        return [json.loads(row[0]) for row in self.db.execute(
            "SELECT data FROM samples WHERE session=? AND seq>? ORDER BY seq LIMIT 1000",
            (key, after),
        )]

    def frames(self, key, after):
        return [json.loads(row[0]) for row in self.db.execute(
            "SELECT data FROM frames WHERE session=? AND n>? ORDER BY n LIMIT 1000", (key, after)
        )]

    def chunks(self, key, stream, after):
        return [{"cursor": row[0], "points": json.loads(row[1])} for row in self.db.execute(
            "SELECT rowid,data FROM signals WHERE session=? AND stream=? AND rowid>? ORDER BY rowid LIMIT 32",
            (key, stream, after),
        )]

    def maintenance(self):
        return [{"id": row[0], **json.loads(row[1])} for row in self.db.execute(
            "SELECT id,data FROM maintenance ORDER BY json_extract(data, '$.date') DESC, rowid DESC"
        )]

    def service(self, entry: dict):
        key = uuid4().hex
        with self.db:
            self.db.execute("INSERT INTO maintenance VALUES(?,?)", (key, encode(entry)))
        self.vault.schedule()
        return {"id": key, **entry}

    def remove_service(self, key):
        with self.db:
            if self.db.execute("DELETE FROM maintenance WHERE id=?", (key,)).rowcount != 1:
                raise VaultError("service_missing")

    def check(self):
        # Write/read test in a transaction rolled back before returning.
        count = verify(self.db)
        key = uuid4().hex
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("INSERT INTO maintenance VALUES(?,?)", (key, "{}"))
            if not self.db.execute("SELECT 1 FROM maintenance WHERE id=?", (key,)).fetchone():
                raise VaultError("integrity_failed")
        finally:
            self.db.rollback()
        return {"count": count, "integrity": True}

    def recover(self, identifier):
        result = self.vault.recover(identifier)
        self._interrupt()
        return result

    def close(self):
        self.vault.close()
