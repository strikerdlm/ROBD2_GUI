"""Stream a saved session as XDF 1.0. See github.com/sccn/xdf/wiki/Specifications."""

import math
import struct
from xml.etree import ElementTree as ET

from . import __version__

SIGNALS = {
    "seq": "index", "program": "index", "altitude": "ft", "target": "ft", "o2": "%",
    "pressure": "inH2O", "elapsed": "s", "remaining": "s", "spo2": "%", "pulse": "bpm",
}


def _size(value):
    return struct.pack("<BB", 1, value) if value < 256 else struct.pack("<BI", 4, value)


def _chunk(tag, payload, stream=None):
    prefix = struct.pack("<H", tag) if stream is None else struct.pack("<HI", tag, stream)
    return _size(len(payload) + len(prefix)) + prefix + payload


def _header(index, name, kind, fields, strings=False, rate=0):
    info = ET.Element("info")
    ET.SubElement(info, "name").text = name
    ET.SubElement(info, "type").text = kind
    ET.SubElement(info, "channel_count").text = str(len(fields))
    ET.SubElement(info, "channel_format").text = "string" if strings else "double64"
    # All timestamps are explicit. Avoid implicit resampling across gaps.
    ET.SubElement(info, "nominal_srate").text = "0"
    desc = ET.SubElement(info, "desc")
    ET.SubElement(desc, "export_version").text = __version__
    ET.SubElement(desc, "clock").text = "UTC epoch seconds, LSL corrections already applied"
    ET.SubElement(desc, "source_srate").text = str(rate)
    channels = ET.SubElement(desc, "channels")
    for label, unit in fields:
        channel = ET.SubElement(channels, "channel")
        ET.SubElement(channel, "label").text = label
        ET.SubElement(channel, "unit").text = unit
    return _chunk(2, ET.tostring(info, encoding="utf-8"), index)


def _data(index, rows, stats, strings=False):
    block = bytearray(_size(len(rows)))
    for ts, values in rows:
        stamp = ts / 1000
        block.extend(struct.pack("<Bd", 8, stamp))
        stats.setdefault("first_timestamp", stamp)
        stats["last_timestamp"] = stamp
        stats["sample_count"] = stats.get("sample_count", 0) + 1
        if strings:
            for value in values:
                binary = value.encode()
                block.extend(_size(len(binary)))
                block.extend(binary)
        else:
            block.extend(struct.pack("<" + "d" * len(values),
                                     *(math.nan if v is None else v for v in values)))
    return _chunk(3, block, index)


def export(recorder, row, markers):
    """Read short pages under the lock. Never hold it while yielding to the client."""
    key = row["id"]
    details = row["details"]
    sources = details.get("streams", [])
    stats = [{} for _ in range(2 + 2 * len(sources))]
    yield b"XDF:" + _chunk(1, b"<info><version>1.0</version></info>")
    yield _header(1, "ROBD2", "Telemetry", SIGNALS.items(), rate=0.5)
    yield _header(2, "ROBD2 Events", "Markers", [("label", ""), ("kind", "")], True)
    for i, source in enumerate(sources):
        meta = details.get("streamStats", [])
        labels = meta[i].get("labels", []) if i < len(meta) else []
        fields = [(c["name"], c["unit"]) for c in labels]
        if len(fields) != source["channels"]:
            fields = [(str(j + 1), "") for j in range(source["channels"])]
        index = 3 + i * 2
        yield _header(index, source["name"], source["type"], fields, source["text"], source["rate"])
        yield _header(index + 1, source["name"] + " timing", "Clock",
                      [("remote_stamp", "s"), ("correction", "s")])

    after = 0
    while True:
        with recorder.lock:
            batch = recorder.store.samples(key, after)
        if not batch:
            break
        yield _data(1, [(s["ts"], [s[k] for k in SIGNALS]) for s in batch], stats[0])
        after = batch[-1]["seq"]
    for start in range(0, len(markers), 1000):
        events = [(m["ts"], (m["label"], m["kind"])) for m in markers[start:start+1000]]
        yield _data(2, events, stats[1], True)
    for i, source in enumerate(sources):
        after = 0
        index = 3 + i * 2
        while True:
            with recorder.lock:
                chunks = recorder.store.chunks(key, i, after)
            if not chunks:
                break
            for chunk in chunks:
                points = chunk["points"]
                yield _data(index, [(p[0], p[1]) for p in points], stats[index-1], source["text"])
                yield _data(index + 1, [(p[0], p[2:]) for p in points], stats[index])
            after = chunks[-1]["cursor"]
    for i, values in enumerate(stats):
        footer = ET.Element("info")
        values.setdefault("sample_count", 0)
        for k, v in values.items():
            ET.SubElement(footer, k).text = str(v)
        yield _chunk(6, ET.tostring(footer, encoding="utf-8"), i + 1)
