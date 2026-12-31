"""Build real 8-day hotspot snapshots for a supported pilot region.

Reads one region-wide MODIS Aqua MYD11A2 LST/QC grid and ESA WorldCover 2021
grid from the Microsoft Planetary Computer, computes zonal p90 LST + canopy per
barangay for every LGU in the region, then writes one city-scoped snapshot per
LGU in the same shape the frontend/API already use.

Supported ``--region`` values: ``ncr`` (National Capital Region, 17 LGUs) and
``oriental-mindoro`` (Oriental Mindoro, 15 LGUs).

Run from `backend/`:

    python -m app.jobs.hotspots_region --region oriental-mindoro --persist
"""

from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import planetary_computer
import rasterio
from affine import Affine
from pystac_client import Client
from rasterio.features import bounds as geom_bounds
from rasterio.features import rasterize
from rasterio.warp import transform_bounds, transform_geom
from rasterio.windows import from_bounds

from app.jobs import canopy_series
from app.jobs import decision_layers as layers
from app.jobs import hotspots_qc as qc
from app.services.pilot_areas import (
    place_filter,
    CITIES_BY_REGION,
    DATA_DIR,
    LEGACY_QC_PUBLIC_SNAPSHOT,
    LEGACY_QC_SNAPSHOT,
    ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR,
    ORIENTAL_MINDORO_PUBLIC_SNAPSHOT_DIR,
    PUBLIC_DATA_DIR,
    PUBLIC_SNAPSHOT_DIR,
    BUNDLED_SNAPSHOT_DIR,
    PilotRegion,
    boundary_path_for_region,
    bundled_snapshot_path,
    region_by_id,
    slug_for_city,
)

STAC_URL = qc.STAC_URL
BACKEND_DIR = Path(__file__).resolve().parents[2]
MIN_VALID_PCT = 30.0
REGION_VERSIONS: dict[str, tuple[str, str]] = {
    "ncr": ("ncr-8day-v3", "ncr-summary-v3"),
    "oriental-mindoro": ("om-8day-v1", "om-summary-v3"),
}


def _versions(region: PilotRegion) -> tuple[str, str]:
    try:
        return REGION_VERSIONS[region.id]
    except KeyError as exc:
        raise ValueError(f"No snapshot versions configured for {region.id}") from exc


def _canopy_cache_dir(region: PilotRegion) -> Path:
    return BACKEND_DIR / ".cache" / "canopy" / f"sentinel2-{region.slug}-v1"


def _open_client() -> Client:
    return Client.open(STAC_URL)


def _latest_lst_items(
    bbox: tuple[float, float, float, float], limit: int = 8
) -> list[Any]:
    client = _open_client()
    end = datetime.now(UTC)
    start = end - timedelta(days=120)
    search = client.search(
        collections=["modis-11A2-061"],
        bbox=bbox,
        datetime=f"{start.date().isoformat()}/{end.date().isoformat()}",
        limit=50,
    )
    items = [item for item in search.items() if item.id.startswith("MYD11A2")]
    items.sort(key=lambda item: item.properties["start_datetime"], reverse=True)
    return items[:limit]


def _item_covers_every_city(
    item: Any,
    features: list[dict[str, Any]],
    region: PilotRegion,
) -> bool:
    """True when every LGU in the region has at least one barangay with enough
    clear-sky pixels in this 8-day composite. Cloudy composites (for example a
    pass that misses Navotas) are skipped so a snapshot never invents data."""
    cities = CITIES_BY_REGION[region.id]
    lst_c, valid, transform, crs = _read_lst_grid(item, region.bbox)
    covered: set[str] = set()
    for feature in features:
        city = str((feature.get("properties") or {}).get("city") or "")
        if not city or city in covered:
            continue
        rs, re, cs, ce, mask = _feature_window_mask(
            feature, lst_c.shape, transform, crs
        )
        total_pixels = int(mask.sum())
        if total_pixels == 0:
            continue
        valid_count = int((mask & valid[rs:re, cs:ce]).sum())
        if valid_count > 0 and valid_count / total_pixels * 100 >= MIN_VALID_PCT:
            covered.add(city)
            if len(covered) == len(cities):
                return True
    return len(covered) == len(cities)


