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
from app.models import Report, ReportAttestation, User
from app.services.gemini_client import GeminiClient, GeminiError
from app.services.report_hash import attestation_hash


def _top_snapshot_barangay(client: TestClient) -> dict:
    snapshot = client.get(
        "/api/hotspots/latest", params={"city": "Quezon City"}
    ).json()
    rows = [row for row in snapshot["barangays"] if row.get("p90_lst") is not None]
    return sorted(
        rows,
        key=lambda row: (
            -float(row["p90_lst"]),
            -float(row.get("population") or 0),
            str(row.get("name") or "").lower(),
        ),
    )[0]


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
    assert status["storedReportCount"] == 0

    db.add(
        Report(
            title="QC Heat Summary",
            type="Heat Assessment",
            status="ready",
            city="Quezon City",
        )
    )
    db.commit()
    assert client.get("/api/climate/status").json()["storedReportCount"] == 1


def test_report_citations_serialize_report_link_and_only_current_proof(env):
    client, db, _ = env
    report = Report(
        id=7,
        title="Q3 Heat Summary",
        type="Quarterly Summary",
        status="ready",
        city="Quezon City",
        coverage="Entire city",
        period_start="2026-07-01",
        period_end="2026-07-31",
        prepared_by="Maria Santos",
        recommendations="Prioritize tree planting.",
    )
    db.add(report)
    db.flush()
    contract = "C" + "A" * 55
    wallet = "G" + "B" * 55
    db.add(
        ReportAttestation(
            report_id=7,
            stellar_hash="0" * 64,
            tx_hash="a" * 64,
            contract_id=contract,
            network="testnet",
            wallet=wallet,
            status="confirmed",
        )
    )
    db.commit()

    question = {"question": "What did the Q3 Heat Summary report conclude?"}
    first = client.post("/api/climate/ask", json=question)
    assert first.status_code == 200, first.text
    citation = next(
        item for item in first.json()["citations"] if item["kind"] == "report"
    )
    assert citation["reportId"] == 7
    assert citation["attested"] is False
    assert citation["txHash"] is None
    assert citation["explorerUrl"] is None

    current_tx = "b" * 64
    db.add(
        ReportAttestation(
            report_id=7,
            stellar_hash=attestation_hash(report),
            tx_hash=current_tx,
            contract_id=contract,
            network="testnet",
            wallet=wallet,
            status="confirmed",
        )
    )
    db.commit()
    second = client.post("/api/climate/ask", json=question)
    assert second.status_code == 200, second.text
    citation = next(
        item for item in second.json()["citations"] if item["kind"] == "report"
    )
    assert citation["reportId"] == 7
    assert citation["attested"] is True
    assert citation["txHash"] == current_tx
    assert citation["network"] == "testnet"
    assert citation["explorerUrl"] == (
        f"https://stellar.expert/explorer/testnet/tx/{current_tx}"
    )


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
        "/api/climate/ask", json={"question": "What is the air temperature right now?"}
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


