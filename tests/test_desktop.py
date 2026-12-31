"""Native UI and frozen payload smoke checks, including the saved language."""

import os
import sys
import threading
from pathlib import Path

import pytest

from robd2_web import server
from robd2_web.storage import Store

tk = pytest.importorskip("tkinter")
pytestmark = pytest.mark.skipif(
    sys.platform.startswith("linux") and not os.environ.get("DISPLAY"),
    reason="Tk needs a display (use xvfb-run on Linux)",
)


def test_bundle_self_test_uses_temporary_database(tmp_path, monkeypatch):
    from robd2_web import desktop

    if not (server.DIST / "index.html").is_file():
        pytest.skip("Build frontend first")
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    desktop.self_test()
    assert not (tmp_path / ".robd2").exists()


def test_language_selector_and_dashboard_stay_in_sync(tmp_path, monkeypatch):
    from robd2_web import desktop
    from robd2_web.recorder import Recorder

    monkeypatch.setattr(desktop, "SPANISH", False)
    path = tmp_path / "capture.db"
    recorder = Recorder(Store(path))
    window = tk.Tk()
    observed = []
    opened = []
    monkeypatch.setattr(desktop.webbrowser, "open", lambda url: opened.append(url) or True)

    def descendants(node):
        for child in node.winfo_children():
            yield child
            yield from descendants(child)

    def choose():
        menu = next(w for w in descendants(window) if w.winfo_class() == "TCombobox")
        observed.append((menu.get(), window.title()))
        menu.current(1)
        menu.event_generate("<<ComboboxSelected>>")
        window.after(100, check_spanish)

    def check_spanish():
        observed.append((recorder.language, window.title()))
        next(w for w in descendants(window) if w.winfo_class() == "Button"
             and w.cget("text") == "Guía de audio").invoke()
        recorder.set_language("en")  # same method as a dashboard preferences update
        window.after(700, check_english)

    def check_english():
        menu = next(w for w in descendants(window) if w.winfo_class() == "TCombobox")
        observed.append((menu.get(), window.title()))
        window.destroy()

    window.after(50, choose)
    window.after(4000, window.destroy)
    try:
        desktop.launch(window, recorder, threading.current_thread(), auto_open=False)
    finally:
        recorder.close()
    assert opened == [desktop.URL + "?guide=launcher"]
    assert observed == [
        ("English", "ROBD2 · Local recorder"),
        ("es", "ROBD2 · Grabador local"),
        ("English", "ROBD2 · Local recorder"),
    ]
    restored = Recorder(Store(path))
    try:
        assert restored.language == "en"
    finally:
        restored.close()