def _usable_lst_items(
    region_id: str = "ncr",
    features: list[dict[str, Any]] | None = None,
    *,
    limit: int = 8,
    needed: int = 2,
) -> tuple[list[Any], list[dict[str, Any]]]:
    """Newest MODIS composites that cover every LGU in the region."""
    region = region_by_id(region_id)
    boundary_path = boundary_path_for_region(region.id)
    if features is None:
        if not boundary_path.exists():
            raise RuntimeError(
                f"{region.short_name} boundary file missing: {boundary_path}"
            )
        features = json.loads(boundary_path.read_text(encoding="utf-8"))[
            "features"
        ]
    usable: list[Any] = []
    for item in _latest_lst_items(region.bbox, limit=limit):
        if _item_covers_every_city(item, features, region):
            usable.append(item)
            if len(usable) >= needed:
                break
    return usable, features


def _read_lst_grid(
    item: Any, bbox: tuple[float, float, float, float]
) -> tuple[np.ndarray, np.ndarray, Affine, Any]:
    signed = planetary_computer.sign_item(item)
    lst_url = signed.assets["LST_Day_1km"].href
    qc_url = signed.assets["QC_Day"].href
    with rasterio.open(lst_url) as src:
        bounds = transform_bounds("EPSG:4326", src.crs, *bbox)
        window = from_bounds(*bounds, transform=src.transform).round_offsets().round_lengths()
        lst_raw = src.read(1, window=window)
        transform = src.window_transform(window)
        crs = src.crs
    with rasterio.open(qc_url) as qc_src:
        qc_raw = qc_src.read(1, window=window)
    lst_c = lst_raw.astype("float32") * 0.02 - 273.15
    valid = qc._qc_valid_mask(lst_raw, qc_raw)
    return lst_c, valid, transform, crs


def _feature_window_mask(
    feature: dict[str, Any],
    shape: tuple[int, int],
    transform: Affine,
    crs: Any,
    *,
    all_touched: bool = True,
) -> tuple[int, int, int, int, np.ndarray]:
    """Rasterize one feature only inside its padded bounding window."""
    geom = transform_geom("EPSG:4326", crs, feature["geometry"], precision=6)
    minx, miny, maxx, maxy = geom_bounds(geom)
    window = from_bounds(minx, miny, maxx, maxy, transform=transform)
    row_off = max(0, int(np.floor(window.row_off)) - 1)
    col_off = max(0, int(np.floor(window.col_off)) - 1)
    row_end = min(shape[0], int(np.ceil(window.row_off + window.height)) + 1)
    col_end = min(shape[1], int(np.ceil(window.col_off + window.width)) + 1)
    if row_end <= row_off or col_end <= col_off:
        return 0, 0, 0, 0, np.zeros((0, 0), dtype=bool)
    local_transform = transform * Affine.translation(col_off, row_off)
    mask = rasterize(
        [(geom, 1)],
        out_shape=(row_end - row_off, col_end - col_off),
        transform=local_transform,
        fill=0,
        all_touched=all_touched,
        dtype="uint8",
    ).astype(bool)
    return row_off, row_end, col_off, col_end, mask


def _records_for_features(
    features: list[dict[str, Any]],
    lst_c: np.ndarray,
    valid: np.ndarray,
    lst_transform: Affine,
    lst_crs: Any,
    wc_data: np.ndarray,
    wc_transform: Affine,
    pop_data: np.ndarray,
    pop_transform: Affine,
    pop_crs: Any,
    pop_nodata: float | None,
    previous_stats: dict[str, dict[str, float]],
) -> tuple[list[dict[str, Any]], list[str]]:
    records: list[dict[str, Any]] = []
    no_data: list[str] = []
    for feature in features:
        props = feature["properties"]
        name = str(props.get("adm4_en") or "Unnamed barangay")
        psgc = str(props.get("adm4_psgc") or "")

        rs, re, cs, ce, mask = _feature_window_mask(
            feature, lst_c.shape, lst_transform, lst_crs
        )
        total_pixels = int(mask.sum())
        sub_lst = lst_c[rs:re, cs:ce]
        sub_valid = valid[rs:re, cs:ce]
        values = sub_lst[mask & sub_valid]
        valid_count = int(values.size)
        valid_pct = (valid_count / total_pixels * 100) if total_pixels else 0.0

        wrs, wre, wcs, wce, wcmask = _feature_window_mask(
            feature, wc_data.shape, wc_transform, "EPSG:4326"
        )
        wc_values = wc_data[wrs:wre, wcs:wce][wcmask]
        tree_pct = float((wc_values == 10).mean() * 100) if wc_values.size else 0.0
        built_pct = float((wc_values == 50).mean() * 100) if wc_values.size else 0.0

        population = int(
            round(
                layers.population_for_feature(
                    feature,
                    pop_data,
                    pop_transform,
                    pop_crs,
                    pop_nodata,
                )
            )
        )

        record: dict[str, Any] = {
            "psgc": psgc,
            "name": name,
            "temp": None,
            "mean_lst": None,
            "p90_lst": None,
            "canopy": round(tree_pct),
            "tree_cover_pct": round(tree_pct, 1),
            "built_pct": round(built_pct, 1),
            "population": population,
            "trend": None,
            "area": round(qc._area_ha(feature)),
            "valid_pixel_pct": round(valid_pct, 1),
            "valid_pixels": valid_count,
            "sample_confidence": qc._sample_confidence(valid_count),
            "driver": qc._driver(tree_pct, built_pct),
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
    return records, no_data


def _previous_stats_for_features(
    item: Any,
    features: list[dict[str, Any]],
    bbox: tuple[float, float, float, float],
) -> tuple[dict[str, dict[str, float]], tuple[str, str]]:
    prev_c, prev_valid, transform, crs = _read_lst_grid(item, bbox)
    stats: dict[str, dict[str, float]] = {}
    for feature in features:
        props = feature["properties"]
        psgc = str(props.get("adm4_psgc") or "")
        rs, re, cs, ce, mask = _feature_window_mask(
            feature, prev_c.shape, transform, crs
        )
        total_pixels = int(mask.sum())
        values = prev_c[rs:re, cs:ce][mask & prev_valid[rs:re, cs:ce]]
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
        (
            str(item.properties["start_datetime"])[:10],
            str(item.properties["end_datetime"])[:10],
        ),
    )


