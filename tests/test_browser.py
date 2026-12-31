"""End-to-end checks against the built app and a local, isolated recorder."""

import csv
import os
import re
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
        if self.command == b"PROG 1 NAME ?\r\n":
            return b"BENCH\r\n"
        if self.command == b"PROG 1 1 ?\r\n":
            return b"HLD 0 1\r\n"
        if self.command == b"PROG 1 2 ?\r\n":
            return b"END\r\n"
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
    pw.expect(report.locator(".report-plot h2")).to_contain_text("Maximum 0 ft")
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


def test_slow_status_request_expires_reading_before_the_request_times_out(page):
    click(page, "Connect")
    pw.expect(page.get_by_text("Streaming", exact=True)).to_be_visible()
    stalled = []
    # Hold the next refresh without disconnecting the recorder. The last
    # reading must expire before fetch's ten-second network timeout.
    page.route("**/api/state?*", lambda route: stalled.append(route), times=1)
    pw.expect(page.get_by_text("Last reading", exact=True)).to_be_visible(timeout=7000)
    assert stalled
    pw.expect(page.get_by_role("alert")).to_contain_text("Waiting for a fresh sample")
    pw.expect(page.get_by_role("button", name="Start recording")).to_be_disabled()
    stalled[0].continue_()
    pw.expect(page.get_by_text("Streaming", exact=True)).to_be_visible()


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
    pw.expect(page.locator(".studio-rows")).to_contain_text("HLD")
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


def navigate(page, name):
    page.get_by_role("link", name=name, exact=True).click()


def test_replay_seek_compare_log_and_language_persistence(page, workstation):
    navigate(page, "Sessions")
    click(page, "Explore replay")
    chart = page.locator(".replay-chart")
    pw.expect(chart.locator(".play-time")).to_have_text("04:44")
    pw.expect(chart.locator(".replay-line")).to_have_count(5)
    assert chart.locator(".transport").bounding_box()["y"] < 715
    click(page, "Compare runs")
    pw.expect(page.locator(".replay")).to_contain_text("Offset (s) -22")
    pw.expect(chart.locator(".replay-label").first).to_contain_text("11,750")
    page.get_by_role("button", name="Oximeter data missing").click()
    pw.expect(chart.locator(".play-time")).to_have_text("06:30")
    pw.expect(chart.locator(".replay-label").nth(2)).to_contain_text("—")
    page.keyboard.press("ArrowLeft")
    pw.expect(chart.locator(".play-time")).to_have_text("06:28")
    click(page, "Next event")
    pw.expect(chart.locator(".play-time")).to_have_text("06:30")
    click(page, "Previous event")
    pw.expect(chart.locator(".play-time")).to_have_text("05:16")
    page.get_by_label("Playback speed").select_option("16")
    click(page, "Play")
    page.wait_for_function("document.querySelector('input[aria-label=\"Replay position\"]').valueAsNumber > 317000")
    click(page, "Pause")
    click(page, "Sync sources")
    file = page.get_by_label("Open CSV", exact=True)
    file.set_input_files({"name": "bad.csv", "mimeType": "text/csv", "buffer": b"altitude\n0\n"})
    pw.expect(page.get_by_role("alert")).to_contain_text("time_s")
    file.set_input_files({"name": "test.csv", "mimeType": "text/csv",
                          "buffer": b"time_s,altitude_ft,event\n0,0,\n200,56,FLIGHT\n202,89,\n"})
    page.get_by_role("button", name="FLIGHT").click()
    pw.expect(chart.locator(".replay-label").last).to_contain_text("56 ft")
    page.get_by_label("Simulator · Offset (s)").fill("4")
    page.get_by_role("button", name="FLIGHT").click()
    pw.expect(chart.locator(".play-time")).to_have_text("03:24")
    page.get_by_label("Language").select_option("es")
    pw.expect(page.locator("html")).to_have_attribute("lang", "es")
    pw.expect(page.locator(".event-list")).to_contain_text("Señal de tarea")
    pw.expect(chart.locator(".replay-label").first).to_contain_text("12.500")
    pw.expect(chart.locator(".replay-label").last).to_contain_text("Simulador")
    pw.expect(page.locator(".debrief")).to_contain_text("Se registraron 301 muestras en 3 fases")
    for width in [1366, 960, 390, 320]:
        page.set_viewport_size({"width": width, "height": 768})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.emulate_media(media="print")
    pw.expect(page.locator(".session-report")).to_contain_text("Informe de sesión")
    pw.expect(page.locator(".report-plot")).to_be_visible()
    page.emulate_media(media="screen")
    page.set_viewport_size({"width": 1280, "height": 800})
    # A clean browser context obtains the saved preference from the recorder.
    other = page.context.browser.new_page(locale="en-US")
    try:
        other.goto(workstation[0] + "#sessions")
        pw.expect(other.locator("html")).to_have_attribute("lang", "es")
        pw.expect(other.locator("h1")).to_have_text("Sesiones")
        other.get_by_label("Idioma").select_option("en")
        pw.expect(page.locator("html")).to_have_attribute("lang", "en", timeout=6500)
    finally:
        other.close()


