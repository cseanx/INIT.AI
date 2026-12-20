from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ClimateUsage(Base):
    """Per-user daily counters for the Climate Intelligence assistant.

    Stored in the database so limits survive serverless instance recycling.
    """

    __tablename__ = "climate_usage"
    __table_args__ = (
        UniqueConstraint("user_id", "day", name="uq_climate_usage_user_day"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    # UTC date in YYYY-MM-DD form.
    day: Mapped[str] = mapped_column(String(10), index=True)
    total_queries: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    gemini_queries: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
