"""Pure-maths tests for WorldPop area-weighted zonal sums."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np
from rasterio.transform import from_origin

from app.jobs.decision_layers import (
    WORLDPOP_NOTE,
    WORLDPOP_SOURCE,
    population_for_feature,
)


def _square(x0: float, y0: float, x1: float, y1: float) -> dict:
    return {
        "type": "Feature",
        "geometry": {
            "type": "Polygon",
            "coordinates": [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]],
        },
    }


def test_population_weights_partial_pixels_by_area():
    # 2x2 grid of 1-degree pixels, values 1,2 / 3,4; origin near (0,2).
    data = np.array([[1.0, 2.0], [3.0, 4.0]], dtype="float32")
    transform = from_origin(0, 2, 1, 1)
    # Half of the top-left pixel + half of the top-right pixel -> 0.5*1 + 0.5*2.
    feature = _square(0.5, 1.0, 1.5, 2.0)
    assert population_for_feature(feature, data, transform, "EPSG:4326", None) == 1.5
    # Whole grid sums every pixel exactly once.
    whole = _square(0.0, 0.0, 2.0, 2.0)
    assert population_for_feature(whole, data, transform, "EPSG:4326", None) == 10.0


def test_population_ignores_nodata_and_outside_areas():
    data = np.array([[5.0, -99999.0], [2.0, 3.0]], dtype="float32")
    transform = from_origin(0, 2, 1, 1)
    whole = _square(0.0, 0.0, 2.0, 2.0)
    assert (
        population_for_feature(
            whole, data, transform, "EPSG:4326", -99999.0
        )
        == 10.0
    )
    outside = _square(5.0, 5.0, 6.0, 6.0)
    assert population_for_feature(outside, data, transform, "EPSG:4326", -99999.0) == 0.0


def test_decision_layer_provenance_copy_is_explicit():
    assert "WorldPop 2020" in WORLDPOP_SOURCE
    assert "not a health-risk estimate" in WORLDPOP_NOTE