def test_video_stays_in_tab_and_tracks_offset(page, tmp_path):
    import subprocess

    if not shutil.which("ffmpeg"):
        pytest.skip("ffmpeg is required to generate a blank video")
    clip = tmp_path / "synthetic.webm"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "color=navy:size=160x90:rate=10",
                    "-t", "4", "-c:v", "libvpx", "-an", str(clip)], check=True)
    navigate(page, "Sessions")
    click(page, "Explore replay")
    click(page, "Sync sources")
    pw.expect(page.get_by_label("Choose video")).to_be_disabled()
    requests = []
    page.on("request", lambda request: requests.append(request.url) if request.method == "POST" else None)
    page.get_by_label("I have permission to review this video.").check()
    page.get_by_label("Choose video").set_input_files(clip)
    video = page.locator(".linked-video video")
    pw.expect(video).to_have_attribute("src", re.compile("^blob:"))
    pw.expect(page.locator(".linked-video")).to_contain_text("Outside video coverage")
    page.get_by_label("Video · Offset (s)").fill("282")
    pw.expect(video).to_be_visible()
    page.wait_for_function("Math.abs(document.querySelector('video').currentTime - 2) < .1")
    assert video.evaluate("node => node.muted")
    page.get_by_label("I have permission to review this video.").uncheck()
    pw.expect(video).to_have_count(0)
    assert requests == []


def test_instructor_markers_and_private_display(page):
    click(page, "Start demo")
    navigate(page, "Instructor")
    start(page, "PRIVATE SESSION")
    page.keyboard.press("1")
    pw.expect(page.get_by_role("log")).to_contain_text("Task cue")
    page.get_by_role("button", name="Add marker (1)").click()
    page.get_by_label("Marker label").fill("PRIVATE NOTE")
    page.keyboard.press("2")
    click(page.get_by_role("dialog"), "Add marker")
    pw.expect(page.locator(".record-strip")).to_contain_text("(2)")
    with page.expect_popup() as popup:
        click(page, "Open display")
    output = popup.value
    pw.expect(output.locator("h1")).to_have_text("Display hidden")
    pw.expect(output.locator(".public-metrics")).to_have_count(0)
    click(page, "Share readings")
    pw.expect(output.locator(".public-metrics > div")).to_have_count(4)
    assert "PRIVATE" not in output.locator("body").inner_text()
    assert "SpO₂" not in output.locator("body").inner_text()
    page.get_by_label("Include pulse and SpO₂ with permission").check()
    pw.expect(output.locator(".public-metrics > div")).to_have_count(6)
    page.get_by_label("Language").select_option("es")
    pw.expect(output.locator(".public-metrics")).to_contain_text("Pulso")
    click(page, "Ocultar pantalla")
    pw.expect(output.locator(".public-metrics")).to_have_count(0)
    page.get_by_label("Idioma").select_option("en")
    click(page, "Stop & save")
    with output.expect_event("close"):
        navigate(page, "Sessions")
    click(page, "PRIVATE SESSION")
    pw.expect(page.locator(".event-list")).to_contain_text("Task cue")
    pw.expect(page.locator(".event-list")).to_contain_text("PRIVATE NOTE")


def test_saved_review_research_export_xdf_and_roundtrip_trace(page):
    import json
    import pyxdf

    click(page, "Connect")
    pw.expect(page.locator(".metrics")).to_contain_text("99.2")
    navigate(page, "Programs")
    page.get_by_label("Program name").fill("BENCH")
    click(page, "Save name")
    click(page, "Add step")
    navigate(page, "Live monitor")
    click(page, "Start recording")
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Session name").fill("PRIVATE CAPTURE")
    dialog.get_by_text("Study details", exact=False).click()
    dialog.get_by_label("Study", exact=True).fill("Protocol B")
    dialog.get_by_label("Subject code").fill("P002")
    dialog.get_by_label("Tags").fill("study-2026")
    click(dialog, "Start recording")
    pw.expect(page.locator(".record-strip")).to_contain_text("PRIVATE CAPTURE")
    page.wait_for_timeout(750)
    click(page, "Stop & save")
    navigate(page, "Sessions")
    page.get_by_label("Search sessions").fill("P002")
    click(page, "PRIVATE CAPTURE")
    click(page, "Add marker")
    dialog.get_by_label("Marker text").fill("PRIVATE MARKER")
    click(dialog, "Add marker")
    pw.expect(page.locator(".event-list")).to_contain_text("PRIVATE MARKER")
    click(page, "Edit review")
    dialog.get_by_label("Planned program").select_option("1")
    dialog.get_by_label("Debrief notes").fill("PRIVATE NOTES")
    click(dialog, "Append factual summary")
    click(dialog, "Save review")
    pw.expect(page.locator(".debrief")).to_contain_text("Recorded")
    page.reload()
    click(page, "PRIVATE CAPTURE")
    pw.expect(page.locator(".debrief")).to_contain_text("PRIVATE NOTES")
    pw.expect(page.locator(".debrief .plan-view")).to_contain_text("BENCH")
    pw.expect(page.locator(".event-list")).to_contain_text("PRIVATE MARKER")
    with page.expect_download() as download:
        click(page, "Export phases")
    with download.value.path().open(newline="") as f:
        assert next(csv.DictReader(f))["mean_spo2_pct"].startswith("99.2")
    click(page, "Device exports")
    with page.expect_download() as download:
        click(dialog, "Download XDF")
    streams, _ = pyxdf.load_xdf(download.value.path())
    by_name = {s["info"]["name"][0]: s for s in streams}
    assert by_name["ROBD2 Events"]["time_series"] == [["PRIVATE MARKER", "review"]]
    sample_count = len(by_name["ROBD2"]["time_series"])
    assert sample_count >= 2
    click(page, "Device exports")
    with page.expect_download() as download:
        click(dialog, "Download trace")
    trace = download.value.path().read_bytes()
    assert len(json.loads(trace)["frames"]) == sample_count
    click(page, "Sessions")
    page.get_by_label("Select visible sessions").check()
    page.get_by_role("button", name="Research export").click()
    with page.expect_download() as download:
        dialog.get_by_role("button", name="Download JSON").click()
    reduced = download.value.path().read_text()
    assert "PRIVATE" not in reduced
    assert json.loads(reduced)["sessions"][0]["subject"] == "P002"
    page.get_by_role("button", name="Research export").click()
    dialog.get_by_role("checkbox").check()
    with page.expect_download() as download:
        dialog.get_by_role("button", name="Download JSON").click()
    full = json.loads(download.value.path().read_text())["sessions"][0]
    assert full["markers"][0]["kind"] == "review"
    assert full["details"]["plan"]["steps"][0]["mode"] == "HLD"
    assert "PRIVATE NOTES" in full["details"]["notes"]
    navigate(page, "Connection")
    click(page, "Disconnect")
    navigate(page, "Sessions")
    page.get_by_label("Open trace").set_input_files({"name": "trace.json", "mimeType": "application/json",
                                                      "buffer": trace})
    pw.expect(page.locator(".detail-heading")).to_contain_text("Offline emulator")
    pw.expect(page.locator(".quality")).to_contain_text(f"{sample_count} / {sample_count}")
    click(page, "Sessions")
    pw.expect(page.get_by_role("row")).to_have_count(2)  # header and the original only


