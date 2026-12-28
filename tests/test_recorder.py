import os
import threading
import time

import pytest
from fastapi.testclient import TestClient

from robd2_web import protocol, recorder
from robd2_web.app import create_app

FRAME = "12-31-05 17:56:05,1,975,5000,20.98,3.09,9,51,99.2,67"


def test_manual_example_and_missing_channels():
    assert protocol.parse_run(FRAME) == {
        "deviceTime": "12-31-05 17:56:05", "program": 1, "altitude": 975,
        "target": 5000, "o2": 20.98, "pressure": 3.09, "elapsed": 9,
        "remaining": 51, "spo2": 99.2, "pulse": 67, "raw": FRAME,
    }
    offline = protocol.parse_run("01-01-26 23-43-21,0,,,20.9,-0.24,,,0,---")
    assert offline["altitude"] is offline["remaining"] is offline["spo2"] is offline["pulse"] is None
    assert offline["pressure"] == -0.24
    sim = protocol.parse_run("01-01-26 23-43-21,99,20,0,21,0,0,1,49,245")
    assert sim["spo2"] == 49 and sim["pulse"] == 245


@pytest.mark.parametrize("text", [
    FRAME + ",extra", "ERR12", FRAME[:-4], FRAME.replace("20.98", "NaN"),
    FRAME.replace("3.09", "inf"), FRAME.replace("975", "36000"),
    FRAME.replace("20.98", "-1"), FRAME.replace("17:56", "30:61"),
    FRAME.replace("51,", "-1,"), FRAME.replace(",1,", ",22,"),
])
def test_reject_invalid_frames(text):
    with pytest.raises(protocol.InvalidReply):
        protocol.parse_run(text)


class Port:
    port = "COM7"
    closed = False
    response = FRAME.encode() + b"\r\n"

    def __init__(self):
        self.commands = []

    def reset_input_buffer(self):
        pass

    def close(self):
        self.closed = True

    def write(self, request):
        assert not self.closed
        self.commands.append(request)
        return len(request)

    def read_until(self, delimiter, size):
        assert delimiter == b"\n" and size <= 256
        if self.commands[-1] == b"GET ADC 12\r\n":
            return b"0.735\r\n"
        return self.response


@pytest.fixture
def port(monkeypatch):
    device = Port()
    monkeypatch.setattr(protocol, "open_port", lambda _: device)
    monkeypatch.setattr(protocol, "ports", lambda: [device.port])
    monkeypatch.setattr(recorder, "INTERVAL", 0.04)
    return device


def client(path):
    return TestClient(create_app(path), base_url="http://127.0.0.1:8765", headers={"X-ROBD2": "1"})


def wait_for(test):
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        if test():
            return
        time.sleep(0.01)
    pytest.fail("Condition did not become true")


def test_api_guards(port, tmp_path):
    with client(tmp_path / "db") as api:
        assert api.get("/api/ports", headers={"sec-fetch-site": "cross-site"}).status_code == 403
        assert api.get("/api/state", headers={"host": "example.com"}).status_code == 400
        assert api.post("/api/connect", json={"port": "/etc/passwd"}).status_code == 409
        assert api.post("/api/connect", json={"port": port.port}).is_success
        link = api.get("/api/state").json()["link"]
        assert api.post("/api/connect", json={"port": port.port}).status_code == 409
        for command in ("RUN NEXT", "GET INFO\r\nRUN NEXT", "GET ADC 100", "SET O2DUMP 1"):
            assert api.post("/api/query", json={"link": link, "command": command}).status_code == 409
        assert set(port.commands) == {b"GET RUN ALL\r\n"}
        assert api.post("/api/query", json={"link": link, "command": "GET ADC 12"}).json() == "0.735"
        assert api.post("/api/reference", json={"link": link}).json()["voltage"] == 0.735
        assert api.post("/api/disconnect", json={"link": "old"}).status_code == 409
        assert api.post("/api/disconnect", json={"link": link}).is_success
        assert port.closed
        assert api.get("/api/sessions/invalid").status_code == 404
        del api.headers["x-robd2"]
        assert api.get("/api/sessions").status_code == 403


