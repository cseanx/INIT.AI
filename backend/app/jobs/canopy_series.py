"""Annual Sentinel-2 dry-season canopy proxy for a pilot region (2019-2026).

ESA WorldCover 2021 remains the reference static canopy map for the hotspot
workflow. This module builds a separate annual proxy series for the Canopy
Explorer and 2025/2026 monitoring:

* Sentinel-2 L2A scenes from January-May (dry season) are cloud-masked with
  SCL and reduced to a per-pixel median NDVI composite at 40 m for each year.
* Sentinel-2 processing baseline >= 04.00 adds a +1000 BOA offset; it is
  removed before computing NDVI.
* An NDVI threshold is calibrated against ESA WorldCover 2021's tree class
  on the region's pixels. The same threshold is applied to every year so the
  proxy series is internally consistent; 2021 proxy values are also validated
  at barangay level against the WorldCover 2021 reference map.
* Values are screening estimates, not an official tree-cover census. Year to
  year differences include phenology, atmosphere, and cloud-mask noise.

Annual NDVI composites for historical years (<= 2025) are cached under the
region's cache directory in ``backend/.cache/canopy``; set
``INITAI_CANOPY_CACHE=0`` to force recompute or ``INITAI_CANOPY_CACHE_ALL=1``
to cache 2026 as well (useful for local runs).
"""

from __future__ import annotations

import json
import math
import os
import time
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import planetary_computer
import rasterio
from affine import Affine
from pystac_client import Client
from rasterio.enums import Resampling
from rasterio.features import bounds as geom_bounds
from rasterio.features import rasterize
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds, transform_geom
from rasterio.windows import from_bounds

BACKEND_DIR = Path(__file__).resolve().parents[2]
CACHE_DIR = BACKEND_DIR / ".cache" / "canopy" / "sentinel2-ncr-v1"

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
NCR_BBOX = (120.895, 14.345, 121.145, 14.795)
YEARS = tuple(range(2019, 2027))
REFERENCE_YEAR = 2021
BASELINE_YEAR = 2021
LATEST_YEAR = 2026
GRID_RES = 40.0
MAX_SCENES_PER_TILE = 4
SLIVER_SCENES_PER_TILE = 2
CLOUD_COVER_LIMIT = 45
SEASON_START = "01-01"
SEASON_END = "05-31"
METHOD_VERSION = "sentinel2-canopy-proxy-v1"
PROXY_SOURCE = "Sentinel-2 L2A dry-season canopy proxy"
PROXY_NOTE = (
    "Sentinel-2 L2A dry-season (January-May) annual median NDVI, thresholded "
    "with a cutoff calibrated to ESA WorldCover 2021 tree cover and sampled at "
    "40 m. These are screening estimates, not an official tree-cover census; "
    "year-to-year differences include phenology, atmosphere, and cloud-mask "
    "noise. Validate locally before attributing change to a specific cause."
)
CLEAR_SCL_CLASSES = (4, 5, 6, 7, 11)


@dataclass(frozen=True)
class CanopyGrid:
    bbox: tuple[float, float, float, float]
    minx: float
    miny: float
    maxx: float
    maxy: float
    res: float
    width: int
    height: int
    transform: Affine


@dataclass
class YearComposite:
    year: int
    ndvi: np.ndarray
    clear_counts: np.ndarray
    scenes: list[dict[str, Any]]
    from_cache: bool = False


def _build_grid(bbox: tuple[float, float, float, float]) -> CanopyGrid:
    minx, miny, maxx, maxy = transform_bounds(
        "EPSG:4326", "EPSG:32651", *bbox
    )
    minx = math.floor(minx / GRID_RES) * GRID_RES
    miny = math.floor(miny / GRID_RES) * GRID_RES
    maxx = math.ceil(maxx / GRID_RES) * GRID_RES
    maxy = math.ceil(maxy / GRID_RES) * GRID_RES
    width = int(round((maxx - minx) / GRID_RES))
    height = int(round((maxy - miny) / GRID_RES))
    return CanopyGrid(
        bbox=bbox,
        minx=minx,
        miny=miny,
        maxx=maxx,
        maxy=maxy,
        res=GRID_RES,
        width=width,
        height=height,
        transform=from_origin(minx, maxy, GRID_RES, GRID_RES),
    )


def _processing_baseline(item: Any) -> float:
    raw = str(item.properties.get("s2:processing_baseline") or "0")
    try:
        return float(raw)
    except ValueError:
        return 0.0


