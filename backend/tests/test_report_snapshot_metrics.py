"""Report creation must use the real snapshot, not client-supplied numbers."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import User


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    setup = TestingSession()
    user = User(email="t@init.ai", name="Tester", password_hash="x", role="Climate Analyst")
    setup.add(user)
    setup.commit()
    setup.refresh(user)
    setup.close()

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: user
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _body(city: str = "Quezon City") -> dict:
    return {
        "title": "Snapshot integrity report",
        "type": "Heat Assessment",
        "status": "ready",
        "city": city,
        "coverage": "Entire city",
        "periodStart": "2026-11-25",
        "periodEnd": "2026-12-02",
        "preparedBy": "Tester",
        "autoPriorityAreas": False,
        "datasets": ["lst", "hotspots"],
        "areas": ["Bagumbayan"],
        "sections": ["summary", "hotspots"],
        "recommendations": "Test recommendation",
        # Deliberately wrong client values; the API must replace them.
        "avgSurfaceTemp": 999,
        "peakTemp": 999,
        "criticalCount": 999,
    }


def test_create_report_uses_snapshot_metrics_and_provenance(client):
    snapshot = client.get("/api/hotspots/latest", params={"city": "Quezon City"}).json()
    response = client.post("/api/reports", json=_body())

    assert response.status_code == 201, response.text
    report = response.json()
    assert report["avgSurfaceTemp"] == snapshot["summary"]["mean_lst_c"]
    assert report["peakTemp"] == snapshot["items"][0]["p90_lst"]
    assert report["criticalCount"] == snapshot["summary"]["severity_counts"]["critical"]
    assert report["avgCanopy"] == snapshot["summary"]["canopy_mean_pct"]
    assert report["snapshotHash"] == snapshot["meta"]["snapshot_hash"]
    assert report["snapshotPeriodStart"] == snapshot["meta"]["period_start"]
    assert report["snapshotMethodVersion"] == snapshot["meta"]["method_version"]


def test_update_report_recomputes_metrics_and_ignores_client_numbers(client):
    created = client.post("/api/reports", json=_body()).json()
    snapshot = client.get("/api/hotspots/latest", params={"city": "Quezon City"}).json()

    response = client.put(
        f"/api/reports/{created['id']}",
        json={"avgSurfaceTemp": 999, "recommendations": "Updated"},
    )

    assert response.status_code == 200, response.text
    report = response.json()
    assert report["avgSurfaceTemp"] == snapshot["summary"]["mean_lst_c"]
    assert report["snapshotHash"] == snapshot["meta"]["snapshot_hash"]


def test_create_report_pins_period_to_snapshot(client):
    snapshot = client.get("/api/hotspots/latest", params={"city": "Quezon City"}).json()
    body = _body()
    body["periodStart"] = "2020-01-01"
    body["periodEnd"] = "2020-01-02"

    response = client.post("/api/reports", json=body)

    assert response.status_code == 201, response.text
    report = response.json()
    assert report["periodStart"] == snapshot["meta"]["period_start"]
    assert report["periodEnd"] == snapshot["meta"]["period_end"]


def test_ncr_city_gets_its_own_snapshot_metrics(client):
    response = client.post("/api/reports", json=_body("Manila"))
    snapshot = client.get(
        "/api/hotspots/latest", params={"city": "Manila"}
    ).json()

    assert response.status_code == 201, response.text
    report = response.json()
    assert report["avgSurfaceTemp"] == snapshot["summary"]["mean_lst_c"]
    assert report["peakTemp"] == snapshot["items"][0]["p90_lst"]
    assert report["snapshotHash"] == snapshot["meta"]["snapshot_hash"]


def test_oriental_mindoro_lgu_gets_its_own_snapshot_metrics(client):
    response = client.post("/api/reports", json=_body("Calapan City"))
    snapshot = client.get(
        "/api/hotspots/latest", params={"city": "Calapan City"}
    ).json()

    assert response.status_code == 201, response.text
    report = response.json()
    assert report["avgSurfaceTemp"] == snapshot["summary"]["mean_lst_c"]
    assert report["peakTemp"] == snapshot["items"][0]["p90_lst"]
    assert report["snapshotHash"] == snapshot["meta"]["snapshot_hash"]
    assert report["snapshotMethodVersion"] == "om-8day-v1"


def test_city_outside_pilot_areas_gets_no_borrowed_metrics(client):
    response = client.post("/api/reports", json=_body("Cebu City"))

    assert response.status_code == 201, response.text
    report = response.json()
    assert report["avgSurfaceTemp"] is None
    assert report["peakTemp"] is None
    assert report["snapshotHash"] is None
