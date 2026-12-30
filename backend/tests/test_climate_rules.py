"""Deterministic grounded-answer and refusal tests for Climate Intelligence."""

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.models import Report, ReportAttestation, User
from app.services.climate_intelligence import (
    answer_with_rules,
    detect_refusal,
    load_grounding,
)
from app.services.report_hash import attestation_hash


@pytest.fixture()
def db():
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
    db.flush()
    db.add(
        Report(
            id=7,
            title="Q3 Urban Heat Island Summary",
            type="Quarterly Summary",
            status="ready",
            city="Quezon City",
            coverage="Entire city",
            period_start="2026-07-01",
            period_end="2026-07-31",
            prepared_by="Maria Santos",
            created_by_id=user.id,
            avg_surface_temp=36.5,
            peak_temp=41.2,
            peak_area="Payatas",
            critical_count=2,
            high_count=4,
            moderate_count=7,
            avg_canopy=21.8,
            recommendations="Prioritize urban tree planting in Payatas and Batasan Hills.",
            generated_at=datetime(2026, 8, 1, tzinfo=timezone.utc),
        )
    )
    db.commit()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(engine)


@pytest.fixture()
def grounding(db):
    data = load_grounding(db)
    assert data is not None
    return data


def test_hottest_answer_is_grounded_and_cited(grounding):
    result = answer_with_rules(grounding, "What are the hottest barangays?")

    assert result.refused is False
    assert result.source == "rules"
    assert result.snapshot_hash == grounding.meta["snapshot_hash"]
    assert result.snapshot_period_start == grounding.meta["period_start"]
    assert result.citations[0].kind == "snapshot"
    assert any(c.kind == "barangay" for c in result.citations)
    top = max(
        (b for b in grounding.barangays if b.get("p90_lst") is not None),
        key=lambda b: b["p90_lst"],
    )
    assert top["name"] in result.answer
    assert "1 km satellite pixels" in result.answer


def test_named_barangay_answer_includes_measurements_and_recommendations(grounding):
    row = max(
        (b for b in grounding.hotspots if b.get("p90_lst") is not None),
        key=lambda b: b["p90_lst"],
    )
    result = answer_with_rules(grounding, f"Tell me about {row['name']}")

    assert result.refused is False
    assert row["name"] in result.answer
    assert f"{row['p90_lst']}°C" in result.answer or f"{row['p90_lst']:.1f}°C" in result.answer
    assert any(c.kind == "barangay" for c in result.citations)


def test_canopy_answer_notes_reference_and_separate_proxy(grounding):
    result = answer_with_rules(
        grounding, "Which hotspots have the lowest tree cover?"
    )

    assert result.refused is False
    assert any(c.kind == "barangay" for c in result.citations)
    assert "WorldCover 2021" in result.answer
    assert "Sentinel-2" in result.answer
    assert "screening estimate" in result.answer.lower()


def test_exposure_answer_uses_worldpop_estimate(grounding):
    exposure = grounding.summary["exposure"]
    result = answer_with_rules(grounding, "How many residents are exposed to heat?")

    assert result.refused is False
    assert "WorldPop 2020" in result.answer
    assert f"{exposure['exposed_population']:,}" in result.answer
    assert f"{exposure['population_total']:,}" in result.answer
    assert "not a health-risk estimate" in result.answer


def test_canopy_change_answer_uses_proxy_series_and_caveat(grounding):
    result = answer_with_rules(grounding, "How has canopy changed?")

    assert result.refused is False
    assert "2021→2026" in result.answer
    assert "Sentinel-2" in result.answer
    assert "WorldCover 2021 v200" in result.answer
    assert "screening" in result.answer.lower()
    assert any(c.kind == "barangay" for c in result.citations)


def test_canopy_change_answer_accepts_custom_year_range(grounding):
    result = answer_with_rules(
        grounding, "How did canopy change from 2019 to 2025?"
    )

    assert result.refused is False
    assert "2019→2025" in result.answer
    assert "Sentinel-2" in result.answer


