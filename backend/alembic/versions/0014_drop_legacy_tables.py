"""Drop retired prototype catalog tables (cities, barangays, readings, mitigation).

The live product stores heat/canopy/mitigation data inside
``hotspot_snapshots.payload``; these five tables only ever held seed demo rows.

Revision ID: 0014_drop_legacy_tables
Revises: 0013_wallet_tracking
Create Date: 2026-12-15
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014_drop_legacy_tables"
down_revision: Union[str, None] = "0013_wallet_tracking"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column("reports", "barangay_id")
    op.drop_table("mitigation_projects")
    op.drop_table("canopy_data")
    op.drop_table("heat_data")
    op.drop_table("barangays")
    op.drop_table("cities")


def downgrade() -> None:
    op.create_table(
        "cities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("region", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("name", name="uq_cities_name"),
    )
    op.create_table(
        "barangays",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("city_id", sa.Integer(), sa.ForeignKey("cities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("city_id", "name", name="uq_barangays_city_id_name"),
    )
    op.create_index("ix_barangays_city_id", "barangays", ["city_id"])
    op.create_table(
        "heat_data",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("barangay_id", sa.Integer(), sa.ForeignKey("barangays.id", ondelete="CASCADE"), nullable=False),
        sa.Column("temperature", sa.Numeric(precision=4, scale=1), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_heat_data_barangay_id", "heat_data", ["barangay_id"])
    op.create_index("ix_heat_data_recorded_at", "heat_data", ["recorded_at"])
    op.create_table(
        "canopy_data",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("barangay_id", sa.Integer(), sa.ForeignKey("barangays.id", ondelete="CASCADE"), nullable=False),
        sa.Column("canopy_percentage", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_canopy_data_barangay_id", "canopy_data", ["barangay_id"])
    op.create_index("ix_canopy_data_recorded_at", "canopy_data", ["recorded_at"])
    op.create_table(
        "mitigation_projects",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("barangay_id", sa.Integer(), sa.ForeignKey("barangays.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("status", sa.String(length=30), server_default="Proposed", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_mitigation_projects_barangay_id", "mitigation_projects", ["barangay_id"])
    op.add_column("reports", sa.Column("barangay_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_reports_barangay_id_barangays",
        "reports",
        "barangays",
        ["barangay_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_reports_barangay_id", "reports", ["barangay_id"])
