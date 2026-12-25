"""Persistence helpers for Climate Intelligence conversations.

Threads are private to their owning user and scoped to one city. A turn stores
the canonical question plus the validated grounded answer (citations and
snapshot provenance included), so reopening history renders the same evidence
without re-calling Gemini.
"""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ClimateThread, ClimateTurn
from app.schemas.climate import ClimateAnswer


class ClimateThreadError(ValueError):
    """Base error for invalid/inaccessible conversation operations."""


class ClimateThreadNotFound(ClimateThreadError):
    """The thread does not exist or is not owned by the current user."""


class ClimateThreadCityMismatch(ClimateThreadError):
    """The thread belongs to a different city than the request."""


def thread_title_for(question: str) -> str:
    clean = " ".join(question.split())
    if not clean:
        return "New conversation"
    return clean if len(clean) <= 80 else clean[:77].rstrip() + "…"


def get_owned_thread(
    db: Session, user_id: int, thread_id: int
) -> ClimateThread | None:
    return db.scalar(
        select(ClimateThread).where(
            ClimateThread.id == thread_id,
            ClimateThread.user_id == user_id,
        )
    )


def save_climate_turn(
    db: Session,
    *,
    user_id: int,
    city: str,
    question: str,
    answer: ClimateAnswer,
    thread_id: int | None = None,
) -> ClimateThread:
    """Create a thread when needed and persist one completed exchange."""
    if thread_id is not None:
        thread = get_owned_thread(db, user_id, thread_id)
        if thread is None:
            raise ClimateThreadNotFound("Conversation not found.")
        if thread.city != city:
            raise ClimateThreadCityMismatch(
                "Conversation belongs to another city. Start a new chat for this city."
            )
    else:
        thread = ClimateThread(
            user_id=user_id,
            city=city,
            title=thread_title_for(question),
        )
        db.add(thread)
        db.flush()

    now = datetime.now(timezone.utc)
    stored = answer.model_dump(
        mode="json",
        by_alias=True,
        exclude={
            "queries_remaining",
            "gemini_remaining",
            "thread_id",
            "thread_title",
        },
    )
    db.add(
        ClimateTurn(
            thread_id=thread.id,
            question=question,
            answer_json=stored,
            created_at=now,
        )
    )
    thread.updated_at = now
    db.commit()
    return thread


def thread_history(
    db: Session, thread_id: int, *, limit_turns: int = 4
) -> list[dict[str, str]]:
    """Last completed exchanges as prompt history messages."""
    turns = list(
        db.scalars(
            select(ClimateTurn)
            .where(ClimateTurn.thread_id == thread_id)
            .order_by(ClimateTurn.id.desc())
            .limit(limit_turns)
        )
    )
    turns.reverse()
    history: list[dict[str, str]] = []
    for turn in turns:
        history.append(
            {"role": "user", "content": turn.question[:2000]}
        )
        if isinstance(turn.answer_json, dict):
            text = turn.answer_json.get("answer")
            if isinstance(text, str) and text:
                history.append(
                    {"role": "assistant", "content": text[:2000]}
                )
    return history
