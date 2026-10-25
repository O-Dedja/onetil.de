"""
Standard forecast-accuracy and calibration metrics. Each is a
five-to-ten-line reduction over plain floats — no numpy required.

Point-accuracy metrics (MAE, RMSE, MASE) answer "how far off was the
median forecast." `interval_coverage` answers a different, arguably
more important question for this project: was the uncertainty
honest? An interval that contains the truth 50% of the time while
claiming 80% is not a conservative estimate — it is a wrong one, and
this project is built around treating that as a defect, not a
detail.
"""

from __future__ import annotations

from collections.abc import Sequence


def mean_absolute_error(actual: Sequence[float], predicted: Sequence[float]) -> float:
    _check_same_length(actual, predicted)
    return sum(abs(a - p) for a, p in zip(actual, predicted)) / len(actual)


def root_mean_squared_error(actual: Sequence[float], predicted: Sequence[float]) -> float:
    _check_same_length(actual, predicted)
    return (sum((a - p) ** 2 for a, p in zip(actual, predicted)) / len(actual)) ** 0.5


def mean_absolute_scaled_error(
    actual: Sequence[float],
    predicted: Sequence[float],
    training_series: Sequence[float],
    season_length: int = 1,
) -> float:
    """MASE (Hyndman & Koehler, 2006): the forecast's MAE divided by
    the in-sample MAE of the seasonal-naive method on the training
    data. Below 1.0 means smaller error than the in-sample seasonal-naive
    scale; this is not a direct comparison with its held-out forecast. `season_length=1` reduces this to the
    original non-seasonal naive scale.
    """
    _check_same_length(actual, predicted)
    m = season_length
    if m < 1:
        raise ValueError("season_length must be positive")
    if len(training_series) <= m:
        raise ValueError("training_series must have more than season_length points")
    scale = sum(
        abs(training_series[t] - training_series[t - m]) for t in range(m, len(training_series))
    ) / (len(training_series) - m)
    if scale == 0:
        raise ValueError(
            "in-sample seasonal-naive scale is zero; MASE is undefined for a constant series"
        )
    return mean_absolute_error(actual, predicted) / scale


def pinball_loss(actual: float, predicted_quantile: float, quantile_level: float) -> float:
    """Quantile ("pinball") loss for one point at one quantile level —
    minimized in expectation exactly at the true quantile, which
    makes it the right way to score a quantile forecast rather than
    just its interval width.
    """
    diff = actual - predicted_quantile
    return max(quantile_level * diff, (quantile_level - 1) * diff)


def interval_coverage(
    actual: Sequence[float], lower: Sequence[float], upper: Sequence[float]
) -> float:
    """Fraction of actuals falling within [lower, upper]. Compare
    against the interval's nominal level — see the module docstring.
    """
    _check_same_length(actual, lower)
    _check_same_length(actual, upper)
    covered = sum(1 for a, lo, hi in zip(actual, lower, upper) if lo <= a <= hi)
    return covered / len(actual)


def _check_same_length(a: Sequence[float], b: Sequence[float]) -> None:
    if not a:
        raise ValueError("metrics require at least one observation")
    if len(a) != len(b):
        raise ValueError(f"length mismatch: {len(a)} vs {len(b)}")
