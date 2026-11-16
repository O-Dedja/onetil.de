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
