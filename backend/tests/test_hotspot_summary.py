"""Unit tests for the hotspot snapshot summary and report metrics."""

import sys
from datetime import date
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.jobs import hotspots_qc as job
from app.services.hotspot_data import add_freshness, report_metrics


def _record(
    name: str,
    p90: float | None,
    *,
    severity: str | None = None,
    tree: float = 20.0,
    built: float = 70.0,
    area: float = 100.0,
    mean: float | None = None,
    pixels: int = 5,
    population: int | None = None,
    priority: bool | None = None,
) -> dict:
    return {
        "psgc": f"psgc-{name}",
        "name": name,
        "temp": p90,
        "mean_lst": mean if mean is not None else p90,
        "p90_lst": p90,
        "canopy": round(tree),
        "tree_cover_pct": tree,
        "built_pct": built,
        "population": population,
        "trend": None,
        "area": area,
        "valid_pixel_pct": 100.0,
        "valid_pixels": pixels,
        "sample_confidence": job._sample_confidence(pixels),
        "driver": "test",
        "priority": severity in ("critical", "high") if priority is None else priority,
        "severity": severity,
    }


def test_qc_mask_keeps_only_clear_sky_with_low_error():
    lst = np.array([[3000, 3000, 0, 65535, 3000]], dtype="uint16")
    qc = np.array([[0b00000000, 0b00000010, 0b00000000, 0b00000000, 0b10000000]], dtype="uint8")

    mask = job._qc_valid_mask(lst, qc)

    assert mask.tolist() == [[True, False, False, False, False]]


def test_severity_uses_current_snapshot_thresholds():
    thresholds = {"moderate_p90_c": 32.8, "high_p90_c": 33.2, "critical_p90_c": 33.7}

    assert job._severity(34.0, thresholds) == "critical"
    assert job._severity(33.4, thresholds) == "high"
    assert job._severity(33.0, thresholds) == "moderate"
    assert job._severity(32.0, thresholds) is None
    assert job._severity(None, thresholds) is None


def test_summary_uses_all_barangays_and_area_weighted_canopy():
    records = [
        _record("Hot", 34.0, severity="critical", tree=0, built=100, area=100, mean=34.0, pixels=10),
        _record("Warm", 33.0, severity="moderate", tree=20, built=70, area=100, mean=33.0, pixels=5),
        _record("Cool", 31.0, severity=None, tree=50, built=30, area=200, mean=31.0, pixels=5),
    ]
    thresholds = {"moderate_p90_c": 32.0, "high_p90_c": 33.5, "critical_p90_c": 33.8}
    summary = job._summary(
        records,
        [records[0], records[1]],
        thresholds,
        [{"label": "Tree cover", "value": 25.0, "color": "#2f7d4f"}],
        None,
    )

    assert summary["barangay_count"] == 3
    assert summary["with_data_count"] == 3
    assert summary["no_data_count"] == 0
    assert summary["hotspot_count"] == 2
    assert summary["severity_counts"] == {
        "critical": 1,
        "high": 0,
        "moderate": 1,
        "low": 1,
    }
    # Weighted by valid pixels: (34*10 + 33*5 + 31*5) / 20
    assert summary["mean_lst_c"] == 33.0
    # Area-weighted canopy: (0*100 + 20*100 + 50*200) / 400
    assert summary["canopy_mean_pct"] == 30.0
    assert summary["tree_area_ha"] == 120
    assert summary["exposure"] is None
    assert "canopy_change_mean_pp" not in summary
    assert "canopy_baseline_mean_pct" not in summary


def test_summary_groups_population_by_severity():
    records = [
        _record(
            "Critical", 34.0, severity="critical", tree=2,
            area=100, population=10_000, priority=True,
        ),
        _record(
            "High", 33.2, severity="high", tree=10,
            area=100, population=4_000, priority=True,
        ),
        _record(
            "Low", 31.0, severity=None, tree=40,
            area=200, population=6_000, priority=False,
        ),
        _record(
            "NoData", None, severity=None, tree=20,
            area=50, population=1_000, priority=False,
        ),
    ]
    thresholds = {"moderate_p90_c": 32.0, "high_p90_c": 33.0, "critical_p90_c": 33.8}
    summary = job._summary(
        records, [records[0], records[1]], thresholds, [], None
    )

    exposure = summary["exposure"]
    assert exposure["population_total"] == 21_000
    assert exposure["critical_population"] == 10_000
    assert exposure["high_population"] == 4_000
    assert exposure["moderate_population"] == 0
    assert exposure["below_threshold_population"] == 6_000
    assert exposure["no_data_population"] == 1_000
    assert exposure["priority_population"] == 14_000
    assert exposure["exposed_population"] == 14_000
    assert exposure["exposed_share_pct"] == 66.7
    assert "canopy_change_mean_pp" not in summary
    assert "canopy_change_note" not in summary


def test_recommendations_are_derived_and_have_no_invented_cooling():
    records = [
        _record("Hot", 34.0, severity="critical", tree=5, built=90),
        _record("Cool", 31.0, severity=None, tree=50, built=20),
    ]
    recommendations = job._recommendations([records[0]], records)

    assert len(recommendations) == 2
    assert {rec["category"] for rec in recommendations} == {
        "tree-canopy",
        "cool-surfaces",
    }
    assert all(rec["estimated_effect"] is None for rec in recommendations)
    assert all(rec["barangay"] == "Hot" for rec in recommendations)
    assert all(rec["population_exposed"] is None for rec in recommendations)


def test_recommendation_priority_uses_residents_after_severity():
    records = [
        _record("SmallHot", 35.0, severity="critical", tree=5, built=90, population=2_000),
        _record("ManyPeople", 34.6, severity="critical", tree=5, built=90, population=40_000),
        _record("HighSpot", 34.0, severity="high", tree=5, built=90, population=90_000),
    ]
    recommendations = job._recommendations(
        [records[0], records[1], records[2]], records
    )
    names = [rec["barangay"] for rec in recommendations]
    # Both critical actions for the higher-population barangay come first.
    assert names[:2] == ["ManyPeople", "ManyPeople"]
    assert recommendations[0]["population_exposed"] == 40_000
    assert names[2:] == ["SmallHot", "SmallHot", "HighSpot", "HighSpot"]


def test_report_metrics_and_freshness_come_from_the_snapshot():
    payload = {
        "meta": {
            "period_start": "2026-11-25",
            "period_end": "2026-12-02",
            "generated_at": "2026-12-05T12:00:00+00:00",
            "snapshot_hash": "b" * 64,
            "method_version": "qc-8day-v2",
        },
        "summary": {
            "mean_lst_c": 32.1,
            "canopy_mean_pct": 27.3,
            "severity_counts": {"critical": 16, "high": 20, "moderate": 39, "low": 67},
        },
        "items": [{"name": "Hottest", "p90_lst": 34.7}],
        "recommendations": [{"id": "one"}, {"id": "two"}],
    }

    metrics = report_metrics(payload)
    assert metrics["avg_surface_temp"] == 32.1
    assert metrics["peak_temp"] == 34.7
    assert metrics["peak_area"] == "Hottest"
    assert metrics["critical_count"] == 16
    assert metrics["avg_canopy"] == 27.3
    assert metrics["mitigation_projects"] == 2
    assert metrics["snapshot_hash"] == "b" * 64

    fresh = add_freshness(payload, today=date(2026, 12, 9))
    assert fresh["meta"]["data_age_days"] == 7
    assert fresh["meta"]["is_stale"] is False

    stale = add_freshness(payload, today=date(2027, 1, 15))
    assert stale["meta"]["is_stale"] is True
