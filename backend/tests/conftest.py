"""Shared in-memory API client: a database holding one user and one report."""

import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import Report, User


@pytest.fixture()
def api():
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine, autoflush=False)()
    user = User(email="t@init.ai", name="T", password_hash="x", role="Climate Analyst")
    db.add(user)
    db.flush()
    report = Report(
        title="Private report",
        type="Summary",
        status="ready",
        city="Quezon City",
        recommendations="internal",
        auto_priority_areas=False,
        generated_at=datetime(2026, 8, 31, tzinfo=timezone.utc),
    )
    db.add(report)
    db.commit()
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as tc:
        yield tc, db, user, report
    app.dependency_overrides.clear()
    db.close()
