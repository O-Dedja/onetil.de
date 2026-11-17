from datetime import UTC, date, datetime, timedelta

import pytest

from onetil_engine.acquisition.bitcoin import parse_candles, validate_history
from onetil_engine.comparison import score


def stamp(day):
    return datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp()


def test_close_is_not_open_volume_or_current_day():
    rows = [[stamp('2026-11-16'),80,120,90,110,5000], [stamp('2026-11-17'),90,130,100,125,6000]]
    assert parse_candles(rows,date(2026,11,17)) == [{'date':'2026-11-16','value':110.0}]


def test_candles_must_be_valid_and_utc_aligned():
    for row in [[stamp('2026-11-16')+3600,80,120,90,110,5000], [stamp('2026-11-16'),80,120,90,150,5000]]:
        with pytest.raises(ValueError):
            parse_candles([row],date(2026,11,17))


def test_history_has_no_missing_or_incomplete_days():
    today=date(2026,11,17)
    points=[{'date':(today-timedelta(days=i)).isoformat(),'value':100.0} for i in range(800,0,-1)]
    validate_history(points,today)
    with pytest.raises(ValueError,match='gap'):
        validate_history(points[:10]+points[11:],today)
    with pytest.raises(ValueError,match='yesterday'):
        validate_history(points[:-1],today)


def test_bitcoin_mase_uses_daily_naive_scale():
    context=[{'value':float(i)} for i in range(24)]
    actual=[{'value':10.0}]*28
    assert score(context,actual,[[8.,9.,12.]]*28,season_length=1)['mase']==1
