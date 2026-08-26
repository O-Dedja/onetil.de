import json
from pathlib import Path

from onetil_engine.acquisition.synthetic_fixture import SyntheticElectricityPriceFixture
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.pipeline import run_pipeline


def test_pipeline_end_to_end_writes_valid_artifact(tmp_path: Path):
    source = SyntheticElectricityPriceFixture(months_of_history=48)
    artifact = run_pipeline(
        source,
        SeasonalNaiveForecaster(),
        title="Illustrative day-ahead electricity price",
        summary="A synthetic fixture, not a live feed — see provenance.",
        registry_dir=tmp_path,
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
    kwargs = {"title": "t", "summary": "s", "illustrative": True}
    a = run_pipeline(
        SyntheticElectricityPriceFixture(months_of_history=48, seed=1),
        SeasonalNaiveForecaster(),
        registry_dir=tmp_path / "a",
        **kwargs,
    )
    b = run_pipeline(
        SyntheticElectricityPriceFixture(months_of_history=48, seed=1),
        SeasonalNaiveForecaster(),
        registry_dir=tmp_path / "b",
        **kwargs,
    )
    assert [o.value for o in a.observations] == [o.value for o in b.observations]