def test_hardware_check_program_readback_and_service_recovery(page, workstation):
    import json

    # Force idle mode in the synthetic port to exercise the readback guard.
    workstation[1].response = workstation[1].response.replace(b",1,", b",0,")
    click(page, "Connect")
    pw.expect(page.locator(".metrics")).to_contain_text("99.2")
    navigate(page, "Diagnostics")
    click(page, "Run check")
    page.locator(".bench-wizard input").check()
    click(page, "Review channels")
    pw.expect(page.locator(".channel-list > div")).to_have_count(6)
    click(page, "Verify storage")
    with page.expect_download() as download:
        click(page, "Export validation")
    assert json.loads(download.value.path().read_text())["storageVerified"] is True
    click(page, "Read buffer")
    pw.expect(page.locator(".trace-table")).to_contain_text("GET INFO")
    navigate(page, "Programs")
    page.get_by_label("Draft units").select_option("s")
    page.get_by_label("Program name").fill("BENCH")
    page.get_by_label("Program type").select_option("HRT")
    click(page, "Save name")
    click(page, "Add step")
    click(page, "Compare")
    click(page, "Read program 1")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Unverified")
    for prefix in ("panel", "wire"):
        page.locator(f"[name={prefix}HLD]").select_option("s")
        page.locator(f"[name={prefix}CHG]").select_option("min")
    page.get_by_label("Program type").select_option("HRT")
    page.get_by_label("Bench reference").fill("TEST-R1")
    page.get_by_label("I checked the panel").check()
    # Keep an old status response in flight during confirmation. The compare
    # page and worksheet must immediately share the new evidence ticket.
    previous = []
    with page.expect_request("**/api/state?*"):
        page.route("**/api/state?*", lambda route: previous.append((route, route.fetch())), times=1)
    click(page, "Save confirmation")
    pw.expect(page.locator("main")).to_contain_text("Different steps · 0")
    pw.expect(page.locator(".plan-view")).to_contain_text("Readback · BENCH")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Equivalent steps")
    click(page, "Worksheet")
    pw.expect(page.locator(".worksheet")).to_contain_text("TEST-R1", timeout=1000)
    route, response = previous[0]
    with page.expect_response("**/api/state?*"):
        route.fulfill(response=response)
    click(page, "Compare")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Equivalent steps")
    click(page, "Archive readback")
    dialog = page.get_by_role("dialog")
    click(dialog, "Save version")
    click(page, "Library")
    page.get_by_text("Archived readback").click()
    with page.expect_download() as download:
        click(page, "Export readback")
    data = json.loads(download.value.path().read_text())
    assert data["evidence"]["reference"] == "TEST-R1" and len(data["frames"]) == 3
    assert data["identity"] == "6202-1,0.97-TEST,BENCH"
    navigate(page, "Instructor")
    click(page, "Start recording")
    dialog.get_by_label("Session name").fill("BENCH CAPTURE")
    dialog.locator("summary").filter(has_text="Profile at start").click()
    dialog.get_by_label("Profile revision").select_option(index=1)
    dialog.get_by_label("Include idle readback").check()
    pw.expect(dialog).to_contain_text("Equivalent steps")
    dialog.locator("summary").filter(has_text="Training conditions").click()
    dialog.get_by_label("PILOT TEST").check()
    click(dialog, "Start recording")
    pw.expect(page.locator(".record-strip")).to_contain_text("BENCH CAPTURE")
    pw.expect(page.locator(".planned-cue")).to_contain_text("Equivalent steps")
    page.keyboard.press("5")
    pw.expect(page.get_by_role("log")).to_contain_text("Spontaneous report")
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)
    navigate(page, "Sessions")
    click(page, "BENCH CAPTURE")
    pw.expect(page.locator(".debrief .snapshot-block")).to_contain_text("TEST-R1")
    pw.expect(page.locator(".debrief")).to_contain_text("PILOT TEST confirmed at start only")
    navigate(page, "Calibration")
    page.get_by_role("button", name="Capture reading").first.click()
    click(page, "Log maintenance")
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Equipment ID").fill("TEST-08")
    dialog.get_by_label("Service notes").fill("ADC check")
    click(dialog, "Save entry")
    navigate(page, "Maintenance")
    pw.expect(page.locator("main")).to_contain_text("0.794 V")
    page.get_by_label("Language").select_option("es")
    pw.expect(page.locator("main")).to_contain_text("0,794 V")
    page.get_by_label("Idioma").select_option("en")
    navigate(page, "Data & settings")
    pw.expect(page.locator(".snapshot").first).to_be_visible()
    pw.expect(page.get_by_role("button", name="Recover").first).to_be_disabled()
    navigate(page, "Connection")
    click(page, "Disconnect")
    navigate(page, "Maintenance")
    click(page, "Delete entry")
    click(dialog, "Delete entry")
    pw.expect(page.locator("main")).to_contain_text("No maintenance entries")
    navigate(page, "Data & settings")
    page.get_by_role("button", name="Recover").first.click()
    click(dialog, "Recover")
    pw.expect(page.locator("main")).to_contain_text("Maintenance 1")
    navigate(page, "Maintenance")
    pw.expect(page.locator("main")).to_contain_text("TEST-08")
    pw.expect(page.locator("main")).to_contain_text("ADC check")


