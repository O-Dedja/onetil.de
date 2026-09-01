"""
Naive-with-drift forecasting: a straight line through the first and
last observation, extended forward, with a closed-form interval.

    Drift estimate:  ĉ = (y_T − y_1) / (T − 1)
    Point forecast:  ŷ_{T+h|T} = y_T + h·ĉ
    Interval width:  σ̂_h = σ̂ · √( h·(1 + h/(T−1)) )

σ̂ is the residual standard deviation of the drift model itself — the
first differences *after* removing the drift, e_t = (y_t − y_{t−1}) − ĉ
for t = 2..T, with T−2 degrees of freedom (one parameter, ĉ,
estimated; one observation lost to differencing). Getting the
"minus ĉ" right matters: skip it and a strongly trending, noise-free
series reports a wide interval purely because it has a slope, which
is trend mistaken for uncertainty. A hand-verified check of exactly
that failure mode is in `tests/test_naive_drift.py`.

Source: Rob J Hyndman, "Derivations of forecast variance for
benchmark methods" (robjhyndman.com/hyndsight/forecasting_variances.html),
which derives σ̂²_h = h²σ²/(T−1) + hσ² from V(ĉ) = σ²/(T−1) directly —
used here in preference to the slightly looser √(h(1+h/T)) given in
some secondary summaries of the same method.

This is `seasonal_naive.py`'s counterpart for series with no fixed
season length — sunspots (an ~11-year cycle, not a fixed period),
earthquake counts, and the Kp index all use this by default. See
`pipeline.select_forecaster` for how a dataset picks one over the
other.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from statistics import NormalDist

from onetil_engine.contracts import ForecastPoint, ObservationPoint
from onetil_engine.processing.dates import add_periods, to_iso


@dataclass(frozen=True)
class NaiveDriftForecaster:
    frequency: str = "daily"
    name: str = "naive-drift"
    version: str = "1.0.0"

    def forecast(
        self,
        observations: Sequence[ObservationPoint],
        horizon: int,
        quantile_levels: Sequence[float],
    ) -> list[ForecastPoint]:
        if len(quantile_levels) < 2:
            raise ValueError("quantile_levels needs at least a lower and an upper level")

        values = [o.value for o in observations]
        T = len(values)
        if T < 3:
            raise ValueError(f"naive-drift needs at least 3 points of history; got {T}")

        drift = (values[-1] - values[0]) / (T - 1)
        residuals = [(values[t] - values[t - 1]) - drift for t in range(1, T)]
        sigma = (sum(e * e for e in residuals) / (T - 2)) ** 0.5

        lower_level, upper_level = min(quantile_levels), max(quantile_levels)
        z_lower = NormalDist().inv_cdf(lower_level)
        z_upper = NormalDist().inv_cdf(upper_level)

        last_value = values[-1]
        last_date = date.fromisoformat(observations[-1].date)

        points: list[ForecastPoint] = []
        for h in range(1, horizon + 1):
            median = last_value + h * drift
            sigma_h = sigma * (h * (1 + h / (T - 1))) ** 0.5
            points.append(
                ForecastPoint(
                    date=to_iso(add_periods(last_date, self.frequency, h)),
                    median=round(median, 4),
                    lower=round(median + z_lower * sigma_h, 4),
                    upper=round(median + z_upper * sigma_h, 4),
                )
            )
        return points
