"""Real pilot hotspot snapshots.

`/api/hotspots/latest?city=...` serves the newest complete snapshot for any
supported NCR or Oriental Mindoro LGU. If the database has none, it serves the
bundled city snapshot written by the region job. Both carry full provenance
and an explicit freshness state; there is no mock fallback here.

`/api/hotspots/overview` returns every LGU at once in a compact form for the
Heat Map overview, replacing one request per LGU.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.hotspot_data import (
    PILOT_CITY,
    add_freshness,
    load_latest_snapshot,
    load_overview,
)

router = APIRouter(prefix="/hotspots", tags=["hotspots"])

# Public data that changes at most once a day. Errors are never cached: an
# HTTPException drops headers set on the injected response.
SNAPSHOT_CACHE = "public, max-age=300, s-maxage=300, stale-while-revalidate=3600"


@router.get("/overview")
def hotspots_overview(
    response: Response, db: Session = Depends(get_db)
) -> dict[str, Any]:
    response.headers["Cache-Control"] = SNAPSHOT_CACHE
    return load_overview(db)


@router.get("/latest")
def latest_hotspots(
    response: Response,
    city: str = Query(PILOT_CITY, min_length=1, max_length=120),
    snapshot_hash: str | None = Query(
        None,
        min_length=8,
        max_length=64,
        description="Pinned snapshot SHA-256 hash; returns only that stored snapshot",
    ),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = load_latest_snapshot(db, city, snapshot_hash=snapshot_hash)
    if payload is None:
        detail = (
            f"No hotspot snapshot matching {snapshot_hash[:12]} is available for {city}."
            if snapshot_hash
            else f"No hotspot snapshot is available for {city} yet."
        )
        raise HTTPException(status_code=404, detail=detail)
    response.headers["Cache-Control"] = SNAPSHOT_CACHE
    return add_freshness(payload)
