"""Profile Studio, evidence integrity and instructor workflow tests. No real serial access."""

from contextlib import closing
from copy import deepcopy

import pytest
from pydantic import ValidationError

from robd2_web import lab, models, protocol, recorder, studio
from robd2_web.storage import Store
from test_recorder import FRAME, client, port  # noqa: F401 - shared isolated serial fixture


def connect(api, port, monkeypatch, identity=b"6202-1,2.00-TEST,BENCH"):
    monkeypatch.setattr(recorder, "INTERVAL", 30)
    port.response = FRAME.replace(",1,", ",0,").encode() + b"\r\n"
    api.post("/api/connect", json={"port": port.port}).raise_for_status()
    link = api.app.state.recorder.link
    replies = iter([identity + b"\r\n", b"0\r\n", b"1\r\n"])
    with monkeypatch.context() as m:
        m.setattr(port, "read_until", lambda *_: next(replies))
        api.post("/api/bench-check", json={"link": link}).raise_for_status()
    return {"link": link, "slot": 1}


def read(api, port, base, reply, step=0, scan=None):
    port.response = reply + b"\r\n"
    data = {**base, "step": step}
    if scan:
        data["id"] = scan["id"]
    return api.post("/api/studio/read", json=data)


def evidence(base, scan, mode="HRT"):
    return {"link": base["link"], "id": scan["id"], "panel": {"hold": "s", "rate": "min"},
            "wire": {"hold": "min", "rate": "s"}, "reference": "B-02", "confirmed": True, "mode": mode}


def sample_plan():
    return {"slot": 1, "name": "DEMO", "title": "Bench copy", "units": "s", "rateUnits": "min",
            "display": {"hold": "s", "rate": "min"}, "mode": "HRT", "revisionNo": 2,
            "steps": [{"mode": "HLD", "value": 60, "altitude": 0, "cue": "task"},
                      {"mode": "CHG", "value": 600, "altitude": 600}]}


def conditions():
    return {"protocol": "SOP-A", "task": "Test", "workload": "A", "baseline": "B", "observer": "V",
            "prerequisites": True, "pilotTest": True, "elevation": 0, "pressure": 999.8,
            "pressureSource": "BENCH", "pressureAt": 1000}


def test_ordered_read_is_scoped_and_read_only(tmp_path, port, monkeypatch):
    with client(tmp_path / "db") as api:
        base = connect(api, port, monkeypatch)
        scan = read(api, port, base, b"EXACTNAME11").json()
        assert scan["name"] == "EXACTNAME11" and scan["identity"] == "6202-1,2.00-TEST,BENCH"
        assert read(api, port, base, b"END", 2, scan).json()["detail"] == "read_changed"
        assert read(api, port, {**base, "slot": 2}, b"END", 1, scan).status_code == 409
        assert read(api, port, base, b"END", 1, {"id": "0"*32}).status_code == 409
        assert api.post("/api/studio/units", json=evidence(base, scan)).status_code == 409
        scan = read(api, port, base, b"HLD 0 1", 1, scan).json()
        assert scan["steps"][0] == {"mode": "HLD", "altitude": 0, "value": 1}
        assert read(api, port, base, b"END", 1, scan).status_code == 409
        scan = read(api, port, base, b"END", 2, scan).json()
        assert scan["complete"] and len(scan["frames"]) == 3
        assert read(api, port, base, b"END", 3, scan).status_code == 409
        assert read(api, port, base, b"END", 99, scan).status_code == 422
        assert port.commands[4:] == [b"PROG 1 NAME ?\r\n", b"PROG 1 1 ?\r\n", b"PROG 1 2 ?\r\n"]
        assert bytes.fromhex(scan["frames"][0]["responseHex"]) == b"EXACTNAME11\r\n"
        assert api.post("/api/studio/units", json=evidence(base, scan, "OSFT")).json()["detail"] == "unsupported_mode"
        data = evidence(base, scan)
        assert api.post("/api/studio/units", json={**data, "confirmed": False}).status_code == 422
        assert api.post("/api/studio/units", json={**data, "reference": " "}).status_code == 422
        new = api.post("/api/studio/units", json=data).json()
        assert new["evidence"]["wire"]["rate"] == "s" and new["id"] != data["id"]
        assert api.post("/api/studio/units", json=data).status_code == 409
        assert new["frames"] == scan["frames"]
        assert api.get("/api/state").json()["readback"] == new
        assert not any(b"SET " in command or b"RUN NEXT" in command for command in port.commands)


