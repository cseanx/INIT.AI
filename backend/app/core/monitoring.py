"""Unhandled-error logging, with optional Sentry reporting.

Every response carries an X-Request-ID, and a failed one quotes it to the
user, so a bug report can be matched to its log entry. Sentry is used only
when SENTRY_DSN is set.
"""

import logging
import uuid

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.config import settings

logger = logging.getLogger("initai.errors")


def _scrub(event: dict, _hint: dict) -> dict:
    """Remove query strings and headers: one-time tokens and cookies live there."""
    request = event.get("request") or {}
    for field in ("query_string", "cookies", "headers", "data"):
        request.pop(field, None)
    return event


def init_sentry() -> None:
    if not settings.sentry_dsn:
        return
    try:
        import sentry_sdk

        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            # Collect the error and its stack, nothing about the person.
            data_collection={
                "user_info": False,
                "cookies": {"mode": "off"},
                "http_headers": {"request": {"mode": "off"}},
                "http_bodies": [],
                "url_query_params": {"mode": "off"},
                "database_query_data": False,
                "queues": False,
                "stack_frame_variables": False,
            },
            max_request_body_size="never",
            # Log lines recorded before an error can hold email addresses.
            max_breadcrumbs=0,
            before_send=_scrub,
        )
    except Exception:  # noqa: BLE001 - monitoring must never stop the API
        logger.exception("Sentry could not start")


def _capture(error: Exception) -> None:
    if not settings.sentry_dsn:
        return
    try:
        import sentry_sdk

        sentry_sdk.capture_exception(error)
    except Exception:  # noqa: BLE001
        logger.exception("Sentry could not record the error")


async def log_failures(request: Request, call_next):
    request_id = uuid.uuid4().hex[:12]
    try:
        response = await call_next(request)
    except Exception as error:  # noqa: BLE001 - last line of defence
        # Path only: query strings can carry verification tokens.
        logger.exception(
            "unhandled error request_id=%s %s %s", request_id, request.method, request.url.path
        )
        _capture(error)
        response = JSONResponse(
            {"detail": f"Something went wrong on our side. Reference: {request_id}"},
            status_code=500,
        )
    response.headers["X-Request-ID"] = request_id
    return response
