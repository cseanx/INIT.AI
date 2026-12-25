from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

MitigationCategory = Literal["tree-canopy", "cool-surfaces"]
MitigationStatus = Literal["planned", "in_progress", "completed"]


class MitigationProjectBase(BaseModel):
    """Tracked mitigation project input; accepts camelCase from the frontend."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        str_strip_whitespace=True,
    )

    title: str = Field(min_length=2, max_length=160)
    city: str = Field(min_length=1, max_length=120)
    barangay: str = Field(min_length=1, max_length=160)
    psgc: str | None = Field(default=None, max_length=20)
    category: MitigationCategory
    status: MitigationStatus = "planned"
    budget_php: float = Field(ge=0, le=1_000_000_000_000)
    notes: str = Field(default="", max_length=2000)
    report_id: int | None = Field(default=None, ge=1)


class MitigationProjectCreate(MitigationProjectBase):
    pass


class MitigationProjectUpdate(BaseModel):
    """Partial project update; only supplied fields are written."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
        str_strip_whitespace=True,
    )

    title: str | None = Field(default=None, min_length=2, max_length=160)
    city: str | None = Field(default=None, min_length=1, max_length=120)
    barangay: str | None = Field(default=None, min_length=1, max_length=160)
    psgc: str | None = Field(default=None, max_length=20)
    category: MitigationCategory | None = None
    status: MitigationStatus | None = None
    budget_php: float | None = Field(default=None, ge=0, le=1_000_000_000_000)
    notes: str | None = Field(default=None, max_length=2000)
    report_id: int | None = Field(default=None, ge=1)


class MitigationProjectOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        alias_generator=to_camel,
        populate_by_name=True,
    )

    id: int
    title: str
    city: str
    barangay: str
    psgc: str | None = None
    category: MitigationCategory
    status: MitigationStatus
    budget_php: float
    notes: str = ""
    report_id: int | None = None
    report_title: str | None = None
    report_status: str | None = None
    report_period_start: str | None = None
    report_period_end: str | None = None
    owner_id: int | None = None
    owner_name: str | None = None
    created_at: datetime
    updated_at: datetime
