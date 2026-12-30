"""Bundled Oriental Mindoro snapshots cover all 15 LGUs and stay compatible."""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.jobs.hotspots_region import _already_current
from app.services.hotspot_data import load_latest_snapshot
from app.services.pilot_areas import (
    ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR,
    ORIENTAL_MINDORO_CITIES,
    is_ncr_city,
    is_oriental_mindoro_city,
    is_pilot_city,
)


def _session():
    engine = create_engine(
        "sqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()


def test_all_oriental_mindoro_snapshot_files_exist():
    files = list(ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR.glob("*.json"))
    assert len(files) == 15
    assert len(ORIENTAL_MINDORO_CITIES) == 15
    assert is_pilot_city("Calapan City")
    assert is_oriental_mindoro_city("Calapan City")
    assert not is_ncr_city("Calapan City")
    assert not is_pilot_city("Cebu City")


def test_bundled_oriental_mindoro_snapshots_are_complete_and_total_426_barangays():
    db = _session()
    total_barangays = 0
    try:
        for city in ORIENTAL_MINDORO_CITIES:
            payload = load_latest_snapshot(db, city)
            assert payload is not None, city
            assert payload["meta"]["storage"] == "bundled"
            meta = payload["meta"]
            assert meta["city"] == city
            assert meta["region"] == "Oriental Mindoro (MIMAROPA)"
            assert meta["province"] == "Oriental Mindoro"
            assert meta["summary_version"] == "om-summary-v3"
            assert meta["method_version"] == "om-8day-v1"
            assert meta["population_source"].startswith("WorldPop 2020")
            assert meta["canopy_source"].startswith("ESA WorldCover 2021 v200")
            assert meta["canopy_reference_year"] == 2021
            assert meta["canopy_proxy_source"].startswith("Sentinel-2 L2A")
            assert meta["canopy_proxy_method_version"] == "sentinel2-canopy-proxy-v1"
            assert meta["canopy_proxy_years"] == list(range(2019, 2027))
            assert meta["boundary_source"].startswith("PSA/NAMRIA")
            assert meta["snapshot_hash"]
            summary = payload["summary"]
            assert payload["barangays"]
            assert len(payload["barangays"]) == meta["total_barangays"]
            assert summary["barangay_count"] == len(payload["barangays"])
            assert all("psgc" in row and "name" in row for row in payload["barangays"])
            assert all(isinstance(row["population"], int) for row in payload["barangays"])
            assert all(
                set(row["canopy_years"]) == {str(year) for year in range(2019, 2027)}
                for row in payload["barangays"]
            )
            series = summary["canopy_series"]
            assert series["years"] == list(range(2019, 2027))
            assert series["baseline_year"] == 2021
            assert series["latest_year"] == 2026
            assert series["latest_valid_barangays"] > 0
            assert series["validation"]["mae_pp"] is not None
            assert series["validation"]["correlation"] is not None
            exposure = summary["exposure"]
            assert exposure["population_total"] > 0
            assert exposure["exposed_population"] <= exposure["population_total"]
            total_barangays += len(payload["barangays"])
    finally:
        db.close()
    assert total_barangays == 426


def test_if_newer_detects_matching_bundled_period():
    sample = sorted(ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR.glob("*.json"))[0]
    meta = json.loads(sample.read_text(encoding="utf-8"))["meta"]
    item = SimpleNamespace(
        properties={
            "start_datetime": meta["period_start"],
            "end_datetime": meta["period_end"],
        }
    )
    assert _already_current(item, "oriental-mindoro") is True
