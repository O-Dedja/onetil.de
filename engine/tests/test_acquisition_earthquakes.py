import json
from datetime import UTC
from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.earthquakes import EarthquakeCountSource


def _feature(mag, iso_ts):
    from datetime import datetime
    ts_ms = int(datetime.fromisoformat(iso_ts).replace(tzinfo=UTC).timestamp() * 1000)
    return {"properties": {"mag": mag, "time": ts_ms}, "geometry": {"type": "Point", "coordinates": [0, 0, 0]}}

SAMPLE_GEOJSON = {
    "type": "FeatureCollection",
    "features": [
        _feature(3.1, "2024-01-01T01:00:00"),
        _feature(2.6, "2024-01-01T10:00:00"),
        _feature(1.9, "2024-01-01T12:00:00"),  # below threshold, excluded
        _feature(4.0, "2024-01-03T00:00:00"),
    ],
}


def _mock_response(payload: dict):
    response = MagicMock()
    response.read.return_value = json.dumps(payload).encode("utf-8")
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    return response


@patch("onetil_engine.acquisition.earthquakes.urllib.request.urlopen")
def test_aggregates_to_daily_counts_above_threshold(mock_urlopen):
    mock_urlopen.return_value = _mock_response(SAMPLE_GEOJSON)

    raw = EarthquakeCountSource(minimum_magnitude=2.5).fetch()

    assert [o.date for o in raw.observations] == ["2024-01-01", "2024-01-02", "2024-01-03"]
    assert [o.value for o in raw.observations] == [2.0, 0.0, 1.0]  # day 2 has zero, not a gap
