"""Decision-grade data layers for NCR hotspot snapshots.

External rasters are joined to the existing PSA/NAMRIA barangay polygons:

* Population: WorldPop 2020 UN-adjusted constrained 100 m estimate
  (Philippines GeoTIFF). Population is distributed to barangays by
  area-weighting each 100 m pixel across the polygons it overlaps.
* Canopy reference: ESA WorldCover 2021 v200 (10 m), sampled at 50 m, is the
  static reference tree-cover map for heat priority and hotspot metrics. The
  separate annual Sentinel-2 proxy series lives in ``canopy_series.py``.

Source files are fetched/cached at runtime so snapshots stay reproducible
without checking large rasters into the repository. Unit tests cover the pure
zonal-helper maths with synthetic grids.
"""

from __future__ import annotations

import os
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
from rasterio.warp import transform_bounds, transform_geom
from rasterio.windows import from_bounds

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
BACKEND_DIR = Path(__file__).resolve().parents[2]

WORLDPOP_URL = (
    "https://data.worldpop.org/GIS/Population/Global_2000_2020_Constrained/"
    "2020/BSGM/PHL/phl_ppp_2020_UNadj_constrained.tif"
)
WORLDPOP_SOURCE = "WorldPop 2020 UN-adjusted constrained 100m"
WORLDPOP_YEAR = 2020
WORLDPOP_RESOLUTION_M = 100
WORLDPOP_NOTE = (
    "WorldPop 2020 UN-adjusted constrained 100 m population estimate, "
    "area-weighted to PSA/NAMRIA barangay polygons. Residents are grouped by "
    "their barangay's p90 LST severity class; this is not a health-risk estimate."
)
WORLDPOP_CACHE = (
    BACKEND_DIR
    / ".cache"
    / "worldpop"
    / "phl_ppp_2020_UNadj_constrained.tif"
)

WORLDCOVER_REFERENCE_YEAR = 2021
WORLDCOVER_ASSET = "map"


def _ensure_worldpop_raster() -> Path:
    """Return a local WorldPop GeoTIFF, downloading it to the cache if needed."""
    override = os.environ.get("INITAI_WORLDPOP_RASTER")
    if override:
        path = Path(override)
        if not path.exists():
            raise RuntimeError(f"INITAI_WORLDPOP_RASTER does not exist: {path}")
        return path

    path = WORLDPOP_CACHE
    if path.exists() and path.stat().st_size > 1_000_000:
        return path

    import requests

    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".part")
    try:
        with requests.get(WORLDPOP_URL, stream=True, timeout=180) as response:
            response.raise_for_status()
            with temporary.open("wb") as handle:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        handle.write(chunk)
        temporary.replace(path)
    except Exception as error:  # noqa: BLE001 - surface a clear job failure
        temporary.unlink(missing_ok=True)
        raise RuntimeError(
            f"Unable to download WorldPop raster from {WORLDPOP_URL}: {error}"
        ) from error
    return path


def read_population_grid(
    bbox: tuple[float, float, float, float],
) -> tuple[np.ndarray, Affine, Any, float | None]:
    """Read the WorldPop window for a WGS84 bbox."""
    path = _ensure_worldpop_raster()
    with rasterio.open(path) as source:
        if source.crs and source.crs.to_epsg() not in (None, 4326):
            bounds = transform_bounds("EPSG:4326", source.crs, *bbox)
        else:
            bounds = bbox
        window = (
            from_bounds(*bounds, transform=source.transform)
            .round_offsets()
            .round_lengths()
        )
        data = source.read(1, window=window)
        transform = source.window_transform(window)
        return data, transform, source.crs, source.nodata


def population_for_feature(
    feature: dict[str, Any],
    population: np.ndarray,
    transform: Affine,
    crs: Any,
    nodata: float | None,
    *,
    factor: int = 10,
) -> float:
    """Area-weighted WorldPop sum for one GeoJSON feature.

    Each 100 m population pixel is split into ``factor`` x ``factor`` subcells
    and the fraction of subcells whose centres fall inside the polygon is
    multiplied by the pixel's population. This avoids dropping small barangays
    that contain no pixel centre while preserving the raster total.
    """
    if population.size == 0:
        return 0.0
    geometry = transform_geom("EPSG:4326", crs, feature["geometry"], precision=6)
    minx, miny, maxx, maxy = geom_bounds(geometry)
    window = from_bounds(minx, miny, maxx, maxy, transform=transform)
    row_off = max(0, int(np.floor(window.row_off)) - 1)
    col_off = max(0, int(np.floor(window.col_off)) - 1)
    row_end = min(population.shape[0], int(np.ceil(window.row_off + window.height)) + 1)
    col_end = min(population.shape[1], int(np.ceil(window.col_off + window.width)) + 1)
    if row_end <= row_off or col_end <= col_off:
        return 0.0

    rows = row_end - row_off
    cols = col_end - col_off
    fine_transform = (
        transform
        @ Affine.translation(col_off, row_off)
        @ Affine.scale(1 / factor, 1 / factor)
    )
    fine_mask = rasterize(
        [(geometry, 1)],
        out_shape=(rows * factor, cols * factor),
        transform=fine_transform,
        fill=0,
        all_touched=False,
        dtype="uint8",
    )
    fractions = (
        fine_mask.astype("float32")
        .reshape(rows, factor, cols, factor)
        .mean(axis=(1, 3))
    )
    values = population[row_off:row_end, col_off:col_end].astype("float64")
    valid = np.isfinite(values)
    if nodata is not None:
        valid &= values != nodata
    valid &= values > 0
    if not valid.any():
        return 0.0
    return float((values * fractions)[valid].sum())


def latest_worldcover_item(
    bbox: tuple[float, float, float, float], year: int,
) -> Any:
    client = Client.open(STAC_URL)
    search = client.search(collections=["esa-worldcover"], bbox=bbox, limit=50)
    items = [item for item in search.items() if str(year) in item.id]
    if not items:
        raise RuntimeError(f"No ESA WorldCover {year} item intersects {bbox}")
    items.sort(key=lambda item: item.id, reverse=True)
    return items[0]


def read_worldcover_grid(
    bbox: tuple[float, float, float, float], year: int = 2021,
) -> tuple[np.ndarray, Affine, str]:
    """Read the 10 m WorldCover map sampled at 50 m for a WGS84 bbox."""
    item = latest_worldcover_item(bbox, year)
    signed = planetary_computer.sign_item(item)
    with rasterio.open(signed.assets[WORLDCOVER_ASSET].href) as source:
        window = (
            from_bounds(*bbox, transform=source.transform)
            .round_offsets()
            .round_lengths()
        )
        out_shape = (
            max(1, int(window.height) // 5),
            max(1, int(window.width) // 5),
        )
        data = source.read(
            1,
            window=window,
            out_shape=out_shape,
            resampling=Resampling.nearest,
        )
        transform = source.window_transform(window) * Affine.scale(5, 5)
    return data, transform, item.id
