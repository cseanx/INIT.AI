"""API tests for tracked mitigation interventions."""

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
from app.models import MitigationProject, Report, User


@pytest.fixture()
def env():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = TestingSession()

    admin = User(
        email="admin-mit@init.ai",
        name="Admin",
        password_hash="x",
        role="LGU Administrator",
    )
    analyst = User(
        email="analyst-mit@init.ai",
        name="Analyst",
        password_hash="x",
        role="Climate Analyst",
    )
    other = User(
        email="other-mit@init.ai",
        name="Other",
        password_hash="x",
        role="Field Coordinator",
    )
    db.add_all([admin, analyst, other])
    db.flush()
    qc_report = Report(
        title="QC Heat Assessment",
        type="Heat Assessment",
        status="ready",
        city="Quezon City",
        coverage="Entire city",
        created_by_id=analyst.id,
    )
    manila_report = Report(
        title="Manila Heat Assessment",
        type="Heat Assessment",
        status="ready",
        city="Manila",
        coverage="Entire city",
        created_by_id=analyst.id,
    )
    db.add_all([qc_report, manila_report])
    db.commit()
    db.refresh(qc_report)
    db.refresh(manila_report)

    current = {"user": analyst}

    def override_get_db():
        yield db

    def override_current_user():
        return current["user"]

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_current_user
    try:
        with TestClient(app) as client:
            yield (
                client,
                db,
                current,
                {
                    "admin": admin,
                    "analyst": analyst,
                    "other": other,
                    "qc_report": qc_report,
                    "manila_report": manila_report,
                },
            )
    finally:
        app.dependency_overrides.clear()
        db.close()
        Base.metadata.drop_all(engine)


def _body(report_id: int | None = None) -> dict:
    body = {
        "title": "Expand tree canopy along Lourdes streets",
        "city": "Quezon City",
        "barangay": "Lourdes",
        "category": "tree-canopy",
        "status": "planned",
        "budgetPhp": 1_250_000,
        "notes": "Street-tree pits and pocket park.",
    }
    if report_id is not None:
        body["reportId"] = report_id
    return body


def test_create_list_update_and_delete_tracked_project(env):
    client, db, _, data = env
    created = client.post("/api/mitigation/projects", json=_body(report_id=data["qc_report"].id))
    assert created.status_code == 201, created.text
    project = created.json()
    assert project["barangay"] == "Lourdes"
    assert project["psgc"] == "1381300054"
    assert project["status"] == "planned"
    assert project["budgetPhp"] == 1_250_000
    assert project["reportId"] == data["qc_report"].id
    assert project["reportTitle"] == "QC Heat Assessment"
    assert project["ownerId"] == data["analyst"].id
    assert project["ownerName"] == "Analyst"

    listed = client.get("/api/mitigation/projects", params={"city": "Quezon City"})
    assert listed.status_code == 200
    assert [row["id"] for row in listed.json()] == [project["id"]]
    by_report = client.get(
        "/api/mitigation/projects", params={"reportId": data["qc_report"].id}
    )
    assert len(by_report.json()) == 1
    assert client.get(
        "/api/mitigation/projects", params={"city": "Manila"}
    ).json() == []

    updated = client.patch(
        f"/api/mitigation/projects/{project['id']}",
        json={"status": "in_progress", "budgetPhp": 1_500_000},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["status"] == "in_progress"
    assert updated.json()["budgetPhp"] == 1_500_000

    completed = client.patch(
        f"/api/mitigation/projects/{project['id']}",
        json={"status": "completed", "reportId": None},
    )
    assert completed.status_code == 200, completed.text
    assert completed.json()["status"] == "completed"
    assert completed.json()["reportId"] is None
    assert completed.json()["reportTitle"] is None

    deleted = client.delete(f"/api/mitigation/projects/{project['id']}")
    assert deleted.status_code == 204, deleted.text
    assert db.query(MitigationProject).count() == 0


def test_owner_admin_and_other_permissions(env):
    client, _, current, data = env
    created = client.post("/api/mitigation/projects", json=_body()).json()
    project_id = created["id"]

    current["user"] = data["other"]
    assert client.get("/api/mitigation/projects").status_code == 200
    assert client.patch(
        f"/api/mitigation/projects/{project_id}", json={"status": "completed"}
    ).status_code == 403
    assert client.delete(f"/api/mitigation/projects/{project_id}").status_code == 403

    current["user"] = data["admin"]
    assert client.patch(
        f"/api/mitigation/projects/{project_id}", json={"status": "completed"}
    ).status_code == 200

    current["user"] = data["analyst"]
    assert client.delete(f"/api/mitigation/projects/{project_id}").status_code == 204


@pytest.mark.parametrize(
    "overrides",
    [
        {"city": "Cebu City"},
        {"barangay": "Not A Real Barangay"},
        {"psgc": "9999999999"},
        {"status": "paused"},
        {"category": "unknown"},
        {"budgetPhp": -1},
        {"budgetPhp": "not-a-number"},
        {"reportId": 9999},
    ],
)
def test_rejects_invalid_project_input(env, overrides):
    client, _, _, _ = env
    body = _body()
    body.update(overrides)
    response = client.post("/api/mitigation/projects", json=body)
    assert response.status_code == 422, response.text


def test_create_tracked_project_for_oriental_mindoro_lgu(env):
    client, _, _, _ = env
    body = _body()
    body.update(
        {
            "city": "Calapan City",
            "barangay": "Buhuan",
            "notes": "Pilot shade intervention in Calapan City.",
        }
    )
    created = client.post("/api/mitigation/projects", json=body)
    assert created.status_code == 201, created.text
    project = created.json()
    assert project["city"] == "Calapan City"
    assert project["barangay"] == "Buhuan"
    assert project["psgc"]
    listed = client.get("/api/mitigation/projects", params={"city": "Calapan City"})
    assert listed.status_code == 200
    assert any(row["id"] == project["id"] for row in listed.json())


def test_rejects_linked_report_from_another_city_and_city_change(env):
    client, _, _, data = env
    response = client.post(
        "/api/mitigation/projects",
        json=_body(report_id=data["manila_report"].id),
    )
    assert response.status_code == 422
    assert "same city" in response.json()["detail"]

    created = client.post("/api/mitigation/projects", json=_body()).json()
    changed = client.patch(
        f"/api/mitigation/projects/{created['id']}",
        json={"city": "Manila"},
    )
    assert changed.status_code == 422
    assert "City cannot be changed" in changed.json()["detail"]
