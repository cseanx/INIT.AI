"""The health check fails when the database is unreachable."""

from sqlalchemy.exc import OperationalError

from app.db.session import get_db
from app.main import app


def test_health_reports_a_reachable_database(api):
    tc, _, _, _ = api
    res = tc.get("/api/health")
    assert (res.status_code, res.json()) == (200, {"status": "ok"})


def test_health_fails_when_the_database_is_down(api):
    tc, db, _, _ = api

    class Down:
        def execute(self, *_args, **_kwargs):
            raise OperationalError("SELECT 1", {}, Exception("down"))

    app.dependency_overrides[get_db] = lambda: Down()
    res = tc.get("/api/health")
    assert (res.status_code, res.json()) == (503, {"status": "unavailable"})
