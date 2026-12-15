from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.report import Report
    from app.models.user import User


class ProjectTransaction(Base):
    """One INIT.AI-relevant Stellar transaction for an account.

    Covers the full lifecycle, not only confirmed proofs:
      pending   - the user started the wallet signing flow (no tx hash yet)
      confirmed - Horizon/RPC confirmed the attest call (``tx_hash`` set)
      failed    - declined, rejected, or errored before confirmation

    Rows are written by the app (``source='app'``) or by the Horizon sync job
    (``source='chain_sync'``). ``(network, tx_hash)`` is unique when present,
    so a resubmitted or re-indexed transaction updates the same row.
    """

    __tablename__ = "project_transactions"
    __table_args__ = (
        UniqueConstraint("network", "tx_hash", name="uq_project_transactions_network_tx"),
        Index("ix_project_transactions_user_id", "user_id"),
        Index("ix_project_transactions_wallet", "wallet"),
        Index("ix_project_transactions_report_id", "report_id"),
        Index("ix_project_transactions_status", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Owner at time of the transaction. Nullable: keep the proof if an account
    # is deleted, and allow chain-synced transactions for unlinked wallets.
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, default=None
    )
    wallet: Mapped[str] = mapped_column(String(56), nullable=False)
    network: Mapped[str] = mapped_column(String(20), nullable=False, server_default="testnet")
    tx_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)

    # 'report_attestation' (extensible for future project contract calls)
    kind: Mapped[str] = mapped_column(String(30), nullable=False, server_default="report_attestation")
    report_id: Mapped[int | None] = mapped_column(
        ForeignKey("reports.id", ondelete="SET NULL"), nullable=True, default=None
    )
    report_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    prev_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    contract_id: Mapped[str | None] = mapped_column(String(56), nullable=True, default=None)

    # pending | confirmed | failed
    status: Mapped[str] = mapped_column(String(20), nullable=False, server_default="pending")
    error_code: Mapped[str | None] = mapped_column(String(60), nullable=True, default=None)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)

    # Chain metadata (filled on confirmation)
    ledger: Mapped[int | None] = mapped_column(nullable=True, default=None)
    ledger_closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    fee_charged: Mapped[str | None] = mapped_column(String(30), nullable=True, default=None)

    # 'app' | 'chain_sync'
    source: Mapped[str] = mapped_column(String(20), nullable=False, server_default="app")
    meta: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)

    report: Mapped["Report | None"] = relationship()
    user: Mapped["User | None"] = relationship()
