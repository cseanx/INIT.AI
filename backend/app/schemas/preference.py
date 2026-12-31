from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, field_validator

ThemeName = Literal["system", "dark", "light"]
DefaultLanding = Literal[
    "dashboard", "heatmap", "hotspots", "canopy", "mitigation", "reports"
]
VisualEffects = Literal["auto", "full", "lite"]
HeatmapLayer = Literal["surface", "lst-pass", "hotspots", "canopy"]
HeatmapPass = Literal["day", "night"]
HeatmapCadence = Literal["daily", "weekly"]
ReportTypeName = Literal[
    "Heat Assessment",
    "Hotspot Report",
    "Canopy Assessment",
    "Mitigation Report",
    "Monthly Summary",
    "Quarterly Summary",
    "Custom",
]
ReportDatasetKey = Literal[
    "lst", "hotspots", "canopy", "landcover", "trends", "mitigation"
]
ReportSectionKey = Literal[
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


class UserPreferenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    theme: ThemeName
    sidebar_collapsed: bool
    default_landing: DefaultLanding
    visual_effects: VisualEffects
    reduce_motion: bool
    heatmap_layer: HeatmapLayer
    heatmap_pass: HeatmapPass
    heatmap_cadence: HeatmapCadence
    heatmap_borders: bool
    report_type: ReportTypeName
    report_datasets: list[ReportDatasetKey]
    report_sections: list[ReportSectionKey]
    report_auto_priority_areas: bool
    updated_at: datetime


class UserPreferenceUpdate(BaseModel):
    theme: ThemeName | None = None
    sidebar_collapsed: bool | None = None
    default_landing: DefaultLanding | None = None
    visual_effects: VisualEffects | None = None
    reduce_motion: bool | None = None
    heatmap_layer: HeatmapLayer | None = None
    heatmap_pass: HeatmapPass | None = None
    heatmap_cadence: HeatmapCadence | None = None
    heatmap_borders: bool | None = None
    report_type: ReportTypeName | None = None
    report_datasets: list[ReportDatasetKey] | None = None
    report_sections: list[ReportSectionKey] | None = None
    report_auto_priority_areas: bool | None = None

    @field_validator("report_datasets")
    @classmethod
    def validate_datasets(
        cls, value: list[ReportDatasetKey] | None
    ) -> list[ReportDatasetKey] | None:
        if value is None:
            return value
        deduped = list(dict.fromkeys(value))
        if not deduped:
            raise ValueError("Select at least one dataset.")
        return deduped

    @field_validator("report_sections")
    @classmethod
    def validate_sections(
        cls, value: list[ReportSectionKey] | None
    ) -> list[ReportSectionKey] | None:
        if value is None:
            return value
        deduped = list(dict.fromkeys(value))
        missing = [key for key in ("methodology", "sources") if key not in deduped]
        if missing:
            raise ValueError("Methodology and data sources are required.")
        return deduped
