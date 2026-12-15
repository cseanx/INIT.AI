from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User


class UserWallet(Base):
    """A Stellar account linked to an INIT.AI user.

    Linking is proven either by a signed-message challenge (``signature``) or
    by a report attestation whose transaction the backend verified on Horizon
    (``attestation``). One public key belongs to at most one user per network.
    """

    __tablename__ = "user_wallets"
    __table_args__ = (
        UniqueConstraint("public_key", "network", name="uq_user_wallets_key_network"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    public_key: Mapped[str] = mapped_column(String(56), nullable=False)
    network: Mapped[str] = mapped_column(String(20), nullable=False, server_default="testnet")
    # 'attestation' | 'signature'
    verified_via: Mapped[str] = mapped_column(String(20), nullable=False, server_default="attestation")
    # Base64 Ed25519 signature over the challenge message (signature links only).
    proof_signature: Mapped[str | None] = mapped_column(Text, nullable=True, default=None)
    # Horizon paging token of the newest transaction processed by the sync job.
    sync_cursor: Mapped[str | None] = mapped_column(String(128), nullable=True, default=None)
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    linked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    user: Mapped["User"] = relationship()
