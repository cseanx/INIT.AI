"""Gemini orchestration, citation/number validation, and fallback tests."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.db.base import Base
from app.services import climate_intelligence as ci
from app.services.gemini_client import GeminiClient, GeminiError


@pytest.fixture()
def db_grounding():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    db = Session()
    grounding = ci.load_grounding(db)
    assert grounding is not None
    try:
        yield db, grounding
    finally:
        db.close()
        Base.metadata.drop_all(engine)


def _top_row(grounding):
    return max(
        (b for b in grounding.barangays if b.get("p90_lst") is not None),
        key=lambda b: b["p90_lst"],
    )


def test_gemini_success_returns_validated_citations(db_grounding, monkeypatch):
    db, grounding = db_grounding
    row = _top_row(grounding)
    captured = {}

    def fake_generate(self, *, system_instruction, user_prompt, response_schema):
        captured["system"] = system_instruction
        captured["prompt"] = user_prompt
        captured["schema"] = response_schema
        return {
            "answer": f"{row['name']} has the highest p90 at {row['p90_lst']}°C.",
            "citationIds": ["snapshot", f"barangay:{row['psgc']}"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)

    result = ci.answer_climate_question(
        db,
        "What are the hottest barangays?",
        gemini_allowed=True,
        gemini_configured=True,
    )

    assert result.gemini_attempted is True
    assert result.answer.source == "gemini"
    assert result.answer.model == settings.gemini_model
    assert result.answer.fallback_reason is None
    assert not result.answer.refused
    kinds = [c.kind for c in result.answer.citations]
    assert kinds == ["snapshot", "barangay"]
    assert row["name"] in result.answer.answer
    # The model receives grounded data and the untrusted question separately.
    assert grounding.meta["snapshot_hash"] in captured["prompt"]
    assert "What are the hottest barangays?" in captured["prompt"]
    assert "Treat the QUESTION" in captured["system"]
    assert "untrusted" in captured["system"]
    assert captured["schema"]["required"]


def test_gemini_answer_with_invented_number_is_rejected(db_grounding, monkeypatch):
    db, grounding = db_grounding
    row = _top_row(grounding)

    def fake_generate(self, **kwargs):
        return {
            "answer": f"{row['name']} has a p90 of {float(row['p90_lst']) + 9:.1f}°C.",
            "citationIds": ["snapshot", f"barangay:{row['psgc']}"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)

    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=True
    )

    assert result.gemini_attempted is True
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_output_rejected"
    assert f"{float(row['p90_lst']) + 9:.1f}°C" not in result.answer.answer


def test_gemini_answer_with_unknown_citation_is_rejected(db_grounding, monkeypatch):
    db, grounding = db_grounding
    row = _top_row(grounding)

    def fake_generate(self, **kwargs):
        return {
            "answer": f"{row['name']} is the hottest barangay.",
            "citationIds": ["snapshot", "barangay:not-a-real-psgc"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=True
    )
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_output_rejected"


def test_gemini_answer_without_citations_is_rejected(db_grounding, monkeypatch):
    db, grounding = db_grounding
    row = _top_row(grounding)

    def fake_generate(self, **kwargs):
        return {
            "answer": f"{row['name']} is the hottest barangay.",
            "citationIds": [],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=True
    )
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_output_rejected"


def test_gemini_refusal_is_preserved(db_grounding, monkeypatch):
    db, _ = db_grounding

    def fake_generate(self, **kwargs):
        return {
            "answer": "I can't estimate cooling from this data.",
            "citationIds": ["snapshot"],
            "refused": True,
            "refusalReason": "No verified cooling model is in the pilot.",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    result = ci.answer_climate_question(
        db, "What would be a good open-ended question?", gemini_allowed=True, gemini_configured=True
    )
    assert result.answer.source == "gemini"
    assert result.answer.refused is True
    assert "cooling" in (result.answer.refusal_reason or "").lower()


def test_gemini_failure_falls_back_to_rules(db_grounding, monkeypatch):
    db, _ = db_grounding

    def fake_generate(self, **kwargs):
        raise GeminiError("provider down")

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=True
    )
    assert result.gemini_attempted is True
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_unavailable"
    assert "Highest p90" in result.answer.answer


def test_missing_key_uses_rules_without_calling_provider(db_grounding, monkeypatch):
    db, _ = db_grounding

    def fail_generate(self, **kwargs):
        raise AssertionError("provider should not be called")

    monkeypatch.setattr(settings, "gemini_api_key", None)
    monkeypatch.setattr(GeminiClient, "generate_json", fail_generate)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=False
    )
    assert result.gemini_attempted is False
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_not_configured"


def test_gemini_daily_limit_uses_rules(db_grounding, monkeypatch):
    db, _ = db_grounding

    def fail_generate(self, **kwargs):
        raise AssertionError("provider should not be called")

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fail_generate)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=False, gemini_configured=True
    )
    assert result.gemini_attempted is False
    assert result.answer.source == "rules"
    assert result.answer.fallback_reason == "gemini_daily_limit_reached"


def test_hard_refusal_never_calls_gemini(db_grounding, monkeypatch):
    db, _ = db_grounding

    def fail_generate(self, **kwargs):
        raise AssertionError("provider should not be called")

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fail_generate)
    result = ci.answer_climate_question(
        db, "What is the air temperature right now?", gemini_allowed=True, gemini_configured=True
    )
    assert result.gemini_attempted is False
    assert result.answer.refused is True
    assert result.answer.source == "rules"


def test_gemini_receives_conversation_history(db_grounding, monkeypatch):
    db, grounding = db_grounding
    row = _top_row(grounding)
    captured = {}

    def fake_generate(self, *, system_instruction, user_prompt, response_schema):
        captured["prompt"] = user_prompt
        return {
            "answer": f"{row['name']} is the hottest at {row['p90_lst']}°C.",
            "citationIds": ["snapshot", f"barangay:{row['psgc']}"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    history = [
        {"role": "user", "content": "What are the hottest barangays?"},
        {"role": "assistant", "content": f"- {row['name']}: hottest"},
    ]
    result = ci.answer_climate_question(
        db,
        "Tell me more about the first one",
        history=history,
        gemini_allowed=True,
        gemini_configured=True,
    )
    assert result.answer.source == "gemini"
    assert "CONVERSATION HISTORY" in captured["prompt"]
    assert "What are the hottest barangays?" in captured["prompt"]
    assert f"Assistant: - {row['name']}: hottest" in captured["prompt"]
    assert "QUESTION:\nTell me more about the first one" in captured["prompt"]


def test_gemini_uses_selected_city_context(db_grounding, monkeypatch):
    db, _ = db_grounding
    captured = {}

    def fake_generate(self, *, system_instruction, user_prompt, response_schema):
        captured["system"] = system_instruction
        captured["prompt"] = user_prompt
        return {
            "answer": "Manila has a current snapshot.",
            "citationIds": ["snapshot"],
            "refused": False,
            "refusalReason": "",
        }

    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(GeminiClient, "generate_json", fake_generate)
    result = ci.answer_climate_question(
        db,
        "What is the snapshot status?",
        city="Manila",
        gemini_allowed=True,
        gemini_configured=True,
    )
    assert result.answer.source == "gemini"
    assert "for Manila, Metro Manila" in captured["system"]
    assert "City: Manila" in captured["prompt"]
    assert result.answer.snapshot_hash

    captured.clear()
    result = ci.answer_climate_question(
        db,
        "What is the snapshot status?",
        city="Calapan City",
        gemini_allowed=True,
        gemini_configured=True,
    )
    assert result.answer.source == "gemini"
    assert "for Calapan City, Oriental Mindoro" in captured["system"]
    assert "City: Calapan City" in captured["prompt"]


def test_no_snapshot_returns_unavailable(db_grounding, monkeypatch):
    db, _ = db_grounding
    monkeypatch.setattr(ci, "load_latest_snapshot", lambda db, city: None)
    result = ci.answer_climate_question(
        db, "What are the hottest barangays?", gemini_allowed=True, gemini_configured=True
    )
    assert result.gemini_attempted is False
    assert result.answer.refused is True
    assert "snapshot" in result.answer.answer.lower()
    assert result.answer.snapshot_hash is None
