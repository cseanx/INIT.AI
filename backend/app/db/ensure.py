"""Idempotent schema maintenance for serverless deployments.

`Base.metadata.create_all` only creates missing *tables* — it never adds
columns to existing ones. The report builder added columns to the `reports`
table, so every cold start runs additive `ALTER TABLE ... ADD COLUMN IF NOT
EXISTS` statements to bring existing databases up to date without needing a
manual migration step. Alembic migrations (see alembic/) remain the canonical
source for local development and fresh databases.
"""

from sqlalchemy import Connection, Engine, inspect, text

from app.services.pilot_areas import CITY_PSGC

_REPORTS_ALTERS = [
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS city VARCHAR(120)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS coverage VARCHAR(30)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS period_start VARCHAR(10)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS period_end VARCHAR(10)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS prepared_by VARCHAR(120)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS area VARCHAR(255)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS auto_priority_areas BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS datasets JSONB NOT NULL DEFAULT '[]'::jsonb",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS areas JSONB NOT NULL DEFAULT '[]'::jsonb",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS sections JSONB NOT NULL DEFAULT '[]'::jsonb",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS recommendations TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS avg_surface_temp DOUBLE PRECISION",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS peak_temp DOUBLE PRECISION",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS peak_area VARCHAR(120)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS critical_count INTEGER",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS high_count INTEGER",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS moderate_count INTEGER",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS avg_canopy DOUBLE PRECISION",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS mitigation_projects INTEGER",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS generated_at TIMESTAMPTZ",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS snapshot_hash VARCHAR(64)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS snapshot_period_start VARCHAR(10)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS snapshot_period_end VARCHAR(10)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS snapshot_method_version VARCHAR(64)",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS snapshot_generated_at TIMESTAMPTZ",
    "ALTER TABLE reports ADD COLUMN IF NOT EXISTS created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL",
]

_REPORT_ATTESTATION_ALTERS = [
    "ALTER TABLE report_attestations ADD COLUMN IF NOT EXISTS prev_hash VARCHAR(64)",
]

_PREFERENCE_ALTERS = [
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS default_landing VARCHAR(30) NOT NULL DEFAULT 'dashboard'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS visual_effects VARCHAR(10) NOT NULL DEFAULT 'auto'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS reduce_motion BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS heatmap_layer VARCHAR(20) NOT NULL DEFAULT 'surface'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS heatmap_pass VARCHAR(10) NOT NULL DEFAULT 'day'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS heatmap_cadence VARCHAR(10) NOT NULL DEFAULT 'daily'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS heatmap_borders BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS report_type VARCHAR(40) NOT NULL DEFAULT 'Heat Assessment'",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS report_datasets JSONB NOT NULL DEFAULT '[\"lst\", \"hotspots\"]'::jsonb",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS report_sections JSONB NOT NULL DEFAULT '[\"summary\", \"heat\", \"hotspots\", \"canopy\", \"mitigation\", \"maps\", \"charts\", \"methodology\", \"sources\"]'::jsonb",
    "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS report_auto_priority_areas BOOLEAN NOT NULL DEFAULT FALSE",
]

_USER_ALTERS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS organization VARCHAR(120)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()",
]


def ensure_report_columns(engine: Engine) -> None:
    """Add missing columns on the `reports` table (no-op when present)."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _REPORTS_ALTERS:
            connection.execute(text(statement))
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_reports_created_by_id "
                "ON reports (created_by_id)"
            )
        )
        # Legacy reports predate ownership. Assign them to the earliest LGU
        # Administrator so one accountable role can still manage them; rows
        # left null stay administrator-only via the API permission check.
        connection.execute(
            text(
                """
                UPDATE reports
                SET created_by_id = (
                    SELECT id FROM users
                    WHERE role = 'LGU Administrator'
                    ORDER BY id
                    LIMIT 1
                )
                WHERE created_by_id IS NULL
                """
            )
        )


def ensure_attestation_columns(engine: Engine) -> None:
    """Add missing columns on the `report_attestations` table."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _REPORT_ATTESTATION_ALTERS:
            connection.execute(text(statement))


