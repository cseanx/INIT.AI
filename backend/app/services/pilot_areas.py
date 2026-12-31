"""Pilot area registry shared by the data pipeline, API, and bundled files.

Two real-snapshot pilot areas are supported:

* National Capital Region (NCR): all 17 cities and municipalities.
* Oriental Mindoro: all 15 municipalities and Calapan City.

Snapshot files stay split by region so the NCR pipeline and its bundled files
remain byte-for-byte compatible with existing evidence and tests.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class PilotRegion:
    id: str
    name: str
    short_name: str
    place_label: str
    slug: str
    snapshot_dir: str
    boundary_file: str
    bbox: tuple[float, float, float, float]
    province: str | None = None


NCR_CITY_SLUGS: dict[str, str] = {
    "Caloocan": "caloocan",
    "Las Piñas": "las-pinas",
    "Makati": "makati",
    "Malabon": "malabon",
    "Mandaluyong": "mandaluyong",
    "Manila": "manila",
    "Marikina": "marikina",
    "Muntinlupa": "muntinlupa",
    "Navotas": "navotas",
    "Parañaque": "paranaque",
    "Pasay": "pasay",
    "Pasig": "pasig",
    "Pateros": "pateros",
    "Quezon City": "quezon-city",
    "San Juan": "san-juan",
    "Taguig": "taguig",
    "Valenzuela": "valenzuela",
}

ORIENTAL_MINDORO_CITY_SLUGS: dict[str, str] = {
    "Baco": "baco",
    "Bansud": "bansud",
    "Bongabong": "bongabong",
    "Bulalacao": "bulalacao",
    "Calapan City": "calapan-city",
    "Gloria": "gloria",
    "Mansalay": "mansalay",
    "Naujan": "naujan",
    "Pinamalayan": "pinamalayan",
    "Pola": "pola",
    "Puerto Galera": "puerto-galera",
    "Roxas": "roxas",
    "San Teodoro": "san-teodoro",
    "Socorro": "socorro",
    "Victoria": "victoria",
}

NCR_CITIES: tuple[str, ...] = tuple(NCR_CITY_SLUGS)
ORIENTAL_MINDORO_CITIES: tuple[str, ...] = tuple(ORIENTAL_MINDORO_CITY_SLUGS)

REGIONS: dict[str, PilotRegion] = {
    "ncr": PilotRegion(
        id="ncr",
        name="National Capital Region (NCR)",
        short_name="NCR",
        place_label="Metro Manila",
        slug="ncr",
        snapshot_dir="hotspots_ncr",
        boundary_file="barangays_ncr.geojson",
        bbox=(120.895, 14.345, 121.145, 14.795),
    ),
    "oriental-mindoro": PilotRegion(
        id="oriental-mindoro",
        name="Oriental Mindoro (MIMAROPA)",
        short_name="Oriental Mindoro",
        place_label="Oriental Mindoro",
        slug="oriental-mindoro",
        snapshot_dir="hotspots_oriental_mindoro",
        boundary_file="barangays_oriental_mindoro.geojson",
        bbox=(120.80, 12.18, 121.58, 13.55),
        province="Oriental Mindoro",
    ),
}

CITY_SLUGS: dict[str, str] = {
    **NCR_CITY_SLUGS,
    **ORIENTAL_MINDORO_CITY_SLUGS,
}
PILOT_CITIES: tuple[str, ...] = tuple(CITY_SLUGS)

# Official PSGC codes, as carried by each snapshot.
CITY_PSGC: dict[str, str] = {
    "Caloocan": "1380100000",
    "Las Piñas": "1380200000",
    "Makati": "1380300000",
    "Malabon": "1380400000",
    "Mandaluyong": "1380500000",
    "Manila": "1380600000",
    "Marikina": "1380700000",
    "Muntinlupa": "1380800000",
    "Navotas": "1380900000",
    "Parañaque": "1381000000",
    "Pasay": "1381100000",
    "Pasig": "1381200000",
    "Pateros": "1381701000",
    "Quezon City": "1381300000",
    "San Juan": "1381400000",
    "Taguig": "1381500000",
    "Valenzuela": "1381600000",
    "Baco": "1705201000",
    "Bansud": "1705202000",
    "Bongabong": "1705203000",
    "Bulalacao": "1705204000",
    "Calapan City": "1705205000",
    "Gloria": "1705206000",
    "Mansalay": "1705207000",
    "Naujan": "1705208000",
    "Pinamalayan": "1705209000",
    "Pola": "1705210000",
    "Puerto Galera": "1705211000",
    "Roxas": "1705212000",
    "San Teodoro": "1705213000",
    "Socorro": "1705214000",
    "Victoria": "1705215000",
}

CITY_REGION: dict[str, str] = {
    **{city: "ncr" for city in NCR_CITY_SLUGS},
    **{city: "oriental-mindoro" for city in ORIENTAL_MINDORO_CITY_SLUGS},
}

CITIES_BY_REGION: dict[str, tuple[str, ...]] = {
    "ncr": NCR_CITIES,
    "oriental-mindoro": ORIENTAL_MINDORO_CITIES,
}

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
PUBLIC_DATA_DIR = Path(__file__).resolve().parents[3] / "public" / "data"

# NCR paths stay as named constants for existing tests and bundled aliases.
BUNDLED_SNAPSHOT_DIR = DATA_DIR / "hotspots_ncr"
PUBLIC_SNAPSHOT_DIR = PUBLIC_DATA_DIR / "hotspots_ncr"
ORIENTAL_MINDORO_BUNDLED_SNAPSHOT_DIR = (
    DATA_DIR / "hotspots_oriental_mindoro"
)
ORIENTAL_MINDORO_PUBLIC_SNAPSHOT_DIR = (
    PUBLIC_DATA_DIR / "hotspots_oriental_mindoro"
)

# Legacy single-city paths kept as aliases for existing tests/evidence links.
LEGACY_QC_SNAPSHOT = DATA_DIR / "hotspots_qc_latest.json"
LEGACY_QC_PUBLIC_SNAPSHOT = PUBLIC_DATA_DIR / "hotspots_qc_latest.json"


def region_for_city(city: str | None) -> PilotRegion | None:
    if not city:
        return None
    region_id = CITY_REGION.get(city)
    return REGIONS.get(region_id) if region_id else None


def region_by_id(region_id: str) -> PilotRegion:
    try:
        return REGIONS[region_id]
    except KeyError as exc:
        raise ValueError(f"Unknown pilot region: {region_id}") from exc


def is_ncr_city(city: str | None) -> bool:
    return bool(city) and city in NCR_CITY_SLUGS


def is_oriental_mindoro_city(city: str | None) -> bool:
    return bool(city) and city in ORIENTAL_MINDORO_CITY_SLUGS


def is_pilot_city(city: str | None) -> bool:
    return bool(city) and city in CITY_SLUGS


def place_filter(model, city: str):
    """Match stored rows for a city by its code, or by name if it has none."""
    code = CITY_PSGC.get(city)
    return model.city_psgc == code if code else model.city == city


def slug_for_city(city: str) -> str | None:
    return CITY_SLUGS.get(city)


def bundled_snapshot_dir_for_city(city: str) -> Path | None:
    region = region_for_city(city)
    if region is None:
        return None
    return DATA_DIR / region.snapshot_dir


def public_snapshot_dir_for_city(city: str) -> Path | None:
    region = region_for_city(city)
    if region is None:
        return None
    return PUBLIC_DATA_DIR / region.snapshot_dir


def bundled_snapshot_path(city: str) -> Path | None:
    slug = CITY_SLUGS.get(city)
    directory = bundled_snapshot_dir_for_city(city)
    if slug is None or directory is None:
        return None
    return directory / f"{slug}.json"


def public_snapshot_path(city: str) -> Path | None:
    slug = CITY_SLUGS.get(city)
    directory = public_snapshot_dir_for_city(city)
    if slug is None or directory is None:
        return None
    return directory / f"{slug}.json"


def boundary_path_for_region(region_id: str) -> Path:
    region = region_by_id(region_id)
    return DATA_DIR / region.boundary_file
