"""Explicit opt-in LSL input. No discovery at startup and no network outlet."""

import math
import queue
import re
import threading
import time
from uuid import uuid4


class LabError(Exception):
    pass


def _short(value):
    return "".join(c for c in value if c.isprintable())[:100]


# Reject ambiguous channels instead of relabeling arbitrary numeric streams.
# These are broad data-format bounds, not alarm settings or clinical limits.
SENSOR_SPECS = {
    "etco2": (("etco2", "petco2", "endtidalco2"), {"mmHg": (0, 200), "kPa": (0, 27)}),
    "respiration": (("respiratoryrate", "respirationrate", "breathingrate", "resprate"),
                    {"bpm": (0, 300)}),
    "station": (("stationpressure", "absolutepressure", "barometricpressure"),
                {"hPa": (250, 1100)}),
}


def sensor_point(binding, labels, values, utc):
    names, bounds = SENSOR_SPECS[binding["role"]]
    channel, unit = binding["channel"], binding["unit"]
    label = labels[channel] if channel < len(labels) else {}
    name = re.sub("[^a-z0-9]", "", label.get("name", "").lower().replace("₂", "2"))
    declared = label.get("unit", "").lower().replace(" ", "")
    result = {"ts": utc, "quality": "unit", "value": None}
    units = {"bpm", "brpm", "breaths/min", "resp/min"} if unit == "bpm" else {unit.lower()}
    if name not in names or declared not in units or unit not in bounds:
        return result
    low, high = bounds[unit]
    value = values[channel] if channel < len(values) else None
    if not isinstance(value, (float, int)) or not low <= value <= high:
        return {**result, "quality": "invalid"}
    return {**result, "quality": "valid", "value": value}


class Laboratory:
    def __init__(self):
        self.lock = threading.Lock()
        self.streams = {}
        self.expires = 0

    def scan(self):
        try:
            import pylsl
            sources = {}
            for info in pylsl.resolve_streams(wait_time=1.25)[:64]:
                channels = info.channel_count()
                rate = info.nominal_srate()
                fmt = info.channel_format()
                # This is a bounded auxiliary recorder, not a video transport.
                if (not 1 <= channels <= 64 or not 0 <= rate <= 2048 or channels * rate > 32768
                        or fmt not in (1, 2, 3, 4, 5, 6, 7) or (fmt == pylsl.cf_string and channels > 4)):
                    continue
                key = uuid4().hex
                sources[key] = (info, {
                    "id": key, "name": _short(info.name()), "type": _short(info.type()),
                    "channels": channels, "rate": rate, "text": fmt == pylsl.cf_string,
                })
        except (ImportError, OSError, RuntimeError) as exc:
            raise LabError("lab_unavailable") from exc
        with self.lock:
            self.streams = sources
            self.expires = time.monotonic() + 120
        return [source[1] for source in sources.values()]

    def select(self, keys):
        with self.lock:
            if (time.monotonic() >= self.expires or len(set(keys)) != len(keys)
                    or any(key not in self.streams for key in keys)):
                raise LabError("lab_rescan")
            return Capture([self.streams[key] for key in keys])


