"""Build real 8-day hotspot snapshots for Oriental Mindoro (15 LGUs).

Reads MODIS Aqua MYD11A2 LST/QC, ESA WorldCover 2021, WorldPop 2020, and the
Sentinel-2 dry-season canopy proxy from the Microsoft Planetary Computer, then
writes one snapshot per Oriental Mindoro city/municipality. Run from `backend/`:

    python -m app.jobs.hotspots_oriental_mindoro --persist
"""

from __future__ import annotations

from app.jobs.hotspots_region import run_region


def main() -> None:
    run_region("oriental-mindoro")


if __name__ == "__main__":
    main()
