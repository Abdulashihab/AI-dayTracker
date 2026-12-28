"""AI DayTracker FastAPI application: API routes + compiled React SPA serving."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

try:
    from backend import ai_evaluator, ai_parser, auth, routes_logs
    from backend.config import settings
    from backend.db import close_db, connect_db, create_indexes, get_db
except ImportError:
    import ai_evaluator
    import ai_parser
    import auth
    import routes_logs
    from config import settings
    from db import close_db, connect_db, create_indexes, get_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    await create_indexes()
    yield
    await close_db()


app = FastAPI(
    title=settings.APP_NAME,
    description="Multi-user AI-powered daily tracking API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(routes_logs.router)
app.include_router(ai_parser.router)
app.include_router(ai_evaluator.router)


@app.get("/api/health", tags=["health"])
async def health() -> JSONResponse:
    try:
        await get_db().command("ping")
        db_status = "connected"
    except Exception as exc:
        logger.warning("Health check DB ping failed: %s", exc)
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "db": "disconnected", "version": "1.0.0"},
        )
    return JSONResponse(
        content={"status": "ok", "db": db_status, "version": "1.0.0"}
    )


# ---------------------------------------------------------------------------
# Static React SPA serving (frontend/dist locally, backend/static in Docker)
# ---------------------------------------------------------------------------

DIST_DIR: Path = settings.FRONTEND_DIST_DIR
ASSETS_DIR: Path = DIST_DIR / "assets"

if ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_spa(full_path: str):
    """Serve the built React SPA on all non-API routes."""
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")

    if DIST_DIR.is_dir():
        # Resolve safely inside DIST_DIR to prevent path traversal.
        candidate = (DIST_DIR / full_path).resolve()
        dist_root = DIST_DIR.resolve()
        if (
            full_path
            and candidate.is_relative_to(dist_root)
            and candidate.is_file()
        ):
            return FileResponse(str(candidate))
        index_file = DIST_DIR / "index.html"
        if index_file.is_file():
            return FileResponse(str(index_file))

    return JSONResponse(
        content={
            "message": "AI DayTracker API is running. Build frontend/dist (or copy it to backend/static) to serve the web app."
        }
    )
