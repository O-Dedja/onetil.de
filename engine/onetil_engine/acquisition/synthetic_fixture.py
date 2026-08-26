"""
A synthetic fixture standing in for a live open-data source.

The engine has no live acquisition adapter yet (see
docs/architecture.md), so this generates a deterministic series
shaped like a monthly day-ahead electricity price: a mild upward
trend, a winter-peaking seasonal cycle, and autocorrelated noise. It
is not measured data. `illustrative=True` on the resulting artifact
and the `source` / `transformation` fields below say so explicitly —
nothing downstream is allowed to quietly treat it as real.

Energy prices were chosen over a macro series such as inflation
because the intended replacement is unambiguous and public: the
ENTSO-E Transparency Platform, linked below, publishes real
day-ahead prices for exactly this shape of series.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta
from onetil_engine.processing.dates import add_months, to_iso


@dataclass(frozen=True)
class SyntheticElectricityPriceFixture:
    id: str = "electricity-price-illustrative"
    months_of_history: int = 60
    seed: int = 20260825  # pinned for reproducible builds

    def fetch(self) -> RawSeries:
        rng = random.Random(self.seed)
        today = datetime.now(UTC).date().replace(day=1)
        start = add_months(today, -self.months_of_history)

        base = 68.0  # EUR/MWh — a plausible recent Western-European baseload level
        trend_per_month = 0.18
        seasonal_amplitude = 14.0
        noise_sd = 5.5
        ar_coefficient = 0.55

        observations: list[ObservationPoint] = []
        ar_state = 0.0
        for i in range(self.months_of_history):
            month_date = add_months(start, i)
            seasonal = seasonal_amplitude * _winter_peaking_cycle(month_date.month)
            ar_state = ar_coefficient * ar_state + rng.gauss(0, noise_sd)
            value = base + trend_per_month * i + seasonal + ar_state
            observations.append(ObservationPoint(date=to_iso(month_date), value=round(value, 2)))

        provenance = ProvenanceMeta(
            source="synthetic fixture — no live source connected yet",
            source_url="https://transparency.entsoe.eu/",
            dataset_name="Illustrative day-ahead electricity price",
            retrieved_at=_now_iso(),
            frequency="monthly",
            units="EUR/MWh",
            geography="synthetic — modeled loosely on Central-Western Europe",
            transformation="monthly mean of a simulated AR(1) process with trend and seasonal component",
            missing_value_treatment="none — fixture has no missing values by construction",
        )
        return RawSeries(observations=observations, provenance=provenance)


def _winter_peaking_cycle(month: int) -> float:
    """+1 at December/January, -1 at July, smooth in between."""
    radians = math.pi * (month - 1) / 6
    return math.cos(radians)


def _now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
