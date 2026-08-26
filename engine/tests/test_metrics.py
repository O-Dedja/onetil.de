import pytest

from onetil_engine.evaluation.metrics import (
    interval_coverage,
    mean_absolute_error,
    mean_absolute_scaled_error,
    pinball_loss,
    root_mean_squared_error,
)


def test_mae_basic():
    assert mean_absolute_error([1, 2, 3], [1, 2, 3]) == 0
    assert mean_absolute_error([0, 0], [1, 3]) == 2


def test_rmse_basic():
    assert root_mean_squared_error([0, 0], [3, 4]) == pytest.approx(3.5355339059)


def test_mase_matches_hand_computed_scale():
    training = [1.0, 2.0, 3.0, 4.0, 5.0]  # season_length=1 -> naive diffs all 1.0 -> scale=1.0
    mase = mean_absolute_scaled_error([10.0, 10.0], [10.0, 12.0], training, season_length=1)
    assert mase == pytest.approx(1.0)  # MAE=1.0, scale=1.0


def test_mase_zero_when_forecast_is_perfect():
    training = [1.0, 2.0, 3.0, 4.0, 5.0]
    mase = mean_absolute_scaled_error([10.0, 20.0], [10.0, 20.0], training, season_length=1)
    assert mase == 0.0


def test_mase_raises_on_constant_training_series():
    with pytest.raises(ValueError):
        mean_absolute_scaled_error([1.0], [1.0], [5.0] * 5, season_length=1)


def test_pinball_loss_zero_at_exact_quantile_hit():
    assert pinball_loss(actual=10.0, predicted_quantile=10.0, quantile_level=0.9) == 0.0


def test_pinball_loss_penalizes_underprediction_more_at_high_quantile():
    under = pinball_loss(actual=12.0, predicted_quantile=10.0, quantile_level=0.9)
    over = pinball_loss(actual=8.0, predicted_quantile=10.0, quantile_level=0.9)
    assert under == pytest.approx(0.9 * 2.0)
    assert over == pytest.approx(0.1 * 2.0)


def test_interval_coverage():
    actual = [1, 2, 3, 4, 5]
    lower = [0, 0, 0, 0, 0]
    upper = [10, 1.5, 10, 10, 4]
    assert interval_coverage(actual, lower, upper) == pytest.approx(3 / 5)


def test_length_mismatch_raises():
    with pytest.raises(ValueError):
        mean_absolute_error([1, 2], [1])
