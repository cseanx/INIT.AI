"""Pure-helper tests for the Sentinel-2 dry-season canopy proxy series."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np

from app.jobs import canopy_series as cs


def _metadata() -> dict:
    return {
        "method_version": cs.METHOD_VERSION,
        "source": cs.PROXY_SOURCE,
        "method": "NDVI threshold calibrated against ESA WorldCover 2021 tree class",
        "threshold": 0.45,
        "resolution_m": 40,
        "season": "January-May dry season",
        "years": list(cs.YEARS),
        "baseline_year": cs.BASELINE_YEAR,
        "latest_year": cs.LATEST_YEAR,
        "latest_epoch_label": "2026 dry season (Jan-May)",
        "reference": {
            "year": 2021,
            "source": "ESA WorldCover 2021 v200",
            "tree_class": "Trees (class 10)",
        },
        "validation": {
            "valid_barangays": 2,
            "correlation": 0.9,
            "mae_pp": 2.0,
            "bias_pp": 0.4,
        },
        "year_details": [],
        "note": cs.PROXY_NOTE,
    }


def test_proxy_note_is_explicit_about_screening_status():
    note = cs.PROXY_NOTE.lower()
    assert "sentinel-2" in note
    assert "screening estimates" in note
    assert "not an official tree-cover census" in note
    assert "worldcover 2021" in note


def test_attach_canopy_series_adds_years_and_change():
    series = {
        "years": list(cs.YEARS),
        "by_psgc": {
            "psgc-1": {
                "2019": 10.0,
                "2020": 11.0,
                "2021": 12.0,
                "2022": 12.5,
                "2023": 13.0,
                "2024": 13.5,
                "2025": 14.0,
                "2026": 9.5,
            },
            "psgc-2": {
                "2019": None,
                "2020": None,
                "2021": None,
                "2022": None,
                "2023": None,
                "2024": None,
                "2025": None,
                "2026": None,
            },
        },
    }
    records = [{"psgc": "psgc-1"}, {"psgc": "psgc-2"}, {"psgc": "unknown"}]
    cs.attach_canopy_series(records, series)

    first = records[0]
    assert set(first["canopy_years"]) == {str(year) for year in cs.YEARS}
    assert first["canopy_years"]["2026"] == 9.5
    assert first["canopy_proxy_latest_pct"] == 9.5
    assert first["canopy_proxy_change_pp"] == -2.5

    for record in records[1:]:
        assert set(record["canopy_years"]) == {str(year) for year in cs.YEARS}
        assert all(value is None for value in record["canopy_years"].values())
        assert record["canopy_proxy_latest_pct"] is None
        assert record["canopy_proxy_change_pp"] is None


def test_city_summary_is_area_weighted_and_counts_changes():
    series = {
        "years": list(cs.YEARS),
        "by_psgc": {
            "a": {str(year): 20.0 for year in cs.YEARS},
            "b": {str(year): 10.0 for year in cs.YEARS},
            "c": {str(year): None for year in cs.YEARS},
        },
    }
    series["by_psgc"]["a"]["2026"] = 16.0
    series["by_psgc"]["a"]["2021"] = 20.0
    series["by_psgc"]["b"]["2026"] = 10.0
    series["by_psgc"]["b"]["2021"] = 12.0
    records = [
        {"psgc": "a", "area": 100},
        {"psgc": "b", "area": 300},
        {"psgc": "c", "area": 100},
    ]
    cs.attach_canopy_series(records, series)
    summary = cs.summarize_city_canopy(records, _metadata())

    # Baseline (2021): (20*100 + 12*300) / 400 = 14.0
    # Latest (2026): (16*100 + 10*300) / 400 = 11.5
    assert summary["baseline_mean_pct"] == 14.0
    assert summary["latest_mean_pct"] == 11.5
    assert summary["change_mean_pp"] == -2.5
    assert summary["baseline_valid_barangays"] == 2
    assert summary["latest_valid_barangays"] == 2
    assert summary["total_barangays"] == 3
    assert summary["losing_count"] == 2
    assert summary["gaining_count"] == 0
    assert summary["stable_count"] == 0
    assert summary["years"] == list(cs.YEARS)
    assert summary["note"] == cs.PROXY_NOTE


def test_barangay_validation_metrics_compare_proxy_to_reference():
    result = cs._compare_barangay_values(
        {"a": 10.0, "b": 20.0, "c": None},
        {"a": 9.0, "b": 21.0, "c": 5.0},
    )

    assert result["valid_barangays"] == 2
    assert result["mae_pp"] == 1.0
    assert result["bias_pp"] == 0.0
    assert result["correlation"] == 1.0


def test_threshold_calibration_separates_synthetic_tree_pixels():
    ndvi = np.empty((200, 100), dtype="float32")
    ndvi[:, :50] = 0.6
    ndvi[:, 50:] = 0.2
    clear = np.ones_like(ndvi, dtype="uint8")
    worldcover = np.empty((200, 100), dtype="uint8")
    worldcover[:, :50] = 10
    worldcover[:, 50:] = 30

    calibration = cs._calibrate_threshold(ndvi, clear, worldcover)

    assert calibration["f1"] == 1.0
    assert calibration["precision"] == 1.0
    assert calibration["recall"] == 1.0
    assert 0.2 <= calibration["threshold"] <= 0.6
    assert calibration["valid_pixels"] == 20_000


def test_zonal_pct_ignores_nan_and_empty_masks():
    values = np.array([[0.5, np.nan], [0.2, 0.7]], dtype="float32")
    masks = {
        "has-data": (0, 2, 0, 2, np.ones((2, 2), dtype=bool)),
        "empty": (0, 0, 0, 0, np.zeros((0, 0), dtype=bool)),
    }

    result = cs._zonal_pct(values, masks, lambda arr: arr >= 0.45)

    # Three finite pixels (0.5, 0.2, 0.7); two pass the threshold.
    assert result["has-data"] == 66.7
    assert result["empty"] is None
