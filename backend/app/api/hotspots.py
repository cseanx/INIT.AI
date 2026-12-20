"""Real NCR hotspot snapshots.

`/api/hotspots/latest?city=...` serves the newest complete snapshot for any
of the 17 NCR LGUs. If the database has none, it serves the bundled city
snapshot written by `python -m app.jobs.hotspots_ncr`. Both carry full
provenance and an explicit freshness state; there is no mock fallback here.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.hotspot_data import PILOT_CITY, add_freshness, load_latest_snapshot

router = APIRouter(prefix="/hotspots", tags=["hotspots"])


@router.get("/latest")
def latest_hotspots(
    city: str = Query(PILOT_CITY, min_length=1, max_length=120),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = load_latest_snapshot(db, city)
    if payload is None:
        raise HTTPException(
            status_code=404,
            detail=f"No hotspot snapshot is available for {city} yet.",
        )
    return add_freshness(payload)
