"""Build the real Quezon City 8-day hotspot snapshot.

This is the pilot pipeline for QC: read the raw MODIS Aqua 8-day LST COG and
its QC layer from the Microsoft Planetary Computer, compute per-barangay
statistics against PSA/NAMRIA boundaries, join ESA WorldCover land-cover
fractions, and write a snapshot consumed by the API and the bundled frontend
fallback.

The snapshot carries every barangay (including below-threshold and no-data
areas), a city summary, and mitigation recommendations derived from the same
data. That lets the product show real values or an explicit unavailable state
instead of falling back to demo numbers.

Run from `backend/`:

    python -m app.jobs.hotspots_qc --persist
"""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import planetary_computer
import rasterio
from affine import Affine
from pystac_client import Client
from rasterio.enums import Resampling
from rasterio.features import rasterize
from rasterio.warp import transform_bounds, transform_geom
from rasterio.windows import from_bounds

from app.jobs.decision_layers import (
    WORLDPOP_NOTE,
    WORLDPOP_RESOLUTION_M,
    WORLDPOP_SOURCE,
    WORLDPOP_URL,
    WORLDPOP_YEAR,
)

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
CITY = "Quezon City"
QC_BBOX = (120.90, 14.50, 121.20, 14.85)
MIN_VALID_PCT = 30.0
METHOD_VERSION = "qc-8day-v2"
SUMMARY_VERSION = "qc-summary-v2"

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "app" / "data"
BOUNDARY_PATH = DATA_DIR / "barangays_qc.geojson"
OUTPUT_PATH = DATA_DIR / "hotspots_qc_latest.json"
PUBLIC_OUTPUT_PATH = BACKEND_DIR.parent / "public" / "data" / "hotspots_qc_latest.json"

# ESA WorldCover 2021 classes present in / around Quezon City. Colors are a
# vivid rendition of ESA's class hues, tuned to stay saturated on both the
# dark and light card surfaces.
LAND_COVER_CLASSES: dict[int, tuple[str, str]] = {
    10: ("Tree cover", "#2fb15c"),
    20: ("Shrubland", "#74d05c"),
    30: ("Grassland", "#b8e34b"),
    40: ("Cropland", "#f2b53c"),
    50: ("Built-up", "#e25353"),
    60: ("Bare / sparse", "#e3c98f"),
    80: ("Water", "#3f9de0"),
    90: ("Wetland", "#4fc3ad"),
    95: ("Mangrove", "#2b9d82"),
}

SEVERITY_RANK = {"critical": 3, "high": 2, "moderate": 1}


def _open_client() -> Client:
    return Client.open(STAC_URL)


def _latest_lst_items(limit: int = 8) -> list[Any]:
    client = _open_client()
    end = datetime.now(UTC)
    start = end - timedelta(days=120)
    search = client.search(
        collections=["modis-11A2-061"],
        bbox=QC_BBOX,
        datetime=f"{start.date().isoformat()}/{end.date().isoformat()}",
        limit=50,
    )
    items = [item for item in search.items() if item.id.startswith("MYD11A2")]
    items.sort(key=lambda item: item.properties["start_datetime"], reverse=True)
    return items[:limit]


def _latest_worldcover_item() -> Any:
    client = _open_client()
    search = client.search(
        collections=["esa-worldcover"],
        bbox=QC_BBOX,
        limit=20,
    )
    items = [item for item in search.items() if "2021" in item.id]
    if not items:
        raise RuntimeError("No ESA WorldCover 2021 item intersects Quezon City")
    items.sort(key=lambda item: item.id, reverse=True)
    return items[0]


def _qc_valid_mask(lst: np.ndarray, qc: np.ndarray) -> np.ndarray:
    """Keep clear-sky pixels with LST error <= 2 K.

    QC_Day bits 0-1: 00 good, 01 other quality, 10 cloud, 11 not produced.
    Bits 6-7: 00 <=1 K, 01 <=2 K, 10 <=3 K, 11 >3 K.
    """
    mandatory = qc & 0b11
    error = (qc >> 6) & 0b11
    return (lst > 0) & (lst != 65535) & (mandatory <= 1) & (error <= 1)


