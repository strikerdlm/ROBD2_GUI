"""Single owner of the RS-232 connection, independent of browser lifetimes."""

import logging
import sqlcipher3 as sqlite3
import threading
import time
from collections import deque
from uuid import uuid4

from . import __version__, protocol, studio
from .lab import Laboratory
from .storage import Store

log = logging.getLogger(__name__)
INTERVAL = 2.0
MAX_AGE = 5.0


def now_ms() -> int:
    return time.time_ns() // 1_000_000


class Conflict(Exception):
    """The requested operation is invalid for the current device state."""


class Recorder:
    def __init__(self, store: Store):
        self.store = store
        self.lock = threading.RLock()
        self.samples = deque(maxlen=901)
        self.trace = deque(maxlen=500)
        self.last_frame = None
        self.readback = None
        self.started = None
        self.check = None
        pref = store.db.execute("SELECT value FROM preferences WHERE key='language'").fetchone()
        self.language = pref[0] if pref else None
        self.lab = Laboratory()
        self.capture = None
        self.link = None
        self.port = None
        self.recording = None
        self.error = None
        self.errors = 0
        self.last_sample = None
        self._next = 0.0
        self._wake = threading.Event()
        self._closed = False
        self._thread = threading.Thread(target=self._run, daemon=True, name="robd2-poller")
        self._thread.start()

    def set_language(self, language):
        with self.lock:
            with self.store.db:
                self.store.db.execute("INSERT OR REPLACE INTO preferences VALUES('language',?)", (language,))
            self.language = language

    def _run(self):
        while True:
            with self.lock:
                if self._closed:
                    return
                self._wake.clear()
                wait = None
                if self.port:
                    if self._next <= time.monotonic():
                        self._next = time.monotonic() + INTERVAL
                        try:
                            self._poll()
                        except protocol.InvalidReply as exc:
                            self.error = str(exc)
                            self.errors += 1
                            if self.errors >= 3:
                                self._release(self.error)
                        except OSError:
                            self._release("link_lost")
                        except Exception:
                            log.exception("Acquisition stopped")
                            self._release("storage_error")
                    if self.port:
                        wait = max(0, self._next - time.monotonic())
                    if self.capture:
                        try:
                            self._drain()
                            wait = min(wait, 0.25)
                        except sqlite3.Error:
                            self._release("storage_error")
            self._wake.wait(wait)

    def _exchange(self, command, *, poll=False, step=None):
        frame = {"n": self.trace[-1]["n"] + 1 if self.trace else 1, "poll": poll}
        sample = None
        try:
            reply = protocol.query(self.port, command, frame)
            if poll:
                reading = protocol.parse_run(reply)
                seq = self.samples[-1]["seq"] + 1 if self.samples else 1
                sample = {**reading, "seq": seq, "ts": frame["ts"]}
                frame["seq"] = seq
                self.last_frame = frame
                return sample
            if step is not None:
                return protocol.program_reply(step, reply)
            return reply
        except protocol.InvalidReply as exc:
            frame["error"] = str(exc)
            raise
        except OSError:
            frame["error"] = "link_lost"
            raise
        finally:
            if "ts" in frame:
                self.trace.append(frame)
                if self.recording:
                    # Commit each sample and its exact response atomically,
                    # including malformed and incomplete replies as trace only.
                    self.store.append(self.recording, sample, frame)

    def _poll(self):
        sample = self._exchange(protocol.RUN, poll=True)
        self.samples.append(sample)
        self.last_sample = time.monotonic()
        self.error = None
        self.errors = 0

    def _drain(self):
        chunks = self.capture.drain()
        if chunks:
            try:
                self.store.signals(self.recording, chunks)
            except sqlite3.Error:
                self.capture.discard(chunks)
                raise

    def _finish(self, status):
        ended = now_ms()
        stats = None
        if self.capture:
            stats = self.capture.stop(ended)
            self._drain()
        self.store.finish(self.recording, ended, status, stats)
        self.capture = self.recording = None

    def _release(self, reason: str | None):
        self.error = reason
        try:
            if self.recording:
                self._finish("interrupted")
        except sqlite3.Error:
            log.exception("Failed to finalize session")
            self.error = "storage_error"
        finally:
            self.recording = self.capture = None
            if self.port:
                try:
                    self.port.close()
                except OSError:
                    log.warning("Could not close serial port")
            self.port = None
            self._wake.set()

    def connect(self, name: str):
        with self.lock:
            if self.port:
                raise Conflict("already_connected")
            if name not in protocol.ports():
                raise Conflict("unknown_port")
            self.link = uuid4().hex
            self.samples.clear()
            self.trace.clear()
            self.last_frame = self.check = self.readback = None
            self.last_sample = None
            self.errors = 0
            try:
                self.port = protocol.open_port(name)
                self.port.reset_input_buffer()
                self._poll()  # Verify a complete frame before reporting connected.
            except protocol.InvalidReply as exc:
                self._release(str(exc))
                raise Conflict(self.error) from exc
            except (OSError, ValueError) as exc:
                self._release("port_open_failed" if self.port is None else "connection_failed")
                raise Conflict(self.error) from exc
            self._next = time.monotonic() + INTERVAL
            self._wake.set()

    def _require_link(self, link: str):
        if not self.port or link != self.link:
            raise Conflict("link_changed")

    def disconnect(self, link: str):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            self._release(None)

    def read(self, link: str, command: str):
        with self.lock:
            self._require_link(link)
            if command not in protocol.QUERIES:
                raise Conflict("unsupported_query")
            # The communication guide restricts configuration reads to idle
            # mode. Recheck here even if the UI already disabled the button.
            if command in protocol.IDLE_QUERIES and (
                self.error or not self.samples or self._age() > MAX_AGE
                or self.samples[-1]["program"] != 0
            ):
                raise Conflict("requires_idle")
            try:
                return self._exchange(command)
            except sqlite3.Error as exc:
                self._release("storage_error")
                raise Conflict(self.error) from exc
            except protocol.InvalidReply as exc:
                raise Conflict(str(exc)) from exc
            except OSError as exc:
                self._release("link_lost")
                raise Conflict(self.error) from exc

    def bench_check(self, link: str):
        """Take a one-off snapshot, serializing all three reads with the poller."""
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            readings = []
            for command in ("GET INFO", "GET STATUS", "GET O2 STATUS"):
                start = time.monotonic()
                try:
                    reply = self.read(link, command)
                    error = None
                except Conflict as exc:
                    # A complete ERR reply can be reported independently. A
                    # partial frame closes the link and precludes further reads.
                    if not self.port:
                        raise
                    reply, error = None, str(exc)
                readings.append({"command": command, "reply": reply, "error": error,
                                 "elapsedMs": round((time.monotonic() - start) * 1000)})
            self.check = {"ts": now_ms(), "port": self.port.port, "readings": readings}
            return self.check

    def program(self, link: str, slot: int, step: int):
        # One bounded request per call. Recheck the current mode on every
        # step so the poller can run and a newly started program stops import.
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if (self.error or not self.samples or self._age() > MAX_AGE
                    or self.samples[-1]["program"] != 0):
                raise Conflict("requires_idle")
            try:
                return self._exchange(protocol.program_query(slot, step), step=step)
            except protocol.InvalidReply as exc:
                raise Conflict(str(exc)) from exc
            except OSError as exc:
                self._release("link_lost")
                raise Conflict(self.error) from exc

    def scan(self, link, slot, step, ticket):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if step == 0 and ticket is None:
                if (self.error or not self.samples or self._age() > MAX_AGE
                        or self.samples[-1]["program"] != 0):
                    raise Conflict("requires_idle")
                self.readback = studio.begin(slot, self.check, now_ms())
            elif not step or not studio.next_row(self.readback, slot, step, ticket):
                raise Conflict("read_changed")
            scan = self.readback
            previous = self.trace[-1] if self.trace else None
            try:
                row = self.program(link, slot, step)
            except Conflict as exc:
                frames = list(scan["frames"])
                if self.trace and self.trace[-1] is not previous:
                    frames.append(self.trace[-1])
                self.readback = {**scan, "error": str(exc), "frames": frames}
                raise
            self.readback = studio.append(scan, step, self.trace[-1], row)
            return self.readback

    def document_read(self, link, ticket, evidence):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if self.error or self._age() > MAX_AGE or self.samples[-1]["program"] != 0:
                raise Conflict("requires_idle")
            scan = self.readback
            if not scan or scan["id"] != ticket or not scan["complete"]:
                raise Conflict("read_changed")
            if not studio.identifiable(scan["identity"]) or studio.identity(self.check) != scan["identity"]:
                raise Conflict("identity_required")
            if evidence["mode"] in {"FSHT", "OSFT"} and not studio.legacy_modes(scan["identity"]):
                raise Conflict("unsupported_mode")
            # A new ticket prevents a later confirmation in another tab from
            # silently changing what the start dialog agreed to attach.
            self.readback = {**scan, "id": uuid4().hex, "evidence": {**evidence, "confirmedAt": now_ms()}}
            return self.readback

    def reference(self, link: str):
        # Pair two actual measurements. No device calibration writes.
        with self.lock:
            try:
                sample = protocol.parse_run(self.read(link, protocol.RUN))
                voltage = protocol.number(self.read(link, "GET ADC 12"))
                return {"ts": now_ms(), "o2": sample["o2"], "voltage": voltage}
            except protocol.InvalidReply as exc:
                raise Conflict(str(exc)) from exc

    def _age(self):
        return None if self.last_sample is None else time.monotonic() - self.last_sample

    def start(self, link: str, name: str, metadata=None, streams=(), *,
              plan=None, conditions=None, read_id=None, sensors=()):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if self.error or not self.samples or self._age() > MAX_AGE:
                raise Conflict("stale")
            capture = self.lab.select(streams) if streams else None
            if capture and sensors:
                capture.bind(sensors)
            # The client cannot submit its own instrument evidence. A changed
            # read is never substituted for the one chosen in the start dialog.
            scan = self.readback
            if (not scan or read_id != scan["id"] or scan["identity"] != studio.identity(self.check)
                    or (plan and plan["slot"] != scan["slot"])):
                scan = None
            details = {**(metadata or {}), "check": self.check, "version": __version__,
                       "streams": capture.streams if capture else [], "sensors": list(sensors),
                       "capture": {"plan": plan, "conditions": conditions, "readback": scan,
                                   "capturedAt": now_ms(),
                                   **({"readChanged": True} if read_id and not scan else {})}}
            self.started = self.samples[-1]["ts"]
            self.recording = self.store.start(name, self.port.port, self.samples[-1],
                                              details, self.last_frame)
            if capture:
                self.capture = capture
                capture.start()
                self._wake.set()

    def stop(self, key: str):
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            try:
                self._finish("complete")
            except sqlite3.Error as exc:
                self._release("storage_error")
                raise Conflict(self.error) from exc

    def mark(self, key: str, label: str, kind="live", pressed=None):
        receipt = now_ms()  # before waiting for any in-flight serial request
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            ts, seq, audit = studio.mark_time(self.samples, self.started, pressed, receipt)
            self.store.mark(key, ts, seq, label, kind, audit)

    def task(self, key, task):
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            if task["started"] < self.started or task["ended"] > now_ms() + 1000:
                raise Conflict("invalid_request")
            self.store.task(key, task)

    def snapshot(self, link: str | None, after: int):
        with self.lock:
            session = None
            if self.recording:
                session = self.store.sessions(self.recording)[0]
                session["markers"] = self.store.markers(self.recording)
                if self.capture:
                    session["details"]["streamStats"] = self.capture.live_stats(now_ms())
            return {
                "language": self.language, "check": self.check,
                "readback": self.readback if self.port and not self.recording else None,
                "link": self.link, "port": self.port.port if self.port else None,
                "error": self.error, "errors": self.errors, "age": self._age(),
                "recording": session, "backupFailed": self.store.vault.failed,
                "samples": [s for s in self.samples if link != self.link or s["seq"] > after],
            }

    def close(self):
        with self.lock:
            self._closed = True
            self._release(None)
        self._thread.join()
        self.store.close()
