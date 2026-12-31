from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.place import PlaceCoded

if TYPE_CHECKING:
    from app.models.user import User


class ClimateThread(PlaceCoded, Base):
    """One persisted Climate Intelligence conversation for one user/city."""

    __tablename__ = "climate_threads"
    __table_args__ = (
        Index(
            "ix_climate_threads_user_city_updated",
            "user_id",
            "city",
            "updated_at",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    city: Mapped[str] = mapped_column(String(120), index=True)
    title: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    turns: Mapped[list["ClimateTurn"]] = relationship(
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="ClimateTurn.id",
    )


class ClimateTurn(Base):
    """One question + persisted grounded answer inside a conversation."""

    __tablename__ = "climate_turns"

    id: Mapped[int] = mapped_column(primary_key=True)
    thread_id: Mapped[int] = mapped_column(
        ForeignKey("climate_threads.id", ondelete="CASCADE"), index=True
    )
    question: Mapped[str] = mapped_column(Text)
    answer_json: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    thread: Mapped["ClimateThread"] = relationship(back_populates="turns")
