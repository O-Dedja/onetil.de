from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

from onetil_engine.acquisition.smard import parse_days


def stamp(day):
    return datetime.fromisoformat(day).replace(tzinfo=ZoneInfo('Europe/Berlin')).timestamp()*1000


def test_daily_units_current_day_and_null_exclusion_across_dst():
    rows = [[stamp('2026-10-24'), 1200000], [stamp('2026-10-25'), 1300000],
            [stamp('2026-10-26'), 1400000], [stamp('2026-10-27'), 1500000], [stamp('2026-10-28'), None]]
    result = parse_days(rows, date(2026, 10, 27))
    assert [p['date'] for p in result] == ['2026-10-24', '2026-10-25', '2026-10-26']
    assert result[-1]['value'] == 1400


def test_stale_or_gapped_source_fails_instead_of_fabricating_current_data():
    with pytest.raises(ValueError, match='three days'):
        parse_days([[stamp('2026-10-20'), 1200000]], date(2026, 10, 27))
    with pytest.raises(ValueError, match='gap'):
        parse_days([[stamp('2026-10-24'), 1200000], [stamp('2026-10-26'), 1200000]], date(2026, 10, 27))


def test_wind_total_requires_both_observed_components():
    from onetil_engine.acquisition.smard import combine_wind
    assert combine_wind([{'date':'2026-11-16','value':100}], [{'date':'2026-11-16','value':30}]) == [{'date':'2026-11-16','value':130}]
    with pytest.raises(ValueError,match='calendars differ'):
        combine_wind([{'date':'2026-11-16','value':100}], [])
    assert parse_days([[stamp('2026-11-16'),0]], date(2026,11,17), allow_zero=True)[0]['value']==0