def _overlap_fraction(item: Any, bbox: tuple[float, float, float, float]) -> float:
    corners = item.bbox
    if not corners or len(corners) < 4:
        return 1.0
    lon0, lat0, lon1, lat1 = corners[:4]
    ix0 = max(lon0, bbox[0])
    iy0 = max(lat0, bbox[1])
    ix1 = min(lon1, bbox[2])
    iy1 = min(lat1, bbox[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    bbox_area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
    return ((ix1 - ix0) * (iy1 - iy0)) / bbox_area if bbox_area else 0.0


def _sentinel_items(
    year: int, bbox: tuple[float, float, float, float] = NCR_BBOX
) -> list[Any]:
    client = Client.open(STAC_URL)
    search = client.search(
        collections=["sentinel-2-l2a"],
        bbox=bbox,
        datetime=f"{year}-{SEASON_START}/{year}-{SEASON_END}",
        limit=100,
        query={"eo:cloud_cover": {"lt": CLOUD_COVER_LIMIT}},
    )
    by_tile: dict[str, list[Any]] = defaultdict(list)
    for item in search.items():
        tile = str(item.properties.get("s2:mgrs_tile") or "")
        if tile:
            by_tile[tile].append(item)
    selected: list[Any] = []
    for tile in sorted(by_tile):
        items = sorted(
            by_tile[tile],
            key=lambda item: (
                float(item.properties.get("eo:cloud_cover") or 100.0),
                item.id,
            ),
        )
        # MGRS tiles that only graze the region bounding box do not need the
        # same number of scenes as tiles covering most of the region.
        fraction = max(_overlap_fraction(item, bbox) for item in items)
        limit = (
            SLIVER_SCENES_PER_TILE
            if fraction < 0.05
            else MAX_SCENES_PER_TILE
        )
        selected.extend(items[:limit])
    return selected


def _cache_enabled(year: int) -> bool:
    if os.environ.get("INITAI_CANOPY_CACHE") == "0":
        return False
    if year <= 2025:
        return True
    return os.environ.get("INITAI_CANOPY_CACHE_ALL") == "1"


GDAL_ENV = {
    "GDAL_HTTP_TIMEOUT": "45",
    "GDAL_HTTP_CONNECTTIMEOUT": "15",
    "GDAL_HTTP_MAX_RETRY": "1",
    "GDAL_HTTP_RETRY_DELAY": "1",
}


def _read_scene(
    item: Any, grid: CanopyGrid
) -> tuple[int, int, int, int, np.ndarray] | None:
    """Read and cloud-mask one Sentinel-2 scene into the target grid."""
    signed = planetary_computer.sign_item(item)
    offset = 1000.0 if _processing_baseline(item) >= 4.0 else 0.0
    with rasterio.Env(**GDAL_ENV):
        with rasterio.open(signed.assets["B04"].href) as source:
            bounds = source.bounds
            ix0 = max(grid.minx, bounds.left)
            ix1 = min(grid.maxx, bounds.right)
            iy0 = max(grid.miny, bounds.bottom)
            iy1 = min(grid.maxy, bounds.top)
            if ix1 <= ix0 or iy1 <= iy0:
                return None
            col0 = int(round((ix0 - grid.minx) / grid.res))
            col1 = int(round((ix1 - grid.minx) / grid.res))
            row0 = int(round((grid.maxy - iy1) / grid.res))
            row1 = int(round((grid.maxy - iy0) / grid.res))
            tx0 = grid.minx + col0 * grid.res
            tx1 = grid.minx + col1 * grid.res
            ty1 = grid.maxy - row0 * grid.res
            ty0 = grid.maxy - row1 * grid.res
            window = from_bounds(tx0, ty0, tx1, ty1, transform=source.transform)
            red = source.read(
                1,
                window=window,
                out_shape=(row1 - row0, col1 - col0),
                resampling=Resampling.nearest,
            ).astype("float32")
        with rasterio.open(signed.assets["B08"].href) as source:
            window = from_bounds(tx0, ty0, tx1, ty1, transform=source.transform)
            nir = source.read(
                1,
                window=window,
                out_shape=(row1 - row0, col1 - col0),
                resampling=Resampling.nearest,
            ).astype("float32")
        with rasterio.open(signed.assets["SCL"].href) as source:
            window = from_bounds(tx0, ty0, tx1, ty1, transform=source.transform)
            scl = source.read(
                1,
                window=window,
                out_shape=(row1 - row0, col1 - col0),
                resampling=Resampling.nearest,
            )
    if offset:
        red = np.where(red > 0, red - offset, red)
        nir = np.where(nir > 0, nir - offset, nir)
    clear = np.isin(scl, CLEAR_SCL_CLASSES)
    valid = clear & (red > 0) & (nir > 0)
    denom = nir + red
    ndvi = np.where(
        valid,
        (nir - red) / np.where(denom == 0, 1.0, denom),
        np.nan,
    ).astype("float32")
    return row0, row1, col0, col1, ndvi


def _composite(
    year: int,
    grid: CanopyGrid,
    *,
    bbox: tuple[float, float, float, float] = NCR_BBOX,
    cache_dir: Path = CACHE_DIR,
    region_label: str = "NCR",
) -> YearComposite:
    cache_meta = cache_dir / f"ndvi_{year}.json"
    cache_arrays = cache_dir / f"ndvi_{year}.npz"
    if _cache_enabled(year) and cache_meta.exists() and cache_arrays.exists():
        try:
            metadata = json.loads(cache_meta.read_text(encoding="utf-8"))
            arrays = np.load(cache_arrays)
            if (
                metadata.get("method_version") == METHOD_VERSION
                and metadata.get("grid") == [grid.width, grid.height, grid.minx, grid.maxy, grid.res]
            ):
                print(f"Canopy proxy {year}: loaded cached composite")
                return YearComposite(
                    year=year,
                    ndvi=arrays["ndvi"].astype("float32"),
                    clear_counts=arrays["clear"].astype("uint8"),
                    scenes=metadata.get("scenes") or [],
                    from_cache=True,
                )
        except (OSError, ValueError, KeyError):
            pass

    selected = _sentinel_items(year, bbox)
    if not selected:
        raise RuntimeError(
            f"No Sentinel-2 L2A scenes found for {region_label} in {year} Jan-May"
        )

    stack = np.full(
        (len(selected), grid.height, grid.width), np.nan, dtype="float32"
    )
    clear_counts = np.zeros((grid.height, grid.width), dtype="uint8")
    scenes: list[dict[str, Any]] = []
    started = time.time()
    for index, item in enumerate(selected):
        result = None
        for attempt in (1, 2):
            try:
                result = _read_scene(item, grid)
                break
            except Exception as error:  # noqa: BLE001 - network/COG errors skip one scene
                if attempt == 2:
                    print(
                        f"Canopy proxy {year}: skipped {item.id}: {error}",
                        flush=True,
                    )
                else:
                    print(
                        f"Canopy proxy {year}: retrying {item.id}: {error}",
                        flush=True,
                    )
                    time.sleep(2)
        if result is None:
            continue
        row0, row1, col0, col1, ndvi = result
        valid = np.isfinite(ndvi)
        stack[index, row0:row1, col0:col1] = ndvi
        clear_counts[row0:row1, col0:col1] += valid.astype("uint8")
        scenes.append(
            {
                "id": item.id,
                "tile": item.properties.get("s2:mgrs_tile"),
                "datetime": item.properties.get("datetime"),
                "cloud_cover": item.properties.get("eo:cloud_cover"),
                "processing_baseline": item.properties.get("s2:processing_baseline"),
            }
        )
        print(
            f"Canopy proxy {year}: read {index + 1}/{len(selected)} "
            f"{item.properties.get('s2:mgrs_tile')} ({time.time() - started:.1f}s)",
            flush=True,
        )

    if not scenes:
        raise RuntimeError(
            f"No Sentinel-2 scenes intersected {region_label} for {year}"
        )
    with np.errstate(all="ignore"):
        ndvi_median = np.nanmedian(
            stack, axis=0, overwrite_input=True
        ).astype("float32")
    del stack
    print(
        f"Canopy proxy {year}: {len(scenes)} scenes, "
        f"{(clear_counts >= 1).mean() * 100:.1f}% pixels with >=1 clear observation, "
        f"{time.time() - started:.1f}s"
    )

    if _cache_enabled(year):
        cache_dir.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(cache_arrays, ndvi=ndvi_median, clear=clear_counts)
        cache_meta.write_text(
            json.dumps(
                {
                    "method_version": METHOD_VERSION,
                    "grid": [grid.width, grid.height, grid.minx, grid.maxy, grid.res],
                    "scenes": scenes,
                },
                indent=2,
            ),
            encoding="utf-8",
        )
    return YearComposite(
        year=year,
        ndvi=ndvi_median,
        clear_counts=clear_counts,
        scenes=scenes,
    )


def _worldcover_reference(
    tree: CanopyGrid, region_label: str = "NCR"
) -> np.ndarray:
    client = Client.open(STAC_URL)
    items = [
        item
        for item in client.search(
            collections=["esa-worldcover"], bbox=tree.bbox, limit=20
        ).items()
        if "2021" in item.id
    ]
    if not items:
        raise RuntimeError(
            f"No ESA WorldCover 2021 item intersects {region_label}"
        )
    items.sort(key=lambda item: item.id, reverse=True)
    signed = planetary_computer.sign_item(items[0])
    with rasterio.open(signed.assets["map"].href) as source:
        window = (
            from_bounds(*tree.bbox, transform=source.transform)
            .round_offsets()
            .round_lengths()
        )
        source_data = source.read(1, window=window)
        source_transform = source.window_transform(window)
        destination = np.zeros((tree.height, tree.width), dtype="uint8")
        reproject(
            source=source_data,
            destination=destination,
            src_transform=source_transform,
            src_crs=source.crs,
            src_nodata=None,
            dst_transform=tree.transform,
            dst_crs="EPSG:32651",
            dst_nodata=0,
            resampling=Resampling.nearest,
        )
    return destination


def _feature_masks(
    features: list[dict[str, Any]], tree: CanopyGrid
) -> dict[str, tuple[int, int, int, int, np.ndarray]]:
    masks: dict[str, tuple[int, int, int, int, np.ndarray]] = {}
    for feature in features:
        props = feature.get("properties") or {}
        psgc = str(props.get("adm4_psgc") or "")
        if not psgc:
            continue
        geometry = transform_geom(
            "EPSG:4326", "EPSG:32651", feature["geometry"], precision=2
        )
        minx, miny, maxx, maxy = geom_bounds(geometry)
        window = from_bounds(minx, miny, maxx, maxy, transform=tree.transform)
        row0 = max(0, int(math.floor(window.row_off)) - 1)
        col0 = max(0, int(math.floor(window.col_off)) - 1)
        row1 = min(
            tree.height, int(math.ceil(window.row_off + window.height)) + 1
        )
        col1 = min(
            tree.width, int(math.ceil(window.col_off + window.width)) + 1
        )
        if row1 <= row0 or col1 <= col0:
            masks[psgc] = (
                0,
                0,
                0,
                0,
                np.zeros((0, 0), dtype=bool),
            )
            continue
        local_transform = tree.transform * Affine.translation(col0, row0)
        mask = rasterize(
            [(geometry, 1)],
            out_shape=(row1 - row0, col1 - col0),
            transform=local_transform,
            fill=0,
            all_touched=False,
            dtype="uint8",
        ).astype(bool)
        masks[psgc] = (row0, row1, col0, col1, mask)
    return masks


def _zonal_pct(
    values: np.ndarray,
    masks: dict[str, tuple[int, int, int, int, np.ndarray]],
    predicate,
) -> dict[str, float | None]:
    result: dict[str, float | None] = {}
    for psgc, (row0, row1, col0, col1, mask) in masks.items():
        if row1 <= row0 or col1 <= col0:
            result[psgc] = None
            continue
        sub = values[row0:row1, col0:col1]
        valid = mask & np.isfinite(sub) if np.issubdtype(values.dtype, np.floating) else mask
        count = int(valid.sum())
        if count == 0:
            result[psgc] = None
            continue
        hits = int((predicate(sub) & valid).sum())
        result[psgc] = round(hits / count * 100, 1)
    return result


def _calibrate_threshold(
    ndvi_2021: np.ndarray,
    clear_2021: np.ndarray,
    worldcover: np.ndarray,
) -> dict[str, Any]:
    valid = (
        np.isfinite(ndvi_2021)
        & (clear_2021 >= 1)
        & (worldcover > 0)
    )
    truth = worldcover == 10
    if int(valid.sum()) < 10_000:
        raise RuntimeError("Not enough clear 2021 pixels to calibrate the canopy proxy")
    best: dict[str, Any] | None = None
    for threshold in np.arange(0.15, 0.851, 0.01):
        predicted = (ndvi_2021 >= threshold) & valid
        tp = int((predicted & truth).sum())
        fp = int((predicted & ~truth).sum())
        fn = int((~predicted & truth & valid).sum())
        precision = tp / max(1, tp + fp)
        recall = tp / max(1, tp + fn)
        f1 = 2 * tp / max(1, 2 * tp + fp + fn)
        if best is None or f1 > best["f1"]:
            best = {
                "threshold": round(float(threshold), 2),
                "f1": round(float(f1), 3),
                "precision": round(float(precision), 3),
                "recall": round(float(recall), 3),
            }
    assert best is not None
    best["valid_pixels"] = int(valid.sum())
    return best


def _compare_barangay_values(
    proxy: dict[str, float | None], reference: dict[str, float | None]
) -> dict[str, Any]:
    pairs = [
        (proxy[psgc], reference[psgc])
        for psgc in proxy
        if proxy.get(psgc) is not None and reference.get(psgc) is not None
    ]
    if len(pairs) < 2:
        return {"valid_barangays": len(pairs)}
    p = np.array([pair[0] for pair in pairs], dtype="float64")
    r = np.array([pair[1] for pair in pairs], dtype="float64")
    corr = (
        float(np.corrcoef(p, r)[0, 1])
        if np.std(p) > 0 and np.std(r) > 0
        else None
    )
    return {
        "valid_barangays": len(pairs),
        "correlation": round(corr, 3) if corr is not None else None,
        "mae_pp": round(float(np.mean(np.abs(p - r))), 2),
        "bias_pp": round(float(np.mean(p - r)), 2),
    }


def build_canopy_series(
    features: list[dict[str, Any]],
    bbox: tuple[float, float, float, float] = NCR_BBOX,
    *,
    cache_dir: Path = CACHE_DIR,
    region_label: str = "NCR",
) -> dict[str, Any]:
    """Return per-barangay annual proxy values and provenance metadata."""
    grid = _build_grid(bbox)
    print(
        f"Canopy proxy grid ({region_label}): {grid.width}x{grid.height} "
        f"at {grid.res:g} m"
    )
    worldcover = _worldcover_reference(grid, region_label)
    masks = _feature_masks(features, grid)

    reference_composite = _composite(
        REFERENCE_YEAR,
        grid,
        bbox=bbox,
        cache_dir=cache_dir,
        region_label=region_label,
    )
    calibration = _calibrate_threshold(
        reference_composite.ndvi,
        reference_composite.clear_counts,
        worldcover,
    )
    threshold = float(calibration["threshold"])
    print(f"Canopy proxy threshold: NDVI >= {threshold:.2f} ({calibration})")

    reference_tree = _zonal_pct(
        worldcover, masks, lambda values: values == 10
    )

    by_psgc: dict[str, dict[str, float | None]] = defaultdict(dict)
    year_details: list[dict[str, Any]] = []
    proxy_reference_year: dict[str, float | None] = {}
    for year in YEARS:
        if year == REFERENCE_YEAR:
            composite = reference_composite
        else:
            composite = _composite(
                year,
                grid,
                bbox=bbox,
                cache_dir=cache_dir,
                region_label=region_label,
            )
        values = _zonal_pct(
            composite.ndvi, masks, lambda arr, t=threshold: arr >= t
        )
        if year == REFERENCE_YEAR:
            proxy_reference_year = values
        for psgc in masks:
            by_psgc[psgc][str(year)] = values.get(psgc)
        tiles: dict[str, int] = defaultdict(int)
        for scene in composite.scenes:
            tiles[str(scene.get("tile") or "unknown")] += 1
        year_details.append(
            {
                "year": year,
                "source": "Sentinel-2 L2A",
                "kind": "proxy",
                "label": f"Sentinel-2 proxy {year}",
                "season": "January-May",
                "scenes": len(composite.scenes),
                "tiles": dict(sorted(tiles.items())),
                "valid_barangays": sum(
                    1 for value in values.values() if value is not None
                ),
            }
        )
        if year != REFERENCE_YEAR:
            del composite

    del reference_composite

    barangay_validation = _compare_barangay_values(
        proxy_reference_year, reference_tree
    )
    metadata: dict[str, Any] = {
        "method_version": METHOD_VERSION,
        "source": PROXY_SOURCE,
        "method": "NDVI threshold calibrated against ESA WorldCover 2021 tree class",
        "threshold": threshold,
        "resolution_m": int(grid.res),
        "season": "January-May dry season",
        "years": list(YEARS),
        "baseline_year": BASELINE_YEAR,
        "latest_year": LATEST_YEAR,
        "latest_epoch_label": f"{LATEST_YEAR} dry season (Jan-May)",
        "reference": {
            "year": REFERENCE_YEAR,
            "source": "ESA WorldCover 2021 v200",
            "tree_class": "Trees (class 10)",
        },
        "calibration": calibration,
        "validation": {
            **barangay_validation,
            "f1": calibration["f1"],
            "precision": calibration["precision"],
            "recall": calibration["recall"],
            "threshold": threshold,
            "reference_year": REFERENCE_YEAR,
            "reference_source": "ESA WorldCover 2021 v200",
            "note": "Pixel metrics compare the 2021 proxy mask with WorldCover tree pixels; barangay metrics compare 2021 proxy and WorldCover tree-cover percentages.",
        },
        "year_details": year_details,
        "note": PROXY_NOTE,
    }
    return {
        "years": list(YEARS),
        "by_psgc": {psgc: dict(values) for psgc, values in by_psgc.items()},
        "metadata": metadata,
    }


def attach_canopy_series(
    records: list[dict[str, Any]], series: dict[str, Any]
) -> None:
    """Attach yearly proxy values and convenience fields to barangay records."""
    by_psgc = series["by_psgc"]
    years = [str(year) for year in series["years"]]
    baseline_key = str(BASELINE_YEAR)
    latest_key = str(LATEST_YEAR)
    for record in records:
        psgc = str(record.get("psgc") or "")
        values = by_psgc.get(psgc, {})
        canopy_years = {year: values.get(year) for year in years}
        record["canopy_years"] = canopy_years
        latest = canopy_years.get(latest_key)
        baseline = canopy_years.get(baseline_key)
        record["canopy_proxy_latest_pct"] = latest
        record["canopy_proxy_change_pp"] = (
            round(float(latest) - float(baseline), 1)
            if latest is not None and baseline is not None
            else None
        )


def summarize_city_canopy(
    records: list[dict[str, Any]],
    series_metadata: dict[str, Any],
) -> dict[str, Any]:
    """City-level summary of the proxy series for compact app surfaces."""
    baseline_key = str(BASELINE_YEAR)
    latest_key = str(LATEST_YEAR)

    def area_weighted(year_key: str) -> tuple[float | None, int]:
        entries = [
            (
                float(record.get("area") or 0),
                float(record["canopy_years"][year_key]),
            )
            for record in records
            if (record.get("canopy_years") or {}).get(year_key) is not None
        ]
        if not entries:
            return None, 0
        weighted = [(area, value) for area, value in entries if area > 0]
        if weighted:
            total_area = sum(area for area, _ in weighted)
            mean = sum(area * value for area, value in weighted) / total_area
        else:
            mean = sum(value for _, value in entries) / len(entries)
        return round(mean, 1), len(entries)

    latest_mean, latest_valid = area_weighted(latest_key)
    baseline_mean, baseline_valid = area_weighted(baseline_key)
    changes: list[float] = []
    for record in records:
        years = record.get("canopy_years") or {}
        latest = years.get(latest_key)
        baseline = years.get(baseline_key)
        if latest is not None and baseline is not None:
            changes.append(float(latest) - float(baseline))
    year_details = []
    for detail in series_metadata.get("year_details", []):
        year_key = str(detail.get("year"))
        item = dict(detail)
        item.pop("ncr_valid_barangays", None)
        item.pop("valid_barangays", None)
        item["valid_barangays"] = sum(
            1
            for record in records
            if (record.get("canopy_years") or {}).get(year_key) is not None
        )
        year_details.append(item)
    return {
        "source": series_metadata["source"],
        "method": series_metadata["method"],
        "method_version": series_metadata["method_version"],
        "threshold": series_metadata["threshold"],
        "resolution_m": series_metadata["resolution_m"],
        "season": series_metadata["season"],
        "years": series_metadata["years"],
        "baseline_year": series_metadata.get("baseline_year", BASELINE_YEAR),
        "latest_year": series_metadata.get("latest_year", LATEST_YEAR),
        "latest_epoch_label": series_metadata["latest_epoch_label"],
        "reference": series_metadata["reference"],
        "validation": series_metadata["validation"],
        "year_details": year_details,
        "note": series_metadata["note"],
        "latest_mean_pct": latest_mean,
        "baseline_mean_pct": baseline_mean,
        "change_mean_pp": (
            round(latest_mean - baseline_mean, 1)
            if latest_mean is not None and baseline_mean is not None
            else None
        ),
        "latest_valid_barangays": latest_valid,
        "baseline_valid_barangays": baseline_valid,
        "total_barangays": len(records),
        "losing_count": sum(1 for change in changes if change < 0),
        "gaining_count": sum(1 for change in changes if change > 0),
        "stable_count": sum(1 for change in changes if change == 0),
    }