def _read_lst_grid(item: Any) -> tuple[np.ndarray, np.ndarray, Any, Any]:
    signed = planetary_computer.sign_item(item)
    lst_url = signed.assets["LST_Day_1km"].href
    qc_url = signed.assets["QC_Day"].href

    with rasterio.open(lst_url) as src:
        bounds = transform_bounds("EPSG:4326", src.crs, *QC_BBOX)
        window = from_bounds(*bounds, transform=src.transform).round_offsets().round_lengths()
        lst_raw = src.read(1, window=window)
        transform = src.window_transform(window)
        crs = src.crs

    with rasterio.open(qc_url) as qc_src:
        qc = qc_src.read(1, window=window)

    lst_c = lst_raw.astype("float32") * 0.02 - 273.15
    valid = _qc_valid_mask(lst_raw, qc)
    return lst_c, valid, transform, crs


def _read_worldcover_grid() -> tuple[np.ndarray, Any]:
    item = _latest_worldcover_item()
    signed = planetary_computer.sign_item(item)
    with rasterio.open(signed.assets["map"].href) as src:
        window = from_bounds(*QC_BBOX, transform=src.transform).round_offsets().round_lengths()
        # 10 m source; sample at 50 m for fast zonal fractions.
        out_shape = (max(1, int(window.height) // 5), max(1, int(window.width) // 5))
        data = src.read(
            1,
            window=window,
            out_shape=out_shape,
            resampling=Resampling.nearest,
        )
        transform = src.window_transform(window) * Affine.scale(5, 5)
    return data, transform


def _feature_mask(
    feature: dict[str, Any],
    shape: tuple[int, int],
    transform: Any,
    crs: Any,
) -> np.ndarray:
    geometry = transform_geom("EPSG:4326", crs, feature["geometry"], precision=6)
    return rasterize(
        [(geometry, 1)],
        out_shape=shape,
        transform=transform,
        fill=0,
        all_touched=True,
        dtype="uint8",
    ).astype(bool)


def _city_mask(
    features: list[dict[str, Any]],
    shape: tuple[int, int],
    transform: Any,
    crs: Any,
) -> np.ndarray:
    geometries = [
        transform_geom("EPSG:4326", crs, feature["geometry"], precision=6)
        for feature in features
    ]
    return rasterize(
        [(geometry, 1) for geometry in geometries],
        out_shape=shape,
        transform=transform,
        fill=0,
        all_touched=False,
        dtype="uint8",
    ).astype(bool)


def _area_ha(feature: dict[str, Any]) -> float:
    props = feature["properties"]
    area_m2 = props.get("area_crs")
    if isinstance(area_m2, (int, float)) and area_m2 > 0:
        return float(area_m2) / 10_000
    area_km2 = props.get("area_km2")
    if isinstance(area_km2, (int, float)) and area_km2 > 0:
        return float(area_km2) * 100
    return 0.0


def _driver(tree_pct: float, built_pct: float) -> str:
    if built_pct >= 50 and tree_pct < 15:
        return f"{built_pct:.0f}% built-up · {tree_pct:.0f}% tree cover"
    if built_pct >= 50:
        return f"{built_pct:.0f}% built-up · limited shade"
    if tree_pct < 20:
        return f"{tree_pct:.0f}% tree cover · exposed surface"
    if tree_pct >= 40:
        return f"{tree_pct:.0f}% tree cover · high-canopy baseline"
    return f"{built_pct:.0f}% built-up · {tree_pct:.0f}% tree cover"


def _sample_confidence(valid_pixels: int) -> str:
    """A 1 km product cannot resolve small barangays equally well."""
    if valid_pixels >= 6:
        return "high"
    if valid_pixels >= 3:
        return "medium"
    return "low"


def _severity(p90: float | None, thresholds: dict[str, float]) -> str | None:
    if p90 is None:
        return None
    if p90 >= thresholds["critical_p90_c"]:
        return "critical"
    if p90 >= thresholds["high_p90_c"]:
        return "high"
    if p90 >= thresholds["moderate_p90_c"]:
        return "moderate"
    return None


def _weighted_mean(values: list[float], weights: list[int]) -> float | None:
    total_weight = sum(weights)
    if not values or total_weight <= 0:
        return None
    return float(sum(value * weight for value, weight in zip(values, weights)) / total_weight)


def _land_cover(
    features: list[dict[str, Any]],
    wc_data: np.ndarray,
    wc_transform: Any,
) -> list[dict[str, Any]]:
    mask = _city_mask(features, wc_data.shape, wc_transform, "EPSG:4326")
    values = wc_data[mask]
    if values.size == 0:
        return []

    total = int(values.size)
    entries: list[dict[str, Any]] = []
    for code, (label, color) in LAND_COVER_CLASSES.items():
        count = int((values == code).sum())
        if count:
            entries.append(
                {
                    "class_code": code,
                    "label": label,
                    "value": round(count / total * 100, 1),
                    "color": color,
                }
            )

    known = set(LAND_COVER_CLASSES)
    other = int((~np.isin(values, list(known))).sum())
    if other:
        entries.append(
            {
                "class_code": 0,
                "label": "Other / unclassified",
                "value": round(other / total * 100, 1),
                "color": "#7c7c86",
            }
        )

    entries.sort(key=lambda entry: entry["value"], reverse=True)
    return entries


def _read_previous_stats(
    item: Any,
    features: list[dict[str, Any]],
) -> tuple[dict[str, dict[str, float]], str, str]:
    prev_c, prev_valid, transform, crs = _read_lst_grid(item)
    stats: dict[str, dict[str, float]] = {}
    for feature in features:
        props = feature["properties"]
        psgc = str(props.get("adm4_psgc") or "")
        mask = _feature_mask(feature, prev_c.shape, transform, crs)
        total_pixels = int(mask.sum())
        values = prev_c[mask & prev_valid]
        if values.size == 0 or total_pixels == 0:
            continue
        valid_pct = values.size / total_pixels * 100
        if valid_pct < MIN_VALID_PCT:
            continue
        stats[psgc] = {
            "p90": float(np.percentile(values, 90)),
            "mean": float(values.mean()),
            "valid_pixels": int(values.size),
        }
    return (
        stats,
        str(item.properties["start_datetime"])[:10],
        str(item.properties["end_datetime"])[:10],
    )


def _previous_summary(
    stats: dict[str, dict[str, float]],
    thresholds: dict[str, float],
    period_start: str,
    period_end: str,
) -> dict[str, Any]:
    p90_values = [entry["p90"] for entry in stats.values()]
    severities = [_severity(value, thresholds) for value in p90_values]
    counts = {
        "critical": sum(1 for value in severities if value == "critical"),
        "high": sum(1 for value in severities if value == "high"),
        "moderate": sum(1 for value in severities if value == "moderate"),
        "low": sum(1 for value in severities if value is None),
    }
    return {
        "period_start": period_start,
        "period_end": period_end,
        "with_data_count": len(stats),
        "hotspot_count": counts["critical"] + counts["high"] + counts["moderate"],
        "mean_lst_c": round(
            _weighted_mean(
                [entry["mean"] for entry in stats.values()],
                [entry["valid_pixels"] for entry in stats.values()],
            )
            or 0.0,
            1,
        ),
        "mean_p90_c": round(float(np.mean(p90_values)) if p90_values else 0.0, 1),
        "severity_counts": counts,
        "thresholds_used": "current",
    }


def _summary(
    records: list[dict[str, Any]],
    items: list[dict[str, Any]],
    thresholds: dict[str, float],
    land_cover: list[dict[str, Any]],
    previous: dict[str, Any] | None,
) -> dict[str, Any]:
    with_data = [record for record in records if record["p90_lst"] is not None]
    p90_values = [record["p90_lst"] for record in with_data]
    severity_counts = {
        "critical": sum(1 for record in records if record["severity"] == "critical"),
        "high": sum(1 for record in records if record["severity"] == "high"),
        "moderate": sum(1 for record in records if record["severity"] == "moderate"),
        "low": sum(1 for record in with_data if record["severity"] is None),
    }
    canopy_area = sum(
        record["area"] * record["tree_cover_pct"] / 100
        for record in records
        if record["area"] > 0
    )
    total_area = sum(record["area"] for record in records if record["area"] > 0)
    canopy_mean = (
        sum(record["area"] * record["tree_cover_pct"] for record in records if record["area"] > 0)
        / total_area
        if total_area > 0
        else 0.0
    )
    built_mean = (
        sum(record["area"] * record["built_pct"] for record in records if record["area"] > 0)
        / total_area
        if total_area > 0
        else 0.0
    )

    # Population exposure: only present when every record carries a numeric
    # WorldPop zonal estimate. Residents are grouped by their barangay's
    # p90 LST severity class; this is an area-based exposure count, not a
    # health-risk estimate.
    has_population = any(
        isinstance(record.get("population"), (int, float)) for record in records
    )
    exposure: dict[str, Any] | None = None
    exposure_note = "Population exposure is unavailable for this snapshot."
    if has_population:
        def population_of(record: dict[str, Any]) -> int:
            value = record.get("population")
            if isinstance(value, (int, float)) and value > 0:
                return int(round(value))
            return 0

        critical_pop = sum(
            population_of(r) for r in records if r.get("severity") == "critical"
        )
        high_pop = sum(population_of(r) for r in records if r.get("severity") == "high")
        moderate_pop = sum(
            population_of(r) for r in records if r.get("severity") == "moderate"
        )
        low_pop = sum(
            population_of(r)
            for r in records
            if r.get("p90_lst") is not None and r.get("severity") is None
        )
        no_data_pop = sum(
            population_of(r) for r in records if r.get("p90_lst") is None
        )
        priority_pop = sum(
            population_of(r) for r in records if r.get("priority") is True
        )
        total_pop = critical_pop + high_pop + moderate_pop + low_pop + no_data_pop
        exposed_pop = critical_pop + high_pop + moderate_pop
        exposure = {
            "source": WORLDPOP_SOURCE,
            "source_url": WORLDPOP_URL,
            "year": WORLDPOP_YEAR,
            "resolution_m": WORLDPOP_RESOLUTION_M,
            "population_total": total_pop,
            "exposed_population": exposed_pop,
            "exposed_share_pct": round(exposed_pop / total_pop * 100, 1)
            if total_pop
            else 0.0,
            "critical_population": critical_pop,
            "high_population": high_pop,
            "moderate_population": moderate_pop,
            "below_threshold_population": low_pop,
            "no_data_population": no_data_pop,
            "priority_population": priority_pop,
            "note": WORLDPOP_NOTE,
        }
        exposure_note = WORLDPOP_NOTE

    return {
        "summary_version": SUMMARY_VERSION,
        "barangay_count": len(records),
        "with_data_count": len(with_data),
        "no_data_count": len(records) - len(with_data),
        "hotspot_count": len(items),
        "mean_lst_c": round(
            _weighted_mean(
                [record["mean_lst"] for record in with_data],
                [record["valid_pixels"] for record in with_data],
            )
            or 0.0,
            1,
        ),
        "mean_p90_c": round(float(np.mean(p90_values)) if p90_values else 0.0, 1),
        "median_p90_c": round(float(np.median(p90_values)) if p90_values else 0.0, 1),
        "canopy_mean_pct": round(canopy_mean, 1),
        "built_mean_pct": round(built_mean, 1),
        "tree_area_ha": round(canopy_area),
        "severity_counts": severity_counts,
        "land_cover": land_cover,
        "thresholds": thresholds,
        "previous": previous,
        "exposure": exposure,
        "exposure_note": exposure_note,
    }


def _recommendations(
    items: list[dict[str, Any]],
    records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    by_name = {record["name"]: record for record in records}
    candidates: list[dict[str, Any]] = []

    for item in items:
        record = by_name.get(item["name"], item)
        severity = record["severity"]
        if severity not in ("critical", "high"):
            continue
        if record.get("sample_confidence") == "low":
            continue

        tree = float(record["tree_cover_pct"])
        built = float(record["built_pct"])
        p90 = float(record["p90_lst"])
        raw_population = record.get("population")
        population_exposed = (
            int(round(raw_population))
            if isinstance(raw_population, (int, float)) and raw_population >= 0
            else None
        )
        rationale = (
            f"{p90:.1f}°C p90 surface temperature with "
            f"{tree:.0f}% tree cover and {built:.0f}% built-up surface."
        )

        if tree < 25:
            candidates.append(
                {
                    "id": f"{record['psgc']}-tree-canopy",
                    "barangay": record["name"],
                    "psgc": record["psgc"],
                    "category": "tree-canopy",
                    "action": "Expand tree canopy",
                    "rationale": rationale,
                    "priority": severity,
                    "tree_cover_pct": tree,
                    "built_pct": built,
                    "p90_lst": p90,
                    "area_ha": record["area"],
                    "population_exposed": population_exposed,
                    "estimated_effect": None,
                    "note": "No verified cooling estimate for this site yet.",
                }
            )

        if built >= 60:
            candidates.append(
                {
                    "id": f"{record['psgc']}-cool-surfaces",
                    "barangay": record["name"],
                    "psgc": record["psgc"],
                    "category": "cool-surfaces",
                    "action": "Cool roofs and shaded walkways",
                    "rationale": rationale,
                    "priority": severity,
                    "tree_cover_pct": tree,
                    "built_pct": built,
                    "p90_lst": p90,
                    "area_ha": record["area"],
                    "population_exposed": population_exposed,
                    "estimated_effect": None,
                    "note": "No verified cooling estimate for this site yet.",
                }
            )

    candidates.sort(
        key=lambda entry: (
            SEVERITY_RANK.get(entry["priority"], 0),
            entry.get("population_exposed") or 0,
            entry["p90_lst"],
            -entry["tree_cover_pct"],
        ),
        reverse=True,
    )
    return candidates[:12]


def _snapshot_hash(payload: dict[str, Any]) -> str:
    """Hash the data-bearing snapshot, excluding timestamps and the hash itself."""
    core = {
        "meta": {
            key: value
            for key, value in payload["meta"].items()
            if key not in ("generated_at", "snapshot_hash")
        },
        "summary": payload["summary"],
        "barangays": payload["barangays"],
        "items": payload["items"],
        "recommendations": payload["recommendations"],
    }
    encoded = json.dumps(
        core,
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def build_snapshot() -> dict[str, Any]:
    features = json.loads(BOUNDARY_PATH.read_text(encoding="utf-8"))["features"]
    items = _latest_lst_items()
    if not items:
        raise RuntimeError("No Aqua MYD11A2 items found for Quezon City")

    latest = items[0]
    previous = items[1] if len(items) > 1 else None
    lst_c, valid, transform, crs = _read_lst_grid(latest)

    previous_stats: dict[str, dict[str, float]] = {}
    previous_period: tuple[str, str] | None = None
    if previous is not None:
        previous_stats, prev_start, prev_end = _read_previous_stats(previous, features)
        previous_period = (prev_start, prev_end)

    wc_data, wc_transform = _read_worldcover_grid()
    land_cover = _land_cover(features, wc_data, wc_transform)

    records: list[dict[str, Any]] = []
    no_data: list[str] = []

    for feature in features:
        props = feature["properties"]
        name = str(props.get("adm4_en") or "Unnamed barangay")
        psgc = str(props.get("adm4_psgc") or "")
        mask = _feature_mask(feature, lst_c.shape, transform, crs)
        total_pixels = int(mask.sum())
        values = lst_c[mask & valid]
        valid_count = int(values.size)
        valid_pct = (valid_count / total_pixels * 100) if total_pixels else 0.0

        wc_mask = _feature_mask(feature, wc_data.shape, wc_transform, "EPSG:4326")
        wc_values = wc_data[wc_mask]
        tree_pct = float((wc_values == 10).mean() * 100) if wc_values.size else 0.0
        built_pct = float((wc_values == 50).mean() * 100) if wc_values.size else 0.0

        record: dict[str, Any] = {
            "psgc": psgc,
            "name": name,
            "temp": None,
            "mean_lst": None,
            "p90_lst": None,
            "canopy": round(tree_pct),
            "tree_cover_pct": round(tree_pct, 1),
            "built_pct": round(built_pct, 1),
            "trend": None,
            "area": round(_area_ha(feature)),
            "valid_pixel_pct": round(valid_pct, 1),
            "valid_pixels": valid_count,
            "sample_confidence": _sample_confidence(valid_count),
            "driver": _driver(tree_pct, built_pct),
            "priority": False,
            "severity": None,
        }

        if valid_count == 0 or valid_pct < MIN_VALID_PCT:
            no_data.append(name)
            records.append(record)
            continue

        p90 = float(np.percentile(values, 90))
        mean = float(values.mean())
        previous_entry = previous_stats.get(psgc)
        record.update(
            {
                "temp": round(p90, 1),
                "mean_lst": round(mean, 1),
                "p90_lst": round(p90, 1),
                "trend": (
                    round(p90 - previous_entry["p90"], 1)
                    if previous_entry is not None
                    else None
                ),
            }
        )
        records.append(record)

    p90_values = [record["p90_lst"] for record in records if record["p90_lst"] is not None]
    if not p90_values:
        raise RuntimeError("No barangays had enough clear-sky LST pixels")

    q50, q75, q90 = (float(value) for value in np.percentile(p90_values, [50, 75, 90]))
    thresholds = {
        "moderate_p90_c": round(q50, 1),
        "high_p90_c": round(q75, 1),
        "critical_p90_c": round(q90, 1),
    }
    canopies = [record["tree_cover_pct"] for record in records]
    median_canopy = float(np.median(canopies)) if canopies else 0.0

    hotspots: list[dict[str, Any]] = []
    for record in records:
        severity = _severity(record["p90_lst"], thresholds)
        if severity is None:
            continue
        record["severity"] = severity
        record["priority"] = (
            record["valid_pixels"] >= 3
            and (
                severity == "critical"
                or (
                    severity == "high"
                    and record["tree_cover_pct"] <= median_canopy
                )
            )
        )
        hotspots.append(record)

    hotspots.sort(key=lambda entry: entry["p90_lst"], reverse=True)

    previous_summary = (
        _previous_summary(
            previous_stats,
            thresholds,
            previous_period[0],
            previous_period[1],
        )
        if previous_period is not None
        else None
    )
    summary = _summary(records, hotspots, thresholds, land_cover, previous_summary)
    recommendations = _recommendations(hotspots, records)

    period_start = str(latest.properties["start_datetime"])[:10]
    period_end = str(latest.properties["end_datetime"])[:10]

    payload: dict[str, Any] = {
        "meta": {
            "city": CITY,
            "period_start": period_start,
            "period_end": period_end,
            "generated_at": datetime.now(UTC).isoformat(),
            "source": "NASA MODIS Aqua MYD11A2 8-day LST (LST_Day_1km), QC_Day",
            "source_url": "https://planetarycomputer.microsoft.com/dataset/modis-11A2-061",
            "canopy_source": "ESA WorldCover 2021 v200",
            "boundary_source": "PSA/NAMRIA 2023 via faeldon/philippines-json-maps (indicative)",
            "method_version": METHOD_VERSION,
            "summary_version": SUMMARY_VERSION,
            "valid_pixel_min_pct": MIN_VALID_PCT,
            "total_barangays": len(features),
            "hotspot_count": len(hotspots),
            "no_data_count": len(no_data),
            "below_threshold_count": sum(
                1 for record in records if record["p90_lst"] is not None and record["severity"] is None
            ),
            "no_data_areas": no_data,
            "thresholds": thresholds,
            "snapshot_hash": "",
        },
        "summary": summary,
        "barangays": records,
        "items": hotspots,
        "recommendations": recommendations,
    }
    payload["meta"]["snapshot_hash"] = _snapshot_hash(payload)
    return payload


def write_snapshot(payload: dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    if PUBLIC_OUTPUT_PATH.parent.exists():
        PUBLIC_OUTPUT_PATH.write_text(
            json.dumps(payload, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    print(f"Wrote {OUTPUT_PATH} ({len(payload['items'])} hotspots)")


def persist_snapshot(payload: dict[str, Any]) -> None:
    try:
        from sqlalchemy import select

        from app.db.base import Base
        from app.db.session import SessionLocal, engine
        from app.models import HotspotSnapshot

        Base.metadata.create_all(engine)
        meta = payload["meta"]
        with SessionLocal() as db:
            existing = db.scalar(
                select(HotspotSnapshot).where(
                    HotspotSnapshot.city == meta["city"],
                    HotspotSnapshot.period_start == meta["period_start"],
                    HotspotSnapshot.method_version == meta["method_version"],
                )
            )
            if existing is None:
                existing = HotspotSnapshot(
                    city=meta["city"],
                    period_start=meta["period_start"],
                    period_end=meta["period_end"],
                    generated_at=datetime.fromisoformat(meta["generated_at"]),
                    source=meta["source"],
                    method_version=meta["method_version"],
                    payload=payload,
                )
                db.add(existing)
            else:
                existing.generated_at = datetime.fromisoformat(meta["generated_at"])
                existing.payload = payload
            db.commit()
        print("Persisted hotspot snapshot to the database")
    except Exception as error:  # noqa: BLE001 - the JSON remains the fallback
        print(f"Database persistence skipped: {error}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--persist",
        action="store_true",
        help="Write the snapshot to the database in addition to the JSON file",
    )
    parser.add_argument(
        "--if-newer",
        action="store_true",
        help="Skip when the bundled snapshot already covers the latest period",
    )
    args = parser.parse_args()

    if args.if_newer and OUTPUT_PATH.exists():
        latest = _latest_lst_items(limit=1)
        if latest:
            existing = json.loads(OUTPUT_PATH.read_text(encoding="utf-8"))
            meta = existing.get("meta") or {}
            latest_start = str(latest[0].properties["start_datetime"])[:10]
            latest_end = str(latest[0].properties["end_datetime"])[:10]
            if (
                meta.get("period_start") == latest_start
                and meta.get("period_end") == latest_end
                and meta.get("method_version") == METHOD_VERSION
                and existing.get("summary")
            ):
                print(
                    "Snapshot already covers the latest period "
                    f"({latest_start} to {latest_end}); nothing to do."
                )
                return

    payload = build_snapshot()
    write_snapshot(payload)
    if args.persist:
        persist_snapshot(payload)


if __name__ == "__main__":
    main()
