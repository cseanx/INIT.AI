"""Workspace, report, motion, and Heat Map preference fields.

Revision ID: 0019_preference_controls
Revises: 0018_place_codes
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0019_preference_controls"
down_revision = "0018_place_codes"
branch_labels = None
depends_on = None

_COLUMNS = (
    ("default_landing", sa.String(length=30), "dashboard"),
    ("visual_effects", sa.String(length=10), "auto"),
    ("reduce_motion", sa.Boolean(), "false"),
    ("heatmap_layer", sa.String(length=20), "surface"),
    ("heatmap_pass", sa.String(length=10), "day"),
    ("heatmap_cadence", sa.String(length=10), "daily"),
    ("heatmap_borders", sa.Boolean(), "true"),
    ("report_type", sa.String(length=40), "Heat Assessment"),
    ("report_auto_priority_areas", sa.Boolean(), "false"),
)


def upgrade() -> None:
    with op.batch_alter_table("user_preferences") as batch:
        for name, column_type, default in _COLUMNS:
            batch.add_column(
                sa.Column(
                    name,
                    column_type,
                    nullable=False,
                    server_default=sa.text(
                        f"'{default}'" if isinstance(default, str) and default not in ("false", "true") else default
                    ),
                )
            )
        json_type = sa.JSON().with_variant(JSONB, "postgresql")
        batch.add_column(
            sa.Column(
                "report_datasets",
                json_type,
                nullable=False,
                server_default=sa.text("'[\"lst\", \"hotspots\"]'"),
            )
        )
        batch.add_column(
            sa.Column(
                "report_sections",
                json_type,
                nullable=False,
                server_default=sa.text(
                    "'[\"summary\", \"heat\", \"hotspots\", \"canopy\", \"mitigation\", \"maps\", \"charts\", \"methodology\", \"sources\"]'"
                ),
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("user_preferences") as batch:
        for name in (
            "report_sections",
            "report_datasets",
            "report_auto_priority_areas",
            "report_type",
            "heatmap_borders",
            "heatmap_cadence",
            "heatmap_pass",
            "heatmap_layer",
            "reduce_motion",
            "visual_effects",
            "default_landing",
        ):
            batch.drop_column(name)
