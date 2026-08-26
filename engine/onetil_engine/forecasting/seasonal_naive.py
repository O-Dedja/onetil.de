"""
Seasonal-naive forecasting with a closed-form prediction interval.

    Point forecast:  ŷ_{T+h|T} = y_{T+h-km},  k = ⌊(h-1)/m⌋ + 1
    Interval width:  σ̂_h = σ̂ · √(k+1)

where σ̂ is the RMS of the in-sample one-step seasonal residuals
e_t = y_t − y_{t−m}. Source: Hyndman & Athanasopoulos, *Forecasting:
Principles and Practice* (3rd ed.), §5.5, table 5.2.

This is the pipeline's default forecaster, not a placeholder for one:
it needs no fitting, its interval has a derivation instead of a knob,
and it is the baseline every fancier model this project adds later —
Chronos-2 included — should beat before its extra complexity is
justified (see evaluation/metrics.py, `mean_absolute_scaled_error`).
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from statistics import NormalDist

from onetil_engine.contracts import ForecastPoint, ObservationPoint
from onetil_engine.processing.dates import add_months, to_iso
from onetil_engine.seasonality import season_length_for

_STEP_MONTHS = {"monthly": 1, "quarterly": 3}


@dataclass(frozen=True)
class SeasonalNaiveForecaster:
    frequency: str = "monthly"
    name: str = "seasonal-naive"
    version: str = "1.0.0"

    @property
    def season_length(self) -> int:
        return season_length_for(self.frequency)

    def forecast(
        self,
        observations: Sequence[ObservationPoint],
        horizon: int,
        quantile_levels: Sequence[float],
    ) -> list[ForecastPoint]:
        if len(quantile_levels) < 2:
            raise ValueError("quantile_levels needs at least a lower and an upper level")

        m = self.season_length
        values = [o.value for o in observations]
        T = len(values)
        if T <= m:
            raise ValueError(
                f"seasonal-naive needs more than one season ({m} points) of history; got {T}"
            )

        residuals = [values[t] - values[t - m] for t in range(m, T)]
        sigma = (sum(e * e for e in residuals) / len(residuals)) ** 0.5

        lower_level, upper_level = min(quantile_levels), max(quantile_levels)
        z_lower = NormalDist().inv_cdf(lower_level)
        z_upper = NormalDist().inv_cdf(upper_level)

        last_date = date.fromisoformat(observations[-1].date)
        try:
            step = _STEP_MONTHS[self.frequency]
        except KeyError as exc:
            raise NotImplementedError(
                f"seasonal-naive can compute a season length for frequency={self.frequency!r} "
                "but does not yet know how to step its calendar — add it to _STEP_MONTHS"
            ) from exc

        points: list[ForecastPoint] = []
        for h in range(1, horizon + 1):
            k = (h - 1) // m + 1
            median = values[T + h - k * m - 1]
            sigma_h = sigma * (k + 1) ** 0.5
            points.append(
                ForecastPoint(
                    date=to_iso(add_months(last_date, step * h)),
                    median=round(median, 4),
                    lower=round(median + z_lower * sigma_h, 4),
                    upper=round(median + z_upper * sigma_h, 4),
                )
            )
        return points