def _city_payload(
    city: str,
    city_features: list[dict[str, Any]],
    records: list[dict[str, Any]],
    no_data: list[str],
    land_cover: list[dict[str, Any]],
    previous_stats: dict[str, dict[str, float]],
    previous_period: tuple[str, str] | None,
    period_start: str,
    period_end: str,
    generated_at: str,
    canopy_metadata: dict[str, Any],
    region: PilotRegion,
    method_version: str,
    summary_version: str,
) -> dict[str, Any]:
    p90_values = [r["p90_lst"] for r in records if r["p90_lst"] is not None]
    if not p90_values:
        raise RuntimeError(f"No {city} barangays had enough clear-sky LST pixels")
    q50, q75, q90 = (float(v) for v in np.percentile(p90_values, [50, 75, 90]))
    thresholds = {
        "moderate_p90_c": round(q50, 1),
        "high_p90_c": round(q75, 1),
        "critical_p90_c": round(q90, 1),
    }
    canopies = [r["tree_cover_pct"] for r in records]
    median_canopy = float(np.median(canopies)) if canopies else 0.0

    hotspots: list[dict[str, Any]] = []
    for record in records:
        severity = qc._severity(record["p90_lst"], thresholds)
        if severity is None:
            continue
        record["severity"] = severity
        record["priority"] = record["valid_pixels"] >= 3 and (
            severity == "critical"
            or (
                severity == "high"
                and record["tree_cover_pct"] <= median_canopy
            )
        )
        hotspots.append(record)
    hotspots.sort(key=lambda entry: entry["p90_lst"], reverse=True)

    previous_summary = None
    if previous_period is not None:
        city_psgcs = {
            str(f["properties"].get("adm4_psgc") or "") for f in city_features
        }
        city_prev = {
            psgc: entry
            for psgc, entry in previous_stats.items()
            if psgc in city_psgcs
        }
        if city_prev:
            previous_summary = qc._previous_summary(
                city_prev,
                thresholds,
                previous_period[0],
                previous_period[1],
            )

    summary = qc._summary(records, hotspots, thresholds, land_cover, previous_summary)
    summary["summary_version"] = summary_version
    summary["canopy_series"] = canopy_series.summarize_city_canopy(
        records, canopy_metadata
    )
    recommendations = qc._recommendations(hotspots, records)
    city_psgc = str(city_features[0]["properties"].get("city_psgc") or "")
    meta: dict[str, Any] = {
        "city": city,
        "city_psgc": city_psgc,
        "region": region.name,
        "period_start": period_start,
        "period_end": period_end,
        "generated_at": generated_at,
        "source": "NASA MODIS Aqua MYD11A2 8-day LST (LST_Day_1km), QC_Day",
        "source_url": "https://planetarycomputer.microsoft.com/dataset/modis-11A2-061",
        "canopy_source": "ESA WorldCover 2021 v200 (reference map)",
        "canopy_reference_year": canopy_metadata["reference"]["year"],
        "canopy_proxy_source": canopy_metadata["source"],
        "canopy_proxy_method_version": canopy_metadata["method_version"],
        "canopy_proxy_years": canopy_metadata["years"],
        "canopy_proxy_baseline_year": canopy_metadata["baseline_year"],
        "canopy_proxy_latest_year": canopy_metadata["latest_year"],
        "canopy_proxy_resolution_m": canopy_metadata["resolution_m"],
        "population_source": layers.WORLDPOP_SOURCE,
        "population_source_url": layers.WORLDPOP_URL,
        "population_year": layers.WORLDPOP_YEAR,
        "population_resolution_m": layers.WORLDPOP_RESOLUTION_M,
        "boundary_source": "PSA/NAMRIA via faeldon/philippines-json-maps (PSGC 3Q 2026, indicative)",
        "method_version": method_version,
        "summary_version": summary_version,
        "valid_pixel_min_pct": MIN_VALID_PCT,
        "total_barangays": len(city_features),
        "hotspot_count": len(hotspots),
        "no_data_count": len(no_data),
        "below_threshold_count": sum(
            1
            for r in records
            if r["p90_lst"] is not None and r["severity"] is None
        ),
        "no_data_areas": no_data,
        "thresholds": thresholds,
        "snapshot_hash": "",
    }
    if region.province:
        meta["province"] = region.province
    payload: dict[str, Any] = {
        "meta": meta,
        "summary": summary,
        "barangays": records,
        "items": hotspots,
        "recommendations": recommendations,
    }
    payload["meta"]["snapshot_hash"] = qc._snapshot_hash(payload)
    return payload


