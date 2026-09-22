from onetil_engine.contracts import ObservationPoint
from onetil_engine.processing.transform import fill_calendar_gaps


def test_no_gaps_reports_clean():
    obs = [
        ObservationPoint(date="2024-01-01", value=1.0),
        ObservationPoint(date="2024-02-01", value=2.0),
        ObservationPoint(date="2024-03-01", value=3.0),
    ]
    filled, note = fill_calendar_gaps(obs)
    assert filled == obs
    assert "no gaps" in note


def test_fills_single_month_gap():
    obs = [
        ObservationPoint(date="2024-01-01", value=1.0),
        ObservationPoint(date="2024-03-01", value=3.0),
    ]
    filled, note = fill_calendar_gaps(obs)
    dates = [o.date for o in filled]
    assert dates == ["2024-01-01", "2024-02-01", "2024-03-01"]
    assert filled[1].value == 1.0  # forward-filled from January
    assert "1 missing month" in note


def test_fills_multi_month_gap():
    obs = [
        ObservationPoint(date="2024-01-01", value=10.0),
        ObservationPoint(date="2024-05-01", value=50.0),
    ]
    filled, note = fill_calendar_gaps(obs)
    assert [o.date for o in filled] == [
        "2024-01-01",
        "2024-02-01",
        "2024-03-01",
        "2024-04-01",
        "2024-05-01",
    ]
    assert [o.value for o in filled] == [10.0, 10.0, 10.0, 10.0, 50.0]
    assert "3 missing month" in note


def test_empty_input():
    filled, note = fill_calendar_gaps([])
    assert filled == []
    assert "no observations" in note


def test_fills_annual_gap():
    obs = [
        ObservationPoint(date="2020-01-01", value=1.0),
        ObservationPoint(date="2022-01-01", value=3.0),
    ]
    filled, note = fill_calendar_gaps(obs, "annual")
    assert [o.date for o in filled] == ["2020-01-01", "2021-01-01", "2022-01-01"]
    assert filled[1].value == 1.0
    assert "1 missing annual" in note
