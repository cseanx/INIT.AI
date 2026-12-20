"""Per-user daily quotas for Climate Intelligence.

The Gemini cap protects the shared free-tier project quota; the total cap
limits all chat traffic (including deterministic fallback). Counters live in
the database so they survive serverless instance recycling.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import ClimateUsage


class QuotaExceeded(Exception):
    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__("Daily Climate Intelligence query limit reached.")
        self.retry_after_seconds = retry_after_seconds


def current_day() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def seconds_until_utc_midnight() -> int:
    now = datetime.now(timezone.utc)
    tomorrow = (now + timedelta(days=1)).date()
    midnight = datetime(
        tomorrow.year, tomorrow.month, tomorrow.day, tzinfo=timezone.utc
    )
    return max(int((midnight - now).total_seconds()), 1)


def _get_usage(db: Session, user_id: int, day: str) -> ClimateUsage | None:
    return db.scalar(
        select(ClimateUsage).where(
            ClimateUsage.user_id == user_id,
            ClimateUsage.day == day,
        )
    )


def _ensure_usage(db: Session, user_id: int, day: str) -> ClimateUsage:
    usage = _get_usage(db, user_id, day)
    if usage is not None:
        return usage
    usage = ClimateUsage(
        user_id=user_id, day=day, total_queries=0, gemini_queries=0
    )
    db.add(usage)
    try:
        db.commit()
    except IntegrityError:
        # Another request created today's row first.
        db.rollback()
        usage = _get_usage(db, user_id, day)
        if usage is None:
            raise
    else:
        db.refresh(usage)
    return usage


def get_usage(db: Session, user_id: int) -> tuple[int, int]:
    """Return (total_queries, gemini_queries) for today without creating a row."""
    usage = _get_usage(db, user_id, current_day())
    if usage is None:
        return 0, 0
    return usage.total_queries, usage.gemini_queries


def consume_query(db: Session, user_id: int) -> ClimateUsage:
    day = current_day()
    usage = _ensure_usage(db, user_id, day)
    if usage.total_queries >= settings.climate_daily_query_limit:
        raise QuotaExceeded(seconds_until_utc_midnight())
    usage.total_queries += 1
    db.commit()
    db.refresh(usage)
    return usage


def reserve_gemini_slot(db: Session, user_id: int) -> bool:
    day = current_day()
    usage = _ensure_usage(db, user_id, day)
    if usage.gemini_queries >= settings.climate_daily_gemini_limit:
        return False
    usage.gemini_queries += 1
    db.commit()
    db.refresh(usage)
    return True


def refund_gemini_slot(db: Session, user_id: int) -> None:
    day = current_day()
    usage = _get_usage(db, user_id, day)
    if usage is None or usage.gemini_queries <= 0:
        return
    usage.gemini_queries -= 1
    db.commit()
