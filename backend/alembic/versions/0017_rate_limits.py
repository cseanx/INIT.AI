"""Add database-backed request rate limit counters.

Revision ID: 0017_rate_limits
Revises: 0016_mitigation_tracking
Create Date: 2026-12-31
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017_rate_limits"
down_revision: Union[str, None] = "0016_mitigation_tracking"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "rate_limits",
        sa.Column("key", sa.String(length=80), primary_key=True),
        sa.Column("window_start", sa.BigInteger(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
    )
    op.create_index("ix_rate_limits_window_start", "rate_limits", ["window_start"])


def downgrade() -> None:
    op.drop_table("rate_limits")
