"""Same-origin web application for a single local workstation."""

from collections import Counter
from contextlib import asynccontextmanager
from pathlib import Path

import sqlcipher3 as sqlite3
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import emulator, models, protocol, xdf
from .lab import LabError
from .vault import VaultError
from .recorder import Conflict, Recorder
from .storage import Store

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


def create_app(path: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app):
        app.state.recorder = Recorder(Store(path or Path.home() / ".robd2" / "sessions.sqlite3"))
        try:
            yield
        finally:
            app.state.recorder.close()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    downloads = Counter()
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        # Non-simple requests require preflight across origins. Do not enable
        # CORS here, including for port enumeration or recorded data.
        if request.url.path.startswith("/api/") and (
            request.headers.get("x-robd2") != "1"
            or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"
        ):
            return JSONResponse({"detail": "local_only"}, 403)
        response = await call_next(request)
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(Conflict)
    async def conflict(_, exc):
        return JSONResponse({"detail": str(exc)}, 409)

    @app.exception_handler(VaultError)
    @app.exception_handler(LabError)
    async def unavailable(_, exc):
        return JSONResponse({"detail": str(exc)}, 409)

    @app.exception_handler(sqlite3.Error)
    async def store_error(_, exc):
        return JSONResponse({"detail": "storage_error"}, 503)

    @app.get("/api/ports")
    def list_ports(details: bool = False):
        return protocol.port_details() if details else protocol.ports()

    @app.get("/api/state")
    def state(link: str | None = None, after: int = Query(0, ge=0)):
        return app.state.recorder.snapshot(link, after)

    @app.post("/api/connect")
    def connect(body: models.Port):
        app.state.recorder.connect(body.port)

    @app.post("/api/disconnect")
    def disconnect(body: models.Link):
        app.state.recorder.disconnect(body.link)

    @app.post("/api/query")
    def query(body: models.Diagnostic):
        return app.state.recorder.read(body.link, body.command)

    @app.post("/api/bench-check")
    def bench_check(body: models.Link):
        return app.state.recorder.bench_check(body.link)

    @app.post("/api/reference")
    def reference(body: models.Link):
        return app.state.recorder.reference(body.link)

    @app.post("/api/sessions")
    def start(body: models.Session):
        app.state.recorder.start(
            body.link, body.name, body.metadata.model_dump(), body.streams,
            plan=body.selectedPlan.model_dump(exclude_none=True) if body.selectedPlan else None,
            conditions=body.conditions.model_dump() if body.conditions else None,
            read_id=body.readId, sensors=[s.model_dump() for s in body.sensors],
        )

    @app.post("/api/sessions/{key}/stop")
    def stop(key: str):
        app.state.recorder.stop(key)

    @app.post("/api/sessions/{key}/markers")
    def mark(key: str, body: models.Marker):
        app.state.recorder.mark(key, body.label, body.kind, body.pressedAt)

    @app.post("/api/sessions/{key}/tasks")
    def record_task(key: str, body: models.TaskRun):
        app.state.recorder.task(key, body.model_dump())

    @app.get("/api/sessions")
    def sessions():
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.sessions()

    @app.get("/api/sessions/{key}")
    def session(key: str, after: int = Query(0, ge=0, le=2**63-1)):
        recorder = app.state.recorder
        with recorder.lock:
            rows = recorder.store.sessions(key)
            if not rows:
                raise HTTPException(404, "session_missing")
            return {**rows[0], "samples": recorder.store.samples(key, after),
                    "markers": recorder.store.markers(key)}

    @app.delete("/api/sessions/{key}")
    def delete_session(key: str):
        recorder = app.state.recorder
        with recorder.lock:
            if recorder.recording == key:
                raise Conflict("already_recording")
            if downloads[key]:
                raise Conflict("busy")
            if not recorder.store.delete(key):
                raise HTTPException(404, "session_missing")

    @app.get("/api/preferences")
    def preference():
        return {"language": app.state.recorder.language}

    @app.post("/api/preferences")
    def choose_language(body: models.Language):
        app.state.recorder.set_language(body.language)

    @app.post("/api/program")
    def read_program(body: models.Program):
        return app.state.recorder.program(body.link, body.slot, body.step)

    @app.post("/api/studio/read")
    def read_row(body: models.Scan):
        return app.state.recorder.scan(body.link, body.slot, body.step, body.id)

    @app.post("/api/studio/units")
    def document_read(body: models.Evidence):
        return app.state.recorder.document_read(body.link, body.id,
            body.model_dump(exclude={"link", "id", "confirmed"}))

    @app.get("/api/trace")
    def serial_trace(link: str):
        recorder = app.state.recorder
        with recorder.lock:
            if link != recorder.link:
                raise Conflict("link_changed")
            return list(recorder.trace)

    @app.post("/api/emulate")
    def emulate(body: models.Trace):
        try:
            return emulator.replay([item.model_dump() for item in body.frames])
        except ValueError as exc:
            raise HTTPException(422, "invalid_trace") from exc

    @app.post("/api/lab/scan")
    def scan_lab(body: models.OptIn):
        if app.state.recorder.recording:
            raise Conflict("already_recording")
        return app.state.recorder.lab.scan()

    @app.put("/api/sessions/{key}/review")
    def review(key: str, body: models.Review):
        recorder = app.state.recorder
        with recorder.lock:
            if key == recorder.recording:
                raise Conflict("already_recording")
            changes = body.model_dump(exclude_none=True)
            if body.plan is None:
                changes["plan"] = None
            return recorder.store.update(key, changes)

    @app.post("/api/sessions/{key}/annotations")
    def annotate(key: str, body: models.Annotation):
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.review(key, body.seq, body.label)

    @app.get("/api/sessions/{key}/trace")
    def session_trace(key: str, after: int = Query(0, ge=0, le=2**63-1)):
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.frames(key, after)

    @app.get("/api/sessions/{key}/streams/{index}")
    def stream(key: str, index: int, after: int = Query(0, ge=0, le=2**63-1)):
        if not 0 <= index < 4:
            raise HTTPException(422, "invalid_request")
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.chunks(key, index, after)

    def reserve_export(key: str):
        # Prevent deletion midway through a paginated export. A request-scoped
        # dependency releases the reservation on disconnect and exceptions too.
        recorder = app.state.recorder
        with recorder.lock:
            rows = recorder.store.sessions(key)
            if not rows:
                raise HTTPException(404, "session_missing")
            if recorder.recording == key:
                raise Conflict("already_recording")
            events = recorder.store.markers(key)
            downloads[key] += 1
        try:
            yield recorder, rows[0], events
        finally:
            with recorder.lock:
                downloads[key] -= 1
                if not downloads[key]:
                    del downloads[key]

    @app.post("/api/sessions/{key}/xdf")
    def export_xdf(body: models.OptIn, capture=Depends(reserve_export, scope="request")):
        return StreamingResponse(xdf.export(*capture),
                                 media_type="application/octet-stream",
                                 headers={"Content-Disposition": "attachment; filename=robd2.xdf"})

    @app.get("/api/maintenance")
    def history():
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.maintenance()

    @app.post("/api/maintenance")
    def service(body: models.Service):
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.service(body.model_dump(mode="json"))

    @app.delete("/api/maintenance/{key}")
    def remove_service(key: str):
        recorder = app.state.recorder
        with recorder.lock:
            recorder.store.remove_service(key)

    @app.get("/api/storage")
    def storage():
        recorder = app.state.recorder
        with recorder.lock:
            return recorder.store.vault.status()

    @app.post("/api/storage/check")
    def check_storage():
        recorder = app.state.recorder
        with recorder.lock:
            if recorder.recording:
                raise Conflict("already_recording")
            return recorder.store.check()

    @app.post("/api/storage/backup")
    def backup():
        app.state.recorder.store.vault.schedule()

    @app.post("/api/storage/restore")
    def restore(body: models.Backup):
        recorder = app.state.recorder
        with recorder.lock:
            if recorder.port or recorder.recording:
                raise Conflict("already_connected")
            return recorder.store.recover(body.id)

    if (DIST / "index.html").is_file():
        @app.get("/")
        @app.get("/index.html")
        def index():
            html = (DIST / "index.html").read_text(encoding="utf-8")
            return HTMLResponse(html.replace('<html lang="en">', '<html lang="en" data-bridge>'))

        app.mount("/", StaticFiles(directory=DIST))

    return app