def test_read_interrupts_on_activity_or_invalid_reply(tmp_path, port, monkeypatch):
    with client(tmp_path / "db") as api:
        base = connect(api, port, monkeypatch)
        device = api.app.state.recorder
        initial = read(api, port, base, b"ORIGINAL").json()
        device.samples[-1]["program"] = 99
        assert read(api, port, base, b"HLD 0 1", 1, initial).json()["detail"] == "requires_idle"
        assert port.commands[-1] == b"PROG 1 NAME ?\r\n"
        assert not device.readback["complete"] and device.readback["error"] == "requires_idle"
        device.samples[-1]["program"] = 0
        assert read(api, port, base, b"END", 1, initial).status_code == 409
        scan = read(api, port, base, b"NEW").json()
        assert read(api, port, base, b"CHG 34001 5", 1, scan).json()["detail"] == "invalid_program"
        saved = api.get("/api/state").json()["readback"]
        assert not saved["complete"] and saved["steps"] == []
        assert bytes.fromhex(saved["frames"][-1]["responseHex"]) == b"CHG 34001 5\r\n"
        assert saved["frames"][-1]["error"] == "invalid_program"
        device.last_sample -= 6
        assert read(api, port, base, b"NAME").status_code == 409
        assert device.readback == saved


def test_step_98_ends_without_querying_99(tmp_path, port, monkeypatch):
    with client(tmp_path / "db") as api:
        base = connect(api, port, monkeypatch, b"6202,1.00-03,BENCH")
        device = api.app.state.recorder
        scan = read(api, port, base, b"MAX98").json()
        port.response = b"HLD 0 1\r\n"
        for n in range(1, 99):
            scan = device.scan(base["link"], 1, n, scan["id"])
            assert scan["complete"] == (n == 98)
        assert len(scan["steps"]) == 98 and port.commands[-1] == b"PROG 1 98 ?\r\n"
        result = api.post("/api/studio/units", json=evidence(base, scan, "FSHT"))
        assert result.json()["evidence"]["mode"] == "FSHT"


@pytest.mark.parametrize("reply", ["", "OK", "6202", "6202,1.00-TEST,", "6202-1,,ID", "1234,FIRMWARE,ID"])
def test_unrecognized_get_info_cannot_certify_a_mapping(reply):
    assert not studio.identifiable(reply)
    assert not studio.legacy_modes(reply)


def test_freeze_before_capture_and_keep_review_separate(tmp_path, port, monkeypatch):
    with client(tmp_path / "db") as api:
        base = connect(api, port, monkeypatch)
        scan = read(api, port, base, b"DEMO").json()
        for step, reply in enumerate([b"HLD 0 1", b"CHG 600 10", b"END"], 1):
            scan = read(api, port, base, reply, step, scan).json()
        confirmed = api.post("/api/studio/units", json=evidence(base, scan)).json()
        plan = sample_plan()
        body = {"link": base["link"], "name": "Capture", "selectedPlan": plan,
                "conditions": conditions(), "readId": confirmed["id"]}
        assert api.post("/api/sessions", json={**body, "readback": confirmed}).status_code == 422
        assert api.post("/api/sessions", json={**body, "selectedPlan": {**plan, "example": True}}).status_code == 422
        api.post("/api/sessions", json=body).raise_for_status()
        state = api.get("/api/state").json()
        assert not state["readback"]
        first = state["recording"]
        capture = first["details"]["capture"]
        assert capture["plan"]["revisionNo"] == 2 and capture["plan"]["steps"] == plan["steps"]
        assert capture["conditions"] == conditions() and capture["readback"] == confirmed
        assert read(api, port, base, b"NEW").json()["detail"] == "already_recording"
        root = "/api/sessions/" + first["id"]
        api.post(root + "/markers", json={"label": "Observation", "kind": "recognition",
                                         "pressedAt": first["started"]}).raise_for_status()
        api.post(root + "/stop").raise_for_status()
        plan["name"] = "NEWCOPY"
        review = {"notes": "B", "plan": plan, "revision": 0,
                  "reflection": {"learner": "Test", "observed": "A", "decision": "B", "rehearse": "C",
                                 "recovery": "D", "followUp": "E", "reviewer": "V", "symptoms": ["A", "B"]}}
        assert api.put(root + "/review", json={**review, "capture": {}}).status_code == 422
        assert api.put(root + "/review", json=review).json()["capture"] == capture
        assert api.put(root + "/review", json={"revision": 1, "notes": "Later"}).json()["reflection"] == review["reflection"]
        result = api.get(root).json()
        event = result["markers"][0]
        assert event["timing"] == "press" and event["pressedAt"] == event["ts"] == first["started"]
        assert event["sampleAt"] == first["started"] <= event["receivedAt"]
        assert result["details"]["capture"]["plan"]["name"] == "DEMO"
        # A different confirmation from another tab cannot be substituted.
        api.post("/api/sessions", json={**body, "readId": scan["id"]}).raise_for_status()
        other = api.get("/api/state").json()["recording"]["details"]["capture"]
        assert other["readChanged"] and not other["readback"] and other["plan"]["name"] == "NEWCOPY"