def build_snapshots(region_id: str = "ncr") -> dict[str, dict[str, Any]]:
    region = region_by_id(region_id)
    cities = CITIES_BY_REGION[region.id]
    method_version, summary_version = _versions(region)
    items, all_features = _usable_lst_items(region.id)
    by_city: dict[str, list[dict[str, Any]]] = {city: [] for city in cities}
    for feature in all_features:
        city = str((feature.get("properties") or {}).get("city") or "")
        if city in by_city:
            by_city[city].append(feature)
    missing = [city for city, feats in by_city.items() if not feats]
    if missing:
        raise RuntimeError(
            f"{region.short_name} boundary file is missing LGUs: {missing}"
        )

    if not items:
        raise RuntimeError(
            "No Aqua MYD11A2 item covered every "
            f"{region.short_name} LGU with enough clear-sky pixels"
        )
    latest = items[0]
    previous = items[1] if len(items) > 1 else None
    lst_c, valid, lst_transform, lst_crs = _read_lst_grid(latest, region.bbox)
    previous_stats: dict[str, dict[str, float]] = {}
    previous_period: tuple[str, str] | None = None
    if previous is not None:
        previous_stats, previous_period = _previous_stats_for_features(
            previous, all_features, region.bbox
        )

    wc_data, wc_transform, _wc_item_id = layers.read_worldcover_grid(
        region.bbox, year=2021
    )
    pop_data, pop_transform, pop_crs, pop_nodata = layers.read_population_grid(
        region.bbox
    )
    canopy_series_data = canopy_series.build_canopy_series(
        all_features,
        bbox=region.bbox,
        cache_dir=_canopy_cache_dir(region),
        region_label=region.short_name,
    )
    canopy_metadata = canopy_series_data["metadata"]
    records_by_city: dict[str, tuple[list[dict[str, Any]], list[str]]] = {}
    for city in cities:
        records, no_data = _records_for_features(
            by_city[city],
            lst_c,
            valid,
            lst_transform,
            lst_crs,
            wc_data,
            wc_transform,
            pop_data,
            pop_transform,
            pop_crs,
            pop_nodata,
            previous_stats,
        )
        canopy_series.attach_canopy_series(records, canopy_series_data)
        records_by_city[city] = (records, no_data)

    period_start = str(latest.properties["start_datetime"])[:10]
    period_end = str(latest.properties["end_datetime"])[:10]
    generated_at = datetime.now(UTC).isoformat()
    payloads: dict[str, dict[str, Any]] = {}
    for city in cities:
        records, no_data = records_by_city[city]
        land_cover = qc._land_cover(by_city[city], wc_data, wc_transform)
        payloads[city] = _city_payload(
            city,
            by_city[city],
            records,
            no_data,
            land_cover,
            previous_stats,
            previous_period,
            period_start,
            period_end,
            generated_at,
            canopy_metadata,
            region,
            method_version,
            summary_version,
        )
    return payloads