def ensure_attestation_indexes(engine: Engine) -> None:
    """Upgrade attestation uniqueness from global hash to (hash, network).

    Older databases have a UNIQUE index on stellar_hash alone, which would
    block the same report version from being proven on both Testnet and
    Mainnet. Postgres-only; SQLite test databases are created from the current
    model. No-op once upgraded.
    """
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        connection.execute(
            text(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM pg_index i
                        JOIN pg_class c ON c.oid = i.indexrelid
                        WHERE c.relname = 'ix_report_attestations_stellar_hash'
                          AND i.indisunique
                    ) THEN
                        DROP INDEX ix_report_attestations_stellar_hash;
                    END IF;
                END $$;
                """
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_report_attestations_stellar_hash "
                "ON report_attestations (stellar_hash)"
            )
        )
        connection.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_report_attestations_hash_network "
                "ON report_attestations (stellar_hash, network)"
            )
        )


def ensure_user_columns(engine: Engine) -> None:
    """Add missing columns on `users` for account expansion (no-op when present)."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _USER_ALTERS:
            connection.execute(text(statement))


_SQLITE_PREFERENCE_COLUMNS: tuple[tuple[str, str], ...] = (
    ("default_landing", "VARCHAR(30) NOT NULL DEFAULT 'dashboard'"),
    ("visual_effects", "VARCHAR(10) NOT NULL DEFAULT 'auto'"),
    ("reduce_motion", "BOOLEAN NOT NULL DEFAULT 0"),
    ("heatmap_layer", "VARCHAR(20) NOT NULL DEFAULT 'surface'"),
    ("heatmap_pass", "VARCHAR(10) NOT NULL DEFAULT 'day'"),
    ("heatmap_cadence", "VARCHAR(10) NOT NULL DEFAULT 'daily'"),
    ("heatmap_borders", "BOOLEAN NOT NULL DEFAULT 1"),
    ("report_type", "VARCHAR(40) NOT NULL DEFAULT 'Heat Assessment'"),
    (
        "report_datasets",
        "JSON NOT NULL DEFAULT '[\"lst\", \"hotspots\"]'",
    ),
    (
        "report_sections",
        "JSON NOT NULL DEFAULT "
        "'[\"summary\", \"heat\", \"hotspots\", \"canopy\", \"mitigation\", "
        "\"maps\", \"charts\", \"methodology\", \"sources\"]'",
    ),
    ("report_auto_priority_areas", "BOOLEAN NOT NULL DEFAULT 0"),
)


def ensure_preference_columns(engine: Engine) -> None:
    """Add missing workspace-preference columns on existing databases."""
    dialect = engine.dialect.name
    if dialect == "postgresql":
        with engine.begin() as connection:
            for statement in _PREFERENCE_ALTERS:
                connection.execute(text(statement))
        return
    if dialect != "sqlite":
        return
    with engine.begin() as connection:
        inspector = inspect(connection)
        if "user_preferences" not in inspector.get_table_names():
            return
        existing = {
            column["name"]
            for column in inspector.get_columns("user_preferences")
        }
        for name, definition in _SQLITE_PREFERENCE_COLUMNS:
            if name not in existing:
                connection.execute(
                    text(
                        f"ALTER TABLE user_preferences ADD COLUMN "
                        f"{name} {definition}"
                    )
                )


_PLACE_TABLES = (
    "reports",
    "mitigation_tracking_projects",
    "climate_threads",
    "hotspot_snapshots",
)


def add_place_codes(connection: Connection) -> None:
    """Give city rows their PSGC code and backfill older ones (idempotent)."""
    postgres = connection.dialect.name == "postgresql"
    inspector = inspect(connection)
    tables = set(inspector.get_table_names())
    names = {f"n{i}": name for i, name in enumerate(CITY_PSGC)}
    codes = {f"c{i}": code for i, code in enumerate(CITY_PSGC.values())}
    cases = " ".join(f"WHEN :n{i} THEN :c{i}" for i in range(len(names)))
    listed = ", ".join(f":n{i}" for i in range(len(names)))

    for table in _PLACE_TABLES:
        if table not in tables:
            continue
        if "city_psgc" not in {c["name"] for c in inspector.get_columns(table)}:
            guard = "IF NOT EXISTS " if postgres else ""
            connection.execute(
                text(f"ALTER TABLE {table} ADD COLUMN {guard}city_psgc VARCHAR(10)")
            )
        connection.execute(
            text(f"CREATE INDEX IF NOT EXISTS ix_{table}_city_psgc ON {table} (city_psgc)")
        )
        connection.execute(
            text(
                f"UPDATE {table} SET city_psgc = CASE city {cases} END "
                f"WHERE city_psgc IS NULL AND city IN ({listed})"
            ),
            {**names, **codes},
        )

    if "hotspot_snapshots" in tables:
        # Two places with one name must be able to hold the same period.
        connection.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_hotspot_snapshots_psgc_period_method "
                "ON hotspot_snapshots (city_psgc, period_start, method_version)"
            )
        )
        if postgres:
            connection.execute(
                text(
                    "ALTER TABLE hotspot_snapshots "
                    "DROP CONSTRAINT IF EXISTS uq_hotspot_snapshots_city_period_method"
                )
            )


def ensure_place_codes(engine: Engine) -> None:
    with engine.begin() as connection:
        add_place_codes(connection)


_LEGACY_DROP_STATEMENTS = [
    # Drop the link from reports first, then the prototype tables in FK order.
    "ALTER TABLE reports DROP COLUMN IF EXISTS barangay_id",
    "DROP TABLE IF EXISTS mitigation_projects",
    "DROP TABLE IF EXISTS canopy_data",
    "DROP TABLE IF EXISTS heat_data",
    "DROP TABLE IF EXISTS barangays",
    "DROP TABLE IF EXISTS cities",
]


def ensure_legacy_schema_removed(engine: Engine) -> None:
    """Remove the retired prototype catalog tables from existing databases.

    The old ``cities`` / ``barangays`` / ``heat_data`` / ``canopy_data`` /
    ``mitigation_projects`` tables held only mock demo rows; real values now
    live in ``hotspot_snapshots``. Idempotent and Postgres-only, so production
    Neon is cleaned on deploy without a manual migration step.
    """
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _LEGACY_DROP_STATEMENTS:
            connection.execute(text(statement))