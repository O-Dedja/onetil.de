from datetime import date

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.auto_ets import AutoETSForecaster
from onetil_engine.processing.dates import add_months, to_iso


def _dates(n: int, start=(2022, 1, 1)) -> list[str]:
    d0 = date(*start)
    return [to_iso(add_months(d0, i)) for i in range(n)]


def test_auto_ets_retains_level_for_constant_series():
    values = [42.0] * 20
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(20), values)]
    result = AutoETSForecaster().forecast(obs, horizon=6, quantile_levels=(0.1, 0.9))

    assert len(result) == 6
    for p in result:
        assert p.median == pytest.approx(42.0, abs=0.1)
        assert p.lower <= p.median
        assert p.upper >= p.median


def test_auto_ets_captures_linear_trend():
    values = [10.0 + 2.0 * i for i in range(24)]
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(24), values)]
    result = AutoETSForecaster().forecast(obs, horizon=3, quantile_levels=(0.1, 0.9))

    assert len(result) == 3
    # Step 1 should continue upward slope
    assert result[0].median > values[-1]
    assert result[1].median > result[0].median
    assert result[2].median > result[1].median


def test_auto_ets_cadence_and_dates():
    obs = [ObservationPoint(date=d, value=100.0 + i) for i, d in enumerate(_dates(24))]
    result = AutoETSForecaster(frequency="monthly").forecast(obs, horizon=3, quantile_levels=(0.1, 0.9))
    assert [p.date for p in result] == _dates(3, start=(2024, 1, 1))
