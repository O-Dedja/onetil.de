from datetime import UTC, datetime, timedelta

import pytest

from onetil_engine.acquisition.world_common import SourcePending
from onetil_engine.acquisition.world_hourly import (
    complete_hours,
    iso,
    parse_pageviews,
    parse_sea_level,
    result,
)
from onetil_engine.comparison import checkpoints, digest, score, validate

NOW=datetime(2026,11,19,22,30,tzinfo=UTC)


def hours(count=840,lag=1):
    end=NOW.replace(minute=0)-timedelta(hours=lag)
    return [{'date':iso(end-timedelta(hours=count-i-1)),'value':float(i)} for i in range(count)]


def test_hourly_holdouts_use_48_steps_and_never_enter_the_training_prefix():
    points=hours()
    tasks=checkpoints(points,'hourly',48)
    assert len(tasks)==7
    for task in tasks:
        assert len(task['context'])==512
        assert task['context'][-1]['date']==task['origin']
        assert all(point['date']>task['origin'] for point in task['actual'])
        assert len(task['actual']) in (0,48)
    assert len({p['date'] for task in tasks[:-1] for p in task['actual']})==6*48
    changed=[dict(point) for point in points]
    changed[-1]['value']+=1000
    assert digest(checkpoints(changed,'hourly',48)[0]['context'])==digest(tasks[0]['context'])
    with pytest.raises(ValueError,match='824'): checkpoints(points[-823:],'hourly',48)
    with pytest.raises(ValueError,match='complete hourly'): checkpoints(points[:10]+points[11:],'hourly',48)


def test_hourly_historical_cohort_is_stable_when_only_the_live_hour_advances():
    points=hours()
    before=checkpoints(points,'hourly',48)
    next_point={'date':iso(datetime.fromisoformat(points[-1]['date'])+timedelta(hours=1)),'value':1.0}
    after=checkpoints(points+[next_point],'hourly',48)
    assert [task['origin'] for task in before[:-1]]==[task['origin'] for task in after[:-1]]
    assert [digest(task['context']) for task in before[:-1]]==[digest(task['context']) for task in after[:-1]]
    assert before[-1]['origin']!=after[-1]['origin']


def test_hourly_scores_use_the_declared_horizon_and_training_lag():
    context=[{'value':float(i)} for i in range(72)]
    actual=[{'value':10.0}]*48
    rows=[[8.0,9.0,12.0]]*48
    scores=score(context,actual,rows,24,48)
    assert scores['mae']==1
    assert scores['mase']==pytest.approx(1/24)
    assert scores['coverage']==1
    assert score(context,[],rows,24,48) is None
    validate(rows,48)
    with pytest.raises(ValueError): validate(rows)


def test_hourly_history_excludes_open_hours_and_rejects_gaps_and_invalid_values():
    points=hours()
    assert len(complete_hours(points+[{'date':'2026-11-19T22:00:00Z','value':99}],NOW))==840
    with pytest.raises(SourcePending) as error: complete_hours(points[:-2]+points[-1:],NOW)
    assert error.value.count==1
    for value in (True,float('nan'),float('inf')):
        with pytest.raises(ValueError): complete_hours(points[:-1]+[{**points[-1],'value':value}],NOW)
    with pytest.raises(ValueError): complete_hours(points+[{'date':points[-1]['date'],'value':-1}],NOW)
    with pytest.raises(ValueError): complete_hours([{'date':'2026-11-19T21:05:00Z','value':1}],NOW)


def test_noaa_hourly_means_require_all_ten_observed_samples_and_retain_negative_levels():
    rows=[{'t':f'2026-11-19 21:{minute:02}','v':str(-1+minute/60)} for minute in range(0,60,6)]
    points=parse_sea_level(rows)
    assert points[0]['date']=='2026-11-19T21:00:00Z'
    assert points[0]['value']==pytest.approx(-0.55)
    assert parse_sea_level(rows[:-1])==[]
    assert parse_sea_level(rows+[{**rows[0],'v':'-2'}])[0]['value']==pytest.approx(-0.65)


def test_wikimedia_uses_explicit_hourly_counts_not_daily_totals_or_imputed_zeroes():
    assert parse_pageviews([{'timestamp':'2026111921','views':0}])==[{'date':'2026-11-19T21:00:00Z','value':0}]
    for value in (None,True,-1,1.5):
        with pytest.raises(ValueError): parse_pageviews([{'timestamp':'2026111921','views':value}])


def test_normal_publication_lag_can_advance_a_real_cutoff_but_excessive_staleness_cannot():
    kwargs={'source':'Test','name':'Hourly test','url':'https://example.test','units':'views','transformation':'Test fixture only','lag':6}
    source=result(hours(lag=4),NOW,**kwargs)
    assert source['provenance']['publicationStatus']=='delayed'
    assert source['provenance']['lastObservation']=='2026-11-19T18:00:00Z'
    assert source['provenance']['expectedObservation']=='2026-11-19T21:00:00Z'
    with pytest.raises(SourcePending,match='publication'): result(hours(lag=7),NOW,**kwargs)


def test_native_hourly_autoarima_returns_48_ordered_intervals():
    import math

    pytest.importorskip('statsforecast')
    from onetil_engine.comparison_autoarima import fit_prefix

    context=[{'value':10+i/1000+math.sin(i*2*math.pi/24)} for i in range(160)]
    rows,fit=fit_prefix(context,24,48)
    validate(rows,48)
    assert len(fit['order'])==3
    assert fit['seasonalOrder'][-1]==24


def test_wikimedia_identification_and_retry_after_are_respected(monkeypatch,tmp_path):
    from urllib.error import HTTPError

    from onetil_engine.acquisition import world_hourly

    monkeypatch.setattr(world_hourly,'CACHE',tmp_path/'cooldown.json')
    calls=[]
    sleeps=[]
    def response(url,**options):
        calls.append(options)
        if len(calls)==1: raise HTTPError(url,429,'rate limited',{'Retry-After':'2'},None)
        return {'items':[]}
    monkeypatch.setattr(world_hourly,'read_json',response)
    monkeypatch.setattr(world_hourly.time,'sleep',sleeps.append)
    assert world_hourly.pageview_response('https://example.test',NOW)=={'items':[]}
    assert sleeps==[2]
    assert all('https://onetil.de' in call['user_agent'] for call in calls)
    assert not world_hourly.CACHE.exists()


def test_long_provider_cooldown_is_persisted_without_retrying_early(monkeypatch,tmp_path):
    from urllib.error import HTTPError

    from onetil_engine.acquisition import world_hourly

    monkeypatch.setattr(world_hourly,'CACHE',tmp_path/'cooldown.json')
    calls=[]
    def unavailable(url,**options):
        calls.append(url)
        raise HTTPError(url,429,'rate limited',{'Retry-After':'7200'},None)
    monkeypatch.setattr(world_hourly,'read_json',unavailable)
    with pytest.raises(SourcePending): world_hourly.pageview_response('https://example.test',datetime.now(UTC))
    with pytest.raises(SourcePending): world_hourly.pageview_response('https://example.test',datetime.now(UTC))
    assert len(calls)==1
