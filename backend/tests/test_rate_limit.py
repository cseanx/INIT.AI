"""Per-client request limits."""

from datetime import datetime, timedelta, timezone

from app.api.deps import get_current_user
from app.main import app
from app.services import rate_limit


def test_password_reset_email_is_rate_limited(api):
    tc, _, _, _ = api
    body = {"email": "nobody@example.com"}
    codes = [tc.post("/api/auth/forgot-password", json=body).status_code for _ in range(11)]
    assert codes[:10] == [200] * 10
    assert codes[10] == 429
    blocked = tc.post("/api/auth/forgot-password", json=body)
    assert int(blocked.headers["Retry-After"]) > 0


def test_limits_are_counted_per_client(api):
    tc, _, _, _ = api
    body = {"email": "nobody@example.com"}
    for _ in range(11):
        tc.post("/api/auth/forgot-password", json=body, headers={"x-forwarded-for": "203.0.113.1"})
    other = tc.post("/api/auth/forgot-password", json=body, headers={"x-forwarded-for": "203.0.113.2"})
    assert other.status_code == 200


def test_ordinary_reads_are_not_counted(api):
    tc, _, user, _ = api
    app.dependency_overrides[get_current_user] = lambda: user
    assert {tc.get("/api/reports").status_code for _ in range(200)} == {200}


def test_a_new_window_starts_fresh(api):
    _, db, _, _ = api
    start = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
    assert [rate_limit.hit(db, "k", 2, 60, start) for _ in range(3)] == [0, 0, 60]
    assert rate_limit.hit(db, "k", 2, 60, start + timedelta(seconds=61)) == 0