def test_capture_cursor_and_recovery(port, tmp_path):
    path = tmp_path / "db"
    with client(path) as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        data = {"link": link, "name": " Bench 1 "}
        assert api.post("/api/sessions", json={**data, "name": "  "}).status_code == 422
        api.post("/api/sessions", json=data).raise_for_status()
        assert api.post("/api/sessions", json=data).status_code == 409
        key = api.get("/api/state").json()["recording"]["id"]
        assert api.post("/api/disconnect", json={"link": link}).status_code == 409
        assert api.delete(f"/api/sessions/{key}").status_code == 409
        assert api.post(f"/api/sessions/{key}/markers", json={"label": "event, 1"}).is_success
        wait_for(lambda: api.get("/api/state").json()["recording"]["count"] >= 3)
        delta = api.get("/api/state", params={"link": link, "after": 1}).json()
        assert delta["samples"][0]["seq"] == 2
        api.post(f"/api/sessions/{key}/stop").raise_for_status()
        assert api.post(f"/api/sessions/{key}/stop").status_code == 409
        api.post("/api/sessions", json=data).raise_for_status()
        port.response = b"truncated"
        wait_for(lambda: port.closed)
        state = api.get("/api/state").json()
        assert not state["port"] and state["error"] == "link_lost" and not state["recording"]
    with client(path) as api:
        sessions = api.get("/api/sessions").json()
        assert [s["status"] for s in sessions] == ["interrupted", "complete"]
        saved = api.get(f"/api/sessions/{key}").json()
        assert saved["name"] == "Bench 1" and len(saved["samples"]) == saved["count"]
        assert saved["markers"][0]["label"] == "event, 1"
        # Sequences belong to the connection. The poller may acquire several
        # readings before the user starts recording.
        first_seq = saved["samples"][0]["seq"]
        page = api.get(f"/api/sessions/{key}", params={"after": first_seq}).json()
        assert page["samples"] == saved["samples"][1:]
        assert api.delete(f"/api/sessions/{key}").is_success
        assert api.get(f"/api/sessions/{key}").status_code == 404
        assert len(api.get("/api/sessions").json()) == 1


def test_live_window_is_bounded_but_recording_is_not(port, tmp_path):
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        instance = api.app.state.recorder
        # Exercise the same acquisition and persistence path without waiting
        # for half an hour of wall time. Stop the timer competing for the lock.
        with instance.lock:
            instance.start(instance.link, "long")
            key = instance.recording
            for _ in range(1002):
                instance._poll()
            instance.stop(key)
            assert len(instance.snapshot(None, 0)["samples"]) == 901
        first = api.get(f"/api/sessions/{key}").json()
        second = api.get(f"/api/sessions/{key}?after={first['samples'][-1]['seq']}").json()
        assert first["count"] == 1003
        assert len(first["samples"]) == 1000 and len(second["samples"]) == 3
        assert first["samples"][-1]["seq"] + 1 == second["samples"][0]["seq"]


def test_corrupt_replies_are_rejected_and_stop_acquisition(port, tmp_path):
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        api.post("/api/sessions", json={"link": link, "name": "fault"}).raise_for_status()
        port.response = b"ERR98\r\n"
        wait_for(lambda: port.closed)
        state = api.get("/api/state").json()
        assert state["error"] == "ERR98" and state["errors"] == 3
        assert all(sample["raw"] == FRAME for sample in state["samples"])
        assert api.get("/api/sessions").json()[0]["status"] == "interrupted"


def test_recover_unfinished_on_reopen(tmp_path):
    db = recorder.Store(tmp_path / "db")
    sample = {"ts": 123, "seq": 10, **protocol.parse_run(FRAME)}
    key = db.start("unsaved", "COM4", sample)
    db.close()
    db = recorder.Store(tmp_path / "db")
    assert db.sessions(key)[0]["status"] == "interrupted"
    assert db.sessions(key)[0]["ended"] == 123
    assert db.samples(key, 0) == [sample]
    db.close()