def test_lab_recording_is_opt_in_and_replays_corrected_channel(page, monkeypatch):
    import pylsl

    calls = []
    stream = pylsl.StreamInfo("Bench signals", "Measurement", 2, 10, pylsl.cf_float32, "test-lab-only")
    channels = stream.desc().append_child("channels")
    channels.append_child("channel").append_child_value("label", "Counter").append_child_value("unit", "mV")
    channels.append_child("channel").append_child_value("label", "EtCO2").append_child_value("unit", "mmHg")

    class FakeInlet:
        def __init__(self, source, **kwargs):
            assert source is stream

        def info(self, **kwargs):
            return stream

        def open_stream(self, **kwargs):
            pass

        def time_correction(self, **kwargs):
            return .03

        def pull_chunk(self, **kwargs):
            time.sleep(.05)
            return [[17.25, 36]], [pylsl.local_clock() - .03]

        def close_stream(self):
            pass

    def scan(**kwargs):
        calls.append(1)
        return [stream]

    monkeypatch.setattr(pylsl, "resolve_streams", scan)
    monkeypatch.setattr(pylsl, "StreamInlet", FakeInlet)
    click(page, "Connect")
    click(page, "Start recording")
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Session name").fill("Bench LSL")
    dialog.get_by_text("Lab streams", exact=False).click()
    pw.expect(dialog.get_by_role("button", name="Find LSL streams")).to_be_disabled()
    assert not calls
    dialog.get_by_label("I have permission to discover and record these streams.").check()
    click(dialog, "Find LSL streams")
    dialog.get_by_label("Bench signals").check()
    dialog.get_by_label("Sensor mapping").select_option("0")
    dialog.get_by_label("Channel", exact=True).fill("2")
    click(dialog, "Start recording")
    pw.expect(page.locator(".lab-indicators")).to_contain_text("Receiving")
    pw.expect(page.locator(".lab-indicators")).to_contain_text("36 mmHg")
    click(page, "Stop & save")
    navigate(page, "Sessions")
    click(page, "Bench LSL")
    click(page, "Sync sources")
    click(page, "Overlay channel")
    pw.expect(page.locator(".replay-line")).to_have_count(6)
    pw.expect(page.locator(".replay-label").last).to_contain_text("EtCO2")
    pw.expect(page.locator(".source-editor")).to_contain_text("Passed format checks")
    page.locator(".source-editor").get_by_role("combobox", name="Channel", exact=True).select_option("0")
    pw.expect(page.locator(".replay-label").last).to_contain_text("Counter")
    pw.expect(page.locator(".source-editor")).to_contain_text("0.030000 s")
    page.get_by_label("Language").select_option("es")
    pw.expect(page.locator(".source-editor")).to_contain_text("0,030000 s")
    page.get_by_label("Idioma").select_option("en")
    click(page, "Remove channel")
    pw.expect(page.locator(".replay-line")).to_have_count(5)
    assert calls == [1]


def test_checks_for_updates_only_after_request(page):
    requests = []

    def release(route):
        requests.append(route.request)
        route.fulfill(json=[{"tag_name": "v4.1.1", "prerelease": False, "draft": False}],
                      headers={"Access-Control-Allow-Origin": "*"})

    page.route("https://api.github.com/**", release)
    navigate(page, "Data & settings")
    assert not page.get_by_label("Check for updates when I open the dashboard").is_checked()
    assert requests == []
    click(page, "Check for updates")
    pw.expect(page.locator("main")).to_contain_text("Update available · v4.1.1")
    assert len(requests) == 1
    assert requests[0].post_data is None
    assert requests[0].headers.get("referer") is None
    page.get_by_label("Check for updates when I open the dashboard").check()
    page.reload()
    pw.expect(page.get_by_role("link", name="Update available")).to_have_attribute(
        "href", "https://github.com/strikerdlm/ROBD2_GUI/releases/tag/v4.1.1"
    )
    assert len(requests) == 2


