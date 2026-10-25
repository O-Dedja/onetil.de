from datetime import date

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.auto_arima import AutoARIMAForecaster
from onetil_engine.processing.dates import add_months, to_iso


def _dates(n: int, start=(2022, 1, 1)) -> list[str]:
    d0 = date(*start)
    return [to_iso(add_months(d0, i)) for i in range(n)]


def test_auto_arima_constant_series():
    values = [50.0] * 20
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(20), values)]
    result = AutoARIMAForecaster().forecast(obs, horizon=4, quantile_levels=(0.1, 0.9))

    assert len(result) == 4
    for p in result:
        assert p.median == pytest.approx(50.0, abs=0.5)
        assert p.lower <= p.median
        assert p.upper >= p.median


def test_auto_arima_trending_series_differences():
    # Linear series y = 5 + 3t
    values = [5.0 + 3.0 * i for i in range(30)]
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(30), values)]
    result = AutoARIMAForecaster().forecast(obs, horizon=3, quantile_levels=(0.1, 0.9))

    assert len(result) == 3
    # Expect upward progression
    assert result[0].median > values[-1]
    assert result[1].median > result[0].median
    assert result[2].median > result[1].median


def test_auto_arima_dates_and_expanding_intervals():
    # Random walk with drift
    values = [10.0 + i + (0.5 if i % 2 == 0 else -0.5) for i in range(25)]
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(25), values)]
    result = AutoARIMAForecaster(frequency="monthly").forecast(obs, horizon=5, quantile_levels=(0.1, 0.9))

    assert len(result) == 5
    # Check that prediction intervals widen with horizon
    width_1 = result[0].upper - result[0].lower
    width_5 = result[4].upper - result[4].lower
    assert width_5 >= width_1


def test_seasonal_trend_reconstruction_keeps_original_scale_beyond_one_season():
    # A deterministic trend with a repeating annual component: integration
    # must undo seasonal differencing on the differenced scale, not raw levels.
    pattern = [20, -10, 0, 15, -5, 10, -20, 5, 0, 10, -5, -20]
    values = [1000 + 5 * i + pattern[i % 12] for i in range(72)]
    observations = [ObservationPoint(d, v) for d, v in zip(_dates(72), values)]
    result = AutoARIMAForecaster().forecast(observations, 25, (0.1, 0.9))
    expected = [1000 + 5 * i + pattern[i % 12] for i in range(72, 97)]
    assert [point.median for point in result] == pytest.approx(expected, abs=1)
