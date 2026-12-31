from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.place import PlaceCoded

if TYPE_CHECKING:
    from app.models.report import Report
    from app.models.user import User


class MitigationProject(PlaceCoded, Base):
    """A tracked mitigation intervention owned by a user.

    Distinct from rule-based snapshot recommendations: teams turn a
    recommendation into a budgeted project with a status and optional link to
    the saved report that documents its evidence. Table name avoids the retired
    prototype ``mitigation_projects`` table removed by startup migrations.
    """

    __tablename__ = "mitigation_tracking_projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(160))
    city: Mapped[str] = mapped_column(String(120), index=True)
    barangay: Mapped[str] = mapped_column(String(160))
    psgc: Mapped[str | None] = mapped_column(String(20), nullable=True)
    category: Mapped[str] = mapped_column(String(30))
    status: Mapped[str] = mapped_column(String(20), default="planned")
    budget_php: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    notes: Mapped[str] = mapped_column(Text, default="")

    report_id: Mapped[int | None] = mapped_column(
        ForeignKey("reports.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    report: Mapped["Report | None"] = relationship("Report")
    owner: Mapped["User | None"] = relationship("User")