def test_profile_studio_edits_example_versions_and_print(page):
    import json

    navigate(page, "Programs")
    click(page, "Explore example")
    pw.expect(page.locator(".studio-chart")).to_contain_text("08:00")
    page.get_by_label("Language").select_option("es")
    pw.expect(page.locator(".studio-heading")).to_contain_text("Estudio de perfiles")
    page.set_viewport_size({"width": 360, "height": 720})
    pw.expect(page.locator(".studio-jump")).to_contain_text("Salto directo")
    assert page.evaluate("document.body.scrollWidth") <= 360
    page.set_viewport_size({"width": 1380, "height": 900})
    page.get_by_label("Idioma").select_option("en")
    click(page, "Insert change")
    dialog = page.get_by_role("dialog")
    click(dialog, "By duration")
    dialog.get_by_label("Duration (s)").fill("7")
    pw.expect(dialog).to_contain_text("No rounding applied")
    pw.expect(dialog.get_by_role("button", name="Insert change")).to_be_disabled()
    dialog.get_by_label("Duration (s)").fill("60")
    pw.expect(dialog).to_contain_text("09:00")
    click(dialog, "Insert change")
    rows = page.locator("button.studio-row")
    pw.expect(rows).to_have_count(7)
    pw.expect(rows.nth(3)).to_contain_text("CHG")
    pw.expect(rows.nth(4)).to_contain_text("Callout")
    click(page, "Undo")
    pw.expect(rows).to_have_count(6)
    click(page, "Redo")
    pw.expect(rows).to_have_count(7)
    page.locator(".studio-hit").nth(4).click()
    pw.expect(page.locator(".studio-editor")).to_contain_text("Step 05")
    click(page, "Undo")
    page.get_by_label("Draft units").select_option("min")
    page.get_by_label("Altitude rate").select_option("s")
    pw.expect(rows.nth(0)).to_contain_text("1 min")
    pw.expect(rows.nth(1)).to_contain_text("10 ft/s")
    pw.expect(page.locator(".studio-chart")).to_contain_text("08:00")
    click(page, "Compare")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Unverified")
    page.get_by_label("Serial readback").select_option("known")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Equivalent steps")
    page.get_by_label("Example case").select_option("changed")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Different steps · 1")
    page.get_by_label("Example case").select_option("partial")
    pw.expect(page.locator(".studio-comparison")).to_contain_text("Missing steps are unknown")
    click(page, "Worksheet")
    pw.expect(page.locator(".worksheet")).to_contain_text("PROG → 3 → EDIT")
    assert page.pdf(format="A4").startswith(b"%PDF-")
    click(page, "Leave example")
    assert not page.evaluate("Object.keys(localStorage).some(k => k.startsWith('program-'))")

    page.get_by_label("Program name").fill("BENCH")
    page.get_by_label("Local title").fill("Bench revision A")
    page.get_by_label("Program type").select_option("HRT")
    click(page, "Save name")
    page.get_by_label("Instructor cue at start").select_option("task")
    click(page, "Add step")
    click(page, "Save version")
    pw.expect(page.locator(".studio-bar")).to_contain_text("Version 1")
    click(page, "Duplicate")
    pw.expect(rows).to_have_count(2)
    click(page, "Library")
    pw.expect(page.locator(".studio-library article")).to_have_count(2)
    click(page, "Restore copy")
    dialog.get_by_label("Destination slot").select_option("2")
    click(dialog, "Create draft")
    pw.expect(rows).to_have_count(1)
    pw.expect(rows).to_contain_text("Task cue")
    with page.expect_download() as download:
        click(page, "Export draft")
    doc = json.loads(download.value.path().read_text())
    assert doc["schema"] == "robd2.profile/2" and doc["plan"]["slot"] == 2
    assert doc["plan"]["steps"][0]["value"] == 60
    click(page, "Library")
    file = {"name": "profile.json", "mimeType": "application/json"}
    importer = page.locator("input[type=file]")
    importer.set_input_files({**file, "buffer": b"{}"})
    pw.expect(page.get_by_role("alert")).to_contain_text("valid ROBD2 profile")
    importer.set_input_files({**file, "buffer": json.dumps(doc).encode()})
    dialog.get_by_label("Destination slot").select_option("3")
    click(dialog, "Create draft")
    page.reload()
    page.locator(".studio-slot").select_option("3")
    pw.expect(rows).to_have_count(1)
    pw.expect(page.locator(".studio-bar")).to_contain_text("Bench revision A")


def test_studio_rechecks_drafts_before_saving_or_copying(page):
    navigate(page, "Programs")
    page.get_by_label("Program name").fill("EARLY")
    click(page, "Save name")
    click(page, "Add step")
    click(page, "Library")
    click(page, "Duplicate")
    dialog = page.get_by_role("dialog")
    dialog.get_by_label("Destination slot").select_option("2")

    # Reproduce a write from another tab while the dialog is open.
    page.evaluate("""() => {
        const p = JSON.parse(localStorage.getItem('program-1'))
        for (const slot of [1, 2])
          localStorage.setItem('program-' + slot, JSON.stringify({...p, name: 'LATER', slot}))
    }""")
    click(dialog, "Create draft")
    pw.expect(dialog.get_by_role("alert")).to_contain_text("another tab")
    click(dialog, "Cancel")
    click(page, "Design")
    click(page, "Save version")
    pw.expect(page.get_by_role("alert")).to_contain_text("another tab")
    pw.expect(page.get_by_text("Version saved", exact=True)).to_have_count(0)
    assert not page.evaluate("Object.keys(localStorage).some(k => k.startsWith('robd-studio-version-'))")
    assert page.evaluate("[1,2].map(n => JSON.parse(localStorage.getItem('program-' + n)).name)") == ["LATER", "LATER"]


