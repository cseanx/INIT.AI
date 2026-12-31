"""Grounded Climate Intelligence assistant endpoints."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models import ClimateThread, ClimateTurn, Report, User
from app.schemas.climate import (
    ClimateAnswer,
    ClimateAskRequest,
    ClimateBarangayMentionOption,
    ClimateMentionOptionsOut,
    ClimateReportMentionOption,
    ClimateStatusOut,
    ClimateThreadDetailOut,
    ClimateThreadSummaryOut,
    ClimateThreadTurnOut,
)
from app.services.climate_intelligence import (
    ClimateMentionError,
    answer_climate_question,
    normalize_climate_mentions,
)
from app.services.climate_quota import (
    QuotaExceeded,
    consume_query,
    get_usage,
    refund_gemini_slot,
    reserve_gemini_slot,
)
from app.services.climate_threads import (
    get_owned_thread,
    save_climate_turn,
    thread_history,
)
from app.services.hotspot_data import PILOT_CITY, add_freshness, load_latest_snapshot
from app.services.pilot_areas import is_pilot_city, place_filter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/climate", tags=["climate"])

HISTORY_WINDOW = 8
HISTORY_CONTENT_LIMIT = 2000


def _validate_city(city: str) -> str:
    cleaned = city.strip()
    if not is_pilot_city(cleaned):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="city must be one of the supported pilot LGUs.",
        )
    return cleaned


def _p90_sort_key(row: dict) -> tuple[int, float, float, str]:
    value = row.get("p90_lst")
    try:
        p90 = float(value) if value is not None else None
    except (TypeError, ValueError):
        p90 = None
    population_value = row.get("population")
    try:
        population = (
            float(population_value) if population_value is not None else None
        )
    except (TypeError, ValueError):
        population = None
    return (
        0 if p90 is not None else 1,
        -(p90 or 0.0),
        -population if population is not None else 1.0,
        str(row.get("name") or "").lower(),
    )


@router.get("/status", response_model=ClimateStatusOut)
def climate_status(
    city: str = Query(PILOT_CITY, min_length=1, max_length=120),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateStatusOut:
    selected_city = _validate_city(city)
    used_total, used_gemini = get_usage(db, user.id)
    payload = load_latest_snapshot(db, selected_city)
    if payload is not None:
        payload = add_freshness(payload)
    meta = (payload or {}).get("meta") or {}
    stored_report_count = int(
        db.scalar(
            select(func.count())
            .select_from(Report)
            .where(place_filter(Report, selected_city))
        )
        or 0
    )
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
        city=meta.get("city") or selected_city,
        period_start=meta.get("period_start"),
        period_end=meta.get("period_end"),
        snapshot_hash=meta.get("snapshot_hash"),
        is_stale=bool(meta["is_stale"]) if "is_stale" in meta else None,
        stored_report_count=stored_report_count,
    )


@router.get("/mentions", response_model=ClimateMentionOptionsOut)
def climate_mentions(
    city: str = Query(PILOT_CITY, min_length=1, max_length=120),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateMentionOptionsOut:
    """Canonical @ mention choices for the active city."""
    selected_city = _validate_city(city)
    payload = load_latest_snapshot(db, selected_city)
    rows = sorted(
        list((payload or {}).get("barangays") or []),
        key=_p90_sort_key,
    )
    barangays = [
        ClimateBarangayMentionOption(
            psgc=str(row.get("psgc")),
            name=" ".join(str(row.get("name") or "").split()),
        )
        for row in rows
        if row.get("psgc") and str(row.get("name") or "").strip()
    ]
    reports = list(
        db.scalars(
            select(Report)
            .where(place_filter(Report, selected_city))
            .order_by(Report.created_at.desc(), Report.id.desc())
            .limit(100)
        )
    )
    return ClimateMentionOptionsOut(
        city=selected_city,
        barangays=barangays,
        reports=[
            ClimateReportMentionOption(
                id=report.id,
                title=report.title,
                type=report.type,
                period_start=report.period_start,
                period_end=report.period_end,
            )
            for report in reports
        ],
    )


@router.post("/ask", response_model=ClimateAnswer)
def ask_climate(
    body: ClimateAskRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateAnswer:
    selected_city = _validate_city(body.city)

    existing_thread: ClimateThread | None = None
    if body.thread_id is not None:
        existing_thread = get_owned_thread(db, user.id, body.thread_id)
        if existing_thread is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        if existing_thread.city != selected_city:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    "Conversation belongs to another city. Start a new chat "
                    "for this city."
                ),
            )

    try:
        normalized_mentions = normalize_climate_mentions(
            db, selected_city, body.mentions
        )
    except ClimateMentionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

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

    if existing_thread is not None:
        history = thread_history(db, existing_thread.id, limit_turns=4)
    else:
        history = [
            {"role": turn.role, "content": turn.content[:HISTORY_CONTENT_LIMIT]}
            for turn in body.history[-HISTORY_WINDOW:]
        ]

    ai_enabled = bool(settings.gemini_api_key)
    gemini_reserved = reserve_gemini_slot(db, user.id) if ai_enabled else False
    result = answer_climate_question(
        db,
        body.question,
        city=selected_city,
        history=history,
        mentions=normalized_mentions,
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
    try:
        thread = save_climate_turn(
            db,
            user_id=user.id,
            city=selected_city,
            thread_id=body.thread_id,
            question=body.question,
            answer=answer,
        )
        answer.thread_id = thread.id
        answer.thread_title = thread.title
    except Exception:  # noqa: BLE001 - never lose a grounded answer on save bug
        db.rollback()
        logger.exception("Failed to persist Climate Intelligence turn")
    return answer


@router.get("/threads", response_model=list[ClimateThreadSummaryOut])
def list_climate_threads(
    city: str = Query(PILOT_CITY, min_length=1, max_length=120),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ClimateThreadSummaryOut]:
    selected_city = _validate_city(city)
    rows = db.execute(
        select(ClimateThread, func.count(ClimateTurn.id))
        .outerjoin(ClimateTurn, ClimateTurn.thread_id == ClimateThread.id)
        .where(
            ClimateThread.user_id == user.id,
            place_filter(ClimateThread, selected_city),
        )
        .group_by(ClimateThread.id)
        .order_by(ClimateThread.updated_at.desc(), ClimateThread.id.desc())
        .limit(50)
    ).all()
    return [
        ClimateThreadSummaryOut(
            id=thread.id,
            city=thread.city,
            title=thread.title,
            turn_count=int(count or 0),
            created_at=thread.created_at,
            updated_at=thread.updated_at,
        )
        for thread, count in rows
    ]


@router.get("/threads/{thread_id}", response_model=ClimateThreadDetailOut)
def get_climate_thread(
    thread_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ClimateThreadDetailOut:
    thread = get_owned_thread(db, user.id, thread_id)
    if thread is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    turns = list(
        db.scalars(
            select(ClimateTurn)
            .where(ClimateTurn.thread_id == thread.id)
            .order_by(ClimateTurn.id.asc())
        )
    )
    out_turns: list[ClimateThreadTurnOut] = []
    for turn in turns:
        try:
            answer = ClimateAnswer.model_validate(turn.answer_json)
        except ValidationError:
            logger.warning(
                "Skipping unreadable stored climate turn %s", turn.id
            )
            continue
        out_turns.append(
            ClimateThreadTurnOut(
                id=turn.id,
                question=turn.question,
                answer=answer,
                created_at=turn.created_at,
            )
        )
    return ClimateThreadDetailOut(
        id=thread.id,
        city=thread.city,
        title=thread.title,
        created_at=thread.created_at,
        updated_at=thread.updated_at,
        turns=out_turns,
    )


@router.delete("/threads/{thread_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_climate_thread(
    thread_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    thread = get_owned_thread(db, user.id, thread_id)
    if thread is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    db.delete(thread)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
