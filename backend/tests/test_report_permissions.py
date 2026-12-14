"""Authorization tests for report mutations.

Only the report owner or an LGU Administrator may edit, delete, or record an
attestation. Ownership is assigned server-side and cannot be changed by a
client. Runs on in-memory SQLite with auth overridden.
"""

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
from app.models import Report, User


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
        email="admin@init.ai",
        name="Admin",
        password_hash="x",
        role="LGU Administrator",
    )
    analyst = User(
        email="analyst@init.ai",
        name="Analyst",
        password_hash="x",
        role="Climate Analyst",
    )
    other = User(
        email="field@init.ai",
        name="Field",
        password_hash="x",
        role="Field Coordinator",
    )
    db.add_all([admin, analyst, other])
    db.flush()

    owned = Report(
        title="Analyst report",
        type="Heat Assessment",
        status="ready",
        city="Quezon City",
        coverage="Entire city",
        created_by_id=analyst.id,
        generated_at=None,
    )
    legacy = Report(
        title="Legacy report",
        type="Heat Assessment",
        status="ready",
        city="Quezon City",
        coverage="Entire city",
        created_by_id=None,
    )
    db.add_all([owned, legacy])
    db.commit()
    db.refresh(owned)
    db.refresh(legacy)

    current = {"user": analyst}

    def override_get_db():
        yield db

    def override_current_user():
        return current["user"]

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_current_user
    try:
        with TestClient(app) as client:
            yield client, current, {"owned": owned, "legacy": legacy}, {
                "admin": admin,
                "analyst": analyst,
                "other": other,
            }
    finally:
        app.dependency_overrides.clear()
        db.close()


def _create_body() -> dict:
    return {
        "title": "New report",
        "type": "Heat Assessment",
        "status": "ready",
        "city": "Quezon City",
        "coverage": "Entire city",
        "datasets": ["lst"],
        "sections": ["summary"],
    }


def _attestation_body(client: TestClient, report_id: int) -> dict:
    message = client.get(f"/api/reports/{report_id}/attestation-message").json()
    return {
        "reportHash": message["hash"],
        "txHash": "66a6900a24fa4851a5730352af35e1bf5ca8e963ee2fb6d712e7202fd75318f6",
        "contractId": "CCAVDEWZ4K46CNDZQNHWJMNDFXIU4257EVB7HO62Z7OEPCL24RO2NRX3",
        "network": "testnet",
        "wallet": "GBBU32EB3VNOIGDS6GUJ6JWWONQ6NP73BRG6IVE5D4BV3LCTYEJJFAHY",
    }


def test_create_assigns_owner_and_ignores_client_owner(env):
    client, _, _, users = env
    body = _create_body()
    body["createdById"] = users["other"].id
    body["ownerId"] = users["other"].id

    res = client.post("/api/reports", json=body)

    assert res.status_code == 201, res.text
    created = res.json()
    assert created["ownerId"] == users["analyst"].id
    assert created["ownerName"] == "Analyst"


def test_non_owner_cannot_update_delete_or_attest(env):
    client, current, reports, users = env
    report_id = reports["owned"].id

    current["user"] = users["other"]
    assert client.put(f"/api/reports/{report_id}", json={"title": "Hijacked"}).status_code == 403
    assert client.delete(f"/api/reports/{report_id}").status_code == 403
    assert (
        client.post(
            f"/api/reports/{report_id}/attestation",
            json=_attestation_body(client, report_id),
        ).status_code
        == 403
    )


def test_owner_can_update_and_delete(env):
    client, current, reports, users = env
    report_id = reports["owned"].id
    current["user"] = users["analyst"]

    updated = client.put(f"/api/reports/{report_id}", json={"title": "Updated"})
    assert updated.status_code == 200, updated.text
    assert updated.json()["title"] == "Updated"

    deleted = client.delete(f"/api/reports/{report_id}")
    assert deleted.status_code == 204, deleted.text


def test_admin_can_update_any_owned_or_legacy_report(env):
    client, current, reports, users = env
    current["user"] = users["admin"]

    for key in ("owned", "legacy"):
        res = client.put(
            f"/api/reports/{reports[key].id}",
            json={"title": f"Admin edited {key}"},
        )
        assert res.status_code == 200, res.text


def test_legacy_unowned_report_is_admin_only(env):
    client, current, reports, users = env
    current["user"] = users["analyst"]

    assert (
        client.put(f"/api/reports/{reports['legacy'].id}", json={"title": "Nope"}).status_code
        == 403
    )
    assert client.delete(f"/api/reports/{reports['legacy'].id}").status_code == 403


def test_owner_cannot_be_transferred_via_update(env):
    client, current, reports, users = env
    current["user"] = users["analyst"]
    report_id = reports["owned"].id

    res = client.put(
        f"/api/reports/{report_id}",
        json={"createdById": users["other"].id, "ownerId": users["other"].id},
    )

    assert res.status_code == 200, res.text
    assert res.json()["ownerId"] == users["analyst"].id


def test_reads_remain_public(env):
    client, _, reports, _ = env

    # No session cookie is involved; report reads intentionally stay public.
    res = client.get(f"/api/reports/{reports['owned'].id}")
    assert res.status_code == 200, res.text
