"""Workspace preferences and pending-email account controls."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user
from app.api import account as account_module
from app.db.base import Base
from app.db.ensure import ensure_preference_columns
from app.db.session import get_db
from app.main import app
from app.models import User, UserPreference
from app.services.auth import hash_password


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = TestingSession()
    user = User(
        name="Maria Santos",
        email="analyst@init.ai",
        password_hash=hash_password("current-pass"),
        role="Climate Analyst",
        organization="Quezon City LGU",
        email_verified=True,
    )
    db.add(user)
    db.commit()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    monkeypatch.setattr(
        account_module,
        "send_email_change_verification",
        lambda *_args, **_kwargs: None,
    )
    try:
        with TestClient(app) as tc:
            yield tc, db, user
    finally:
        app.dependency_overrides.clear()
        db.close()


def test_preferences_defaults_and_round_trip(client):
    tc, _, _ = client
    res = tc.get("/api/preferences")
    assert res.status_code == 200
    data = res.json()
    assert data["theme"] == "system"
    assert data["default_landing"] == "dashboard"
    assert data["visual_effects"] == "auto"
    assert data["heatmap_layer"] == "surface"
    assert data["report_datasets"] == ["lst", "hotspots"]
    assert "methodology" in data["report_sections"]
    assert "sources" in data["report_sections"]

    patch = {
        "default_landing": "heatmap",
        "visual_effects": "lite",
        "reduce_motion": True,
        "heatmap_pass": "night",
        "heatmap_cadence": "weekly",
        "heatmap_borders": False,
        "report_type": "Canopy Assessment",
        "report_datasets": ["canopy"],
        "report_auto_priority_areas": True,
    }
    res = tc.put("/api/preferences", json=patch)
    assert res.status_code == 200
    saved = res.json()
    for key, value in patch.items():
        assert saved[key] == value

    reloaded = tc.get("/api/preferences").json()
    assert reloaded["default_landing"] == "heatmap"
    assert reloaded["report_datasets"] == ["canopy"]
    assert reloaded["reduce_motion"] is True


def test_preferences_rejects_unknown_option(client):
    tc, _, _ = client
    res = tc.put("/api/preferences", json={"heatmap_layer": "elevation"})
    assert res.status_code == 422


def test_older_sqlite_preferences_table_gains_new_columns():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text("DROP TABLE user_preferences"))
        connection.execute(
            text(
                """
                CREATE TABLE user_preferences (
                    id INTEGER PRIMARY KEY,
                    user_id INTEGER NOT NULL UNIQUE,
                    theme VARCHAR(20) NOT NULL DEFAULT 'system',
                    sidebar_collapsed BOOLEAN NOT NULL DEFAULT 0,
                    updated_at DATETIME
                )
                """
            )
        )
        connection.execute(
            text("INSERT INTO user_preferences (user_id, theme) VALUES (1, 'dark')")
        )

    ensure_preference_columns(engine)
    ensure_preference_columns(engine)

    with Session(engine) as db:
        pref = db.scalar(select(UserPreference))
        assert pref is not None
        assert pref.theme == "dark"
        assert pref.default_landing == "dashboard"
        assert pref.visual_effects == "auto"
        assert pref.reduce_motion is False
        assert pref.heatmap_layer == "surface"
        assert pref.heatmap_pass == "day"
        assert pref.heatmap_cadence == "daily"
        assert pref.heatmap_borders is True
        assert pref.report_type == "Heat Assessment"
        assert pref.report_datasets == ["lst", "hotspots"]
        assert "methodology" in pref.report_sections
        assert pref.report_auto_priority_areas is False


def test_pending_email_can_be_resent_and_cancelled(client):
    tc, _, _ = client
    assert tc.get("/api/account/email/pending").json() == {
        "new_email": None,
        "expires_at": None,
    }

    res = tc.post(
        "/api/account/email/request",
        json={
            "new_email": "new@init.ai",
            "current_password": "current-pass",
        },
    )
    assert res.status_code == 200
    pending = tc.get("/api/account/email/pending").json()
    assert pending["new_email"] == "new@init.ai"
    assert pending["expires_at"] is not None

    # A newer request supersedes the first pending address.
    res = tc.post(
        "/api/account/email/request",
        json={
            "new_email": "newer@init.ai",
            "current_password": "current-pass",
        },
    )
    assert res.status_code == 200
    assert tc.get("/api/account/email/pending").json()["new_email"] == "newer@init.ai"

    res = tc.delete("/api/account/email/pending")
    assert res.status_code == 200
    assert "cancelled" in res.json()["message"].lower()
    assert tc.get("/api/account/email/pending").json()["new_email"] is None
