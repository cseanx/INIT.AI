"""Bundled NCR snapshots cover all 17 LGUs and stay shape-compatible."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.services.hotspot_data import load_latest_snapshot
from app.services.ncr_cities import BUNDLED_SNAPSHOT_DIR, NCR_CITIES, is_ncr_city


def _session():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()


def test_all_ncr_city_snapshot_files_exist():
    files = list(BUNDLED_SNAPSHOT_DIR.glob("*.json"))
    assert len(files) == 17
    assert is_ncr_city("Manila")
    assert not is_ncr_city("Cebu City")


def test_bundled_ncr_snapshots_are_complete_and_total_1715_barangays():
    db = _session()
    total_barangays = 0
    try:
        for city in NCR_CITIES:
            payload = load_latest_snapshot(db, city)
            assert payload is not None, city
            assert payload["meta"]["storage"] == "bundled"
            meta = payload["meta"]
            assert meta["city"] == city
            assert meta["region"] == "National Capital Region (NCR)"
            assert meta["summary_version"] == "ncr-summary-v1"
            assert meta["snapshot_hash"]
            assert payload["summary"]
            assert payload["barangays"]
            assert len(payload["barangays"]) == meta["total_barangays"]
            assert payload["summary"]["barangay_count"] == len(payload["barangays"])
            assert all("psgc" in row and "name" in row for row in payload["barangays"])
            total_barangays += len(payload["barangays"])
    finally:
        db.close()
    assert total_barangays == 1715
