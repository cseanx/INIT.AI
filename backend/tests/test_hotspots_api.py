"""API tests for the real Quezon City hotspot snapshot endpoint."""

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import HotspotSnapshot


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app), TestingSession
    finally:
        app.dependency_overrides.clear()


def test_serves_bundled_qc_snapshot_when_database_is_empty(client):
    http, _ = client
    response = http.get("/api/hotspots/latest", params={"city": "Quezon City"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["meta"]["storage"] == "bundled"
    assert payload["meta"]["city"] == "Quezon City"
    assert payload["meta"]["hotspot_count"] == len(payload["items"]) > 0
    assert payload["items"][0]["p90_lst"] > 0


def test_serves_bundled_snapshot_for_every_ncr_city(client):
    http, _ = client
    response = http.get("/api/hotspots/latest", params={"city": "Manila"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["meta"]["city"] == "Manila"
    assert payload["meta"]["storage"] == "bundled"
    assert len(payload["barangays"]) == 897


def test_serves_bundled_snapshot_for_oriental_mindoro_lgu(client):
    http, _ = client
    response = http.get("/api/hotspots/latest", params={"city": "Calapan City"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["meta"]["city"] == "Calapan City"
    assert payload["meta"]["province"] == "Oriental Mindoro"
    assert payload["meta"]["storage"] == "bundled"
    assert len(payload["barangays"]) == 62


def test_overview_matches_every_latest_snapshot(client):
    http, TestingSession = client
    with TestingSession() as db:
        for day, digest in ((30, "a" * 64), (31, "b" * 64)):
            period = f"2026-12-{day - 20}"
            db.add(
                HotspotSnapshot(
                    city="Quezon City",
                    period_start=period,
                    period_end=period,
                    generated_at=datetime(2026, 12, day, tzinfo=timezone.utc),
                    source="test",
                    method_version="test-v1",
                    payload=_pinned_test_payload(period, period, digest),
                )
            )
        db.commit()

    response = http.get("/api/hotspots/overview")
    assert response.status_code == 200
    assert "s-maxage" in response.headers["cache-control"]
    overview = response.json()
    assert overview["format"] == "atlas-overview-v1"
    assert len(overview["cities"]) == 32

    for entry in overview["cities"]:
        latest = http.get(
            "/api/hotspots/latest", params={"city": entry["city"]}
        ).json()
        assert entry["summary"] == latest["summary"]
        assert entry["meta"]["snapshot_hash"] == latest["meta"]["snapshot_hash"]
        assert entry["rows"] == [
            [row.get(field) for field in overview["row_fields"]]
            for row in latest["barangays"]
        ]
    quezon = next(c for c in overview["cities"] if c["city"] == "Quezon City")
    assert quezon["meta"]["snapshot_hash"] == "b" * 64


def test_errors_are_not_cached(client):
    http, _ = client
    response = http.get("/api/hotspots/latest", params={"city": "Cebu City"})
    assert response.status_code == 404
    assert "cache-control" not in response.headers


def test_rejects_city_outside_pilot_areas(client):
    http, _ = client
    response = http.get("/api/hotspots/latest", params={"city": "Cebu City"})

    assert response.status_code == 404
    assert "Cebu City" in response.json()["detail"]


def test_prefers_newest_database_snapshot(client):
    http, TestingSession = client
    with TestingSession() as db:
        db.add(
            HotspotSnapshot(
                city="Quezon City",
                period_start="2026-11-25",
                period_end="2026-12-02",
                generated_at=datetime.now(timezone.utc),
                source="test",
                method_version="test-v1",
                payload={
                    "meta": {
                        "city": "Quezon City",
                        "period_start": "2026-11-25",
                        "period_end": "2026-12-02",
                        "hotspot_count": 0,
                        "summary_version": "qc-summary-v1",
                        "method_version": "test-v1",
                        "snapshot_hash": "a" * 64,
                    },
                    "summary": {
                        "summary_version": "qc-summary-v1",
                        "barangay_count": 0,
                        "with_data_count": 0,
                        "no_data_count": 0,
                        "hotspot_count": 0,
                        "mean_lst_c": 0,
                        "mean_p90_c": 0,
                        "median_p90_c": 0,
                        "canopy_mean_pct": 0,
                        "built_mean_pct": 0,
                        "tree_area_ha": 0,
                        "severity_counts": {
                            "critical": 0,
                            "high": 0,
                            "moderate": 0,
                            "low": 0,
                        },
                        "land_cover": [],
                        "thresholds": {},
                        "previous": None,
                        "exposure": None,
                        "exposure_note": "not available",
                    },
                    "barangays": [],
                    "items": [],
                    "recommendations": [],
                },
            )
        )
        db.commit()

    response = http.get("/api/hotspots/latest", params={"city": "Quezon City"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["meta"]["storage"] == "database"
    assert payload["meta"]["period_start"] == "2026-11-25"


def _pinned_test_payload(period_start: str, period_end: str, snapshot_hash: str) -> dict:
    return {
        "meta": {
            "city": "Quezon City",
            "period_start": period_start,
            "period_end": period_end,
            "hotspot_count": 0,
            "summary_version": "qc-summary-v1",
            "method_version": "test-v1",
            "snapshot_hash": snapshot_hash,
        },
        "summary": {
            "summary_version": "qc-summary-v1",
            "barangay_count": 0,
            "with_data_count": 0,
            "no_data_count": 0,
            "hotspot_count": 0,
            "mean_lst_c": 0,
            "mean_p90_c": 0,
            "median_p90_c": 0,
            "canopy_mean_pct": 0,
            "built_mean_pct": 0,
            "tree_area_ha": 0,
            "severity_counts": {"critical": 0, "high": 0, "moderate": 0, "low": 0},
            "land_cover": [],
            "thresholds": {},
            "previous": None,
            "exposure": None,
            "exposure_note": "not available",
        },
        "barangays": [],
        "items": [],
        "recommendations": [],
    }


def test_pinned_snapshot_hash_returns_matching_older_snapshot(client):
    http, TestingSession = client
    older_hash = "a" * 64
    newer_hash = "b" * 64
    with TestingSession() as db:
        db.add_all(
            [
                HotspotSnapshot(
                    city="Quezon City",
                    period_start="2026-11-17",
                    period_end="2026-11-24",
                    generated_at=datetime(2026, 12, 30, tzinfo=timezone.utc),
                    source="test",
                    method_version="test-v1",
                    payload=_pinned_test_payload(
                        "2026-11-17", "2026-11-24", older_hash
                    ),
                ),
                HotspotSnapshot(
                    city="Quezon City",
                    period_start="2026-11-25",
                    period_end="2026-12-02",
                    generated_at=datetime(2026, 12, 31, tzinfo=timezone.utc),
                    source="test",
                    method_version="test-v1",
                    payload=_pinned_test_payload(
                        "2026-11-25", "2026-12-02", newer_hash
                    ),
                ),
            ]
        )
        db.commit()

    latest = http.get("/api/hotspots/latest", params={"city": "Quezon City"})
    assert latest.status_code == 200
    assert latest.json()["meta"]["snapshot_hash"] == newer_hash

    pinned = http.get(
        "/api/hotspots/latest",
        params={"city": "Quezon City", "snapshot_hash": older_hash},
    )
    assert pinned.status_code == 200
    payload = pinned.json()
    assert payload["meta"]["snapshot_hash"] == older_hash
    assert payload["meta"]["period_start"] == "2026-11-17"
    assert payload["meta"]["storage"] == "database"

    missing = http.get(
        "/api/hotspots/latest",
        params={"city": "Quezon City", "snapshot_hash": "c" * 64},
    )
    assert missing.status_code == 404
    assert "matching" in missing.json()["detail"]
