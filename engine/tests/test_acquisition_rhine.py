from datetime import UTC, date, datetime, time, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest

from onetil_engine.acquisition.rhine import RhineKaubSource

ZONE = ZoneInfo("Europe/Berlin")
META = {"shortname": "KAUB", "timeseries": [{"shortname": "W", "unit": "cm", "equidistance": 15}]}


class Clock(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 10, 27, 12, tzinfo=UTC).astimezone(tz)


def readings():
    rows = []
    for index in range(31):
        day = date(2026, 9, 26) + timedelta(days=index)
        cursor = datetime.combine(day, time(), ZONE).astimezone(UTC)
        end = datetime.combine(day + timedelta(days=1), time(), ZONE).astimezone(UTC)
        while cursor < end:
            rows.append({"timestamp": cursor.isoformat(), "value": float(index + 100)})
            cursor += timedelta(minutes=15)
    return rows


def fetch(rows, meta=META):
    with patch("onetil_engine.acquisition.rhine.datetime", Clock), patch(
        "onetil_engine.acquisition.rhine.read_json", side_effect=[meta, rows]
    ):
        return RhineKaubSource().fetch()


def test_complete_days_and_autumn_dst_use_actual_day_length():
    artifact = fetch(readings())
    assert len(artifact.observations) == 31
    assert next(p.value for p in artifact.observations if p.date == "2026-10-25") == 129
    assert artifact.provenance.units == "cm above gauge zero"


def test_incomplete_and_current_days_are_not_measured_daily_means():
    rows = readings()[1:]
    rows.append({"timestamp": "2026-10-27T11:00:00+01:00", "value": 999})
    artifact = fetch(rows)
    assert len(artifact.observations) == 30
    assert artifact.observations[0].date == "2026-09-27"
    assert artifact.observations[-1].date == "2026-10-26"


def test_units_are_verified_before_observations_are_published():
    with pytest.raises(ValueError, match="centimetres"):
        fetch(readings(), {"shortname": "KAUB", "timeseries": [{"shortname": "W", "unit": "m"}]})


def test_small_or_empty_source_does_not_replace_existing_data():
    with pytest.raises(ValueError, match="24 complete"):
        fetch([])
