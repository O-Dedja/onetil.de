from datetime import date
from statistics import NormalDist

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster
from onetil_engine.processing.dates import add_periods, to_iso


def _obs(values: list[float], frequency="daily", start=(2024, 1, 1)) -> list[ObservationPoint]:
    d0 = date(*start)
    return [
        ObservationPoint(date=to_iso(add_periods(d0, frequency, i)), value=v)
        for i, v in enumerate(values)
    ]


def test_perfect_line_has_zero_width_interval():
    """A noise-free trend must not be reported as uncertain merely for
    having a slope — this is the exact bug a naive (un-de-drifted)
    residual formula would produce."""
    obs = _obs([float(i) for i in range(10)])  # y_t = t, slope 1, zero noise
    result = NaiveDriftForecaster().forecast(obs, horizon=3, quantile_levels=(0.1, 0.5, 0.9))

    assert [p.median for p in result] == [10.0, 11.0, 12.0]
    for p in result:
        assert p.lower == pytest.approx(p.median)
        assert p.upper == pytest.approx(p.median)


def test_interval_width_matches_hand_computed_case():
    """T=3, values [0, 10, 14] -> diffs [10, 4] -> drift=7,
    residuals [3, -3] -> sigma = sqrt((9+9)/1) = sqrt(18)."""
    obs = _obs([0.0, 10.0, 14.0])
    quantile_levels = (0.1, 0.5, 0.9)
    result = NaiveDriftForecaster().forecast(obs, horizon=2, quantile_levels=quantile_levels)

    drift = 7.0
    sigma = 18.0**0.5
    z_lo, z_hi = NormalDist().inv_cdf(0.1), NormalDist().inv_cdf(0.9)

    h1 = result[0]
    median1 = 14.0 + 1 * drift
    sigma1 = sigma * (1 * (1 + 1 / 2)) ** 0.5
    assert h1.median == pytest.approx(median1)
    assert h1.lower == pytest.approx(median1 + z_lo * sigma1, abs=1e-3)
    assert h1.upper == pytest.approx(median1 + z_hi * sigma1, abs=1e-3)

    h2 = result[1]
    median2 = 14.0 + 2 * drift
    sigma2 = sigma * (2 * (1 + 2 / 2)) ** 0.5
    assert h2.median == pytest.approx(median2)
    assert h2.lower == pytest.approx(median2 + z_lo * sigma2, abs=1e-3)
    assert h2.upper == pytest.approx(median2 + z_hi * sigma2, abs=1e-3)


def test_interval_widens_with_horizon():
    obs = _obs([0.0, 5.0, 3.0, 9.0, 4.0, 12.0])
    result = NaiveDriftForecaster().forecast(obs, horizon=5, quantile_levels=(0.1, 0.9))
    widths = [p.upper - p.lower for p in result]
    assert widths == sorted(widths)
    assert widths[0] < widths[-1]


def test_requires_at_least_three_points():
    obs = _obs([1.0, 2.0])
    with pytest.raises(ValueError):
        NaiveDriftForecaster().forecast(obs, horizon=1, quantile_levels=(0.1, 0.9))


def test_requires_at_least_two_quantile_levels():
    obs = _obs([1.0, 2.0, 3.0])
    with pytest.raises(ValueError):
        NaiveDriftForecaster().forecast(obs, horizon=1, quantile_levels=(0.5,))


def test_dates_step_by_configured_frequency():
    obs = _obs([1.0, 2.0, 3.0], frequency="weekly", start=(2024, 1, 1))
    result = NaiveDriftForecaster(frequency="weekly").forecast(obs, horizon=2, quantile_levels=(0.1, 0.9))
    assert [p.date for p in result] == ["2024-01-22", "2024-01-29"]
