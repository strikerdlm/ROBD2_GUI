from contextlib import closing
import sqlite3

import pytest
import sqlcipher3

from robd2_web.storage import Store
from robd2_web.vault import KEEP, VaultError, recover_offline


def legacy_store(path):
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""
            CREATE TABLE sessions(id TEXT PRIMARY KEY, name TEXT, port TEXT, started INTEGER, ended INTEGER, status TEXT);
            CREATE TABLE samples(session TEXT REFERENCES sessions(id), seq INTEGER, data TEXT, PRIMARY KEY(session, seq));
            CREATE TABLE markers(session TEXT REFERENCES sessions(id), ts INTEGER, seq INTEGER, label TEXT);
            INSERT INTO sessions VALUES('old','example private name','COM1',123,NULL,'recording');
            INSERT INTO samples VALUES('old',8,'{"seq":8,"ts":124}');
            INSERT INTO markers VALUES('old',124,8,'private marker');
        """)


def test_legacy_and_reopen(tmp_path):
    path = tmp_path / "db"
    legacy_store(path)
    with closing(Store(path)) as store:
        assert store.sessions()[0]["status"] == "interrupted"
        assert store.samples("old", 0) == [{"ts": 124, "seq": 8}]
        assert store.markers("old")[0]["kind"] == "live"
        assert store.check() == {"count": 1, "integrity": True}
        assert not store.maintenance()
    with closing(Store(path)) as store:
        assert store.markers("old")[0]["label"] == "private marker"
        assert store.sessions()[0]["name"] == "example private name"
        assert store.sessions()[0]["ended"] == 124
        assert len(store.vault.files()) == 1
        for db in [path, *store.vault.files()]:
            data = db.read_bytes()
            assert b"SQLite format" not in data and b"private" not in data
            with closing(sqlite3.connect(db)) as plain, pytest.raises(sqlite3.DatabaseError):
                plain.execute("SELECT * FROM sessions")


def test_unexpected_database_not_overwritten(tmp_path):
    path = tmp_path / "db"
    with closing(sqlite3.connect(path)) as db:
        db.execute("CREATE TABLE other(data)")
    before = path.read_bytes()
    with pytest.raises(sqlcipher3.Error):
        Store(path)
    assert path.read_bytes() == before


def test_lost_key_does_not_replace_database(tmp_path):
    path = tmp_path / "db"
    with closing(Store(path)):
        pass
    (tmp_path / "db.key").unlink()
    before = path.read_bytes()
    with pytest.raises(VaultError):
        Store(path)
    assert not (tmp_path / "db.key").exists()
    assert path.read_bytes() == before


def test_rotation_and_merge_only_absent_rows(tmp_path):
    path = tmp_path / "db"
    with closing(Store(path)) as store:
        for seq in [1, 2]:
            key = store.start(f"test {seq}", "COM2", {"ts": 1, "seq": seq},
                              {"study": "original"}, {"n": 3})
            store.mark(key, 123, seq, "marker")
            store.signals(key, [(0, [[123, 4.5]])])
            store.finish(key, 2, "complete")
        service = store.service({"date": "2025-02-01", "equipment": "bench"})
    with closing(Store(path)) as store:
        for _ in range(KEEP + 1):
            store.vault.backup()
        assert len(store.vault.files()) == KEEP
        survivor = next(r["id"] for r in store.sessions() if r["id"] != key)
        latest = store.vault.files()[0].stem
        store.update(survivor, {"study": "new"})
        store.delete(key)
        store.remove_service(service["id"])
        with pytest.raises(VaultError):
            store.recover("../db.key")
        assert store.recover(latest) == {"sessions": 1, "maintenance": 1}
        assert store.recover(latest) == {"sessions": 0, "maintenance": 0}
        assert store.maintenance() == [service]
        assert store.markers(key)[0]["label"] == "marker"
        assert store.frames(key, 0) == [{"n": 3}]
        assert store.chunks(key, 0, 0)[0]["points"] == [[123, 4.5]]
        assert store.sessions(survivor)[0]["details"]["study"] == "new"


def test_offline_rescue_checks_backup_before_moving_damaged_database(tmp_path):
    path = tmp_path / "db"
    with closing(Store(path)) as store:
        store.service({"date": "2026-03-01"})
    with closing(Store(path)) as store:
        store.vault.backup()
        latest, previous = store.vault.files()
    path.write_bytes(b"damaged")
    latest.write_bytes(b"bad backup")
    with pytest.raises(sqlcipher3.Error):
        recover_offline(path, latest.stem)
    assert path.read_bytes() == b"damaged"
    recover_offline(path, previous.stem)
    assert next(tmp_path.glob("db.previous-*")).read_bytes() == b"damaged"
    with closing(Store(path)) as store:
        assert len(store.maintenance()) == 1


def test_new_reviews_backed_up_across_clock_correction_and_failed_recovery(tmp_path, monkeypatch):
    from robd2_web import vault
    path = tmp_path / "recordings.db"
    with closing(Store(path)) as store:
        key = store.start("test", "COM2", {"ts": 10, "seq": 1})
        store.finish(key, 20, "complete")
    with closing(Store(path)) as store:
        before = store.vault.files()[0].stem
        extra = store.vault.folder / "2026.db"
        extra.write_bytes(b"unrelated")
        monkeypatch.setattr(vault, "time_ns", lambda: int(before) - 1_000_000_000)
        store.review(key, 1, "after review")
        store.update(key, {"notes": "by operator"})
    with closing(Store(path)) as store:
        latest = store.vault.files()[0].stem
        assert latest > before
        store.delete(key)
        assert store.recover(latest)["sessions"] == 1
        assert store.markers(key)[0]["label"] == "after review"
        assert store.sessions(key)[0]["details"]["notes"] == "by operator"
        for _ in range(6):
            store.vault.backup()
        assert extra.read_bytes() == b"unrelated"
        latest = store.vault.files()[0].stem
    prior = path.read_bytes()

    def denied(*_):
        raise PermissionError("simulated file lock")

    monkeypatch.setattr(vault.os, "replace", denied)
    with pytest.raises(PermissionError):
        recover_offline(path, latest)
    assert path.read_bytes() == prior
    assert not list(tmp_path.glob("*.previous-*"))
