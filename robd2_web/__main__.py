import uvicorn

from .app import DIST, create_app

if __name__ == "__main__":
    if not (DIST / "index.html").is_file():
        raise SystemExit("Build the dashboard first: cd frontend && npm ci && npm run build")
    uvicorn.run(create_app(), host="127.0.0.1", port=8765)
