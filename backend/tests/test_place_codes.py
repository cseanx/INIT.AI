"""Saved data is looked up by official place code, not by name alone."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, select, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.ensure import ensure_place_codes
from app.models import Report
from app.services.pilot_areas import CITY_PSGC, PILOT_CITIES, place_filter

PUBLIC_DATA = Path(__file__).resolve().parents[2] / "public" / "data"


def engine_for_test():
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    return engine


def test_every_city_has_the_code_its_snapshot_carries():
    codes = {}
    for folder in ("hotspots_ncr", "hotspots_oriental_mindoro"):
        for path in (PUBLIC_DATA / folder).glob("*.json"):
            meta = json.loads(path.read_text(encoding="utf-8"))["meta"]
            codes[meta["city"]] = meta["city_psgc"]
    assert CITY_PSGC == codes
    assert set(CITY_PSGC) == set(PILOT_CITIES)


def test_saving_a_city_records_its_code():
    report = Report(title="t", type="Heat Assessment", city="Roxas")
    assert report.city_psgc == CITY_PSGC["Roxas"]


def test_lookup_ignores_a_namesake_with_another_code():
    engine = engine_for_test()
    with Session(engine) as db:
        db.add(Report(title="ours", type="Heat Assessment", city="Roxas"))
        other = Report(title="namesake", type="Heat Assessment", city="Roxas")
        other.city_psgc = "0603100000"
        db.add(other)
        db.commit()
        titles = db.scalars(select(Report.title).where(place_filter(Report, "Roxas")))
        assert list(titles) == ["ours"]


def test_unknown_city_still_matches_by_name_only():
    engine = engine_for_test()
    with Session(engine) as db:
        db.add(Report(title="elsewhere", type="Heat Assessment", city="Nowhere"))
        db.add(Report(title="other", type="Heat Assessment", city="Somewhere"))
        db.commit()
        titles = db.scalars(select(Report.title).where(place_filter(Report, "Nowhere")))
        assert list(titles) == ["elsewhere"]


def test_older_database_gains_the_column_and_is_backfilled():
    engine = engine_for_test()
    with engine.begin() as connection:
        connection.execute(text("DROP INDEX IF EXISTS ix_reports_city_psgc"))
        connection.execute(text("ALTER TABLE reports DROP COLUMN city_psgc"))
        connection.execute(
            text(
                "INSERT INTO reports (title, type, city, auto_priority_areas, datasets,"
                " areas, sections, recommendations)"
                " VALUES ('old', 'Heat Assessment', 'Calapan City', 0, '[]', '[]', '[]', '')"
            )
        )
    ensure_place_codes(engine)
    ensure_place_codes(engine)
    with Session(engine) as db:
        assert db.scalars(select(Report.city_psgc)).all() == [CITY_PSGC["Calapan City"]]