@pytest.mark.parametrize("reply", [b"ERR98\r\n", b"BAD\r\n", b"\xff\r\n", b""])
def test_no_synthetic_data_on_failure(reply, port, tmp_path):
    port.response = reply
    with client(tmp_path / "db") as api:
        assert api.post("/api/connect", json={"port": port.port}).status_code == 409
        state = api.get("/api/state").json()
        assert port.closed and not state["samples"] and state["error"]


@pytest.mark.skipif(os.name != "posix", reason="POSIX virtual serial port")
def test_real_pyserial_fragmented_response(monkeypatch, tmp_path):
    import pty

    master, slave = pty.openpty()
    name = os.ttyname(slave)
    monkeypatch.setattr(protocol, "ports", lambda: [name])
    received = []

    def emulate():
        received.append(os.read(master, 64))
        os.write(master, FRAME[:10].encode())
        time.sleep(0.025)
        os.write(master, FRAME[10:].encode() + b"\r\n")

    thread = threading.Thread(target=emulate, daemon=True)
    thread.start()
    try:
        with client(tmp_path / "db") as api:
            api.post("/api/connect", json={"port": name}).raise_for_status()
            state = api.get("/api/state").json()
            assert state["samples"][0]["raw"] == FRAME
            assert received == [b"GET RUN ALL\r\n"]
    finally:
        os.close(slave)
        os.close(master)
        thread.join(timeout=1)


def test_port_descriptions_are_optional_and_do_not_probe_devices(monkeypatch, tmp_path):
    from serial.tools.list_ports_common import ListPortInfo

    adapter = ListPortInfo("COM10")
    adapter.vid, adapter.pid = 0x0403, 0x6001
    adapter.serial_number = "PRIVATE"
    adapter.description = "USB Serial (COM10)"
    monkeypatch.setattr(protocol, "comports", lambda: [adapter, ListPortInfo("COM2")])
    monkeypatch.setattr(protocol, "open_port", lambda _: pytest.fail("Unexpected serial write"))
    with client(tmp_path / "db") as api:
        assert api.get("/api/ports").json() == ["COM2", "COM10"]
        assert api.get("/api/ports?details=true").json() == [
            {"name": "COM2", "description": None, "usb": None},
            {"name": "COM10", "description": "USB Serial (COM10)", "usb": "0403:6001"},
        ]


def test_check_is_explicit_serialized_and_disabled_during_capture(port, tmp_path, monkeypatch):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        assert api.post("/api/bench-check", json={"link": "stale"}).status_code == 409
        assert api.post("/api/bench-check", json={"link": link, "command": "RUN EXIT"}).status_code == 422
        replies = iter([b"6202-1,Rev,BENCH\r\n", b"ERR12\r\n", b"1\r\n"])
        port.read_until = lambda *_: next(replies)
        data = api.post("/api/bench-check", json={"link": link}).json()
        assert data["port"] == port.port and data["ts"] > 0
        assert [r["reply"] for r in data["readings"]] == ["6202-1,Rev,BENCH", None, "1"]
        assert [r["error"] for r in data["readings"]] == [None, "ERR12", None]
        assert all(r["elapsedMs"] >= 0 for r in data["readings"])
        api.post("/api/sessions", json={"link": link, "name": "bench"}).raise_for_status()
        assert api.post("/api/bench-check", json={"link": link}).json() == {"detail": "already_recording"}
        assert port.commands == [b"GET RUN ALL\r\n", b"GET INFO\r\n", b"GET STATUS\r\n", b"GET O2 STATUS\r\n"]
        assert len(api.get("/api/state").json()["samples"]) == 1


def test_check_stops_after_partial_frame(port, tmp_path, monkeypatch):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        port.response = b"incomplete"
        assert api.post("/api/bench-check", json={"link": link}).json() == {"detail": "link_lost"}
        assert port.commands == [b"GET RUN ALL\r\n", b"GET INFO\r\n"]
        assert port.closed and api.get("/api/state").json()["port"] is None


