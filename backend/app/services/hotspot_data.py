"""Read and summarize the latest real hotspot snapshot.

The snapshot job writes every barangay, a city summary, and mitigation
recommendations. This module is the single server-side reader for that data,
so the API and report builder cannot accidentally fall back to demo rows.
"""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import HotspotSnapshot
from app.services.pilot_areas import (
    CITY_PSGC,
    PILOT_CITIES,
    bundled_snapshot_path,
    is_pilot_city,
    place_filter,
)

PILOT_CITY = "Quezon City"
STALE_AFTER_DAYS = 21
OVERVIEW_FORMAT = "atlas-overview-v1"
# Column order of the compact overview rows. The frontend checks this list
# before decoding, so append here and in src/services/api.ts together.
OVERVIEW_ROW_FIELDS: tuple[str, ...] = (
    "psgc",
    "name",
    "p90_lst",
    "severity",
    "tree_cover_pct",
    "built_pct",
    "sample_confidence",
    "priority",
    "driver",
    "area",
    "population",
)
BUNDLED_SNAPSHOT = (
    Path(__file__).resolve().parents[1] / "data" / "hotspots_qc_latest.json"
)


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def add_freshness(payload: dict[str, Any], today: date | None = None) -> dict[str, Any]:
    """Annotate the response with data age without mutating stored payloads."""
    meta = dict(payload.get("meta") or {})
    period_end = _parse_date(meta.get("period_end"))
    current = today or datetime.now(UTC).date()
    age = (current - period_end).days if period_end is not None else None
    meta["data_age_days"] = age
    meta["stale_after_days"] = STALE_AFTER_DAYS
    meta["is_stale"] = age is not None and age > STALE_AFTER_DAYS
    result = dict(payload)
    result["meta"] = meta
    return result


def _complete_payload(payload: dict[str, Any], storage: str) -> dict[str, Any] | None:
    meta = dict(payload.get("meta") or {})
    # Old v1 rows did not include every barangay or a city summary.
    if meta.get("summary_version") and payload.get("summary"):
        meta["storage"] = storage
        payload = dict(payload)
        payload["meta"] = meta
        return payload
    return None


def _generated_at(payload: dict[str, Any]) -> datetime:
    raw = (payload.get("meta") or {}).get("generated_at")
    if not raw:
        return datetime.min.replace(tzinfo=UTC)
    try:
        value = datetime.fromisoformat(str(raw))
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    except ValueError:
        return datetime.min.replace(tzinfo=UTC)


def _database_payload(snapshot: HotspotSnapshot) -> dict[str, Any] | None:
    payload = dict(snapshot.payload)
    meta = dict(payload.get("meta") or {})
    if not meta.get("summary_version") or not payload.get("summary"):
        return None
    if not meta.get("generated_at") and snapshot.generated_at is not None:
        meta["generated_at"] = snapshot.generated_at.isoformat()
    meta["storage"] = "database"
    payload["meta"] = meta
    return payload


def _bundled_payload(city: str) -> dict[str, Any] | None:
    bundled_path = bundled_snapshot_path(city)
    if bundled_path is None or not bundled_path.exists():
        # Backwards-compatible fallback for older checkouts with only QC data.
        if city == PILOT_CITY and BUNDLED_SNAPSHOT.exists():
            bundled_path = BUNDLED_SNAPSHOT
        else:
            bundled_path = None
    if bundled_path is None or not bundled_path.exists():
        return None
    return _complete_payload(
        json.loads(bundled_path.read_text(encoding="utf-8")), "bundled"
    )


def load_latest_snapshot(
    db: Session,
    city: str = PILOT_CITY,
    snapshot_hash: str | None = None,
) -> dict[str, Any] | None:
    """Return the newest complete snapshot for any pilot LGU, else None.

    When ``snapshot_hash`` is supplied, return only the stored snapshot that
    matches that pinned hash (database history or bundled file), never a newer
    snapshot. Reports use this so their figures stay aligned with the
    provenance pinned at save time.
    """
    if not is_pilot_city(city):
        return None

    if snapshot_hash:
        rows = db.scalars(
            select(HotspotSnapshot)
            .where(place_filter(HotspotSnapshot, city))
            .order_by(HotspotSnapshot.generated_at.desc())
        ).all()
        for snapshot in rows:
            payload = _database_payload(snapshot)
            if payload is not None and (
                (payload.get("meta") or {}).get("snapshot_hash") == snapshot_hash
            ):
                return payload
        bundled = _bundled_payload(city)
        if bundled is not None and (
            (bundled.get("meta") or {}).get("snapshot_hash") == snapshot_hash
        ):
            return bundled
        return None

    snapshot = db.scalars(
        select(HotspotSnapshot)
        .where(place_filter(HotspotSnapshot, city))
        .order_by(HotspotSnapshot.generated_at.desc())
        .limit(1)
    ).first()
    return _newest_payload(city, snapshot)