def test_guided_review_private_task_and_history(page):
    import json

    click(page, "Start demo")
    navigate(page, "Programs")
    page.get_by_label("Program name").fill("PRIVATE")
    click(page, "Save name")
    click(page, "Add step")
    click(page, "Save version")
    navigate(page, "Instructor")
    dialog = page.get_by_role("dialog")

    def record(name, pressure):
        click(page, "Start recording")
        dialog.get_by_label("Session name").fill(name)
        dialog.locator("summary").filter(has_text="Study details").click()
        dialog.get_by_label("Subject code").fill("P01")
        dialog.get_by_label("Study", exact=True).fill("TRAIN")
        dialog.locator("summary").filter(has_text="Profile at start").click()
        revisions = dialog.get_by_label("Profile revision")
        # The unchanged draft is the same copy as v1, so offer it once.
        pw.expect(revisions.locator("option")).to_have_count(2)
        revisions.select_option(index=1)
        dialog.locator("summary").filter(has_text="Training conditions").click()
        for field, value in [("protocol", "REV-A"), ("task", "PRIVATE"), ("workload", "A"),
                             ("baseline", "B"), ("station", pressure), ("pressureSource", "Meter"),
                             ("pressureAt", "2020-01-01T11:12"), ("elevation", "10")]:
            dialog.locator(f"input[name={field}]").fill(value)
        click(dialog, "Start recording")
        pw.expect(page.locator(".record-strip")).to_contain_text(name)
        pw.expect(page.locator(".planned-cue")).to_contain_text("PRIVATE v1")

    record("PRIVATE A", "1020")
    for k in "167890":
        page.keyboard.press(k)
    pw.expect(page.get_by_role("log")).to_contain_text("Prompted report")
    pw.expect(page.locator(".record-strip")).to_contain_text("(6)")
    with page.expect_popup() as popup:
        click(page, "Open baseline task")
    trainee = popup.value
    errors = []
    trainee.on("pageerror", lambda e: errors.append(e))
    assert "PRIVATE" not in trainee.locator("body").inner_text()
    click(trainee, "Begin task")
    for n in range(12):
        target = trainee.locator(".task-symbol[data-target]")
        target.wait_for()
        assert not re.search(r"\d|SpO₂|PRIVATE|P01|TRAIN|ft|bpm", trainee.locator("body").inner_text().replace("Left", ""))
        direction = target.get_attribute("data-target")
        if n == 11:
            click(trainee, direction.title())
        else:
            trainee.keyboard.press("Arrow" + direction.title())
            target.wait_for(state="detached")
    pw.expect(page.locator("main")).to_contain_text("12 / 12")
    pw.expect(page.locator("main")).to_contain_text("Mixed input")
    assert not errors and trainee.is_closed()
    with page.expect_popup() as popup:
        click(page, "Open follow-up task")
    click(popup.value, "Begin task")
    click(page, "Cancel task")
    pw.expect(page.get_by_role("alert")).to_contain_text("incomplete run was discarded")
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)
    record("PRIVATE B", "1010")
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)
    navigate(page, "Sessions")
    page.get_by_role("row").filter(has_text="PRIVATE A").get_by_role("button", name="Guided debrief").click()
    pw.expect(dialog).to_contain_text("Recall the sequence")
    pw.expect(page.locator(".replay-chart, .evidence")).to_have_count(0)
    assert "Prompted report" not in dialog.inner_text()
    dialog.get_by_label("What did you notice").fill("PRIVATE recall")
    dialog.get_by_label("Reported symptoms").fill("S1\nS2")
    click(dialog, "Reveal timeline")
    pw.expect(dialog.locator(".evidence")).to_contain_text("Prompted report")
    dialog.get_by_label("Instructor observations").fill("PRIVATE notes")
    dialog.get_by_label("Reviewer code").fill("R2")
    click(dialog, "Save debrief")
    pw.expect(page.locator(".debrief .reflection")).to_contain_text("S1 → S2")
    pw.expect(page.locator(".debrief .snapshot-block")).to_contain_text("PRIVATE v1")
    page.locator("summary").filter(has_text="Event timing").click()
    with page.expect_download() as download:
        click(page, "Export event times")
    with download.value.path().open(newline="") as f:
        rows = list(csv.DictReader(f))
        assert len(rows) == 6 and rows[2]["kind"] == "prompted"
        assert all(r["pressed_utc"] and r["received_utc"] and r["sample_utc"] for r in rows)
    assert page.pdf(format="A4").startswith(b"%PDF-")
    click(page, "Sessions")
    page.get_by_label("Select visible sessions").check()
    page.get_by_role("button", name="Training history").click()
    pw.expect(dialog.locator(".history-detail")).to_contain_text("S1 → S2")
    dialog.locator(".history-table button").nth(1).click()
    pw.expect(dialog.locator(".history-detail")).to_contain_text("Site or pressure changed")
    with page.expect_download() as download:
        click(dialog, "Export summary CSV")
    text = download.value.path().read_text()
    assert "P01" not in text and "PRIVATE" not in text and "1020" in text
    click(dialog, "Close")
    page.get_by_role("button", name="Research export").click()
    with page.expect_download() as download:
        dialog.get_by_role("button", name="Download JSON").click()
    text = download.value.path().read_text()
    assert "PRIVATE" not in text and "S1" not in text
    tasks = json.loads(text)["sessions"][1]["tasks"]
    assert len(tasks) == 1 and tasks[0]["correct"] == 12



def test_instructor_rapid_events_survive_delayed_receipt_and_stop(page):
    click(page, "Connect")
    navigate(page, "Instructor")
    start(page, "Rapid event bench")
    # Delay the first serial-session event while delivering the second.
    page.evaluate("""() => {
        const send = window.fetch;
        let first = true;
        window.fetch = async (...args) => {
            if (first && String(args[0]).endsWith('/markers')) {
                first = false;
                await new Promise(resolve => setTimeout(resolve, 900));
            }
            return send(...args);
        };
    }""")
    page.keyboard.press("5")
    page.keyboard.press("8")
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)
    navigate(page, "Sessions")
    click(page, "Rapid event bench")
    page.locator("summary").filter(has_text="Event timing").click()
    with page.expect_download() as download:
        click(page, "Export event times")
    with download.value.path().open(newline="") as f:
        rows = list(csv.DictReader(f))
        assert [row["kind"] for row in rows] == ["recognition", "action"]
        assert all(row["timing"] == "press" for row in rows)
        assert rows[0]["pressed_utc"] <= rows[1]["pressed_utc"]
        assert rows[0]["received_utc"] > rows[1]["received_utc"]


