"""Tests for the report-ownership transfer job."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.jobs.transfer_report_ownership import transfer_ownership
from app.models import Report, User


def _session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, autoflush=False)()


def test_transfer_ownership_reassigns_every_report():
    db = _session()
    old = User(email="old@lgu.gov.ph", name="Old", password_hash="x", role="LGU Administrator")
    target = User(email="Owner@Example.com", name="Owner", password_hash="x", role="Climate Analyst")
    other = User(email="other@lgu.gov.ph", name="Other", password_hash="x", role="Climate Analyst")
    db.add_all([old, target, other])
    db.flush()
    db.add_all(
        [
            Report(title="A", type="Summary", created_by_id=old.id),
            Report(title="B", type="Summary", created_by_id=other.id),
            Report(title="C", type="Summary", created_by_id=None),
        ]
    )
    db.commit()

    user, count, before = transfer_ownership(db, "owner@example.com")
    db.commit()
    assert user is not None and user.id == target.id
    assert count == 3
    assert before == {str(old.id): 1, str(other.id): 1, "unowned": 1}
    owners = {r.created_by_id for r in db.scalars(select(Report))}
    assert owners == {target.id}


def test_transfer_ownership_unknown_account_changes_nothing():
    db = _session()
    db.add(User(email="a@b.c", name="A", password_hash="x", role="Climate Analyst"))
    db.add(Report(title="A", type="Summary"))
    db.commit()
    user, count, before = transfer_ownership(db, "missing@example.com")
    assert user is None
    assert count == 0
    assert before == {}
    assert db.scalar(select(Report)).created_by_id is None