def _newest_payload(
    city: str, snapshot: HotspotSnapshot | None
) -> dict[str, Any] | None:
    """Pick the newer of the latest stored snapshot and the bundled file."""
    candidate = _database_payload(snapshot) if snapshot is not None else None
    bundled = _bundled_payload(city)
    if bundled is not None and (
        candidate is None or _generated_at(bundled) > _generated_at(candidate)
    ):
        candidate = bundled
    return candidate


def load_overview(db: Session) -> dict[str, Any]:
    """Every pilot LGU's latest snapshot, reduced to what the Heat Map overview
    draws. Selection matches ``load_latest_snapshot``; severity stays relative
    to each LGU because rows are copied, never re-ranked.
    """
    newest = (
        select(
            HotspotSnapshot.city_psgc.label("city_psgc"),
            func.max(HotspotSnapshot.generated_at).label("generated_at"),
        )
        .where(HotspotSnapshot.city_psgc.in_(tuple(CITY_PSGC.values())))
        .group_by(HotspotSnapshot.city_psgc)
        .subquery()
    )
    stored = {
        snapshot.city: snapshot
        for snapshot in db.scalars(
            select(HotspotSnapshot).join(
                newest,
                (HotspotSnapshot.city_psgc == newest.c.city_psgc)
                & (HotspotSnapshot.generated_at == newest.c.generated_at),
            )
        )
    }

    cities: list[dict[str, Any]] = []
    for city in PILOT_CITIES:
        payload = _newest_payload(city, stored.get(city))
        if payload is None:
            continue
        meta = payload["meta"]
        cities.append(
            {
                "city": city,
                "meta": {
                    "period_start": meta.get("period_start"),
                    "period_end": meta.get("period_end"),
                    "snapshot_hash": meta.get("snapshot_hash"),
                },
                "summary": payload["summary"],
                "rows": [
                    [row.get(field) for field in OVERVIEW_ROW_FIELDS]
                    for row in payload.get("barangays") or []
                ],
            }
        )
    return {
        "format": OVERVIEW_FORMAT,
        "row_fields": list(OVERVIEW_ROW_FIELDS),
        "cities": cities,
    }


def report_metrics(payload: dict[str, Any]) -> dict[str, Any]:
    """Real report numbers and provenance from the snapshot.

    The report hash still covers the report content only; provenance is
    stored alongside it so the UI can show which snapshot produced the
    numbers without changing the existing canonical-v1 contract.
    """
    meta = payload.get("meta") or {}
    summary = payload.get("summary") or {}
    items = payload.get("items") or []
    peak = max(items, key=lambda item: item.get("p90_lst") or -999, default=None)

    return {
        "avg_surface_temp": summary.get("mean_lst_c"),
        "peak_temp": peak.get("p90_lst") if peak else None,
        "peak_area": peak.get("name") if peak else None,
        "critical_count": (summary.get("severity_counts") or {}).get("critical"),
        "high_count": (summary.get("severity_counts") or {}).get("high"),
        "moderate_count": (summary.get("severity_counts") or {}).get("moderate"),
        "avg_canopy": summary.get("canopy_mean_pct"),
        "mitigation_projects": len(payload.get("recommendations") or []),
        "snapshot_hash": meta.get("snapshot_hash"),
        "snapshot_period_start": meta.get("period_start"),
        "snapshot_period_end": meta.get("period_end"),
        "snapshot_method_version": meta.get("method_version"),
        "snapshot_generated_at": (
            datetime.fromisoformat(meta["generated_at"])
            if meta.get("generated_at")
            else None
        ),
    }
