"""Shared launch path for the console and the portable workstation."""

import socket
from contextlib import contextmanager
from pathlib import Path

import uvicorn

from .app import DIST, create_app
from .vault import recover_offline

HOST = "127.0.0.1"
PORT = 8765


@contextmanager
def local_server(path: Path | None = None, port: int = PORT, *, quiet: bool = False,
                 recover: str | None = None):
    if not (DIST / "index.html").is_file():
        raise FileNotFoundError("Build the dashboard first: cd frontend && npm ci && npm run build")

    # Reserve the port before lifespan opens SQLite and recovers unfinished
    # sessions. Otherwise a second launch could interrupt the first recorder.
    with socket.socket() as sock:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind((HOST, port))
        sock.listen()
        if recover is not None:
            recover_offline(path or Path.home() / ".robd2" / "sessions.sqlite3", recover)
        config = uvicorn.Config(
            create_app(path), host=HOST, port=sock.getsockname()[1], loop="asyncio",
            http="h11", ws="none", lifespan="on", proxy_headers=False,
            **({"log_config": None, "access_log": False} if quiet else {}),
        )
        yield uvicorn.Server(config), sock
