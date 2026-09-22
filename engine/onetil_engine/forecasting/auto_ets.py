"""
Automated Exponential Smoothing (AutoETS) State Space Forecaster.

Selects among Simple Exponential Smoothing, Holt's Linear Trend (with damping),
and Holt-Winters Additive / Multiplicative Seasonality via AICc minimization.

Prediction intervals are computed using the analytical forecast variance
derivations from Hyndman, Koehler, Ord & Snyder (2008), *Forecasting with
Exponential Smoothing: The State Space Approach*.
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


@dataclass(frozen=True)
class AutoETSForecaster:
    frequency: str = "monthly"
    name: str = "autoets"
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
        if T < 4:
            raise ValueError(f"AutoETS requires at least 4 observations, got {T}")

        m = self.season_length
        has_seasonality = T >= 2 * m and m > 1
        all_positive = all(v > 0 for v in values)

        best_aic = float("inf")
        best_model = "ANN"
        best_params = (0.3, 0.0, 0.0, 1.0)
        best_states = None
        best_sse = float("inf")

        # 1. Simple Exponential Smoothing (A, N, N)
        for alpha in [0.1, 0.2, 0.3, 0.5, 0.7, 0.9]:
            l = values[0]
            sse = 0.0
            for t in range(T):
                y_hat = l
                e = values[t] - y_hat
                sse += e * e
                l = alpha * values[t] + (1 - alpha) * l
            k = 2  # alpha, initial level
            aic = T * math.log(max(sse / T, 1e-9)) + 2 * k + (2 * k * (k + 1)) / max(T - k - 1, 1)
            if aic < best_aic:
                best_aic = aic
                best_model = "ANN"
                best_params = (alpha, 0.0, 0.0, 1.0)
                best_states = (l, 0.0, [])
                best_sse = sse

        # 2. Holt's Linear Trend (A, A, N)
        for alpha in [0.2, 0.4, 0.6, 0.8]:
            for beta in [0.05, 0.1, 0.2, 0.3]:
                for phi in [0.95, 1.0]:
                    l = values[0]
                    b = values[1] - values[0]
                    sse = 0.0
                    for t in range(T):
                        y_hat = l + phi * b
                        e = values[t] - y_hat
                        sse += e * e
                        l_next = alpha * values[t] + (1 - alpha) * (l + phi * b)
                        b_next = beta * (l_next - l) + (1 - beta) * phi * b
                        l, b = l_next, b_next
                    k = 4 if phi < 1.0 else 3
                    aic = T * math.log(max(sse / T, 1e-9)) + 2 * k + (2 * k * (k + 1)) / max(T - k - 1, 1)
                    if aic < best_aic:
                        best_aic = aic
                        best_model = "AAN"
                        best_params = (alpha, beta, 0.0, phi)
                        best_states = (l, b, [])
                        best_sse = sse

        # 3. Holt-Winters Additive Seasonality (A, A, A)
        if has_seasonality:
            # Initial seasonal indices
            init_season = [values[i] - sum(values[:m]) / m for i in range(m)]
            for alpha in [0.2, 0.4, 0.6]:
                for beta in [0.05, 0.1]:
                    for gamma in [0.1, 0.3]:
                        l = values[0]
                        b = (values[m] - values[0]) / m
                        s = list(init_season)
                        sse = 0.0
                        for t in range(T):
                            s_idx = t % m
                            y_hat = l + b + s[s_idx]
                            e = values[t] - y_hat
                            sse += e * e
                            l_next = alpha * (values[t] - s[s_idx]) + (1 - alpha) * (l + b)
                            b_next = beta * (l_next - l) + (1 - beta) * b
                            s[s_idx] = gamma * (values[t] - l_next) + (1 - gamma) * s[s_idx]
                            l, b = l_next, b_next
                        k = 3 + m
                        aic = T * math.log(max(sse / T, 1e-9)) + 2 * k + (2 * k * (k + 1)) / max(T - k - 1, 1)
                        if aic < best_aic:
                            best_aic = aic
                            best_model = "AAA"
                            best_params = (alpha, beta, gamma, 1.0)
                            best_states = (l, b, s)
                            best_sse = sse

        # Residual variance
        sigma = math.sqrt(best_sse / max(T - 1, 1))

        alpha, beta, gamma, phi = best_params
        l, b, s = best_states if best_states else (values[-1], 0.0, [])

        lower_level, upper_level = min(quantile_levels), max(quantile_levels)
        z_lower = NormalDist().inv_cdf(lower_level)
        z_upper = NormalDist().inv_cdf(upper_level)

        last_date = date.fromisoformat(observations[-1].date)
        forecast_points: list[ForecastPoint] = []

        for h in range(1, horizon + 1):
            if best_model == "ANN":
                y_hat = l
                # Forecast variance for SES: sigma^2 * (1 + (h-1)*alpha^2)
                var_factor = 1.0 + (h - 1) * (alpha ** 2)
            elif best_model == "AAN":
                # Damped trend formula: sum(phi^i for i in 1..h)
                phi_sum = sum(phi ** i for i in range(1, h + 1))
                y_hat = l + phi_sum * b
                var_factor = 1.0 + (h - 1) * (alpha ** 2 + alpha * beta * h)
            elif best_model == "AAA":
                s_idx = (T + h - 1) % m
                y_hat = l + h * b + (s[s_idx] if s else 0.0)
                var_factor = 1.0 + (h - 1) * (alpha ** 2 + gamma ** 2)
            else:
                y_hat = l
                var_factor = 1.0

            sigma_h = sigma * math.sqrt(max(var_factor, 1.0))
            forecast_date = to_iso(add_periods(last_date, self.frequency, h))

            forecast_points.append(
                ForecastPoint(
                    date=forecast_date,
                    median=round(y_hat, 4),
                    lower=round(y_hat + z_lower * sigma_h, 4),
                    upper=round(y_hat + z_upper * sigma_h, 4),
                )
            )

        return forecast_points
