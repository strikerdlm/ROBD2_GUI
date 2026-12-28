"""Single owner of the RS-232 connection, independent of browser lifetimes."""

import logging
import sqlcipher3 as sqlite3
import threading
import time
from collections import deque
from uuid import uuid4

from . import __version__, protocol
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
            self.last_frame = self.check = None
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

    def start(self, link: str, name: str, metadata=None, streams=()):
        with self.lock:
            self._require_link(link)
            if self.recording:
                raise Conflict("already_recording")
            if self.error or not self.samples or self._age() > MAX_AGE:
                raise Conflict("stale")
            capture = self.lab.select(streams) if streams else None
            details = {**(metadata or {}), "check": self.check, "version": __version__,
                       "streams": capture.streams if capture else []}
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

    def mark(self, key: str, label: str, kind="live"):
        with self.lock:
            if key != self.recording:
                raise Conflict("session_changed")
            self.store.mark(key, now_ms(), self.samples[-1]["seq"], label, kind)

    def snapshot(self, link: str | None, after: int):
        with self.lock:
            session = None
            if self.recording:
                session = self.store.sessions(self.recording)[0]
                session["markers"] = self.store.markers(self.recording)
                if self.capture:
                    session["details"]["streamStats"] = [dict(s) for s in self.capture.stats]
            return {
                "language": self.language,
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
