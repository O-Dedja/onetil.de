import json
from datetime import UTC, datetime
from unittest.mock import MagicMock, patch

import pytest

from onetil_engine.acquisition.earthquakes import EarthquakeSource


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 10, 25, 12, tzinfo=UTC)


def millis(iso):
    return int(datetime.fromisoformat(iso).replace(tzinfo=UTC).timestamp() * 1000)


def event(identifier, iso, magnitude=3):
    return {"id": identifier, "properties": {"time": millis(iso), "mag": magnitude}}


def fetch(features, generated="2026-10-25T12:00:00", status=200):
    response = MagicMock()
    response.read.return_value = json.dumps({
        "metadata": {"generated": millis(generated), "status": status, "count": len(features)},
        "features": features,
    }).encode()
    response.__enter__.return_value = response
    with (
        patch("onetil_engine.acquisition.earthquakes.urllib.request.urlopen", return_value=response),
        patch("onetil_engine.acquisition.earthquakes.datetime", Clock),
    ):
        return EarthquakeSource().fetch()


def test_counts_only_complete_days_preserves_zero_days_and_filters_magnitude():
    features = [
        event("boundary", "2026-09-25T20:00:00"),
        event("yesterday", "2026-10-24T23:59:59", 2.5),
        event("today", "2026-10-25T01:00:00"),
        event("small", "2026-10-23T12:00:00", 2.4),
        event("other", "2026-10-22T01:00:00"),
        event("other", "2026-10-22T01:00:00"),  # duplicate ID
    ]
    raw = fetch(features)
    counts = {point.date: point.value for point in raw.observations}
    assert len(counts) == 29
    assert min(counts) == "2026-09-26"
    assert max(counts) == "2026-10-24"
    assert counts["2026-10-24"] == 1
    assert counts["2026-10-23"] == 0
    assert counts["2026-10-22"] == 1
    assert "completeness varies" in raw.provenance.geography
    assert "not a complete census" in raw.provenance.transformation


@pytest.mark.parametrize("generated", ["2026-10-23T12:00:00", "2026-10-26T12:00:00"])
def test_rejects_stale_or_future_coverage(generated):
    with pytest.raises(ValueError, match="timestamp"):
        fetch([], generated=generated)


def test_malformed_event_is_not_silently_reported_as_zero():
    with pytest.raises(ValueError, match="invalid event"):
        fetch([{"id": "broken", "properties": {"time": millis("2026-10-24T12:00:00"), "mag": None}}])


def test_nonfinite_magnitude_is_rejected():
    with pytest.raises(ValueError, match="non-finite"):
        fetch([event("bad", "2026-10-24T12:00:00", float("nan"))])