def test_audio_guide_local_playback_context_and_languages(page, workstation):
    base, _ = workstation
    requests = []
    page.on("request", lambda request: requests.append(request.url))
    page.goto(base + "?guide=launcher")
    panel = page.get_by_role("dialog", name="Audio guide")
    audio = page.locator(".guide-panel audio")
    pw.expect(panel).to_be_visible()
    pw.expect(panel.locator(".guide-lesson h3")).to_have_text("Start and close the recorder")
    pw.expect(audio).to_have_attribute("src", "/guide/en-US/launcher.mp3")
    assert audio.evaluate("a => a.paused && a.currentTime === 0")
    assert "?guide" not in page.url
    click(panel, "Close guide")

    navigate(page, "Programs")
    page.get_by_label("Program name").fill("MY-DRAFT")
    page.keyboard.press("?")
    pw.expect(panel).not_to_be_visible()  # typing in a form must stay in the form
    page.locator("h1").click()
    page.keyboard.press("?")
    pw.expect(panel.locator(".guide-lesson h3")).to_have_text("Create a profile")
    panel.get_by_label("Narration speed").select_option("1.25")
    panel.get_by_label("Narration volume").press("Home")
    click(panel, "Unmute narration")
    click(panel, "Play lesson")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    click(panel, "Pause lesson")
    assert audio.evaluate("a => a.paused && a.playbackRate === 1.25 && a.volume === 0.75")
    click(panel, "Resume lesson")
    click(panel, "Stop lesson")
    assert audio.evaluate("a => a.paused && a.currentTime === 0")
    # Seeking directly into a never-loaded language must start at that step.
    panel.get_by_label("Narration language").select_option("es")
    pw.expect(panel.locator(".guide-lesson h3")).to_have_text("Crear un perfil")
    pw.expect(audio).to_have_attribute("src", "/guide/es-CO/design.mp3")
    assert audio.evaluate("a => a.paused && a.playbackRate === 1.25")
    panel.locator(".guide-steps button").nth(2).click()
    page.wait_for_function("document.querySelector('audio').currentTime > 10")
    pw.expect(panel.locator(".guide-steps [aria-current]")).to_contain_text("tipo de programa")
    click(panel, "Minimize guide")
    dock = page.locator("#guide-dock")
    pw.expect(dock).to_contain_text("Crear un perfil")
    click(dock, "Pause lesson")
    click(dock, "Expand guide")
    pw.expect(panel.get_by_role("button", name="Resume lesson")).to_be_visible()
    click(panel, "Next lesson")
    pw.expect(audio).to_have_attribute("src", "/guide/es-CO/steps.mp3")
    click(panel, "Previous lesson")
    pw.expect(audio).to_have_attribute("src", "/guide/es-CO/design.mp3")
    panel.get_by_label("Search all lessons").fill("ninguntema")
    pw.expect(panel).to_contain_text("No matching lessons")
    panel.get_by_label("Search all lessons").fill("presion estacion")
    panel.locator(".guide-results button").filter(has_text="condiciones del entrenamiento").click()
    pw.expect(panel).to_contain_text("Spanish text with English audio only")
    pw.expect(audio).to_have_attribute("lang", "en-US")
    assert audio.evaluate("a => a.paused")
    click(panel, "Play English audio")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    page.evaluate("window.previousNarration = document.querySelector('audio')")
    click(panel, "On this screen")
    pw.expect(audio).to_have_attribute("lang", "es-CO")
    assert page.evaluate("previousNarration.paused")
    page.keyboard.press("Escape")
    pw.expect(page.get_by_label("Program name")).to_have_value("MY-DRAFT?")
    assert page.evaluate("document.documentElement.lang") == "en"
    assert any(url.endswith("/guide/es-CO/design.mp3") for url in requests)
    assert all(url.startswith(base) and "MY-DRAFT" not in url for url in requests)

    navigate(page, "Sessions")
    click(page, "Explore replay")
    click(page, "Compare runs")
    click(page, "Audio guide")
    pw.expect(audio).to_have_attribute("src", "/guide/en-US/compare-runs.mp3")
    click(panel, "Close guide")
    click(page, "Close comparison")
    click(page, "Sync sources")
    click(page, "Audio guide")
    pw.expect(audio).to_have_attribute("src", "/guide/en-US/sync.mp3")
    click(panel, "Close guide")


def test_audio_guide_nested_form_advisory_and_acquisition(page, workstation):
    _, device = workstation
    click(page, "Connect")
    click(page, "Start recording")
    form = page.get_by_role("dialog", name="Start recording")
    form.get_by_label("Session name").fill("BENCH-1")
    form.get_by_text("Training conditions", exact=False).click()
    click(form, "Audio guide")
    guide = page.locator(".guide-panel")
    pw.expect(guide.locator("audio")).to_have_attribute("src", "/guide/en-US/conditions.mp3")
    click(guide, "Play lesson")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    page.keyboard.press("Escape")
    pw.expect(form.get_by_label("Session name")).to_have_value("BENCH-1")
    pw.expect(form.get_by_role("button", name="Audio guide")).to_be_focused()
    click(form, "Start recording")
    pw.expect(page.locator(".record-strip")).to_contain_text("BENCH-1")
    navigate(page, "Instructor")
    click(page, "Audio guide")
    click(guide, "Play lesson")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    page.evaluate("window.previousNarration = document.querySelector('audio')")
    page.keyboard.press("1")
    # A newly displayed alert must take priority over the guide.
    device.response = device.response.replace(b"99.2", b"82.0")
    pw.expect(page.get_by_role("alert")).to_contain_text("Low SpO₂")
    pw.expect(guide).to_have_count(0)
    assert page.evaluate("previousNarration.paused")
    pw.expect(page.locator(".record-strip")).to_contain_text("Add marker (0)")
    assert int(page.locator(".record-strip .row span").last.inner_text().split()[0]) > 1
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)