@pytest.mark.parametrize("program", [0, 1, 99])
def test_configuration_reads_require_fresh_idle_sample(port, tmp_path, monkeypatch, program):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    port.response = FRAME.replace(",1,", f",{program},").encode() + b"\r\n"
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        instance = api.app.state.recorder
        port.response = b"40000\r\n"
        for command in protocol.IDLE_QUERIES:
            body = {"link": instance.link, "command": command}
            response = api.post("/api/query", json=body)
            if program == 0:
                assert response.json() == "40000"
            else:
                assert response.json() == {"detail": "requires_idle"}
                assert port.commands == [b"GET RUN ALL\r\n"]
        instance.last_sample = time.monotonic() - 10
        before = list(port.commands)
        assert api.post("/api/query", json=body).json() == {"detail": "requires_idle"}
        assert port.commands == before


def test_port_access_failure_is_distinct_from_failed_handshake(port, tmp_path, monkeypatch):
    def denied(_):
        raise PermissionError("busy")

    monkeypatch.setattr(protocol, "open_port", denied)
    with client(tmp_path / "db") as api:
        response = api.post("/api/connect", json={"port": port.port})
        assert response.json() == {"detail": "port_open_failed"}
        assert api.get("/api/state").json()["samples"] == []
        assert not port.commands


def test_program_readback_is_scoped_and_never_writes(port, tmp_path, monkeypatch):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    port.response = FRAME.replace(",1,", ",0,").encode() + b"\r\n"
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        instance = api.app.state.recorder
        body = {"link": instance.link, "slot": 20, "step": 0}
        for bad in [{"slot": 21}, {"step": 99}, {"step": -1}, {"step": True},
                    {"step": "1\r\nRUN NEXT"}, {"command": "PROG 2 1 END"}]:
            assert api.post("/api/program", json={**body, **bad}).status_code == 422
        assert api.post("/api/query", json={"link": instance.link, "command": "PROG 1 1 ?"}).status_code == 409
        assert port.commands == [b"GET RUN ALL\r\n"]
        port.response = b"CHECK01\r\n"
        assert api.post("/api/program", json=body).json() == {"name": "CHECK01"}
        port.response = b"HLD 1200.0 2\r\n"
        assert api.post("/api/program", json={**body, "step": 1}).json() == {
            "mode": "HLD", "altitude": 1200, "value": 2}
        port.response = b"END 0 0\r\n"
        assert api.post("/api/program", json={**body, "step": 2}).json() == {"mode": "END"}
        assert port.commands[-3:] == [b"PROG 20 NAME ?\r\n", b"PROG 20 1 ?\r\n", b"PROG 20 2 ?\r\n"]
        port.response = b"CHG 123 invalid\r\n"
        assert api.post("/api/program", json={**body, "step": 3}).status_code == 409
        instance.start(instance.link, "bench")
        assert api.post("/api/program", json=body).json()["detail"] == "already_recording"
        instance.stop(instance.recording)
        instance.samples[-1]["program"] = 99
        assert api.post("/api/program", json=body).json()["detail"] == "requires_idle"
        assert port.commands[-1] == b"PROG 20 3 ?\r\n"


def test_frame_journal_and_offline_parser(tmp_path, port, monkeypatch):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        instance = api.app.state.recorder
        instance.start(instance.link, "test")
        key = instance.recording
        port.response = b"ERR12\r\n"
        with pytest.raises(recorder.Conflict):
            instance.read(instance.link, "GET STATUS")
        port.response = b"incomplete"
        with pytest.raises(recorder.Conflict):
            instance.read(instance.link, "GET INFO")
        data = api.get(f"/api/sessions/{key}/trace").json()
        assert [f.get("error") for f in data] == [None, "ERR12", "link_lost"]
        assert api.get("/api/trace", params={"link": instance.link}).json() == data
        assert api.get(f"/api/sessions/{key}/trace?after=2").json() == data[-1:]
        assert bytes.fromhex(data[0]["responseHex"]) == FRAME.encode() + b"\r\n"
        assert bytes.fromhex(data[-1]["responseHex"]) == b"incomplete"
        before = list(port.commands)
        frames = [{k: r[k] for k in ["responseHex", "command", "ts"]} for r in data]
        results = api.post("/api/emulate", json={"frames": frames}).json()
        assert results[0]["sample"]["raw"] == FRAME
        assert results[1]["error"] == "ERR12" and results[2]["error"] == "link_lost"
        frames[0]["command"] = "RUN NEXT"
        assert api.post("/api/emulate", json={"frames": frames}).status_code == 422
        assert port.commands == before


