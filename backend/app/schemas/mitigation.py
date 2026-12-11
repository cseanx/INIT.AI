from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

MITIGATION_STATUSES = ("Proposed", "Planned", "In Progress", "Completed", "On Hold")
MITIGATION_CATEGORIES = ("tree-canopy", "cool-surfaces", "shade-corridors", "other")


class MitigationProjectBase(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    city: str = "Quezon City"
    psgc: str | None = None
    barangay_name: str = Field(min_length=1, max_length=120)
    category: str = "tree-canopy"
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    status: str = "Proposed"
    owner: str | None = None
    budget_php: float | None = Field(default=None, ge=0)
    target_area_ha: float | None = Field(default=None, ge=0)
    progress_pct: int = Field(default=0, ge=0, le=100)
    start_date: str | None = None
    target_date: str | None = None
    projected_cooling_c: float | None = None
    cooling_method: str | None = None

    @field_validator("status")
    @classmethod
    def _valid_status(cls, value: str) -> str:
        if value not in MITIGATION_STATUSES:
            raise ValueError(f"status must be one of: {', '.join(MITIGATION_STATUSES)}")
        return value

    @field_validator("category")
    @classmethod
    def _valid_category(cls, value: str) -> str:
        if value not in MITIGATION_CATEGORIES:
            raise ValueError(
                f"category must be one of: {', '.join(MITIGATION_CATEGORIES)}"
            )
        return value


class MitigationProjectCreate(MitigationProjectBase):
    pass


class MitigationProjectUpdate(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")

    city: str | None = None
    psgc: str | None = None
    barangay_name: str | None = Field(default=None, min_length=1, max_length=120)
    category: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = None
    status: str | None = None
    owner: str | None = None
    budget_php: float | None = Field(default=None, ge=0)
    target_area_ha: float | None = Field(default=None, ge=0)
    progress_pct: int | None = Field(default=None, ge=0, le=100)
    start_date: str | None = None
    target_date: str | None = None
    projected_cooling_c: float | None = None
    cooling_method: str | None = None

    @field_validator("status")
    @classmethod
    def _valid_status(cls, value: str | None) -> str | None:
        if value is not None and value not in MITIGATION_STATUSES:
            raise ValueError(f"status must be one of: {', '.join(MITIGATION_STATUSES)}")
        return value

    @field_validator("category")
    @classmethod
    def _valid_category(cls, value: str | None) -> str | None:
        if value is not None and value not in MITIGATION_CATEGORIES:
            raise ValueError(
                f"category must be one of: {', '.join(MITIGATION_CATEGORIES)}"
            )
        return value


class MitigationProjectOut(MitigationProjectBase):
    model_config = ConfigDict(
        from_attributes=True,
        alias_generator=to_camel,
        populate_by_name=True,
    )

    id: int
    created_at: datetime
    updated_at: datetime
