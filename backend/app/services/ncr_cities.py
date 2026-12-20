"""National Capital Region (NCR) city registry shared by pipeline and API."""

from __future__ import annotations

from pathlib import Path

CITY_SLUGS: dict[str, str] = {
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

NCR_CITIES: tuple[str, ...] = tuple(CITY_SLUGS)
NCR_CITY_SLUGS: frozenset[str] = frozenset(CITY_SLUGS.values())

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
PUBLIC_DATA_DIR = Path(__file__).resolve().parents[3] / "public" / "data"
BUNDLED_SNAPSHOT_DIR = DATA_DIR / "hotspots_ncr"
PUBLIC_SNAPSHOT_DIR = PUBLIC_DATA_DIR / "hotspots_ncr"

# Legacy single-city paths kept as aliases for existing tests/evidence links.
LEGACY_QC_SNAPSHOT = DATA_DIR / "hotspots_qc_latest.json"
LEGACY_QC_PUBLIC_SNAPSHOT = PUBLIC_DATA_DIR / "hotspots_qc_latest.json"


def is_ncr_city(city: str | None) -> bool:
    return bool(city) and city in CITY_SLUGS


def slug_for_city(city: str) -> str | None:
    return CITY_SLUGS.get(city)


def bundled_snapshot_path(city: str) -> Path | None:
    slug = CITY_SLUGS.get(city)
    if slug is None:
        return None
    return BUNDLED_SNAPSHOT_DIR / f"{slug}.json"


def public_snapshot_path(city: str) -> Path | None:
    slug = CITY_SLUGS.get(city)
    if slug is None:
        return None
    return PUBLIC_SNAPSHOT_DIR / f"{slug}.json"