def test_research_review_and_maintenance_persistence(tmp_path, port, monkeypatch):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    path = tmp_path / "db"
    with client(path) as api:
        assert api.post("/api/preferences", json={"language": "es"}).is_success
        assert api.post("/api/preferences", json={"language": "other"}).status_code == 422
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        body = {"link": link, "name": "capture", "metadata": {"study": "A", "subject": "P007"}}
        api.post("/api/sessions", json=body).raise_for_status()
        key = api.get("/api/state").json()["recording"]["id"]
        assert api.post("/api/storage/check").status_code == 409
        assert api.post("/api/storage/restore", json={"id": "1"*19}).status_code == 409
        root = "/api/sessions/" + key
        api.post(root + "/markers", json={"kind": "cue", "label": "Cue"}).raise_for_status()
        note = {"seq": 1, "label": "review note"}
        assert not api.post(root + "/annotations", json=note).is_success
        api.post(root + "/stop").raise_for_status()
        assert api.post("/api/storage/check").json()["count"] == 1
        assert api.post(root + "/annotations", json=note).json()["kind"] == "review"
        assert not api.post(root + "/annotations", json={**note, "seq": 9999}).is_success
        fields = {"revision": 0, "notes": "Informe ágil", "study": "B"}
        assert api.put(root + "/review", json=fields).json()["revision"] == 1
        assert api.put(root + "/review", json=fields).status_code == 409
        service = {"date": "2026-05-20", "equipment": "A", "action": "sensor", "note": "review"}
        assert api.post("/api/maintenance", json={**service, "due": "2026-01-01"}).status_code == 422
        item = api.post("/api/maintenance", json=service).json()
    with client(path) as api:
        assert api.get("/api/preferences").json()["language"] == "es"
        session = api.get(root).json()
        assert session["details"]["notes"] == fields["notes"]
        assert session["details"]["study"] == "B"
        assert set(m["kind"] for m in session["markers"]) == {"cue", "review"}
        assert api.get("/api/maintenance").json() == [item]
        assert api.delete("/api/maintenance/" + item["id"]).is_success
        assert api.get("/api/maintenance").json() == []
        assert api.get("/api/storage").json()["backups"]


def test_lab_and_xdf_roundtrip(tmp_path, port, monkeypatch):
    import pylsl
    import pyxdf

    monkeypatch.setattr(recorder, "INTERVAL", 30)
    label = "Test & channel"
    info = pylsl.StreamInfo("Test", "EEG", 2, 200, pylsl.cf_float32, "ROBD2-TEST-ONLY")
    info.desc().append_child("channels").append_child("channel").append_child_value("label", label)

    class Inlet:
        done = False

        def __init__(self, source, **_):
            assert source is info

        def open_stream(self, timeout):
            pass

        def info(self, timeout):
            return info

        def time_correction(self, timeout):
            return 0.012

        def pull_chunk(self, **_):
            if self.done:
                time.sleep(0.005)
                return [], []
            self.done = True
            stamp = pylsl.local_clock() - 0.012
            return [[1.5, 2.25], [1.0, float("nan")]], [stamp, stamp + 0.005]

        def close_stream(self):
            pass

    monkeypatch.setattr(pylsl, "StreamInlet", Inlet)
    monkeypatch.setattr(pylsl, "resolve_streams", lambda **_: [info])
    with client(tmp_path / "db") as api:
        api.post("/api/connect", json={"port": port.port}).raise_for_status()
        link = api.get("/api/state").json()["link"]
        assert api.post("/api/lab/scan", json={"consent": False}).status_code == 422
        meta = api.post("/api/lab/scan", json={"consent": True}).json()[0]
        body = {"name": "test", "link": link, "streams": [meta["id"]]}
        assert api.post("/api/sessions", json=body).status_code == 422
        api.post("/api/sessions", json={**body, "consent": True}).raise_for_status()
        def status():
            return api.get("/api/state").json()["recording"]
        wait_for(lambda: status()["details"]["streamStats"][0]["count"] == 2)
        root = "/api/sessions/" + status()["id"]
        api.post(root + "/markers", json={"label": "Acento áé"}).raise_for_status()
        api.post(root + "/stop").raise_for_status()
        rows = api.get(root + "/streams/0").json()[0]["points"]
        assert rows[1][1] == [1, None]
        assert rows[0][3] == 0.012
        xdf = api.post(root + "/xdf", json={"consent": True})
        file = tmp_path / "test.xdf"
        file.write_bytes(xdf.content)
        streams, _ = pyxdf.load_xdf(file)
        by_name = {s["info"]["name"][0]: s for s in streams}
        assert by_name["ROBD2"]["time_series"][0, -1] == 67
        assert by_name["ROBD2 Events"]["time_series"] == [["Acento áé", "live"]]
        assert by_name["Test"]["info"]["desc"][0]["channels"][0]["channel"][0]["label"][0] == label
        assert by_name["Test"]["time_series"][0].tolist() == [1.5, 2.25]
        assert abs(by_name["Test"]["time_stamps"][0] * 1000 - rows[0][0]) < .01
        assert by_name["Test timing"]["time_series"][0][1] == .012


