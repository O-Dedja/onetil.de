from pathlib import Path

from onetil_engine.contracts import ObservationPoint
from onetil_engine.history import load_history, merge, save_history


def test_load_history_missing_file_returns_empty(tmp_path: Path):
    assert load_history(tmp_path / "nope.csv") == []


def test_save_and_load_round_trip(tmp_path: Path):
    path = tmp_path / "series.csv"
    obs = [ObservationPoint(date="2024-01-01", value=1.5), ObservationPoint(date="2024-01-02", value=2.5)]
    save_history(path, obs)
    assert load_history(path) == obs


def test_merge_unions_by_date_sorted():
    existing = [ObservationPoint(date="2024-01-01", value=1.0), ObservationPoint(date="2024-01-03", value=3.0)]
    new = [ObservationPoint(date="2024-01-02", value=2.0), ObservationPoint(date="2024-01-03", value=3.5)]
    merged = merge(existing, new)
    assert [(o.date, o.value) for o in merged] == [
        ("2024-01-01", 1.0),
        ("2024-01-02", 2.0),
        ("2024-01-03", 3.5),  # new value wins on overlap (revision/finalization)
    ]
