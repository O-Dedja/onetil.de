from datetime import date
from statistics import NormalDist

import pytest

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.processing.dates import add_months, to_iso


def _dates(n: int, start=(2022, 1, 1)) -> list[str]:
    d0 = date(*start)
    return [to_iso(add_months(d0, i)) for i in range(n)]


def test_point_forecast_repeats_seasonal_pattern_with_zero_noise():
    values = [100 + (i % 12) for i in range(24)]
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(24), values)]

    result = SeasonalNaiveForecaster().forecast(obs, horizon=12, quantile_levels=(0.1, 0.5, 0.9))

    assert [round(p.median) for p in result] == [100 + (i % 12) for i in range(12)]
    for p in result:  # zero in-sample residuals -> degenerate, zero-width interval
        assert p.lower == pytest.approx(p.median)
        assert p.upper == pytest.approx(p.median)


def test_interval_width_matches_hyndman_scaling():
    """sigma_h = sigma * sqrt(k+1), k = floor((h-1)/m) + 1 (FPP3 sec. 5.5)."""
    residual = 3.0
    values = [100.0] * 12 + [100.0 + residual] * 12
    obs = [ObservationPoint(date=d, value=v) for d, v in zip(_dates(24), values)]

    result = SeasonalNaiveForecaster().forecast(obs, horizon=13, quantile_levels=(0.1, 0.5, 0.9))
    sigma = residual  # 12 identical in-sample residuals -> RMS == |residual|
    z_lo, z_hi = NormalDist().inv_cdf(0.1), NormalDist().inv_cdf(0.9)

    h1 = result[0]  # k=1
    sigma_h1 = sigma * (2**0.5)
    assert h1.median == pytest.approx(103.0)
    assert h1.lower == pytest.approx(103.0 + z_lo * sigma_h1)
    assert h1.upper == pytest.approx(103.0 + z_hi * sigma_h1)

    h13 = result[12]  # k=2, same median as h1 (cyclical), wider interval
    sigma_h13 = sigma * (3**0.5)
    assert h13.median == pytest.approx(103.0)
    assert h13.lower == pytest.approx(103.0 + z_lo * sigma_h13)
    assert h13.upper == pytest.approx(103.0 + z_hi * sigma_h13)


def test_forecast_dates_continue_monthly_cadence():
    obs = [ObservationPoint(date=d, value=float(i)) for i, d in enumerate(_dates(24))]
    result = SeasonalNaiveForecaster().forecast(obs, horizon=3, quantile_levels=(0.1, 0.9))
    assert [p.date for p in result] == _dates(3, start=(2024, 1, 1))


def test_requires_more_than_one_season():
    obs = [ObservationPoint(date=d, value=float(i)) for i, d in enumerate(_dates(6))]
    with pytest.raises(ValueError):
        SeasonalNaiveForecaster().forecast(obs, horizon=1, quantile_levels=(0.1, 0.9))


def test_requires_at_least_two_quantile_levels():
    obs = [ObservationPoint(date=d, value=float(i)) for i, d in enumerate(_dates(24))]
    with pytest.raises(ValueError):
        SeasonalNaiveForecaster().forecast(obs, horizon=1, quantile_levels=(0.5,))