@pytest.mark.parametrize("target,flag", [(34000, False), (34001, True), (35000, True)])
def test_telemetry_boundaries_keep_raw_data(target, flag):
    text = FRAME.replace("5000", str(target))
    result = protocol.parse_run(text)
    assert result["raw"] == text and result.get("outsidePlan", False) == flag
    if flag:
        with pytest.raises(protocol.InvalidReply):
            protocol.program_reply(1, f"HLD {target} 10")
    with pytest.raises(protocol.InvalidReply):
        protocol.parse_run(FRAME.replace("5000", "35001"))


def test_event_times_use_the_preceding_sample_and_preserve_clock_anomalies():
    samples = [{"ts": 11000, "seq": 9}, {"ts": 13000, "seq": 10}]
    assert studio.mark_time(samples, 11000, 12900, 13200) == (
        12900, 9, {"pressedAt": 12900, "receivedAt": 13200, "sampleAt": 11000, "timing": "press"})
    assert studio.mark_time(samples, 11000, None, 13500)[2]["timing"] == "receipt"
    for pressed, receipt in [(10000, 13010), (15000, 14000), (13500, 20000), (17000, 17100), (12000, 12100)]:
        audit = studio.mark_time(samples, 11000, pressed, receipt)[2]
        assert audit["timing"] == "uncertain" and audit["pressedAt"] == pressed
        assert audit["receivedAt"] == receipt


def test_invalid_conditions_and_consents():
    for changes in ({"pressureSource": ""}, {"pressureAt": None}, {"pressure": None},
                    {"pressureAt": 8_000_000_000_000_000}, {"pressure": 100}, {"pilotTest": "true"}):
        with pytest.raises(ValidationError):
            models.Conditions(**{**conditions(), **changes})
    binding = {"stream": 0, "channel": 0, "role": "etco2", "unit": "mmHg"}
    body = {"name": "Test", "link": "X", "sensors": [binding]}
    for extras in ({}, {"streams": ["1" * 32]}, {"streams": ["1"*32], "consent": True, "sensors": [binding]*2}):
        with pytest.raises(ValidationError):
            models.Session(**{**body, **extras})


