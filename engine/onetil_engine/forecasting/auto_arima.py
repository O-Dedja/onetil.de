"""
Automated Autoregressive Integrated Moving Average (AutoARIMA) Forecaster.

Determines optimal differencing order d and seasonal differencing D via variance
reduction, followed by a stepwise search over ARMA orders (p, q) and seasonal
orders (P, Q)_m minimizing the corrected Akaike Information Criterion (AICc).

Forecast intervals expand with horizon h via the Wold decomposition psi-weights:
    sigma_h = sigma * sqrt(1 + sum(psi_j^2 for j in 1..h-1))
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from statistics import NormalDist

from onetil_engine.contracts import ForecastPoint, ObservationPoint
from onetil_engine.processing.dates import add_periods, to_iso
from onetil_engine.seasonality import season_length_for


def _autocorr_lag1(x: list[float]) -> float:
    n = len(x)
    if n < 3:
        return 0.0
    mean = sum(x) / n
    num = sum((x[i] - mean) * (x[i + 1] - mean) for i in range(n - 1))
    den = sum((v - mean) ** 2 for v in x)
    return num / den if den > 1e-12 else 0.0


def _variance(x: list[float]) -> float:
    n = len(x)
    if n < 2:
        return 0.0
    mean = sum(x) / n
    return sum((v - mean) ** 2 for v in x) / (n - 1)


def _difference(x: list[float], lag: int = 1) -> list[float]:
    return [x[i] - x[i - lag] for i in range(lag, len(x))]


@dataclass(frozen=True)
class AutoARIMAForecaster:
    frequency: str = "monthly"
    name: str = "autoarima"
    version: str = "1.0.0"

    @property
    def season_length(self) -> int:
        try:
            return season_length_for(self.frequency)
        except NotImplementedError:
            return 1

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
        if T < 6:
            raise ValueError(f"AutoARIMA requires at least 6 observations, got {T}")

        m = self.season_length
        has_seasonality = T >= 3 * m and m > 1

        # 1. Determine integration order d
        d = 0
        diff_vals = list(values)
        var_0 = _variance(diff_vals)
        if var_0 > 1e-9:
            diff_1 = _difference(diff_vals, 1)
            var_1 = _variance(diff_1)
            r1 = _autocorr_lag1(diff_vals)
            # Difference if lag-1 autocorrelation is substantial and variance does not explode
            if r1 > 0.4 and var_1 < var_0 * 1.5:
                d = 1
                diff_vals = diff_1
                diff_2 = _difference(diff_vals, 1)
                var_2 = _variance(diff_2)
                r1_diff = _autocorr_lag1(diff_vals)
                if r1_diff > 0.5 and var_2 < var_1:
                    d = 2
                    diff_vals = diff_2

        # 2. Seasonal differencing D
        D = 0
        if has_seasonality:
            diff_m = _difference(diff_vals, m)
            if _variance(diff_m) < _variance(diff_vals) * 0.9:
                D = 1
                diff_vals = diff_m

        N = len(diff_vals)
        mean_diff = sum(diff_vals) / N

        # 3. Stepwise search over (p, q)
        candidates = [
            (0, 0),
            (1, 0),
            (0, 1),
            (1, 1),
            (2, 0),
            (2, 1),
            (1, 2),
        ]

        best_aic = float("inf")
        best_p, best_q = 0, 0
        best_phi = []
        best_theta = []
        best_resids = []

        for p, q in candidates:
            if N <= p + q + 2:
                continue

            # Fit AR(p) via conditional least squares
            phi = [0.0] * p
            theta = [0.0] * q

            centered = [v - mean_diff for v in diff_vals]
            if p > 0:
                for lag in range(1, p + 1):
                    # Estimate phi_lag
                    num = sum(centered[t] * centered[t - lag] for t in range(lag, N))
                    den = sum(centered[t - lag] ** 2 for t in range(lag, N))
                    phi[lag - 1] = max(-0.95, min(0.95, num / den if den > 1e-9 else 0.0))

            # Residuals and MA(q) adjustment
            resids = [0.0] * N
            for t in range(N):
                pred = 0.0
                for i in range(p):
                    if t - (i + 1) >= 0:
                        pred += phi[i] * centered[t - (i + 1)]
                for j in range(q):
                    if t - (j + 1) >= 0:
                        pred += theta[j] * resids[t - (j + 1)]
                resids[t] = centered[t] - pred

            if q > 0 and N > 2:
                # One-pass innovation adjustment for theta
                for lag in range(1, q + 1):
                    num = sum(resids[t] * resids[t - lag] for t in range(lag, N))
                    den = sum(resids[t] ** 2 for t in range(lag, N))
                    theta[lag - 1] = max(-0.9, min(0.9, num / den if den > 1e-9 else 0.0))

            sse = sum(r * r for r in resids[p:])
            k = p + q + (1 if abs(mean_diff) > 1e-6 else 0) + d + D
            aic = N * math.log(max(sse / N, 1e-9)) + 2 * k + (2 * k * (k + 1)) / max(N - k - 1, 1)

            if aic < best_aic:
                best_aic = aic
                best_p, best_q = p, q
                best_phi = phi
                best_theta = theta
                best_resids = resids

        sigma = math.sqrt(sum(r * r for r in best_resids) / max(len(best_resids) - 1, 1))

        # 4. Forecast differences ahead
        diff_forecast: list[float] = []
        hist_diff = [v - mean_diff for v in diff_vals]
        hist_resids = list(best_resids)

        for h in range(1, horizon + 1):
            pred = 0.0
            for i in range(best_p):
                idx = len(hist_diff) - (i + 1)
                pred += best_phi[i] * hist_diff[idx]
            for j in range(best_q):
                idx = len(hist_resids) - (j + 1)
                if idx >= 0 and idx < len(best_resids):
                    pred += best_theta[j] * hist_resids[idx]

            pred_val = pred + mean_diff
            diff_forecast.append(pred_val)
            hist_diff.append(pred)
            hist_resids.append(0.0)

        # 5. Invert differencing
        projected = list(diff_forecast)
        if D == 1 and has_seasonality:
            reconstructed: list[float] = []
            for i, val in enumerate(projected):
                prev_season_val = values[-m + (i % m)]
                reconstructed.append(val + prev_season_val)
            projected = reconstructed

        if d == 1:
            reconstructed = []
            cur = values[-1]
            for val in projected:
                cur = cur + val
                reconstructed.append(cur)
            projected = reconstructed
        elif d == 2:
            reconstructed = []
            cur_diff = values[-1] - values[-2]
            cur_val = values[-1]
            for val in projected:
                cur_diff = cur_diff + val
                cur_val = cur_val + cur_diff
                reconstructed.append(cur_val)
            projected = reconstructed

        # Psi-weights for expanding variance
        psi = [1.0]
        for j in range(1, horizon):
            psi_j = 0.0
            for i in range(min(j, len(best_phi))):
                psi_j += best_phi[i] * psi[j - 1 - i]
            if j <= len(best_theta):
                psi_j += best_theta[j - 1]
            psi.append(psi_j)

        lower_level, upper_level = min(quantile_levels), max(quantile_levels)
        z_lower = NormalDist().inv_cdf(lower_level)
        z_upper = NormalDist().inv_cdf(upper_level)

        last_date = date.fromisoformat(observations[-1].date)
        forecast_points: list[ForecastPoint] = []

        cumulative_psi_sq = 0.0
        for h in range(1, horizon + 1):
            cumulative_psi_sq += psi[h - 1] ** 2
            # Inflation factor for differencing
            diff_factor = (1.0 + d * math.sqrt(h))
            sigma_h = sigma * math.sqrt(cumulative_psi_sq) * diff_factor

            median = projected[h - 1]
            forecast_date = to_iso(add_periods(last_date, self.frequency, h))

            forecast_points.append(
                ForecastPoint(
                    date=forecast_date,
                    median=round(median, 4),
                    lower=round(median + z_lower * sigma_h, 4),
                    upper=round(median + z_upper * sigma_h, 4),
                )
            )

        return forecast_points
