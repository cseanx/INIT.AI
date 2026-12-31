from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, String, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User

JSON_COLUMN = JSON().with_variant(JSONB, "postgresql")

DEFAULT_REPORT_DATASETS = ["lst", "hotspots"]
DEFAULT_REPORT_SECTIONS = [
    "summary",
    "heat",
    "hotspots",
    "canopy",
    "mitigation",
    "maps",
    "charts",
    "methodology",
    "sources",
]


class UserPreference(Base):
    """Per-user workspace preferences. One row per user - created lazily."""

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True
    )
    theme: Mapped[str] = mapped_column(String(20), server_default="system")
    sidebar_collapsed: Mapped[bool] = mapped_column(
        Boolean(), server_default=text("false")
    )
    default_landing: Mapped[str] = mapped_column(
        String(30), server_default="dashboard"
    )
    visual_effects: Mapped[str] = mapped_column(String(10), server_default="auto")
    reduce_motion: Mapped[bool] = mapped_column(
        Boolean(), server_default=text("false")
    )
    heatmap_layer: Mapped[str] = mapped_column(
        String(20), server_default="surface"
    )
    heatmap_pass: Mapped[str] = mapped_column(String(10), server_default="day")
    heatmap_cadence: Mapped[str] = mapped_column(
        String(10), server_default="daily"
    )
    heatmap_borders: Mapped[bool] = mapped_column(
        Boolean(), server_default=text("true")
    )
    report_type: Mapped[str] = mapped_column(
        String(40), server_default="Heat Assessment"
    )
    report_datasets: Mapped[list[str]] = mapped_column(
        JSON_COLUMN, nullable=False, default=lambda: list(DEFAULT_REPORT_DATASETS)
    )
    report_sections: Mapped[list[str]] = mapped_column(
        JSON_COLUMN, nullable=False, default=lambda: list(DEFAULT_REPORT_SECTIONS)
    )
    report_auto_priority_areas: Mapped[bool] = mapped_column(
        Boolean(), server_default=text("false")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="preferences")