def test_task_append_only_and_validator(tmp_path, port, monkeypatch):
    with client(tmp_path / "db") as api:
        base = connect(api, port, monkeypatch)
        api.post("/api/sessions", json={"link": base["link"], "name": "Timed"}).raise_for_status()
        session = api.get("/api/state").json()["recording"]
        start = session["started"]
        root = "/api/sessions/" + session["id"]
        trials = [{"target": side, "response": side, "ms": 220} for side in ("left", "right") * 6]
        run = {"phase": "baseline", "version": "arrows-1", "started": start, "ended": start+10000,
               "input": "keys", "trials": trials}
        for changes in ({"version": "x"}, {"trials": trials[:10]}, {"trials": trials[:1]*12},
                        {"trials": [*trials[:-1], {**trials[-1], "response": None}]},
                        {"ended": start+10}, {"input": "none"}, {"phase": "auto"}):
            assert api.post(root + "/tasks", json={**run, **changes}).status_code == 422
        assert api.post(root + "/tasks", json=run).status_code == 409
        monkeypatch.setattr(recorder, "now_ms", lambda: start + 30000)
        api.post(root + "/tasks", json=run).raise_for_status()
        assert api.post(root + "/tasks", json=run).status_code == 409
        repeat = {**run, "started": start + 12000, "ended": start + 22000, "phase": "followup"}
        api.post(root + "/tasks", json=repeat).raise_for_status()
        api.post(root + "/stop").raise_for_status()
        assert api.post(root + "/tasks", json=repeat).status_code == 409
        assert api.put(root + "/review", json={"revision": 0, "notes": "", "tasks": []}).status_code == 422
        assert api.get(root).json()["details"]["tasks"] == [run, repeat]


@pytest.mark.parametrize("role,unit,label,value", [
    ("station", "hPa", "Station pressure", 990.2), ("etco2", "kPa", "EtCO₂", 4.3),
    ("etco2", "mmHg", "P_ETCO2", 35), ("respiration", "bpm", "Respiratory rate", 12),
])
def test_explicit_sensor_validation_and_freshness(role, unit, label, value):
    binding = {"stream": 0, "channel": 1, "role": role, "unit": unit}
    source = {"text": False, "channels": 2}
    capture = lab.Capture([(None, source)])
    capture.bind([binding])
    with pytest.raises(lab.LabError):
        capture.bind([{**binding, "channel": 2}])
    with pytest.raises(lab.LabError):
        lab.Capture([(None, {**source, "text": True})]).bind([binding])
    labels = [{}, {"name": label, "unit": unit}]
    point = lab.sensor_point(binding, labels, [0, value], 5000)
    assert point["value"] == value and point["quality"] == "valid"
    assert lab.sensor_point(binding, labels, [0, None], 5001)["quality"] == "invalid"
    assert lab.sensor_point(binding, labels, [0, -1], 5001)["quality"] == "invalid"
    for field in ("name", "unit"):
        changed = deepcopy(labels)
        changed[1][field] = "Unrelated"
        assert lab.sensor_point(binding, changed, [0, value], 5001)["quality"] == "unit"
    capture.stats[0].update({"sensor": point, "state": "receiving"})
    assert capture.live_stats(5400)[0]["sensor"] == point
    for now in (10001, 4000):
        assert capture.live_stats(now)[0]["sensor"]["value"] is None
        assert capture.live_stats(now)[0]["sensor"]["quality"] == "stale"
    assert capture.stats[0]["sensor"]["value"] == value


def test_restore_pre_studio_backup_and_original_timing(tmp_path):
    path = tmp_path / "encrypted"
    with closing(Store(path)) as store:
        key = store.start("Legacy", "COM1", {"ts": 10, "seq": 1})
        store.mark(key, 11, 1, "Before", "cue")
        store.finish(key, 12, "complete")
    with closing(Store(path)) as store:
        with store.db:
            store.db.execute("ALTER TABLE markers DROP COLUMN audit")
        store.vault.backup()
        old = store.vault.files()[0].stem
    with closing(Store(path)) as store:
        store.delete(key)
        assert store.recover(old)["sessions"] == 1
        assert store.markers(key) == [{"label": "Before", "kind": "cue", "ts": 11, "seq": 1}]
        nxt = store.start("New", "COM2", {"ts": 20, "seq": 2})
        audit = {"pressedAt": 21, "receivedAt": 22, "sampleAt": 20, "timing": "press"}
        store.mark(nxt, 21, 2, "After", "prompt", audit)
        store.finish(nxt, 24, "complete")
    with closing(Store(path)) as store:
        latest = store.vault.files()[0].stem
        store.delete(nxt)
        assert store.recover(latest)["sessions"] == 1
        assert store.markers(nxt) == [{"label": "After", "kind": "prompt", "ts": 21, "seq": 2, **audit}]