def test_audio_guide_mobile_search_and_unavailable_media(page):
    page.set_viewport_size({"width": 320, "height": 640})
    page.get_by_label("Language", exact=True).select_option("es")
    page.route("**/guide/es-CO/connect.mp3", lambda route: route.abort())
    click(page, "Guía de audio")
    guide = page.locator(".guide-panel")
    pw.expect(guide.locator(".guide-lesson h3")).to_have_text("Conectar el equipo")
    click(guide, "Reproducir lección")
    pw.expect(guide.get_by_role("status")).to_contain_text("Audio no disponible")
    pw.expect(guide.locator(".guide-steps button")).to_have_count(3)
    assert guide.evaluate("el => el.scrollWidth <= el.clientWidth")
    click(guide, "Ver lecciones")
    guide.get_by_label("Buscar en todas las lecciones").fill("oxigeno")
    guide.locator(".guide-results button").first.click()
    pw.expect(guide.locator(".guide-lesson")).to_be_visible()
    pw.expect(guide.locator(".notice")).to_have_count(0)
    click(guide, "Cerrar guía")
    page.unroute("**/guide/es-CO/connect.mp3")
    click(page, "Guía de audio")
    pw.expect(guide.locator("audio")).to_have_attribute("lang", "es-CO")
    click(guide, "Reproducir lección")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    click(guide, "Ver lecciones")
    assert guide.locator("audio").evaluate("a => a.paused")
    click(guide, "Volver a la lección")
    click(guide, "Continuar lección")
    page.wait_for_function("!document.querySelector('audio').paused")
    page.evaluate("window.previousNarration = document.querySelector('audio')")
    page.evaluate("location.hash = 'sessions'")
    pw.expect(guide).to_have_count(0)
    assert page.evaluate("previousNarration.paused")


def test_audio_guide_active_tool_and_compact_player(page):
    navigate(page, "Gas calculators")
    click(page, "Cylinder capacity")
    page.keyboard.press("?")
    guide = page.locator(".guide-panel")
    audio = guide.locator("audio")
    pw.expect(audio).to_have_attribute("src", "/guide/en-US/capacity.mp3")
    pw.expect(guide.get_by_role("button", name="Play lesson")).to_be_focused()
    page.keyboard.press("Space")
    click(guide, "Mute narration")
    page.wait_for_function("document.querySelector('audio').currentTime > 0.1")
    audio.evaluate("a => { a.currentTime = a.duration - 0.2 }")
    click(guide, "Replay lesson")
    page.wait_for_function("document.querySelector('audio').currentTime < 2")
    assert audio.evaluate("a => !a.paused && a.muted")
    click(guide, "Minimize guide")
    page.get_by_label("Language", exact=True).select_option("es")
    pw.expect(guide).to_be_hidden()
    pw.expect(audio).to_have_attribute("src", "/guide/es-CO/capacity.mp3")
    assert audio.evaluate("a => a.paused && a.muted")
    click(page.locator("#guide-dock"), "Ampliar guía")
    click(guide, "Activar sonido")
    assert not audio.evaluate("a => a.muted")
    search = guide.get_by_label("Buscar en todas las lecciones")
    search.fill("LSL")
    search.press("ArrowDown")
    items = guide.locator(".guide-results button")
    pw.expect(items.first).to_be_focused()
    page.keyboard.press("ArrowDown")
    pw.expect(items.nth(1)).to_be_focused()
    page.keyboard.press("Home")
    pw.expect(items.first).to_be_focused()
    page.keyboard.press("ArrowUp")
    pw.expect(search).to_be_focused()
    search.press("Enter")
    pw.expect(guide.get_by_role("button", name="Reproducir lección")).to_be_focused()
    pw.expect(audio).to_have_attribute("src", "/guide/es-CO/streams.mp3")
    assert audio.evaluate("a => a.paused")
    click(guide, "Cerrar guía")


def test_audio_guide_media_decodes_from_the_local_server(page):
    # Check the actual production files and HTTP responses, including every
    # language variant. No sound is played or sent to an audio output.
    source = DIST.parent / "public" / "guide"
    paths = sorted("/guide/" + f.relative_to(source).as_posix() for f in source.rglob("*.mp3"))
    assert paths
    failed = page.evaluate("""async paths => {
        const context = new OfflineAudioContext(1, 1, 32000)
        const failed = []
        for (const path of paths) {
            try {
                const response = await fetch(path)
                if (!response.ok) throw new Error(response.statusText)
                const data = await context.decodeAudioData(await response.arrayBuffer())
                if (data.duration < 1 || data.numberOfChannels !== 1) failed.push(path)
            } catch (error) { failed.push([path, String(error)]) }
        }
        return failed
    }""", paths)
    assert not failed


def test_unavailable_audio_guide_keeps_the_recording_and_form_intact(page):
    click(page, "Connect")
    start(page, "BENCH-2")
    click(page, "Add marker (0)")
    dialog = page.get_by_role("dialog", name="Add marker")
    dialog.get_by_label("Marker label").fill("CHECK")
    page.route("**/assets/GuidePanel-*.js", lambda route: route.abort())
    click(dialog, "Audio guide")
    pw.expect(dialog.get_by_role("alert")).to_contain_text("You can keep working")
    click(dialog, "Dismiss")
    pw.expect(dialog.get_by_label("Marker label")).to_have_value("CHECK")
    click(dialog, "Add marker")
    pw.expect(page.locator(".record-strip")).to_contain_text("Add marker (1)")
    click(page, "Stop & save")
    pw.expect(page.locator(".record-strip")).to_have_count(0)
