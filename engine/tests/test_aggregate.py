from datetime import UTC, datetime

from onetil_engine.processing.aggregate import daily_event_counts


def _ts(iso: str) -> datetime:
    return datetime.fromisoformat(iso).replace(tzinfo=UTC)


def test_counts_events_per_day():
    events = [_ts("2024-01-01T01:00:00"), _ts("2024-01-01T20:00:00"), _ts("2024-01-03T00:00:00")]
    result = daily_event_counts(events)
    assert [(o.date, o.value) for o in result] == [
        ("2024-01-01", 2.0),
        ("2024-01-02", 0.0),  # a day with no events is an explicit zero, not a gap
        ("2024-01-03", 1.0),
    ]


def test_empty_input_returns_empty():
    assert daily_event_counts([]) == []


def test_single_day_returns_one_point():
    result = daily_event_counts([_ts("2024-01-01T00:00:00")])
    assert [(o.date, o.value) for o in result] == [("2024-01-01", 1.0)]
