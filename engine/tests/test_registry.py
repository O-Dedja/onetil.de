"""Regression checks on the actual public artifacts, not synthetic stand-ins."""
import json
from datetime import date
from pathlib import Path

from onetil_engine.contracts import ObservationPoint
from onetil_engine.history import load_history
from onetil_engine.pipeline import validate_observations
from onetil_engine.processing.dates import add_periods

ROOT = Path(__file__).resolve().parents[2]


def test_published_observations_are_source_history_not_model_fills():
    for path in (ROOT / "data/registry").glob("*.json"):
        artifact = json.loads(path.read_text())
        points = [ObservationPoint(**point) for point in artifact["observations"]]
        assert validate_observations(points) == points
        assert points == load_history(ROOT / "data/history" / f"{artifact['id']}.csv")


def test_forecast_dates_follow_published_frequency():
    for path in (ROOT / "data/registry").glob("*.json"):
        artifact = json.loads(path.read_text())
        last_date = date.fromisoformat(artifact["observations"][-1]["date"])
        for step, point in enumerate(artifact["forecast"], 1):
            assert point["date"] == add_periods(
                last_date, artifact["provenance"]["frequency"], step
            ).isoformat()
            assert point["lower"] <= point["median"] <= point["upper"]


def test_nile_is_documented_annual_archive_without_current_forecast():
    artifact = json.loads((ROOT / "data/registry/nile-water-level.json").read_text())
    assert artifact["provenance"]["frequency"] == "annual"
    assert artifact["observations"][0]["date"] == "0622-01-01"
    assert artifact["observations"][-1]["date"] == "1284-01-01"
    assert len(artifact["observations"]) == 663
    assert artifact["forecast"] == []
    assert artifact["forecastMeta"] is None


def test_registry_contains_only_the_five_selected_datasets():
    assert {path.stem for path in (ROOT / "data/registry").glob("*.json")} == {
        "sunspots", "co2-mauna-loa", "nile-water-level", "germany-electricity-demand", "rhine-kaub-water-level"
    }
    assert {path.stem for path in (ROOT / "data/history").glob("*.csv")} == {
        "sunspots", "co2-mauna-loa", "nile-water-level", "germany-electricity-demand", "rhine-kaub-water-level"
    }
