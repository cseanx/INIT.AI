"""Add tracked mitigation projects linked to reports.

Revision ID: 0016_mitigation_tracking
Revises: 0015_climate_usage
Create Date: 2026-12-25
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016_mitigation_tracking"
down_revision: Union[str, None] = "0015_climate_usage"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "mitigation_tracking_projects",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("city", sa.String(length=120), nullable=False),
        sa.Column("barangay", sa.String(length=160), nullable=False),
        sa.Column("psgc", sa.String(length=20), nullable=True),
        sa.Column("category", sa.String(length=30), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column(
            "budget_php",
            sa.Numeric(precision=14, scale=2),
            nullable=False,
        ),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column(
            "report_id",
            sa.Integer(),
            sa.ForeignKey("reports.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_by_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_mitigation_tracking_projects_city",
        "mitigation_tracking_projects",
        ["city"],
    )
    op.create_index(
        "ix_mitigation_tracking_projects_report_id",
        "mitigation_tracking_projects",
        ["report_id"],
    )
    op.create_index(
        "ix_mitigation_tracking_projects_created_by_id",
        "mitigation_tracking_projects",
        ["created_by_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_mitigation_tracking_projects_created_by_id",
        table_name="mitigation_tracking_projects",
    )
    op.drop_index(
        "ix_mitigation_tracking_projects_report_id",
        table_name="mitigation_tracking_projects",
    )
    op.drop_index(
        "ix_mitigation_tracking_projects_city",
        table_name="mitigation_tracking_projects",
    )
    op.drop_table("mitigation_tracking_projects")
