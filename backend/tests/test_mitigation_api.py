"""API tests for real, user-created mitigation projects."""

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
from app.models import MitigationProject, User


@pytest.fixture()
def client():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    with TestingSession() as db:
        analyst = User(
            email="analyst@init.ai",
            name="Analyst",
            password_hash="x",
            role="Climate Analyst",
        )
        other = User(
            email="other@init.ai",
            name="Other",
            password_hash="x",
            role="Climate Analyst",
        )
        admin = User(
            email="admin@init.ai",
            name="Admin",
            password_hash="x",
            role="LGU Administrator",
        )
        db.add_all([analyst, other, admin])
        db.commit()
        db.refresh(analyst)
        db.refresh(other)
        db.refresh(admin)

    state = {"user": analyst}

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    try:
        yield TestClient(app), state, TestingSession
    finally:
        app.dependency_overrides.clear()


def _body() -> dict:
    return {
        "city": "Quezon City",
        "psgc": "1381300004",
        "barangayName": "Aurora",
        "category": "tree-canopy",
        "title": "Expand tree canopy in Aurora",
        "description": "Plant native shade trees along the main corridor.",
        "status": "Proposed",
        "owner": "QC Parks",
        "budgetPhp": 1500000,
        "targetAreaHa": 13,
        "progressPct": 0,
        "startDate": "2027-01-15",
        "targetDate": "2027-06-30",
        "projectedCoolingC": None,
        "coolingMethod": None,
    }


def test_create_list_update_and_delete_project(client):
    http, _, _ = client
    created = http.post("/api/mitigation", json=_body())

    assert created.status_code == 201, created.text
    project = created.json()
    assert project["barangayName"] == "Aurora"
    assert project["budgetPhp"] == 1500000
    assert project["progressPct"] == 0

    listed = http.get("/api/mitigation", params={"city": "Quezon City"})
    assert listed.status_code == 200
    assert [row["id"] for row in listed.json()] == [project["id"]]

    updated = http.put(
        f"/api/mitigation/{project['id']}",
        json={"status": "In Progress", "progressPct": 40, "owner": "QC Engineering"},
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "In Progress"
    assert updated.json()["progressPct"] == 40

    deleted = http.delete(f"/api/mitigation/{project['id']}")
    assert deleted.status_code == 204
    assert http.get("/api/mitigation").json() == []


def test_other_analyst_cannot_edit_but_admin_can(client):
    http, state, TestingSession = client
    project = http.post("/api/mitigation", json=_body()).json()

    with TestingSession() as db:
        other = db.query(User).filter(User.email == "other@init.ai").one()
        admin = db.query(User).filter(User.email == "admin@init.ai").one()

    state["user"] = other
    denied = http.put(
        f"/api/mitigation/{project['id']}",
        json={"progressPct": 10},
    )
    assert denied.status_code == 403

    state["user"] = admin
    allowed = http.put(
        f"/api/mitigation/{project['id']}",
        json={"progressPct": 10},
    )
    assert allowed.status_code == 200
    assert allowed.json()["progressPct"] == 10


def test_legacy_seeded_projects_are_not_served(client):
    http, _, TestingSession = client
    with TestingSession() as db:
        db.add(
            MitigationProject(
                city="Quezon City",
                barangay_label="Payatas",
                category="tree-canopy",
                title="Seeded demo project",
                description="legacy",
                status="Proposed",
                progress_pct=0,
            )
        )
        db.commit()

    assert http.get("/api/mitigation").json() == []
