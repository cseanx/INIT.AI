"""Schemas for the grounded Climate Intelligence assistant."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel


class ClimateHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ClimateMention(BaseModel):
    """Canonical @ reference selected from the composer autocomplete."""

    kind: Literal["barangay", "report"]
    id: str = Field(min_length=1, max_length=64)

    @field_validator("id")
    @classmethod
    def _clean_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Mention id must not be empty.")
        return cleaned


class ClimateAskRequest(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    question: str = Field(min_length=1, max_length=1000)
    city: str = Field(default="Quezon City", min_length=1, max_length=120)
    history: list[ClimateHistoryTurn] = Field(default_factory=list, max_length=12)
    mentions: list[ClimateMention] = Field(default_factory=list, max_length=8)
    thread_id: int | None = Field(default=None, ge=1)

    @field_validator("question")
    @classmethod
    def _clean_question(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Question must not be empty.")
        return cleaned

    @field_validator("city")
    @classmethod
    def _clean_city(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("City must not be empty.")
        return cleaned


class ClimateCitation(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    kind: Literal["snapshot", "barangay", "mitigation", "report"]
    label: str
    detail: str | None = None
    # Stored-report linkage. Proof fields are populated only when a confirmed
    # attestation matches the report's CURRENT canonical content hash.
    report_id: int | None = None
    attested: bool = False
    tx_hash: str | None = None
    network: Literal["testnet", "mainnet"] | None = None
    explorer_url: str | None = None


class ClimateAnswer(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    answer: str
    citations: list[ClimateCitation] = []
    refused: bool = False
    refusal_reason: str | None = None
    # "gemini" when the model produced the answer; "rules" for the
    # deterministic engine or any fallback.
    source: Literal["gemini", "rules"] = "rules"
    fallback_reason: str | None = None
    model: str | None = None

    snapshot_period_start: str | None = None
    snapshot_period_end: str | None = None
    snapshot_hash: str | None = None
    snapshot_method_version: str | None = None
    is_stale: bool | None = None

    queries_remaining: int | None = None
    gemini_remaining: int | None = None

    # Persisted conversation linkage (None if persistence was unavailable).
    thread_id: int | None = None
    thread_title: str | None = None


class ClimateBarangayMentionOption(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    psgc: str
    name: str


class ClimateReportMentionOption(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    title: str
    type: str
    period_start: str | None = None
    period_end: str | None = None


class ClimateMentionOptionsOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    city: str
    barangays: list[ClimateBarangayMentionOption] = []
    reports: list[ClimateReportMentionOption] = []


class ClimateThreadSummaryOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    city: str
    title: str
    turn_count: int = 0
    created_at: datetime
    updated_at: datetime


class ClimateThreadTurnOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    question: str
    answer: ClimateAnswer
    created_at: datetime


class ClimateThreadDetailOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: int
    city: str
    title: str
    created_at: datetime
    updated_at: datetime
    turns: list[ClimateThreadTurnOut] = []


class ClimateStatusOut(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    ai_enabled: bool
    model: str | None = None
    rules_fallback: bool = True
    daily_query_limit: int
    daily_gemini_limit: int
    queries_used_today: int = 0
    gemini_used_today: int = 0
    queries_remaining: int
    gemini_remaining: int

    snapshot_available: bool = False
    city: str | None = None
    period_start: str | None = None
    period_end: str | None = None
    snapshot_hash: str | None = None
    is_stale: bool | None = None
    stored_report_count: int = 0
