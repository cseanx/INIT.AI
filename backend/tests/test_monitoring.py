"""Unhandled errors are logged with a reference and leak nothing."""

import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.monitoring import _scrub, init_sentry, log_failures


def test_unhandled_error_is_logged_and_hidden_from_the_caller(caplog):
    app = FastAPI()
    app.middleware("http")(log_failures)

    @app.get("/boom")
    def boom():
        raise RuntimeError("secret detail")

    with caplog.at_level(logging.ERROR, logger="initai.errors"):
        res = TestClient(app).get("/boom?token=abc123")

    reference = res.headers["X-Request-ID"]
    assert res.status_code == 500
    assert reference in res.json()["detail"]
    assert "secret detail" not in res.text
    assert reference in caplog.text
    assert "abc123" not in caplog.records[0].getMessage()


def test_error_reports_drop_tokens_cookies_and_bodies():
    event = {"request": {"url": "u", "query_string": "token=1", "cookies": {}, "headers": {}, "data": {}}}
    assert _scrub(event, {}) == {"request": {"url": "u"}}


def test_sentry_starts_when_a_dsn_is_set(monkeypatch):
    """An option the installed SDK rejects would leave reporting silently off."""
    sentry_sdk = pytest.importorskip("sentry_sdk")

    monkeypatch.setattr(settings, "sentry_dsn", "https://key@o0.ingest.sentry.io/1")
    try:
        init_sentry()
        assert sentry_sdk.get_client().is_active()
    finally:
        sentry_sdk.init(dsn=None)
