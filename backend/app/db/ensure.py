"""Idempotent schema maintenance for serverless deployments.

`Base.metadata.create_all` only creates missing *tables* — it never adds
columns to existing ones. The report builder added columns to the `reports`
table, so every cold start runs additive `ALTER TABLE ... ADD COLUMN IF NOT
EXISTS` statements to bring existing databases up to date without needing a
manual migration step. Alembic migrations (see alembic/) remain the canonical
source for local development and fresh databases.
"""

from sqlalchemy import Engine, text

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
]

_REPORT_ATTESTATION_ALTERS = [
    "ALTER TABLE report_attestations ADD COLUMN IF NOT EXISTS prev_hash VARCHAR(64)",
]

_USER_ALTERS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS organization VARCHAR(120)",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()",
]

_MITIGATION_ALTERS = [
    "ALTER TABLE mitigation_projects ALTER COLUMN barangay_id DROP NOT NULL",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS city VARCHAR(120) DEFAULT 'Quezon City'",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS psgc VARCHAR(20)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS barangay_label VARCHAR(120)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS category VARCHAR(60) DEFAULT 'tree-canopy'",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS owner VARCHAR(120)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS budget_php DOUBLE PRECISION",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS target_area_ha DOUBLE PRECISION",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS progress_pct INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS start_date VARCHAR(10)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS target_date VARCHAR(10)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS projected_cooling_c DOUBLE PRECISION",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS cooling_method VARCHAR(255)",
    "ALTER TABLE mitigation_projects ADD COLUMN IF NOT EXISTS created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL",
    "CREATE INDEX IF NOT EXISTS ix_mitigation_projects_created_by_id ON mitigation_projects (created_by_id)",
]


def ensure_report_columns(engine: Engine) -> None:
    """Add missing columns on the `reports` table (no-op when present)."""
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _REPORTS_ALTERS:
            connection.execute(text(statement))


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


def ensure_mitigation_columns(engine: Engine) -> None:
    """Add missing columns on `mitigation_projects` (no-op when present)."""
    if engine.dialect.name == "sqlite":
        # SQLite cannot add a NOT NULL column or drop NOT NULL in place.
        # The only pre-feature local table held hidden demo rows, so rebuild it.
        from app.models.mitigation import MitigationProject

        with engine.begin() as connection:
            rows = connection.execute(
                text("PRAGMA table_info(mitigation_projects)")
            ).fetchall()
            columns = {row[1] for row in rows}
            if columns and "city" not in columns:
                connection.execute(text("DROP TABLE mitigation_projects"))
                MitigationProject.__table__.create(connection)
        return

    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as connection:
        for statement in _MITIGATION_ALTERS:
            connection.execute(text(statement))