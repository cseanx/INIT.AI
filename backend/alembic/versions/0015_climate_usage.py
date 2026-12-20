"""Add per-user Climate Intelligence usage counters.

Revision ID: 0015_climate_usage
Revises: 0014_drop_legacy_tables
Create Date: 2026-12-20
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0015_climate_usage"
down_revision: Union[str, None] = "0014_drop_legacy_tables"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "climate_usage",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("day", sa.String(length=10), nullable=False),
        sa.Column(
            "total_queries",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "gemini_queries",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("user_id", "day", name="uq_climate_usage_user_day"),
    )
    op.create_index("ix_climate_usage_user_id", "climate_usage", ["user_id"])
    op.create_index("ix_climate_usage_day", "climate_usage", ["day"])


def downgrade() -> None:
    op.drop_index("ix_climate_usage_day", table_name="climate_usage")
    op.drop_index("ix_climate_usage_user_id", table_name="climate_usage")
    op.drop_table("climate_usage")
