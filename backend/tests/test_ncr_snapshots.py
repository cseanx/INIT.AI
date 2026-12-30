"""Bundled NCR snapshots cover all 17 LGUs and stay shape-compatible."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.services.hotspot_data import load_latest_snapshot
from app.services.pilot_areas import BUNDLED_SNAPSHOT_DIR, NCR_CITIES, is_ncr_city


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
            assert meta["summary_version"] == "ncr-summary-v3"
            assert meta["method_version"] == "ncr-8day-v3"
            assert meta["population_source"].startswith("WorldPop 2020")
            assert meta["canopy_source"].startswith("ESA WorldCover 2021 v200")
            assert meta["canopy_reference_year"] == 2021
            assert meta["canopy_proxy_source"].startswith("Sentinel-2 L2A")
            assert meta["canopy_proxy_method_version"] == "sentinel2-canopy-proxy-v1"
            assert meta["canopy_proxy_years"] == [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]
            assert meta["canopy_proxy_baseline_year"] == 2021
            assert meta["canopy_proxy_latest_year"] == 2026
            assert meta["canopy_proxy_resolution_m"] == 40
            assert "canopy_baseline_source" not in meta
            assert meta["snapshot_hash"]
            summary = payload["summary"]
            assert summary
            assert payload["barangays"]
            assert len(payload["barangays"]) == meta["total_barangays"]
            assert summary["barangay_count"] == len(payload["barangays"])
            assert all("psgc" in row and "name" in row for row in payload["barangays"])
            assert all(isinstance(row["population"], int) for row in payload["barangays"])
            assert all(
                set(row["canopy_years"]) == {str(year) for year in range(2019, 2027)}
                for row in payload["barangays"]
            )
            assert all(
                row["canopy_years"][str(year)] is None
                or isinstance(row["canopy_years"][str(year)], (int, float))
                for row in payload["barangays"]
                for year in range(2019, 2027)
            )
            assert any(
                row["canopy_years"]["2026"] is not None
                for row in payload["barangays"]
            )
            assert all("tree_cover_2020_pct" not in row for row in payload["barangays"])
            assert all("canopyChange" not in row for row in payload["barangays"])
            assert summary["canopy_series"]["years"] == list(range(2019, 2027))
            assert summary["canopy_series"]["baseline_year"] == 2021
            assert summary["canopy_series"]["latest_year"] == 2026
            assert summary["canopy_series"]["latest_valid_barangays"] > 0
            assert summary["canopy_series"]["latest_valid_barangays"] == sum(
                1 for row in payload["barangays"] if row["canopy_years"]["2026"] is not None
            )
            validation = summary["canopy_series"]["validation"]
            assert validation["mae_pp"] is not None
            assert validation["correlation"] is not None
            assert validation["f1"] is not None
            assert validation["precision"] is not None
            assert validation["recall"] is not None
            assert validation["threshold"] == summary["canopy_series"]["threshold"]
            assert all(
                detail["valid_barangays"]
                == sum(
                    1
                    for row in payload["barangays"]
                    if row["canopy_years"][str(detail["year"])] is not None
                )
                for detail in summary["canopy_series"]["year_details"]
            )
            assert "canopy_change_mean_pp" not in summary
            assert "canopy_baseline_mean_pct" not in summary
            assert "canopy_loss_count" not in summary
            exposure = summary["exposure"]
            assert exposure["population_total"] > 0
            assert exposure["exposed_population"] <= exposure["population_total"]
            assert exposure["source"].startswith("WorldPop 2020")
            assert all("population_exposed" in rec for rec in payload["recommendations"])
            total_barangays += len(payload["barangays"])
    finally:
        db.close()
    assert total_barangays == 1715
