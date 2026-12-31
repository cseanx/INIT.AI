from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api import api_routers
from app.core.config import settings
from app.core.monitoring import init_sentry, log_failures
from app.db.base import Base
from app.db.ensure import (
    ensure_attestation_columns,
    ensure_attestation_indexes,
    ensure_legacy_schema_removed,
    ensure_place_codes,
    ensure_preference_columns,
    ensure_report_columns,
    ensure_user_columns,
)
from app.db.session import engine, get_db
from app.services.rate_limit import enforce_rate_limit

init_sentry()

# Ensure every table the app needs exists in the configured database.
# create_all is idempotent — it only creates tables that are missing — so
# fresh deployments (e.g. a newly provisioned database) come up without
# requiring a manual migration step.
Base.metadata.create_all(engine)
# Additive column sync for tables that already exist in older databases.
ensure_report_columns(engine)
ensure_attestation_columns(engine)
ensure_attestation_indexes(engine)
ensure_user_columns(engine)
ensure_preference_columns(engine)
ensure_legacy_schema_removed(engine)
ensure_place_codes(engine)

app = FastAPI(
    title="INIT.AI API",
    version="0.1.0",
    dependencies=[Depends(enforce_rate_limit)],
)

# Added before CORS so that CORS wraps it and error responses stay readable.
app.middleware("http")(log_failures)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # Local dev ports via regex; custom production domain must match
    # explicitly so dashboard CORS list edits can't silently break login.
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?|https://(www\.)?(?:mimaropa\.)?initai\.site",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After", "X-Request-ID"],
)


@app.get("/api/health", response_model=None)
def health(db: Session = Depends(get_db)) -> dict[str, str] | JSONResponse:
    """Fails when the database is unreachable, so uptime checks notice."""
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse({"status": "unavailable"}, status_code=503)
    return {"status": "ok"}


for router in api_routers:
    app.include_router(router, prefix="/api")