def test_hold_session_during_xdf_download_then_release(port, tmp_path, monkeypatch):
    from robd2_web import xdf
    blocked = threading.Event()
    release = threading.Event()
    original = xdf.export

    def slow(*args):
        blocked.set()
        if not release.wait(5):
            raise RuntimeError("test release missing")
        yield from original(*args)

    monkeypatch.setattr(xdf, "export", slow)
    with client(tmp_path / "db") as api:
        station = api.app.state.recorder
        station.connect(port.port)
        station.start(station.link, "export")
        root = "/api/sessions/" + station.recording
        station.stop(station.recording)
        downloads = []
        thread = threading.Thread(target=lambda: downloads.append(api.post(root + "/xdf", json={"consent": True})))
        thread.start()
        try:
            assert blocked.wait(3)
            assert api.delete(root).json() == {"detail": "busy"}
            assert api.get("/api/state").status_code == 200
        finally:
            release.set()
            thread.join(timeout=5)
        assert downloads[0].content.startswith(b"XDF:")
        assert api.delete(root).is_success


def test_manual_query_journal_failure_interrupts_recording(tmp_path, port, monkeypatch):
    import sqlcipher3
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    with client(tmp_path / "db") as api:
        station = api.app.state.recorder
        station.connect(port.port)
        station.start(station.link, "fault")
        key = station.recording

        def fail(*_):
            raise sqlcipher3.OperationalError("full")

        monkeypatch.setattr(station.store, "append", fail)
        result = api.post("/api/query", json={"link": station.link, "command": "GET INFO"})
        assert result.json() == {"detail": "storage_error"}
        assert station.recording is station.port is None
        session = api.get("/api/sessions/" + key).json()
        assert session["status"] == "interrupted"
        assert len(session["samples"]) == 1


def test_lsl_in_flight_chunk_keeps_only_points_through_stop(monkeypatch):
    import pylsl
    from robd2_web.lab import Capture

    ready = threading.Event()
    info = pylsl.StreamInfo("Bench", "Marker", 1, 0, pylsl.cf_string, "lab-stop-test")
    capture = Capture([(info, {"text": True})])

    class Inlet:
        def __init__(self, *args, **kwargs):
            pass

        def open_stream(self, **kwargs):
            pass

        def info(self, **kwargs):
            return info

        def time_correction(self, timeout):
            return 0

        def pull_chunk(self, **kwargs):
            ready.set()
            assert capture.done.wait(2)
            now = pylsl.local_clock()
            return [["before"], ["after"]], [now - 1, now + 1]

        def close_stream(self):
            pass

    monkeypatch.setattr(pylsl, "StreamInlet", Inlet)
    capture.start()
    assert ready.wait(2)
    status = capture.stop()[0]
    chunks = capture.drain()
    assert status["count"] == 1
    assert [point[1] for point in chunks[0][1]] == [["before"]]
    capture.discard(chunks)
    assert capture.stats[0]["count"] == 0
    assert capture.stats[0]["dropped"] == 1
