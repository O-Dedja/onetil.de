import json
from unittest.mock import MagicMock, patch

from onetil_engine.acquisition.kp_index import KpIndexSource

SAMPLE_ROWS = [
    ["time_tag", "Kp", "a_running", "station_count"],
    ["2024-01-01 00:00:00", "3.0", "15", "8"],
    ["2024-01-01 03:00:00", "5.0", "15", "8"],
    ["2024-01-02 00:00:00", "2.0", "10", "8"],
]

LIVE_SHAPED_ROWS = [
    {"time_tag": "2024-01-01T00:00:00", "Kp": 3.0},
    {"time_tag": "2024-01-01T03:00:00", "Kp": 5.0},
    {"time_tag": "2024-01-02T00:00:00", "Kp": 2.0},
]


def _mock_response(payload):
    response = MagicMock()
    response.read.return_value = json.dumps(payload).encode("utf-8")
    response.__enter__.return_value = response
    response.__exit__.return_value = False
    return response


@patch("onetil_engine.acquisition.kp_index.urllib.request.urlopen")
def test_averages_3_hourly_readings_to_daily_mean(mock_urlopen):
    mock_urlopen.return_value = _mock_response(SAMPLE_ROWS)

    raw = KpIndexSource().fetch()

    assert [o.date for o in raw.observations] == ["2024-01-01", "2024-01-02"]
    assert [o.value for o in raw.observations] == [4.0, 2.0]


@patch("onetil_engine.acquisition.kp_index.urllib.request.urlopen")
def test_accepts_live_dictionary_response(mock_urlopen):
    mock_urlopen.return_value = _mock_response(LIVE_SHAPED_ROWS)

    raw = KpIndexSource().fetch()

    assert [o.date for o in raw.observations] == ["2024-01-01", "2024-01-02"]
    assert [o.value for o in raw.observations] == [4.0, 2.0]