def write_snapshots(
    payloads: dict[str, dict[str, Any]], region_id: str = "ncr"
) -> None:
    region = region_by_id(region_id)
    bundled_dir = (
        BUNDLED_SNAPSHOT_DIR
        if region.id == "ncr"
        else ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR
    )
    public_dir = (
        PUBLIC_SNAPSHOT_DIR
        if region.id == "ncr"
        else ORIENTAL_MINDORO_PUBLIC_SNAPSHOT_DIR
    )
    bundled_dir.mkdir(parents=True, exist_ok=True)
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    if public_dir.parent.exists():
        public_dir.mkdir(parents=True, exist_ok=True)
    for city, payload in payloads.items():
        slug = slug_for_city(city)
        if slug is None:
            raise RuntimeError(f"No slug configured for {city}")
        text = json.dumps(payload, indent=2, ensure_ascii=False)
        (bundled_dir / f"{slug}.json").write_text(text, encoding="utf-8")
        if public_dir.parent.exists():
            (public_dir / f"{slug}.json").write_text(text, encoding="utf-8")
    # Keep old single-city NCR paths as aliases for compatibility/tests.
    qc_payload = payloads.get("Quezon City")
    if qc_payload is not None:
        text = json.dumps(qc_payload, indent=2, ensure_ascii=False)
        LEGACY_QC_SNAPSHOT.write_text(text, encoding="utf-8")
        if LEGACY_QC_PUBLIC_SNAPSHOT.parent.exists():
            LEGACY_QC_PUBLIC_SNAPSHOT.write_text(text, encoding="utf-8")
    print(
        f"Wrote {len(payloads)} {region.short_name} LGU snapshots "
        f"({sum(len(p['barangays']) for p in payloads.values())} barangays, "
        f"{sum(len(p['items']) for p in payloads.values())} hotspots)"
    )


def persist_snapshots(
    payloads: dict[str, dict[str, Any]], region_id: str = "ncr"
) -> None:
    region = region_by_id(region_id)
    try:
        from sqlalchemy import select

        from app.db.base import Base
        from app.db.ensure import ensure_place_codes
        from app.db.session import SessionLocal, engine
        from app.models import HotspotSnapshot

        Base.metadata.create_all(engine)
        ensure_place_codes(engine)
        with SessionLocal() as db:
            for payload in payloads.values():
                meta = payload["meta"]
                existing = db.scalar(
                    select(HotspotSnapshot).where(
                        place_filter(HotspotSnapshot, meta["city"]),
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
        print(
            f"Persisted {len(payloads)} {region.short_name} snapshots "
            "to the database"
        )
    except Exception as error:  # noqa: BLE001 - JSON files remain fallback
        print(f"Database persistence skipped: {error}")


def _already_current(latest_item: Any, region_id: str = "ncr") -> bool:
    region = region_by_id(region_id)
    method_version, _ = _versions(region)
    latest_start = str(latest_item.properties["start_datetime"])[:10]
    latest_end = str(latest_item.properties["end_datetime"])[:10]
    for city in CITIES_BY_REGION[region.id]:
        path = bundled_snapshot_path(city)
        if path is None or not path.exists():
            return False
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return False
        meta = payload.get("meta") or {}
        if not (
            meta.get("period_start") == latest_start
            and meta.get("period_end") == latest_end
            and meta.get("method_version") == method_version
            and payload.get("summary")
        ):
            return False
    return True


def run_region(region_id: str = "ncr", argv: list[str] | None = None) -> None:
    region = region_by_id(region_id)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--persist",
        action="store_true",
        help="Write snapshots to the database in addition to JSON files",
    )
    parser.add_argument(
        "--if-newer",
        action="store_true",
        help="Skip when all bundled LGU snapshots already cover the latest period",
    )
    args = parser.parse_args(argv)

    if args.if_newer:
        latest, _ = _usable_lst_items(region.id, limit=4, needed=1)
        if latest and _already_current(latest[0], region.id):
            print(
                f"All {region.short_name} snapshots already cover the latest usable period "
                f"({str(latest[0].properties['start_datetime'])[:10]} to "
                f"{str(latest[0].properties['end_datetime'])[:10]}); nothing to do."
            )
            return

    payloads = build_snapshots(region.id)
    write_snapshots(payloads, region.id)
    if args.persist:
        persist_snapshots(payloads, region.id)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--region",
        choices=["ncr", "oriental-mindoro"],
        default="ncr",
        help="Pilot region to build (default: ncr)",
    )
    args, remaining = parser.parse_known_args()
    run_region(args.region, remaining)


if __name__ == "__main__":
    main()