def test_canopy_loss_overlap_answer_lists_real_declines(grounding):
    result = answer_with_rules(
        grounding, "List barangays where canopy loss and heat overlap"
    )

    assert result.refused is False
    assert "declines" in result.answer
    assert "Sentinel-2" in result.answer
    assert any(c.kind == "barangay" for c in result.citations)


def test_named_barangay_includes_population_and_canopy_proxy(grounding):
    row = max(
        (
            b
            for b in grounding.hotspots
            if b.get("p90_lst") is not None
            and b.get("canopy_proxy_latest_pct") is not None
        ),
        key=lambda b: b["p90_lst"],
    )
    result = answer_with_rules(grounding, f"Tell me about {row['name']}")

    assert result.refused is False
    assert "WorldPop 2020 estimate" in result.answer
    assert "Sentinel-2 canopy proxy" in result.answer
    assert "WorldCover 2021 reference" in result.answer


def test_mitigation_answer_is_rule_based_without_cooling_estimate(grounding):
    result = answer_with_rules(
        grounding, "What mitigation actions are recommended?"
    )

    assert result.refused is False
    assert any(c.kind == "mitigation" for c in result.citations)
    assert "No verified cooling estimate" in result.answer


def test_report_summary_uses_stored_report(grounding):
    result = answer_with_rules(
        grounding, "What did the Q3 Urban Heat Island Summary report conclude?"
    )

    assert result.refused is False
    assert "Q3 Urban Heat Island Summary" in result.answer
    assert any(c.kind == "report" and c.label.startswith("Q3") for c in result.citations)
    assert "Prioritize urban tree planting" in result.answer
    citation = next(c for c in result.citations if c.kind == "report")
    assert citation.report_id == 7
    assert citation.attested is False
    assert citation.explorer_url is None
    assert "No confirmed Stellar attestation" in result.answer


def test_report_citation_only_links_proof_for_current_attested_version(db):
    report = db.get(Report, 7)
    assert report is not None
    contract = "C" + "A" * 55
    wallet = "G" + "B" * 55
    old_tx = "a" * 64
    db.add(
        ReportAttestation(
            report_id=7,
            stellar_hash="f" * 64,
            tx_hash=old_tx,
            contract_id=contract,
            network="testnet",
            wallet=wallet,
            status="confirmed",
        )
    )
    db.commit()

    grounding = load_grounding(db)
    result = answer_with_rules(
        grounding, "What did the Q3 Urban Heat Island Summary report conclude?"
    )
    citation = next(c for c in result.citations if c.kind == "report")
    assert citation.report_id == 7
    assert citation.attested is False
    assert citation.tx_hash is None
    assert citation.explorer_url is None
    assert "No confirmed Stellar attestation" in result.answer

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

    grounding = load_grounding(db)
    result = answer_with_rules(
        grounding, "What did the Q3 Urban Heat Island Summary report conclude?"
    )
    citation = next(c for c in result.citations if c.kind == "report")
    assert citation.report_id == 7
    assert citation.attested is True
    assert citation.tx_hash == current_tx
    assert citation.network == "testnet"
    assert citation.explorer_url == (
        f"https://stellar.expert/explorer/testnet/tx/{current_tx}"
    )
    assert "Stellar Testnet attestation is confirmed" in result.answer


def test_data_aware_suggested_questions_are_answerable(grounding):
    sorted_items = sorted(
        grounding.hotspots,
        key=lambda row: (
            -float(row.get("temp") or 0),
            -(row.get("population") if row.get("population") is not None else -1),
            str(row.get("name") or ""),
        ),
    )
    top = sorted_items[0]
    tied = [
        row
        for row in sorted_items
        if abs(float(row.get("temp") or 0) - float(top["temp"])) < 0.05
    ][:3]
    names = [str(row["name"]) for row in tied]
    if len(names) == 3:
        names_text = f"{names[0]}, {names[1]}, and {names[2]}"
    else:
        names_text = " and ".join(names)
    hotspot_count = grounding.summary["hotspot_count"]
    prompts = [
        f"Why are {names_text} tied at {float(top['temp']):.1f}°C?",
        f"Which of the {hotspot_count} active hotspots have the lowest tree cover?",
        "How many residents live in hotspot barangays?",
        f"What mitigation actions are recommended for {top['name']}?",
    ]

    for prompt in prompts:
        result = answer_with_rules(grounding, prompt)
        assert result.refused is False, prompt
        assert result.source == "rules"
        assert result.citations, prompt


