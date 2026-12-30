"""Build real 8-day hotspot snapshots for the National Capital Region (NCR).

Thin compatibility wrapper around ``hotspots_region`` for the existing NCR
command documented in the README and CI workflow. Run from `backend/`:

    python -m app.jobs.hotspots_ncr --persist
"""

from __future__ import annotations

from app.jobs.hotspots_region import run_region


def main() -> None:
    run_region("ncr")


if __name__ == "__main__":
    main()
