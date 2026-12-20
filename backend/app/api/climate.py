"""Grounded Climate Intelligence assistant endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import User
from app.schemas.climate import ClimateAnswer, ClimateAskRequest, ClimateStatusOut
from app.services.climate_intelligence import answer_climate_question
from app.services.climate_quota import (
    QuotaExceeded,
    consume_query,
    get_usage,
    refund_gemini_slot,
    reserve_gemini_slot,
)
from app.services.hotspot_data import PILOT_CITY, add_freshness, load_latest_snapshot

router = APIRouter(prefix="/climate", tags=["climate"])


@router.get("/status", response_model=ClimateStatusOut)
def climate_status(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateStatusOut:
    used_total, used_gemini = get_usage(db, user.id)
    payload = load_latest_snapshot(db, PILOT_CITY)
    if payload is not None:
        payload = add_freshness(payload)
    meta = (payload or {}).get("meta") or {}
    ai_enabled = bool(settings.gemini_api_key)
    return ClimateStatusOut(
        ai_enabled=ai_enabled,
        model=settings.gemini_model if ai_enabled else None,
        rules_fallback=True,
        daily_query_limit=settings.climate_daily_query_limit,
        daily_gemini_limit=settings.climate_daily_gemini_limit,
        queries_used_today=used_total,
        gemini_used_today=used_gemini,
        queries_remaining=max(settings.climate_daily_query_limit - used_total, 0),
        gemini_remaining=max(settings.climate_daily_gemini_limit - used_gemini, 0),
        snapshot_available=payload is not None,
        city=meta.get("city"),
        period_start=meta.get("period_start"),
        period_end=meta.get("period_end"),
        snapshot_hash=meta.get("snapshot_hash"),
        is_stale=bool(meta["is_stale"]) if "is_stale" in meta else None,
    )


@router.post("/ask", response_model=ClimateAnswer)
def ask_climate(
    body: ClimateAskRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateAnswer:
    try:
        consume_query(db, user.id)
    except QuotaExceeded as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "Daily Climate Intelligence query limit reached. "
                "Try again after 00:00 UTC."
            ),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc

    ai_enabled = bool(settings.gemini_api_key)
    gemini_reserved = reserve_gemini_slot(db, user.id) if ai_enabled else False
    result = answer_climate_question(
        db,
        body.question,
        gemini_allowed=gemini_reserved,
        gemini_configured=ai_enabled,
    )
    # A pre-refusal, missing snapshot, or provider failure must not burn the
    # user's Gemini allowance.
    if gemini_reserved and not (
        result.gemini_attempted and result.answer.source == "gemini"
    ):
        refund_gemini_slot(db, user.id)

    used_total, used_gemini = get_usage(db, user.id)
    answer = result.answer
    answer.queries_remaining = max(
        settings.climate_daily_query_limit - used_total, 0
    )
    answer.gemini_remaining = max(
        settings.climate_daily_gemini_limit - used_gemini, 0
    )
    return answer
