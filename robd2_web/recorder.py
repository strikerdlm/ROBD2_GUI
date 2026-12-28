"""Single owner of the RS-232 connection, independent of browser lifetimes."""

import logging
import sqlcipher3 as sqlite3
import threading
import time
from collections import deque
from uuid import uuid4

from . import protocol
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
            self._wake.wait(wait)

    def _poll(self):
        reading = protocol.parse_run(protocol.query(self.port, protocol.RUN))
        seq = self.samples[-1]["seq"] + 1 if self.samples else 1
        sample = {**reading, "seq": seq, "ts": now_ms()}
        if self.recording:
            self.store.append(self.recording, sample)
        self.samples.append(sample)
        self.last_sample = time.monotonic()
        self.error = None
        self.errors = 0

    def _release(self, reason: str | None):
        self.error = reason
        try:
            if self.recording:
                self.store.finish(self.recording, now_ms(), "interrupted")
        except sqlite3.Error:
            log.exception("Failed to finalize session")
            self.error = "storage_error"
        finally:
            self.recording = None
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
                return protocol.query(self.port, command)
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
            return {"ts": now_ms(), "port": self.port.port, "readings": readings}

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

    def start(self, link: str, name: str):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if self.error or not self.samples or self._age() > MAX_AGE:
                raise Conflict("stale")
            self.recording = self.store.start(name, self.port.port, self.samples[-1])

    def stop(self, key: str):
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            self.store.finish(key, now_ms(), "complete")
            self.recording = None

    def mark(self, key: str, label: str):
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            self.store.mark(key, now_ms(), self.samples[-1]["seq"], label)

    def snapshot(self, link: str | None, after: int):
        with self.lock:
            session = None
            if self.recording:
                session = self.store.sessions(self.recording)[0]
                session["markers"] = self.store.markers(self.recording)
            return {
                "link": self.link, "port": self.port.port if self.port else None,
                "error": self.error, "errors": self.errors, "age": self._age(),
                "recording": session,
                "samples": [s for s in self.samples if link != self.link or s["seq"] > after],
            }

    def close(self):
        with self.lock:
            self._closed = True
            self._release(None)
        self._thread.join()
        self.store.close()
