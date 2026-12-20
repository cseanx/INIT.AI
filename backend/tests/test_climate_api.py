"""API tests for Climate Intelligence endpoints, quotas, and fallback."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import User
from app.services.gemini_client import GeminiClient, GeminiError


@pytest.fixture()
def env(monkeypatch):
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = Session()
    user = User(
        email="analyst@init.ai",
        name="Analyst",
        password_hash="x",
        role="Climate Analyst",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = lambda: user
    monkeypatch.setattr(settings, "gemini_api_key", None)
    try:
        with TestClient(app) as client:
            yield client, db, user
    finally:
        app.dependency_overrides.clear()
        db.close()
        Base.metadata.drop_all(engine)


def _top_row(client: TestClient) -> dict:
    snapshot = client.get(
        "/api/hotspots/latest", params={"city": "Quezon City"}
    ).json()
    return max(snapshot["items"], key=lambda row: row["p90_lst"])


def test_ask_requires_authentication(env):
    client, _, _ = env
    app.dependency_overrides.pop(get_current_user)
    res = client.post("/api/climate/ask", json={"question": "Hottest barangays?"})
    assert res.status_code == 401
    status_res = client.get("/api/climate/status")
    assert status_res.status_code == 401


@pytest.mark.parametrize("question", ["", "   ", "x" * 1001])
def test_ask_validates_question(env, question):
    client, _, _ = env
    res = client.post("/api/climate/ask", json={"question": question})
    assert res.status_code == 422


def test_rules_fallback_answer_and_status(env):
    client, db, _ = env
    res = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "rules"
    assert body["fallbackReason"] == "gemini_not_configured"
    assert body["refused"] is False
    assert body["snapshotPeriodStart"]
    assert body["snapshotHash"]
    assert body["queriesRemaining"] == settings.climate_daily_query_limit - 1
    assert body["citations"][0]["kind"] == "snapshot"

    status = client.get("/api/climate/status").json()
    assert status["aiEnabled"] is False
    assert status["rulesFallback"] is True
    assert status["queriesUsedToday"] == 1
    assert status["geminiUsedToday"] == 0
    assert status["snapshotAvailable"] is True
    assert status["city"] == "Quezon City"


def test_gemini_answer_and_quota_accounting(env, monkeypatch):
    client, _, _ = env
    row = _top_row(client)
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")

    def fake_generate(self, **kwargs):
        return {
            "answer": f"{row['name']} is hottest at {row['p90_lst']}°C.",
            "citationIds": ["snapshot", f"barangay:{row['psgc']}"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    res = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "gemini"
    assert body["model"] == settings.gemini_model
    assert body["fallbackReason"] is None
    assert body["geminiRemaining"] == settings.climate_daily_gemini_limit - 1

    status = client.get("/api/climate/status").json()
    assert status["aiEnabled"] is True
    assert status["geminiUsedToday"] == 1
    assert status["queriesUsedToday"] == 1


def test_gemini_failure_refunds_slot_and_returns_rules(env, monkeypatch):
    client, _, _ = env
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")

    def fake_generate(self, **kwargs):
        raise GeminiError("provider unavailable")

    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    res = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "rules"
    assert body["fallbackReason"] == "gemini_unavailable"
    assert body["geminiRemaining"] == settings.climate_daily_gemini_limit

    status = client.get("/api/climate/status").json()
    assert status["geminiUsedToday"] == 0


def test_hard_refusal_does_not_consume_gemini_slot(env, monkeypatch):
    client, _, _ = env
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")

    def fail_generate(self, **kwargs):
        raise AssertionError("Gemini must not be called for hard refusals")

    monkeypatch.setattr(GeminiClient, "generate_json", fail_generate)
    res = client.post(
        "/api/climate/ask", json={"question": "How many residents are exposed?"}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["refused"] is True
    assert body["geminiRemaining"] == settings.climate_daily_gemini_limit
    assert body["queriesRemaining"] == settings.climate_daily_query_limit - 1
    assert client.get("/api/climate/status").json()["geminiUsedToday"] == 0


def test_gemini_daily_limit_falls_back_to_rules(env, monkeypatch):
    client, _, _ = env
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "climate_daily_gemini_limit", 0)

    def fail_generate(self, **kwargs):
        raise AssertionError("Gemini must not be called over quota")

    monkeypatch.setattr(GeminiClient, "generate_json", fail_generate)
    res = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "rules"
    assert body["fallbackReason"] == "gemini_daily_limit_reached"
    assert body["geminiRemaining"] == 0


def test_total_daily_query_limit_returns_429(env, monkeypatch):
    client, _, _ = env
    monkeypatch.setattr(settings, "climate_daily_query_limit", 1)

    first = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert first.status_code == 200
    second = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert second.status_code == 429
    assert second.json()["detail"]
    assert int(second.headers["Retry-After"]) > 0

    status = client.get("/api/climate/status").json()
    assert status["queriesUsedToday"] == 1
    assert status["queriesRemaining"] == 0
