"""Wallet linking + project transaction ledger.

Revision ID: 0013_wallet_tracking
Revises: 0012_report_ownership
Create Date: 2026-12-15
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0013_wallet_tracking"
down_revision: Union[str, None] = "0012_report_ownership"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_wallets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("public_key", sa.String(length=56), nullable=False),
        sa.Column("network", sa.String(length=20), server_default="testnet", nullable=False),
        sa.Column("verified_via", sa.String(length=20), server_default="attestation", nullable=False),
        sa.Column("proof_signature", sa.Text(), nullable=True),
        sa.Column("sync_cursor", sa.String(length=128), nullable=True),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("linked_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.UniqueConstraint("public_key", "network", name="uq_user_wallets_key_network"),
    )
    op.create_index("ix_user_wallets_user_id", "user_wallets", ["user_id"])

    op.create_table(
        "wallet_link_challenges",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("public_key", sa.String(length=56), nullable=False),
        sa.Column("network", sa.String(length=20), server_default="testnet", nullable=False),
        sa.Column("nonce", sa.String(length=64), nullable=False, unique=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    )
    op.create_index("ix_wallet_link_challenges_user_id", "wallet_link_challenges", ["user_id"])

    op.create_table(
        "project_transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("wallet", sa.String(length=56), nullable=False),
        sa.Column("network", sa.String(length=20), server_default="testnet", nullable=False),
        sa.Column("tx_hash", sa.String(length=64), nullable=True),
        sa.Column("kind", sa.String(length=30), server_default="report_attestation", nullable=False),
        sa.Column(
            "report_id",
            sa.Integer(),
            sa.ForeignKey("reports.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("report_hash", sa.String(length=64), nullable=True),
        sa.Column("prev_hash", sa.String(length=64), nullable=True),
        sa.Column("contract_id", sa.String(length=56), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("error_code", sa.String(length=60), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("ledger", sa.Integer(), nullable=True),
        sa.Column("ledger_closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fee_charged", sa.String(length=30), nullable=True),
        sa.Column("source", sa.String(length=20), server_default="app", nullable=False),
        sa.Column("meta", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("network", "tx_hash", name="uq_project_transactions_network_tx"),
    )
    op.create_index("ix_project_transactions_user_id", "project_transactions", ["user_id"])
    op.create_index("ix_project_transactions_wallet", "project_transactions", ["wallet"])
    op.create_index("ix_project_transactions_report_id", "project_transactions", ["report_id"])
    op.create_index("ix_project_transactions_status", "project_transactions", ["status"])


def downgrade() -> None:
    op.drop_table("project_transactions")
    op.drop_table("wallet_link_challenges")
    op.drop_table("user_wallets")