class Capture:
    def __init__(self, sources):
        self.sources = sources
        self.bindings = {}
        self.streams = [{k: v for k, v in meta.items() if k != "id"} for _, meta in sources]
        self.stats = [{"state": "opening", "count": 0, "dropped": 0, "correction": None}
                      for _ in sources]
        self.pending = queue.Queue(maxsize=256)
        self.done = threading.Event()
        self.cutoff = math.inf
        self.commits = threading.Lock()
        self.closed = False
        self.workers = []

    def bind(self, bindings):
        for item in bindings:
            stream = self.streams[item["stream"]]
            if (stream["text"] or item["channel"] >= stream["channels"]
                    or item["unit"] not in SENSOR_SPECS[item["role"]][1]):
                raise LabError("sensor_mismatch")
            self.bindings[item["stream"]] = item

    def start(self):
        for index, (info, _) in enumerate(self.sources):
            worker = threading.Thread(target=self._receive, args=(index, info),
                                      name=f"robd2-lsl-{index}", daemon=True)
            worker.start()
            self.workers.append(worker)

    def _receive(self, index, info):
        import pylsl
        status = self.stats[index]
        inlet = None
        last = time.monotonic()
        try:
            inlet = pylsl.StreamInlet(info, max_buflen=5, recover=False)
            inlet.open_stream(timeout=2)
            # Keep source stamps and measured corrections alongside the aligned
            # UTC estimate. A measurement clock is not the sample's device time.
            origin = time.time_ns() / 1e6 - pylsl.local_clock() * 1000
            refresh_at = 0
            labels = []
            description = inlet.info(timeout=1)
            node = description.desc().child("channels").child("channel")
            for number in range(info.channel_count()):
                labels.append({"name": _short(node.child_value("label")) or str(number + 1),
                               "unit": _short(node.child_value("unit"))})
                node = node.next_sibling("channel")
            status["labels"] = labels
            while not self.done.is_set():
                if time.monotonic() >= refresh_at:
                    correction = inlet.time_correction(timeout=2)
                    if not math.isfinite(correction):
                        raise ValueError("clock")
                    status["correction"] = correction
                    refresh_at = time.monotonic() + 5
                samples, times = inlet.pull_chunk(timeout=0.1, max_samples=128)
                if not times:
                    if time.monotonic() - last > 5:
                        status["state"] = "quiet"
                    continue
                last = time.monotonic()
                chunk = []
                for values, stamp in zip(samples, times):
                    utc = origin + (stamp + correction) * 1000
                    if not 0 <= utc <= 8.64e15:
                        status["dropped"] += 1
                        continue
                    if utc > self.cutoff:
                        continue
                    if self.streams[index]["text"]:
                        if any(len(v) > 512 for v in values):
                            status["dropped"] += 1
                            continue
                    else:
                        values = [v if math.isfinite(v) and abs(v) <= 2**53 else None for v in values]
                    chunk.append([utc, values, stamp, correction])
                if chunk:
                    with self.commits:
                        if self.closed:
                            break
                        try:
                            self.pending.put_nowait((index, chunk))
                            status["count"] += len(chunk)
                            if index in self.bindings:
                                accepted = status.get("sensor", {}).get("accepted", 0)
                                for utc, readings, *_ in chunk:
                                    point = sensor_point(self.bindings[index], labels, readings, utc)
                                    accepted += int(point["quality"] == "valid")
                                status["sensor"] = {**point, "accepted": accepted}
                            status["state"] = "receiving"
                        except queue.Full:
                            status["dropped"] += len(chunk)
        except Exception:
            # LSL is optional. A lost or incompatible stream must not stop RS-232.
            status["state"] = "unavailable"
        finally:
            if inlet is not None:
                inlet.close_stream()

    def live_stats(self, now):
        # A stream can be receiving chunks of delayed data. Hide stale or
        # future readings without dropping the original timestamped points.
        with self.commits:
            result = [dict(s) for s in self.stats]
            for row in result:
                sensor = row.get("sensor")
                if sensor and (row["state"] != "receiving" or not -100 <= now - sensor["ts"] <= 5000):
                    row["sensor"] = {**sensor, "quality": "stale", "value": None}
            return result

    def drain(self):
        chunks = []
        for _ in range(self.pending.qsize()):
            try:
                chunks.append(self.pending.get_nowait())
            except queue.Empty:
                break
        return chunks

    def discard(self, chunks):
        with self.commits:
            for index, points in chunks:
                self.stats[index]["count"] -= len(points)
                self.stats[index]["dropped"] += len(points)
                self.stats[index].pop("sensor", None)

    def stop(self, ended=None):
        # Keep an in-flight pull up to the stop timestamp. Never let a stuck
        # auxiliary inlet hold the serial port open or queue data after close.
        self.cutoff = ended if ended is not None else time.time_ns() / 1e6
        self.done.set()
        deadline = time.monotonic() + 0.3
        for worker in self.workers:
            worker.join(max(0, deadline - time.monotonic()))
        with self.commits:
            self.closed = True
            return [dict(status) for status in self.stats]
