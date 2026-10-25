import json
from datetime import UTC, datetime
from unittest.mock import MagicMock, patch

import pytest

from onetil_engine.acquisition.geomagnetic import GeomagneticKpSource


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 10, 25, 12, tzinfo=UTC)


def fetch(rows):
    response = MagicMock()
    response.read.return_value = json.dumps(rows).encode()
    response.__enter__.return_value = response
    with (
        patch("onetil_engine.acquisition.geomagnetic.urllib.request.urlopen", return_value=response),
        patch("onetil_engine.acquisition.geomagnetic.datetime", Clock),
    ):
        return GeomagneticKpSource().fetch()


def test_only_complete_utc_days_are_averaged_and_duplicates_do_not_add_coverage():
    rows = [["time_tag", "Kp", "a_running", "station_count"]]
    rows += [[f"2026-10-23 {hour:02d}:00:00.000", str(hour / 3), "0", "8"] for hour in range(0, 24, 3)]
    rows += [["2026-10-23 00:00:00.000", "0", "0", "8"]]  # duplicate
    rows += [[f"2026-10-24 {hour:02d}:00:00.000", "2", "0", "8"] for hour in range(0, 21, 3)]
    rows += [[f"2026-10-25 {hour:02d}:00:00.000", "2", "0", "8"] for hour in range(0, 24, 3)]
    rows += [["2026-10-24 21:00:00.000", "NaN", "0", "8"]]
    raw = fetch(rows)
    assert [(point.date, point.value) for point in raw.observations] == [("2026-10-23", 3.5)]
    assert "quasi-logarithmic" in raw.provenance.units
    assert "no interpolation" in raw.provenance.missing_value_treatment


def test_rejects_no_complete_days_instead_of_replacing_history_with_empty_data():
    with pytest.raises(ValueError, match="no complete UTC days"):
        fetch([["time_tag", "Kp"], ["2026-10-24 00:00:00", "2"]])


def test_rejects_changed_schema():
    with pytest.raises(ValueError, match="lacks"):
        fetch([["date", "activity"]])
