from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from onetil_engine.acquisition import world_stack
from onetil_engine.acquisition.world_common import SourcePending, complete_history
from onetil_engine.acquisition.world_daily import parse_ice, parse_noise, parse_visitors
from onetil_engine.acquisition.world_fraser import complete_realtime_days


def test_only_trailing_consecutive_observations_are_eligible():
    now=datetime(2026,11,17,12,tzinfo=UTC)
    points=[{'date':(date(2024,1,1)+timedelta(days=i)).isoformat(),'value':i} for i in range(1052)]
    points.pop(3)
    result=complete_history(points,now,'UTC')
    assert result[0]['date']=='2024-01-05'
    assert result[-1]['date']=='2026-11-16'
    result.pop(-10)
    with pytest.raises(SourcePending) as caught:
        complete_history(result,now,'UTC')
    assert caught.value.count==9
    assert caught.value.last=='2026-11-16'


def test_ice_sentinels_and_missing_coverage_are_not_observations():
    assert parse_ice('Year, Month, Day,Extent,Missing\nYYYY,MM,DD,units,units\n2026,11,14,-9999,0\n2026,11,15,9,0.1\n2026,11,16,9.019,0')==[{'date':'2026-11-16','value':9.019}]


def test_visitors_exclude_residents_departures_and_aggregate_totals():
    content='Date,Control Point,Arrival / Departure,Hong Kong Residents,Mainland Visitors,Other Visitors,Total\n16-11-2026,Airport,Arrival,100,20,30,150\n16-11-2026,Airport,Departure,90,10,10,110\n16-11-2026,Total,Arrival,100,20,30,150'
    assert parse_visitors(content)==[{'date':'2026-11-16','value':50}]
    assert parse_visitors(content.split('16-11-2026,Airport,Departure')[0])==[]


def test_noise_watermark_excludes_partial_last_day():
    assert parse_noise([{'day':'2026-11-15T00:00:00','value':'500'},{'day':'2026-11-16T00:00:00','value':'25'}],date(2026,11,15))==[{'date':'2026-11-15','value':500}]


def test_fraser_daily_mean_requires_all_288_samples():
    start=datetime(2026,11,16,tzinfo=timezone(timedelta(hours=-8)))
    rows=[{'STATION_NUMBER':'08MF005','DATETIME_LST':(start+timedelta(minutes=5*i)).isoformat(),'DISCHARGE':1000+i} for i in range(288)]
    assert complete_realtime_days(rows)==[{'date':'2026-11-16','value':1143.5}]
    assert complete_realtime_days(rows[:-1])==[]


def test_stack_budget_persists_and_explicit_zero_is_a_valid_count(monkeypatch,tmp_path):
    monkeypatch.delenv('STACKEXCHANGE_API_KEY',raising=False)
    monkeypatch.setattr(world_stack,'CACHE',tmp_path/'stack.json')
    monkeypatch.setattr(world_stack.time,'sleep',lambda _:None)
    calls=[]
    def api(url):
        calls.append(url)
        if '/info?' in url:return {'quota_remaining':299}
        if '/filters/create?' in url:return {'items':[{'filter':'public-test-filter'}]}
        return {'total':0,'quota_remaining':100}
    monkeypatch.setattr(world_stack,'read_json',api)
    now=datetime(2026,11,17,12,tzinfo=UTC)
    with pytest.raises(SourcePending,match='backfilling'):
        world_stack.fetch_stack(now)
    import json
    cache=json.loads(world_stack.CACHE.read_text())
    assert len(cache['counts'])==248
    assert all(value==0 for value in cache['counts'].values())
    assert cache['requestsToday']==250
    calls.clear()
    with pytest.raises(SourcePending):world_stack.fetch_stack(now)
    assert len(calls)==1
