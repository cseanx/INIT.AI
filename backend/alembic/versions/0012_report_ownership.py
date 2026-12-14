"""Report ownership for edit/delete/attest authorization.

Revision ID: 0012_report_ownership
Revises: 0011_attestation_network_unique
Create Date: 2026-12-14
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012_report_ownership"
down_revision: Union[str, None] = "0011_attestation_network_unique"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("reports", sa.Column("created_by_id", sa.Integer(), nullable=True))
    op.create_index("ix_reports_created_by_id", "reports", ["created_by_id"])
    op.create_foreign_key(
        "fk_reports_created_by_id_users",
        "reports",
        "users",
        ["created_by_id"],
        ["id"],
        ondelete="SET NULL",
    )
    # Existing reports get the earliest LGU Administrator as owner; when no
    # administrator exists the rows stay null and remain admin-only in the API.
    op.execute(
        sa.text(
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


def downgrade() -> None:
    op.drop_constraint("fk_reports_created_by_id_users", "reports", type_="foreignkey")
    op.drop_index("ix_reports_created_by_id", table_name="reports")
    op.drop_column("reports", "created_by_id")
