"""End-to-end checks against the built app and a local, isolated recorder."""

import csv
import os
import shutil
import socket
import threading
import time

import pytest
import uvicorn

from robd2_web import protocol, recorder
from robd2_web.app import DIST, create_app

pw = pytest.importorskip("playwright.sync_api")
pytestmark = pytest.mark.skipif(not (DIST / "index.html").exists(), reason="Build frontend first")


class Device:
    port = "COM8"
    response = b"12-31-05 17:55:49,1,0,0,21.04,3.12,3,57,99.2,68\r\n"

    def reset_input_buffer(self):
        pass

    def write(self, data):
        self.command = data
        return len(data)

    def read_until(self, *_):
        if self.command == b"GET INFO\r\n":
            return b"6202-1,0.97-TEST,BENCH\r\n"
        if self.command == b"GET STATUS\r\n":
            return b"0\r\n"
        if self.command == b"GET O2 STATUS\r\n":
            return b"1\r\n"
        if self.command == b"GET ADC 12\r\n":
            return b"0.794\r\n"
        return self.response

    def close(self):
        pass


@pytest.fixture
def workstation(tmp_path, monkeypatch):
    device = Device()
    monkeypatch.setattr(protocol, "port_details", lambda: [
        {"name": device.port, "description": "USB Serial", "usb": "0403:6001"}
    ])
    monkeypatch.setattr(protocol, "open_port", lambda _: device)
    monkeypatch.setattr(recorder, "INTERVAL", 0.2)
    app = create_app(tmp_path / "capture.db")
    server = uvicorn.Server(uvicorn.Config(app, log_level="warning", ws="none"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 10
            while not server.started:
                assert time.monotonic() < deadline
                time.sleep(0.02)
            yield f"http://127.0.0.1:{sock.getsockname()[1]}/", device
        finally:
            server.should_exit = True
            thread.join(timeout=8)


@pytest.fixture(scope="module")
def browser():
    with pw.sync_playwright() as driver:
        path = os.getenv("CHROMIUM_PATH") or shutil.which("chromium")
        instance = driver.chromium.launch(executable_path=path)
        yield instance
        instance.close()


@pytest.fixture
def page(browser, workstation):
    tab = browser.new_page(locale="en-US")
    tab.set_default_timeout(8000)
    errors = []
    tab.on("pageerror", lambda error: errors.append(error))
    tab.goto(workstation[0])
    tab.get_by_role("link", name="Connection").click()
    yield tab
    tab.close()
    assert not errors


def click(tab, name):
    tab.get_by_role("button", name=name, exact=True).click()


def start(tab, name):
    click(tab, "Start recording")
    dialog = tab.get_by_role("dialog")
    dialog.get_by_label("Session name").fill(name)
    click(dialog, "Start recording")
    pw.expect(tab.locator(".record-strip")).to_contain_text(name)


def test_device_capture_through_reload_and_export(page, workstation):
    click(page, "Connect")
    pw.expect(page.locator(".metrics")).to_contain_text("99.2")
    start(page, "Capture A")
    click(page, "Pause view")
    page.get_by_role("button", name="Pulse rate (bpm)", exact=True).click()
    pw.expect(page.locator(".legend button").last).to_have_attribute("aria-pressed", "false")
    previous = page.locator(".recent tbody tr:first-child").inner_text()
    page.wait_for_timeout(1300)
    assert previous == page.locator(".recent tbody tr:first-child").inner_text()
    page.reload()
    pw.expect(page.locator(".record-strip")).to_contain_text("Capture A")
    page.get_by_role("button", name="Add marker (0)").click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Marker label").fill('Mask, "check"')
    click(dialog, "Add marker")
    pw.expect(page.locator(".record-strip")).to_contain_text("(1)")
    click(page, "Stop & save")
    page.get_by_text("View sessions").click()
    click(page, "Capture A")
    pw.expect(page.locator(".quality")).to_contain_text("Oximeter pairs")
    page.evaluate("window.print = () => { window.printRequested = true }")
    click(page, "Print report")
    assert page.evaluate("window.printRequested")
    page.emulate_media(media="print")
    report = page.locator(".session-report")
    pw.expect(report).to_be_visible()
    pw.expect(report).to_contain_text("Serial device COM8")
    pw.expect(report).to_contain_text('Mask, "check"')
    pw.expect(report.locator("tbody tr")).to_have_count(6)
    pw.expect(page.locator(".topbar")).to_be_hidden()
    assert page.pdf(format="A4").startswith(b"%PDF")
    page.emulate_media(media="screen")
    pw.expect(report).to_be_hidden()
    with page.expect_download() as download:
        click(page, "Export CSV")
    with download.value.path().open(newline="") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) > 1
    assert rows[0]["source"] == "device"
    assert rows[0]["raw_reply"] == workstation[1].response.decode().strip()
    assert all(int(b["sequence"]) == int(a["sequence"]) + 1 for a, b in zip(rows, rows[1:]))
    assert any('Mask, "check"' in row["markers_utc"] for row in rows)
    page.get_by_role("link", name="Calibration").click()
    page.get_by_role("button", name="Capture reading").first.click()
    pw.expect(page.locator(".result").first).to_contain_text("0.794 V")
    page.get_by_role("link", name="Live monitor").click()
    workstation[1].response = b""
    pw.expect(page.get_by_role("alert")).to_contain_text("Serial connection lost")
    pw.expect(page.get_by_text("Last reading", exact=True)).to_be_visible()
    assert page.get_by_text("Demo mode").count() == 0


def test_demo_history_mobile_and_translation(page):
    click(page, "Start demo")
    page.set_viewport_size({"width": 390, "height": 844})
    start(page, "Example")
    click(page, "Stop & save")
    page.get_by_text("View sessions").click()
    page.reload()
    click(page, "Example")
    pw.expect(page.locator("main")).to_contain_text("Demo mode")
    click(page, "View all")
    dialog = page.get_by_role("dialog")
    pw.expect(dialog).to_contain_text("Device time")
    page.keyboard.press("Escape")
    click(page, "Delete")
    click(page.get_by_role("dialog"), "Cancel")
    click(page, "Delete")
    click(page.get_by_role("dialog"), "Delete recording")
    pw.expect(page.get_by_text("No saved sessions")).to_be_visible()
    click(page, "Dark mode")
    page.get_by_label("Language").select_option("es")
    click(page, "Abrir menú")
    page.get_by_role("navigation").get_by_role("link", name="Monitor en vivo").click()
    page.locator(".source").click()
    click(page, "Iniciar demo")
    pw.expect(page.locator("h1")).to_have_text("Monitor en vivo")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator(".recent").evaluate("el => el.scrollWidth <= el.clientWidth")
    click(page, "Ampliar gráfica")
    pw.expect(page.get_by_role("dialog")).to_be_visible()
    page.keyboard.press("Escape")
    click(page, "Pausar vista")
    page.get_by_label("Desplazar intervalo").press("Home")
    page.locator(".plot").press("ArrowLeft")
    pw.expect(page.locator(".tooltip")).to_be_visible()
    click(page, "Reanudar")


def test_queries_drafts_and_calculators(page):
    click(page, "Start demo")
    page.get_by_role("link", name="Diagnostics").click()
    click(page, "Send query")
    pw.expect(page.locator(".log")).to_contain_text("GET RUN ALL")
    page.get_by_role("link", name="Calibration").click()
    page.get_by_role("button", name="Capture reading").first.click()
    click(page, "Capture reading")
    pw.expect(page.locator(".reference circle")).to_have_count(2)
    click(page, "Clear")
    pw.expect(page.locator(".reference")).to_have_count(0)
    page.get_by_role("link", name="Programs").click()
    page.get_by_label("Program name").fill("BENCH")
    click(page, "Save name")
    click(page, "Add step")
    page.reload()
    pw.expect(page.locator("table")).to_contain_text("HLD")
    page.get_by_role("link", name="Gas calculators").click()
    page.get_by_label("Altitude (ft)").fill("0")
    pw.expect(page.locator("main")).to_contain_text("760 mmHg")
    click(page, "Cylinder capacity")
    page.get_by_label("Recovery (min)").fill("0")
    pw.expect(page.locator(".result-line").last).to_contain_text("10")


def test_device_check_and_export(page):
    import json

    pw.expect(page.locator("select option[value=COM8]")).to_contain_text("0403:6001")
    click(page, "Connect")
    page.get_by_role("link", name="Bench check").click()
    click(page, "Run check")
    grid = page.locator(".status-grid")
    pw.expect(grid).to_contain_text("6202-1,0.97-TEST,BENCH")
    pw.expect(grid).to_contain_text("Ready")
    pw.expect(grid).to_contain_text("Pressure OK")
    with page.expect_download() as download:
        click(page, "Export check")
    report = json.loads(download.value.path().read_text())
    assert report["port"] == "COM8" and report["source"] == "device"
    assert [item["reply"] for item in report["readings"]] == ["6202-1,0.97-TEST,BENCH", "0", "1"]
    page.get_by_label("Language").select_option("es")
    pw.expect(grid).to_contain_text("Presión normal")
    page.set_viewport_size({"width": 360, "height": 780})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_multiple_adapters_require_selection(page, monkeypatch):
    monkeypatch.setattr(protocol, "port_details", lambda: [
        {"name": "COM2", "description": None, "usb": None},
        {"name": "COM3", "description": "USB Serial", "usb": None},
    ])
    click(page, "Refresh")
    pw.expect(page.locator("option[value=COM2]")).to_have_count(1)
    pw.expect(page.get_by_role("button", name="Connect", exact=True)).to_be_disabled()
    page.get_by_role("combobox", name="Port", exact=True).select_option("COM3")
    pw.expect(page.get_by_role("button", name="Connect", exact=True)).to_be_enabled()
