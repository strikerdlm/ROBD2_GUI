"""The second process must fail before SQLite recovery touches active data."""

import pytest

from robd2_web import server
from robd2_web.storage import Store


def test_busy_port_does_not_reopen_storage(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("test")
    monkeypatch.setattr(server, "DIST", tmp_path)
    path = tmp_path / "recordings.db"
    with server.local_server(path, 0) as (_, first):
        assert first.getsockname()[0] == "127.0.0.1"
        store = Store(path)
        try:
            key = store.start("active", "COM8", {"seq": 1, "ts": 1})
            with pytest.raises(OSError):
                with server.local_server(path, first.getsockname()[1]):
                    pytest.fail("A second instance acquired a busy port")
            assert store.sessions(key)[0]["status"] == "recording"
        finally:
            store.close()


def test_no_empty_dashboard(monkeypatch, tmp_path):
    monkeypatch.setattr(server, "DIST", tmp_path)
    with pytest.raises(FileNotFoundError), server.local_server(tmp_path / "test.db", 0):
        pytest.fail("Missing assets should fail before opening the database")
    assert not (tmp_path / "test.db").exists()


def test_rescue_routed_only_after_binding(monkeypatch, tmp_path):
    (tmp_path / "index.html").write_text("test")
    monkeypatch.setattr(server, "DIST", tmp_path)
    calls = []
    monkeypatch.setattr(server, "recover_offline", lambda path, ident: calls.append((path, ident)))
    path = tmp_path / "recordings.db"
    identifier = "1790000000000000000"
    with server.local_server(path, 0) as (_, first):
        with pytest.raises(OSError), server.local_server(path, first.getsockname()[1], recover=identifier):
            pytest.fail("Another recorder should still own the port")
        assert calls == []
    with server.local_server(path, 0, recover=identifier):
        assert calls == [(path, identifier)]
