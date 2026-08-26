"""
The forecasting boundary.

A `Protocol`, not an abstract base class: `seasonal_naive.py` and
`chronos2.py` share no code, only this call shape. `pipeline.py`
depends on this file and nothing else, so replacing one forecaster
with another — or running both side by side for a benchmark — never
touches pipeline code.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

from onetil_engine.contracts import ForecastPoint, ObservationPoint


class Forecaster(Protocol):
    name: str
    version: str

    def forecast(
        self,
        observations: Sequence[ObservationPoint],
        horizon: int,
        quantile_levels: Sequence[float],
    ) -> list[ForecastPoint]:
        """Return `horizon` future points, each carrying a median and
        the (min, max) of `quantile_levels` as (lower, upper). Dates
        continue the input's own frequency; callers do not resample."""
        ...
