"""Schemas for the grounded Climate Intelligence assistant."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel


class ClimateHistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ClimateAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    city: str = Field(default="Quezon City", min_length=1, max_length=120)
    history: list[ClimateHistoryTurn] = Field(default_factory=list, max_length=12)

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
