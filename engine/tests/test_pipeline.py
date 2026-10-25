import json
from pathlib import Path

import pytest

from onetil_engine.acquisition.synthetic_fixture import SyntheticElectricityPriceFixture
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.pipeline import run_pipeline, select_forecast


def test_pipeline_end_to_end_writes_valid_artifact(tmp_path: Path):
    source = SyntheticElectricityPriceFixture(months_of_history=48)
    artifact = run_pipeline(
        source,
        [SeasonalNaiveForecaster()],
        title="Illustrative day-ahead electricity price",
        summary="A synthetic fixture, not a live feed — see provenance.",
        registry_dir=tmp_path,
        mase_season_length=12,
        horizon=6,
        illustrative=True,
    )

    assert artifact.id == source.id
    assert len(artifact.observations) == 48
    assert len(artifact.forecast) == 6
    assert artifact.illustrative is True
    assert {m.metric for m in artifact.evaluation} == {"MAE", "RMSE", "MASE", "coverage"}

    on_disk = json.loads((tmp_path / f"{source.id}.json").read_text())
    assert on_disk["id"] == source.id
    assert on_disk["provenance"]["retrievedAt"]  # camelCase conversion worked
    assert "missingValueTreatment" in on_disk["provenance"]
    assert len(on_disk["forecast"]) == 6


def test_pipeline_reproducible_with_same_seed(tmp_path: Path):
    kwargs = {"title": "t", "summary": "s", "illustrative": True, "mase_season_length": 12}
    a = run_pipeline(
        SyntheticElectricityPriceFixture(months_of_history=48, seed=1),
        [SeasonalNaiveForecaster()],
        registry_dir=tmp_path / "a",
        **kwargs,
    )
    b = run_pipeline(
        SyntheticElectricityPriceFixture(months_of_history=48, seed=1),
        [SeasonalNaiveForecaster()],
        registry_dir=tmp_path / "b",
        **kwargs,
    )
    assert [o.value for o in a.observations] == [o.value for o in b.observations]


def test_pipeline_accumulates_history_across_runs(tmp_path: Path):
    """A rolling-window source
    should have its published series grow across repeated pipeline
    runs, not shrink back to whatever one fetch happens to return."""
    history_dir = tmp_path / "history"
    registry_dir = tmp_path / "registry"

    class RollingWindowSource:
        id = "rolling"

        def __init__(self, observations):
            self._observations = observations

        def fetch(self):
            from onetil_engine.acquisition.base import RawSeries
            from onetil_engine.contracts import ProvenanceMeta

            return RawSeries(
                observations=self._observations,
                provenance=ProvenanceMeta(
                    source="test",
                    dataset_name="test",
                    retrieved_at="2024-01-01T00:00:00Z",
                    frequency="daily",
                    units="unit",
                    geography="test",
                ),
            )

    from onetil_engine.contracts import ObservationPoint

    window_1 = [ObservationPoint(date=f"2024-01-{d:02d}", value=float(d)) for d in range(1, 11)]
    window_2 = [ObservationPoint(date=f"2024-01-{d:02d}", value=float(d)) for d in range(6, 16)]

    from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster

    run_pipeline(
        RollingWindowSource(window_1),
        [NaiveDriftForecaster(frequency="daily")],
        title="t",
        summary="s",
        registry_dir=registry_dir,
        history_dir=history_dir,
        horizon=1,
    )
    second = run_pipeline(
        RollingWindowSource(window_2),
        [NaiveDriftForecaster(frequency="daily")],
        title="t",
        summary="s",
        registry_dir=registry_dir,
        history_dir=history_dir,
        horizon=1,
    )

    # window_1 gave days 1-10, window_2 gave days 6-15 -> merged history is days 1-15
    assert [o.date for o in second.observations] == [f"2024-01-{d:02d}" for d in range(1, 16)]