def test_climate_supports_another_ncr_city(env):
    client, _, _ = env
    status = client.get("/api/climate/status", params={"city": "Manila"})
    assert status.status_code == 200, status.text
    data = status.json()
    assert data["city"] == "Manila"
    assert data["snapshotAvailable"] is True
    assert data["periodStart"]

    res = client.post(
        "/api/climate/ask",
        json={"question": "What are the hottest barangays?", "city": "Manila"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "rules"
    assert "Manila" in body["answer"]
    assert "Quezon City" not in body["answer"]


def test_climate_supports_oriental_mindoro_lgu(env):
    client, _, _ = env
    status = client.get("/api/climate/status", params={"city": "Calapan City"})
    assert status.status_code == 200, status.text
    data = status.json()
    assert data["city"] == "Calapan City"
    assert data["snapshotAvailable"] is True

    res = client.post(
        "/api/climate/ask",
        json={"question": "What are the hottest barangays?", "city": "Calapan City"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["source"] == "rules"
    assert "Calapan City" in body["answer"]


def test_climate_rejects_city_outside_pilot_areas(env):
    client, _, _ = env
    status = client.get("/api/climate/status", params={"city": "Cebu City"})
    assert status.status_code == 422
    res = client.post(
        "/api/climate/ask",
        json={"question": "What are the hottest barangays?", "city": "Cebu City"},
    )
    assert res.status_code == 422


def test_mentions_endpoint_returns_city_options(env):
    client, db, _ = env
    qc_report = Report(
        title="QC Heat Summary",
        type="Heat Assessment",
        status="ready",
        city="Quezon City",
    )
    manila_report = Report(
        title="Manila Heat Summary",
        type="Heat Assessment",
        status="ready",
        city="Manila",
    )
    db.add_all([qc_report, manila_report])
    db.commit()

    qc = client.get(
        "/api/climate/mentions", params={"city": "Quezon City"}
    )
    assert qc.status_code == 200, qc.text
    qc_body = qc.json()
    assert qc_body["city"] == "Quezon City"
    assert len(qc_body["barangays"]) > 100
    top = _top_snapshot_barangay(client)
    assert qc_body["barangays"][0]["psgc"] == top["psgc"]
    assert qc_body["barangays"][0]["name"] == top["name"]
    assert any(report["title"] == "QC Heat Summary" for report in qc_body["reports"])
    assert all(report["title"] != "Manila Heat Summary" for report in qc_body["reports"])

    manila = client.get("/api/climate/mentions", params={"city": "Manila"})
    assert manila.status_code == 200
    assert any(
        report["title"] == "Manila Heat Summary" for report in manila.json()["reports"]
    )
    assert client.get(
        "/api/climate/mentions", params={"city": "Cebu City"}
    ).status_code == 422


def test_barangay_mention_canonicalizes_by_psgc(env):
    client, _, _ = env
    top = _top_snapshot_barangay(client)
    res = client.post(
        "/api/climate/ask",
        json={
            "question": "Explain this place.",
            "mentions": [{"kind": "barangay", "id": top["psgc"]}],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["refused"] is False
    assert top["name"] in body["answer"]
    assert any(
        citation["kind"] == "barangay" and citation["label"] == top["name"]
        for citation in body["citations"]
    )
    assert body["threadId"]


def test_report_mention_canonicalizes_by_id(env):
    client, db, _ = env
    db.add(
        Report(
            id=7,
            title="Q3 Heat Summary",
            type="Quarterly Summary",
            status="ready",
            city="Quezon City",
            coverage="Entire city",
            period_start="2026-07-01",
            period_end="2026-07-31",
            prepared_by="Maria Santos",
            recommendations="Prioritize tree planting.",
        )
    )
    db.commit()
    res = client.post(
        "/api/climate/ask",
        json={
            "question": "Summarize this.",
            "mentions": [{"kind": "report", "id": "7"}],
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["refused"] is False
    assert "Q3 Heat Summary" in body["answer"]
    citation = next(
        item for item in body["citations"] if item["kind"] == "report"
    )
    assert citation["reportId"] == 7


def test_invalid_mentions_return_422_without_consuming_quota(env):
    client, db, _ = env
    bad_barangay = client.post(
        "/api/climate/ask",
        json={
            "question": "Explain this place.",
            "mentions": [{"kind": "barangay", "id": "0000000000"}],
        },
    )
    assert bad_barangay.status_code == 422
    bad_report = client.post(
        "/api/climate/ask",
        json={
            "question": "Summarize this.",
            "mentions": [{"kind": "report", "id": "9999"}],
        },
    )
    assert bad_report.status_code == 422
    manila_report = Report(
        title="Manila Summary",
        type="Heat Assessment",
        status="ready",
        city="Manila",
    )
    db.add(manila_report)
    db.commit()
    wrong_city = client.post(
        "/api/climate/ask",
        json={
            "question": "Summarize this.",
            "city": "Quezon City",
            "mentions": [{"kind": "report", "id": str(manila_report.id)}],
        },
    )
    assert wrong_city.status_code == 422
    status = client.get("/api/climate/status").json()
    assert status["queriesUsedToday"] == 0


def test_ask_persists_thread_and_followup_turns(env):
    client, _, _ = env
    first = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    thread_id = first_body["threadId"]
    assert isinstance(thread_id, int)
    assert first_body["threadTitle"] == "What are the hottest barangays?"

    listed = client.get(
        "/api/climate/threads", params={"city": "Quezon City"}
    )
    assert listed.status_code == 200
    summaries = listed.json()
    assert len(summaries) == 1
    assert summaries[0]["id"] == thread_id
    assert summaries[0]["turnCount"] == 1

    detail = client.get(f"/api/climate/threads/{thread_id}")
    assert detail.status_code == 200
    detail_body = detail.json()
    assert detail_body["title"] == "What are the hottest barangays?"
    assert len(detail_body["turns"]) == 1
    assert detail_body["turns"][0]["question"] == "What are the hottest barangays?"
    assert detail_body["turns"][0]["answer"]["source"] == "rules"
    assert detail_body["turns"][0]["answer"]["citations"]

    second = client.post(
        "/api/climate/ask",
        json={
            "question": "Tell me more about the first one.",
            "threadId": thread_id,
        },
    )
    assert second.status_code == 200, second.text
    assert second.json()["threadId"] == thread_id
    assert second.json()["threadTitle"] == "What are the hottest barangays?"

    summaries = client.get(
        "/api/climate/threads", params={"city": "Quezon City"}
    ).json()
    assert len(summaries) == 1
    assert summaries[0]["turnCount"] == 2
    detail = client.get(f"/api/climate/threads/{thread_id}").json()
    assert len(detail["turns"]) == 2
    assert detail["turns"][1]["question"] == "Tell me more about the first one."
    stored_answer = detail["turns"][0]["answer"]
    assert stored_answer.get("threadId") is None
    assert stored_answer.get("queriesRemaining") is None
    assert stored_answer.get("geminiRemaining") is None


def test_threads_are_private_to_owner_and_city(env):
    client, db, owner = env
    res = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    thread_id = res.json()["threadId"]
    assert client.get(
        "/api/climate/threads", params={"city": "Manila"}
    ).json() == []

    other = User(
        email="other@init.ai",
        name="Other",
        password_hash="x",
        role="Climate Analyst",
    )
    db.add(other)
    db.commit()
    db.refresh(other)
    app.dependency_overrides[get_current_user] = lambda: other
    try:
        assert client.get(
            "/api/climate/threads", params={"city": "Quezon City"}
        ).json() == []
        assert client.get(f"/api/climate/threads/{thread_id}").status_code == 404
        assert client.delete(f"/api/climate/threads/{thread_id}").status_code == 404
        follow_up = client.post(
            "/api/climate/ask",
            json={
                "question": "What about the second one?",
                "threadId": thread_id,
            },
        )
        assert follow_up.status_code == 404
        assert client.get("/api/climate/status").json()["queriesUsedToday"] == 0
    finally:
        app.dependency_overrides[get_current_user] = lambda: owner

    assert client.delete(f"/api/climate/threads/{thread_id}").status_code == 204
    assert client.get(f"/api/climate/threads/{thread_id}").status_code == 404
    assert client.get(
        "/api/climate/threads", params={"city": "Quezon City"}
    ).json() == []


def test_thread_followup_uses_server_stored_history(env, monkeypatch):
    client, _, _ = env
    first = client.post(
        "/api/climate/ask", json={"question": "What are the hottest barangays?"}
    )
    thread_id = first.json()["threadId"]
    captured = {}

    def fake_generate(self, **kwargs):
        captured["prompt"] = kwargs["user_prompt"]
        return {
            "answer": "Santo Domingo remains the hottest hotspot in the snapshot.",
            "citationIds": ["snapshot"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    second = client.post(
        "/api/climate/ask",
        json={
            "question": "Tell me more about it.",
            "threadId": thread_id,
            "history": [],
        },
    )
    assert second.status_code == 200, second.text
    assert second.json()["source"] == "gemini"
    assert "What are the hottest barangays?" in captured["prompt"]
    assert "Highest p90 daytime land-surface temperatures" in captured["prompt"]


def test_climate_accepts_history_and_bounds_it(env, monkeypatch):
    client, _, _ = env
    captured = {}

    def fake_generate(self, **kwargs):
        captured["prompt"] = kwargs["user_prompt"]
        return {
            "answer": "Manila is the selected city.",
            "citationIds": ["snapshot"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    history = [
        {"role": "user", "content": f"earlier question {i}"}
        for i in range(12)
    ]
    res = client.post(
        "/api/climate/ask",
        json={
            "question": "Tell me more about it",
            "city": "Manila",
            "history": history,
        },
    )
    assert res.status_code == 200, res.text
    assert "earlier question 11" in captured["prompt"]
    assert "earlier question 3" not in captured["prompt"]
