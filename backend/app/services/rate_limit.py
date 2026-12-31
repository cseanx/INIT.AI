"""Per-client request limits for the endpoints that can be abused.

Fixed windows counted in the database, so the limit holds across serverless
instances. Signed-out reads of public snapshot data are not counted: they are
cached and cheap, and counting them would add a database write to each one.
"""

import hashlib
import logging
import time
from datetime import datetime

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import case, delete
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models import RateLimit

logger = logging.getLogger(__name__)

# (requests, window in seconds). Generous enough for an office sharing one IP.
LIMITS = {
    "email": (10, 900),
    "auth": (30, 300),
    "stellar": (60, 60),
    "write": (120, 60),
}

_EMAIL_PATHS = {
    "/api/auth/register",
    "/api/auth/forgot-password",
    "/api/auth/resend-verification",
    "/api/account/email/request",
}
_AUTH_PATHS = {
    "/api/auth/login",
    "/api/auth/reset-password",
    "/api/auth/verify-email",
    "/api/account/email/verify",
    "/api/account/password",
}


def bucket_for(method: str, path: str) -> str | None:
    if method == "OPTIONS":
        return None
    if path in _EMAIL_PATHS:
        return "email"
    if path in _AUTH_PATHS:
        return "auth"
    # Public proof lookups call Horizon and Soroban RPC on the server's behalf.
    if path.startswith("/api/stellar/"):
        return "stellar"
    return "write" if method in ("POST", "PUT", "PATCH", "DELETE") else None


def client_address(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def hit(db: Session, key: str, limit: int, window: int, now: datetime | None = None) -> int:
    """Count one request. Returns 0 if allowed, else seconds until retry."""
    seconds = now.timestamp() if now else time.time()
    start = int(seconds // window) * window
    insert = postgres_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    # A single upsert, so concurrent requests cannot both read a stale count.
    statement = (
        insert(RateLimit)
        .values(key=key, window_start=start, count=1)
        .on_conflict_do_update(
            index_elements=[RateLimit.key],
            set_={
                "count": case((RateLimit.window_start == start, RateLimit.count + 1), else_=1),
                "window_start": start,
            },
        )
        .returning(RateLimit.count)
    )
    count = db.execute(statement).scalar_one()
    if count == 1:
        # Drop counters that have been idle for a day.
        db.execute(delete(RateLimit).where(RateLimit.window_start < start - 86_400))
    db.commit()
    return 0 if count <= limit else max(int(start + window - seconds), 1)


def enforce_rate_limit(request: Request, db: Session = Depends(get_db)) -> None:
    if not settings.rate_limit_enabled:
        return
    bucket = bucket_for(request.method, request.url.path)
    if bucket is None:
        return
    limit, window = LIMITS[bucket]
    digest = hashlib.sha256(client_address(request).encode()).hexdigest()[:32]
    try:
        retry_after = hit(db, f"{bucket}:{digest}", limit, window)
    except SQLAlchemyError:
        # Never take the API down because the counter failed.
        db.rollback()
        logger.exception("rate limit check failed")
        return
    if retry_after:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
