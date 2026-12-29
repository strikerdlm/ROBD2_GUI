"""Encrypted SQLite files for one local OS account, including rolling backups."""

import ctypes
import os
import secrets
import threading
from contextlib import closing
from pathlib import Path
from time import time_ns

import sqlcipher3 as sql

KEEP = 5
PLAIN = b"SQLite format 3\0"


class VaultError(Exception):
    """Do not fall back to empty or plaintext storage."""


def _dpapi(data: bytes, *, protect: bool) -> bytes:
    """The default Windows DPAPI scope is the current user's profile."""
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("data", ctypes.c_void_p)]

    buf = ctypes.create_string_buffer(data)
    incoming = Blob(len(data), ctypes.addressof(buf))
    result = Blob()
    dll = ctypes.WinDLL("crypt32", use_last_error=True)
    operation = dll.CryptProtectData if protect else dll.CryptUnprotectData
    operation.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p,
                          ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(Blob)]
    operation.restype = wintypes.BOOL
    if not operation(ctypes.byref(incoming), None, None, None, None, 1, ctypes.byref(result)):
        raise VaultError("Windows could not access this profile's recorder key.")
    try:
        return ctypes.string_at(result.data, result.size)
    finally:
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(result.data))


def _key(path: Path, *, create: bool) -> str:
    windows = os.name == "nt"
    prefix = b"DPAPI1:" if windows else b"LOCAL1:"
    if create and not path.exists():
        raw = secrets.token_bytes(32)
        data = prefix + (_dpapi(raw, protect=True) if windows else raw)
        # Never replace an existing key, including after an interrupted startup.
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
    if not path.is_file() or path.is_symlink():
        raise VaultError("Recorder key missing. Retain the original database and user profile.")
    if not windows and path.stat().st_mode & 0o077:
        raise VaultError("Recorder key must be readable only by its owner.")
    data = path.read_bytes()
    if not data.startswith(prefix):
        raise VaultError("Invalid recorder key format.")
    secret = _dpapi(data[len(prefix):], protect=False) if windows else data[len(prefix):]
    if len(secret) != 32:
        raise VaultError("Invalid recorder key length.")
    # SQLCipher accepts raw random keys in this documented literal format.
    return "x'" + secret.hex() + "'"


def _connect(path: Path, key: str):
    db = sql.connect(str(path), check_same_thread=False, timeout=5)
    try:
        db.set_key(key)
        if not db.execute("PRAGMA cipher_version").fetchone():
            raise VaultError("SQLCipher required.")
        db.executescript("PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON;")
        db.execute("SELECT count(*) FROM sqlite_master").fetchone()
        return db
    except Exception:
        db.close()
        raise


def verify(db):
    if (db.execute("PRAGMA cipher_integrity_check").fetchone()
            or db.execute("PRAGMA integrity_check").fetchone()[0] != "ok"
            or db.execute("PRAGMA foreign_key_check").fetchone()):
        raise VaultError("integrity_failed")
    return db.execute("SELECT count(*) FROM sessions").fetchone()[0]


def _migrate(path: Path, key: str):
    """Export v3.1 to a sibling file. A failure leaves the original in place."""
    temporary = path.with_suffix(".migrating-" + secrets.token_hex(8))
    try:
        with closing(sql.connect(str(path))) as old:
            old.executescript("PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY;")
            if old.execute("PRAGMA journal_mode").fetchone()[0] != "delete":
                raise VaultError("Unexpected journal mode. Close other database clients.")
            counts = [old.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                      for table in ("sessions", "samples", "markers")]
            old.execute("ATTACH DATABASE ? AS secure KEY ?", (str(temporary), key))
            old.execute("SELECT sqlcipher_export('secure')").fetchall()
            old.execute("DETACH DATABASE secure")
        with closing(_connect(temporary, key)) as new:
            verify(new)
            if counts != [new.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                          for table in ("sessions", "samples", "markers")]:
                raise VaultError("Migration incomplete.")
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