def test_select_forecast_falls_back_when_a_candidate_is_unavailable():
    class BrokenForecaster:
        name = "broken"
        version = "0"

        def forecast(self, observations, horizon, quantile_levels):
            raise ImportError("pretend a heavy dependency is missing")

    from onetil_engine.contracts import ObservationPoint
    from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster

    obs = [ObservationPoint(date=f"2024-01-{d:02d}", value=float(d)) for d in range(1, 11)]
    _, used = select_forecast(
        [BrokenForecaster(), NaiveDriftForecaster(frequency="daily")], obs, 3, (0.1, 0.9)
    )
    assert used.name == "naive-drift"


def test_select_forecast_raises_when_every_candidate_fails():
    class BrokenForecaster:
        name = "broken"
        version = "0"

        def forecast(self, observations, horizon, quantile_levels):
            raise ImportError("nothing available")

    from onetil_engine.contracts import ObservationPoint

    obs = [ObservationPoint(date="2024-01-01", value=1.0)]
    with pytest.raises(RuntimeError):
        select_forecast([BrokenForecaster()], obs, 1, (0.1, 0.9))


def _source(points):
    from onetil_engine.acquisition.base import RawSeries
    from onetil_engine.contracts import ProvenanceMeta

    class Source:
        id = "test"

        def fetch(self):
            return RawSeries(
                observations=points,
                provenance=ProvenanceMeta(
                    source="test", dataset_name="test", retrieved_at="2024-01-20T00:00:00Z",
                    frequency="daily", units="units", geography="test",
                    missing_value_treatment="source gaps omitted",
                ),
            )
    return Source()


def test_model_fills_are_never_published_or_scored_as_observations(tmp_path):
    from onetil_engine.contracts import ObservationPoint
    from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster

    points = [ObservationPoint(f"2024-01-{day:02}", float(day)) for day in (1, 2, 3, 5, 6)]
    result = run_pipeline(
        _source(points), [NaiveDriftForecaster()], title="test", summary="test",
        registry_dir=tmp_path, backtest_holdout=2, horizon=2,
    )
    assert result.observations == points
    assert "model input only" in result.provenance.missing_value_treatment
    assert [point.date for point in result.forecast] == ["2024-01-07", "2024-01-08"]
    assert {metric.metric for metric in result.evaluation} == {"MAE", "RMSE", "MASE", "coverage"}


def test_backtest_excludes_filled_holdout_truth(tmp_path):
    from onetil_engine.contracts import ObservationPoint
    from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster

    points = [ObservationPoint(f"2024-01-{day:02}", float(day)) for day in (1, 2, 3, 6)]
    result = run_pipeline(
        _source(points), [NaiveDriftForecaster()], title="test", summary="test",
        registry_dir=tmp_path, backtest_holdout=3,
    )
    mae = next(metric for metric in result.evaluation if metric.metric == "MAE")
    assert mae.value == 0  # real Jan 6 follows the trend; Jan 4/5 are not ground truth
    assert "1 observed holdout" in mae.description


@pytest.mark.parametrize("points", [[], [("2024-01-01", float("nan"))], [("invalid", 1)]])
def test_bad_response_leaves_last_good_artifact_and_history_intact(tmp_path, points):
    from onetil_engine.contracts import ObservationPoint

    output = tmp_path / "registry" / "test.json"
    history = tmp_path / "history" / "test.csv"
    output.parent.mkdir()
    history.parent.mkdir()
    output.write_text("last good artifact")
    history.write_text("date,value\n2024-01-01,1\n")
    with pytest.raises(ValueError):
        run_pipeline(
            _source([ObservationPoint(*point) for point in points]), [],
            title="test", summary="test", registry_dir=output.parent, history_dir=history.parent,
        )
    assert output.read_text() == "last good artifact"
    assert history.read_text() == "date,value\n2024-01-01,1\n"


def test_constant_training_history_publishes_without_undefined_mase(tmp_path):
    from onetil_engine.contracts import ObservationPoint
    from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster

    result = run_pipeline(
        _source([ObservationPoint(f"2024-01-{day:02}", 1) for day in range(1, 21)]),
        [NaiveDriftForecaster()], title="test", summary="test", registry_dir=tmp_path,
    )
    assert {metric.metric for metric in result.evaluation} == {"MAE", "RMSE", "coverage"}
