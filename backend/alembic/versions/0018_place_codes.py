"""Official place codes on city rows.

Revision ID: 0018_place_codes
Revises: 0017_rate_limits
"""

from alembic import op

from app.db.ensure import add_place_codes

revision = "0018_place_codes"
down_revision = "0017_rate_limits"
branch_labels = None
depends_on = None


def upgrade() -> None:
    add_place_codes(op.get_bind())


def downgrade() -> None:
    for table in (
        "reports",
        "mitigation_tracking_projects",
        "climate_threads",
        "hotspot_snapshots",
    ):
        with op.batch_alter_table(table) as batch:
            if table == "hotspot_snapshots":
                batch.drop_index("uq_hotspot_snapshots_psgc_period_method")
                batch.create_unique_constraint(
                    "uq_hotspot_snapshots_city_period_method",
                    ["city", "period_start", "method_version"],
                )
            batch.drop_index(f"ix_{table}_city_psgc")
            batch.drop_column("city_psgc")