def test_help_lists_scope_and_limits(grounding):
    result = answer_with_rules(grounding, "help")

    assert result.refused is False
    assert "Quezon City heat snapshot" in result.answer
    assert "Population exposure" in result.answer or "population exposure" in result.answer


@pytest.mark.parametrize(
    "question",
    [
        "Show me the heat in Manila",
        "Compare Quezon City with Pasig",
        "What was the canopy in 2015?",
        "What is the canopy in 2028?",
        "Show me verified deforestation rates",
        "Which tree species dominate Quezon City?",
        "What is the air temperature right now?",
        "How much will tree planting cool Payatas?",
        "Which intervention cools most per peso spent?",
        "Is it safe for residents?",
        "What will the weather be tomorrow?",
    ],
)
def test_out_of_scope_questions_are_refused(question):
    reason = detect_refusal(question)
    assert reason, question


def test_population_and_canopy_proxy_questions_are_no_longer_refused():
    assert detect_refusal("How many residents are exposed to heat?") is None
    assert detect_refusal("List barangays where canopy loss and heat overlap") is None
    assert detect_refusal("How has canopy changed since 2021?") is None
    assert detect_refusal("What is the five-year canopy trend?") is None


def test_refused_answer_has_reason_and_no_invented_data(grounding):
    result = answer_with_rules(
        grounding, "What is the air temperature right now?"
    )

    assert result.refused is True
    assert result.refusal_reason
    assert "Air temperature" in result.answer
    assert result.source == "rules"


def test_unknown_question_returns_scope_help_not_guess(grounding):
    result = answer_with_rules(grounding, "Write me a poem about the ocean")

    assert result.refused is True
    assert result.refusal_reason
    assert "couldn't map that question" in result.answer


def test_city_scope_allows_current_city_and_blocks_other_cities():
    assert detect_refusal("Show me the heat in Manila", "Manila") is None
    assert detect_refusal("Hottest barangays in Metro Manila", "Pasig") is None
    assert detect_refusal("Show me the heat in Manila", "Quezon City")
    assert detect_refusal("Compare Manila and Pasig", "Manila")
    assert detect_refusal("Show me Cebu City heat", "Manila")
    assert detect_refusal("Hottest barangays in Calapan City", "Calapan City") is None
    assert detect_refusal("Show me the heat in Manila", "Calapan City")
    assert detect_refusal("Show me Occidental Mindoro heat", "Calapan City")


def test_followup_resolves_ordinal_and_pronoun_from_history(grounding):
    first = answer_with_rules(grounding, "What are the hottest barangays?")
    names = [c.label for c in first.citations if c.kind == "barangay"]
    assert len(names) >= 2
    history = [
        {"role": "user", "content": "What are the hottest barangays?"},
        {"role": "assistant", "content": first.answer},
    ]

    second = answer_with_rules(grounding, "What about the second one?", history)
    assert second.refused is False
    assert names[1] in second.answer

    more = answer_with_rules(grounding, "Tell me more about it", history)
    assert more.refused is False
    assert names[0] in more.answer

    compare = answer_with_rules(grounding, "Compare them", history)
    assert compare.refused is False
    assert names[0] in compare.answer and names[1] in compare.answer


def test_followup_without_history_does_not_guess(grounding):
    result = answer_with_rules(grounding, "What about the second one?")
    assert result.refused is True


def test_rules_answer_uses_selected_ncr_city(db):
    manila = load_grounding(db, "Manila")
    assert manila is not None
    assert manila.meta["city"] == "Manila"
    result = answer_with_rules(manila, "What are the hottest barangays?")
    assert result.refused is False
    assert "Manila" in result.answer
    assert "Quezon City" not in result.answer
    assert len(manila.barangays) == 897
