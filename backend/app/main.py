from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import api_routers
from app.core.config import settings
from app.db.base import Base
from app.db.ensure import (
    ensure_attestation_columns,
    ensure_attestation_indexes,
    ensure_legacy_schema_removed,
    ensure_report_columns,
    ensure_user_columns,
)
from app.db.session import engine
from app.services.rate_limit import enforce_rate_limit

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
ensure_legacy_schema_removed(engine)

app = FastAPI(
    title="INIT.AI API",
    version="0.1.0",
    dependencies=[Depends(enforce_rate_limit)],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    # Local dev ports via regex; custom production domain must match
    # explicitly so dashboard CORS list edits can't silently break login.
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?|https://(www\.)?(?:mimaropa\.)?initai\.site",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


for router in api_routers:
    app.include_router(router, prefix="/api")