class Vault:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.folder = path.with_name(path.name + ".backups")
        self.folder.mkdir(mode=0o700, exist_ok=True)
        header = b""
        if path.exists():
            with path.open("rb") as stream:
                header = stream.read(16)
        self.key = _key(path.with_name(path.name + ".key"),
                        create=header in (b"", PLAIN) and not self.files())
        if header == PLAIN:
            _migrate(path, self.key)
        self.db = _connect(path, self.key)
        self.guard = threading.Lock()
        self.condition = threading.Condition()
        self.requested = False
        self.stopping = False
        self.busy = False
        self.failed = False
        self.worker = threading.Thread(target=self._worker, name="robd2-backups", daemon=True)
        self.worker.start()
        self.migrated = header == PLAIN

    def files(self):
        return sorted((p for p in self.folder.glob("*.db")
                       if len(p.stem) == 19 and p.stem.isascii() and p.stem.isdecimal()
                       and p.is_file() and not p.is_symlink()), reverse=True)

    def status(self):
        snapshots = []
        for path in self.files():
            try:
                meta = path.stat()
                snapshots.append({"id": path.stem, "ts": meta.st_mtime_ns // 1_000_000, "bytes": meta.st_size})
            except FileNotFoundError:
                continue  # The worker just rotated this snapshot.
        return {
            "protection": "DPAPI" if os.name == "nt" else "local",
            "cipher": self.db.execute("PRAGMA cipher_version").fetchone()[0],
            "pending": self.busy or self.requested, "failed": self.failed,
            "backups": snapshots,
        }

    def _worker(self):
        # SQLite's online backup API runs on a separate connection. Do not
        # delay the next poll to compress, copy or verify a large recording.
        while True:
            with self.condition:
                self.condition.wait_for(lambda: self.requested or self.stopping)
                if not self.requested:
                    return
                self.busy, self.requested = True, False
            try:
                self.backup()
            except (sql.Error, OSError, VaultError):
                self.failed = True
            finally:
                self.busy = False

    def schedule(self):
        with self.condition:
            self.requested = True
            self.condition.notify()

    def backup(self):
        with self.guard:
            # A corrected system clock must not rotate out the new snapshot
            # or overwrite the previous one. Show real file times in the UI.
            latest = next(iter(self.files()), None)
            identifier = max(time_ns(), int(latest.stem) + 1 if latest else 0)
            path = self.folder / f"{identifier}.db"
            temp = path.with_suffix(".part")
            try:
                with closing(_connect(self.path, self.key)) as source, closing(_connect(temp, self.key)) as target:
                    source.backup(target, pages=64, sleep=0.05)
                with closing(_connect(temp, self.key)) as candidate:
                    verify(candidate)
                os.replace(temp, path)
                for stale in self.files()[KEEP:]:
                    stale.unlink(missing_ok=True)
                self.failed = False
            finally:
                temp.unlink(missing_ok=True)

    def recover(self, identifier: str):
        """Only bring back absent records. Never overwrite a newer entry."""
        with self.guard:
            path = next((item for item in self.files() if item.stem == identifier), None)
            if not path:
                raise VaultError("backup_missing")
            with closing(_connect(path, self.key)) as candidate:
                verify(candidate)
            db = self.db
            db.execute("ATTACH DATABASE ? AS saved KEY ?", (str(path), self.key))
            try:
                with db:
                    db.execute("CREATE TEMP TABLE missing AS SELECT id FROM saved.sessions EXCEPT SELECT id FROM main.sessions")
                    count = db.execute("SELECT count(*) FROM missing").fetchone()[0]
                    db.execute("INSERT INTO main.sessions SELECT * FROM saved.sessions WHERE id IN (SELECT id FROM missing)")
                    # 4.0 backups have no event timing audit. A missing field
                    # must stay unknown rather than being derived on restore.
                    saved = {r[1] for r in db.execute("PRAGMA saved.table_info(markers)")}
                    columns = "session,ts,seq,label" + (",kind" if "kind" in saved else "")
                    if "audit" in saved:
                        columns += ",audit"
                    db.execute(f"INSERT INTO main.markers({columns}) SELECT {columns} FROM saved.markers "
                               "WHERE session IN (SELECT id FROM missing)")
                    for table in ("samples", "details", "frames", "signals"):
                        db.execute(f"INSERT INTO main.{table} SELECT * FROM saved.{table} "
                                   "WHERE session IN (SELECT id FROM missing)")
                    added = db.execute("INSERT OR IGNORE INTO main.maintenance SELECT * FROM saved.maintenance").rowcount
                    db.execute("DROP TABLE missing")
                    verify(db)
                return {"sessions": count, "maintenance": added}
            finally:
                db.execute("DROP TABLE IF EXISTS temp.missing")
                db.execute("DETACH DATABASE saved")

    def close(self):
        with self.condition:
            self.stopping = True
            self.condition.notify()
        self.worker.join()
        self.db.close()


def recover_offline(path: Path, identifier: str):
    """Rescue a store that cannot start. Caller must reserve the service port first."""
    if not identifier.isascii() or not identifier.isdecimal() or len(identifier) != 19:
        raise VaultError("Invalid backup ID")
    source = path.with_name(path.name + ".backups") / (identifier + ".db")
    if not source.is_file() or source.is_symlink():
        raise VaultError("Backup missing")
    key = _key(path.with_name(path.name + ".key"), create=False)
    temporary = path.with_suffix(".recovery-" + secrets.token_hex(8))
    try:
        with closing(_connect(source, key)) as backup:
            verify(backup)
            with closing(_connect(temporary, key)) as target:
                backup.backup(target)
        with closing(_connect(temporary, key)) as candidate:
            verify(candidate)
        previous = path.with_name(path.name + f".previous-{time_ns()}")
        moved = []
        try:
            for suffix in ("-journal", "-shm", "-wal", ""):
                item = Path(str(path) + suffix)
                if item.exists():
                    dest = item.rename(str(previous) + suffix)
                    moved.append((dest, item))
            os.replace(temporary, path)
        except OSError:
            for dest, item in reversed(moved):
                dest.rename(item)
            raise
    finally:
        temporary.unlink(missing_ok=True)
