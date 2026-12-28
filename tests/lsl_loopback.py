"""Optional native liblsl check. Run python -m tests.lsl_loopback from the repo root."""

import os
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4


def run():
    import pylsl
    from robd2_web.lab import Laboratory

    name = "ROBD2-test-" + uuid4().hex
    info = pylsl.StreamInfo(name, "Markers", 1, 0, pylsl.cf_string, name)
    info.desc().append_child("channels").append_child("channel").append_child_value("label", "Task")
    outlet = pylsl.StreamOutlet(info)
    lab = Laboratory()
    description = next(item for item in lab.scan() if item["name"] == name)
    capture = lab.select([description["id"]])
    capture.start()
    try:
        assert outlet.wait_for_consumers(5)
        deadline = time.monotonic() + 6
        while time.monotonic() < deadline:
            outlet.push_sample(["Prueba"])
            time.sleep(.15)
            if capture.stats[0]["count"] > 0:
                break
    finally:
        stats = capture.stop()[0]
    chunks = capture.drain()
    assert stats["count"] and chunks, stats
    assert stats["labels"][0]["name"] == "Task"
    first = chunks[0][1][0]
    assert first[1] == ["Prueba"] and abs(first[0] / 1000 - time.time()) < 8
    print("Native LSL marker, channel name and clock correction verified", stats)


if __name__ == "__main__":
    with TemporaryDirectory() as directory:
        config = Path(directory) / "loopback.cfg"
        config.write_text("[multicast]\nResolveScope = machine\nInterfaces = {127.0.0.1}\n"
                          "[lab]\nSessionID = robd2-local-test\n", encoding="ascii")
        os.environ["LSLAPICFG"] = str(config)
        run()
