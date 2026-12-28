"""Same-origin web application for a single local workstation."""

import sqlcipher3 as sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import protocol
from .recorder import Conflict, Recorder
from .storage import Store

DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"


class Body(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Port(Body):
    port: str = Field(min_length=1, max_length=256)


class Link(Body):
    link: str = Field(min_length=1, max_length=32)


class Diagnostic(Link):
    command: str = Field(min_length=1, max_length=32)


class Session(Link):
    name: str = Field(min_length=1, max_length=80)


class Marker(Body):
    label: str = Field(min_length=1, max_length=120)


def create_app(path: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app):
        app.state.recorder = Recorder(Store(path or Path.home() / ".robd2" / "sessions.sqlite3"))
        try:
            yield
        finally:
            app.state.recorder.close()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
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
    def connect(body: Port):
        app.state.recorder.connect(body.port)

    @app.post("/api/disconnect")
    def disconnect(body: Link):
        app.state.recorder.disconnect(body.link)

    @app.post("/api/query")
    def query(body: Diagnostic):
        return app.state.recorder.read(body.link, body.command)

    @app.post("/api/bench-check")
    def bench_check(body: Link):
        return app.state.recorder.bench_check(body.link)

    @app.post("/api/reference")
    def reference(body: Link):
        return app.state.recorder.reference(body.link)

    @app.post("/api/sessions")
    def start(body: Session):
        app.state.recorder.start(body.link, body.name)

    @app.post("/api/sessions/{key}/stop")
    def stop(key: str):
        app.state.recorder.stop(key)

    @app.post("/api/sessions/{key}/markers")
    def mark(key: str, body: Marker):
        app.state.recorder.mark(key, body.label)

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
            if not recorder.store.delete(key):
                raise HTTPException(404, "session_missing")

    if (DIST / "index.html").is_file():
        @app.get("/")
        @app.get("/index.html")
        def index():
            html = (DIST / "index.html").read_text(encoding="utf-8")
            return HTMLResponse(html.replace('<html lang="en">', '<html lang="en" data-bridge>'))

        app.mount("/", StaticFiles(directory=DIST))

    return app
