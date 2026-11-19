"""Observed hourly Wikimedia readership and NOAA sea level. Never fills gaps."""
from __future__ import annotations

import json
import math
import os
import time
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode

from onetil_engine.acquisition.world_common import SourcePending, read_json

MINIMUM = 824  # 512 context + six 48-hour holdouts + UTC-day alignment margin.
CACHE=Path(__file__).resolve().parents[3]/'data/comparison-bootstrap/wikipedia.json'


def hour_floor(now):
    return now.astimezone(UTC).replace(minute=0,second=0,microsecond=0)


def iso(moment):
    return moment.astimezone(UTC).isoformat().replace('+00:00','Z')


def complete_hours(points,now,minimum=MINIMUM):
    end=hour_floor(now)
    values={}
    for point in points:
        moment=datetime.fromisoformat(point['date'])
        if moment.tzinfo is None or moment.minute or moment.second or moment.microsecond:
            raise ValueError('Hourly timestamps must identify an exact, timezone-aware hour')
        moment=moment.astimezone(UTC)
        if moment>=end or moment<end-timedelta(days=90): continue
        value=point['value']
        if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value):
            raise ValueError('Invalid hourly observation')
        key=iso(moment)
        if key in values and values[key]['value']!=value: raise ValueError('Conflicting hourly observations')
        values[key]={'date':key,'value':value}
    ordered=sorted(values.values(),key=lambda p:p['date'])
    start=0
    for i in range(1,len(ordered)):
        if datetime.fromisoformat(ordered[i]['date'])-datetime.fromisoformat(ordered[i-1]['date'])!=timedelta(hours=1): start=i
    ordered=ordered[start:]
    if len(ordered)<minimum:
        raise SourcePending(f'Only {len(ordered)} consecutive complete hours are available; {minimum} are required.',last=ordered[-1]['date'] if ordered else None,count=len(ordered),condition='insufficient-history')
    return ordered


def parse_pageviews(rows):
    points=[]
    for row in rows:
        value=row['views']
        if isinstance(value,bool) or not isinstance(value,int) or value<0: raise ValueError('Expected an explicit pageview count')
        moment=datetime.strptime(row['timestamp'][:10],'%Y%m%d%H').replace(tzinfo=UTC)
        points.append({'date':iso(moment),'value':value})
    return points


def parse_sea_level(rows):
    groups={}
    for row in rows:
        if row.get('v') in ('',None): continue
        moment=datetime.strptime(row['t'],'%Y-%m-%d %H:%M').replace(tzinfo=UTC)
        if moment.minute%6: raise ValueError('Unexpected tide-gauge sampling interval')
        value=float(row['v'])
        if not math.isfinite(value): raise ValueError('Nonfinite sea-level measurement')
        # Later responses supersede overlapping readings when NOAA revises them.
        groups.setdefault(hour_floor(moment),{})[moment.minute]=value
    return [{'date':iso(hour),'value':sum(values.values())/10} for hour,values in sorted(groups.items()) if sorted(values)==list(range(0,60,6))]


def result(points,now,*,source,name,url,units,transformation,lag,**extra):
    observations=complete_hours(points,now)
    latest=datetime.fromisoformat(observations[-1]['date'])
    if latest<hour_floor(now)-timedelta(hours=lag):
        raise SourcePending(f'Source publication is outside its expected {lag}-hour window; the previous complete forecast is retained.',last=iso(latest),count=len(observations),condition='delayed')
    expected=iso(hour_floor(now)-timedelta(hours=1))
    return {'observations':observations,'provenance':{
        'source':source,'datasetName':name,'sourceUrl':url,'retrievedAt':iso(now),
        'frequency':'hourly','units':units,'dayTimeZone':'UTC','timeZone':'UTC',
        'timestampMeaning':'Start of each complete UTC hour','lastObservation':iso(latest),
        'expectedObservation':expected,'publicationStatus':'current' if iso(latest)==expected else 'delayed',
        'maxPublicationLagHours':lag,'transformation':transformation,
        'missingValueTreatment':'No imputation. Only a continuous trailing record of complete observed hours is modelled; current and incomplete hours are excluded.',**extra}}


def pageview_response(url,now):
    cache=json.loads(CACHE.read_text()) if CACHE.exists() else {}
    if cache.get('resumeAfter') and datetime.fromisoformat(cache['resumeAfter'])>now:
        raise SourcePending('Wikimedia requested a backoff. The next permitted source check will resume automatically.',condition='rate-limited')
    for attempt in range(3):
        try:
            response=read_json(url,user_agent='onetil.de/1.0 (+https://onetil.de; hourly forecasting)')
            if CACHE.exists(): CACHE.unlink()
            return response
        except HTTPError as error:
            if error.code not in (429,503): raise
            retry=error.headers.get('Retry-After') if error.headers else None
            if retry and retry.isdigit(): delay=int(retry)
            elif retry: delay=max(0,(parsedate_to_datetime(retry)-datetime.now(UTC)).total_seconds())
            else: delay=30*(attempt+1)
            resume=datetime.now(UTC)+timedelta(seconds=delay)
            CACHE.parent.mkdir(parents=True,exist_ok=True)
            temporary=CACHE.with_suffix('.tmp')
            temporary.write_text(json.dumps({'resumeAfter':iso(resume)})+'\n');os.replace(temporary,CACHE)
            if delay>90 or attempt==2:
                raise SourcePending('Wikimedia is temporarily rate limited; its retry deadline is saved and the previous complete forecast is retained.',condition='rate-limited') from None
            time.sleep(delay)
    raise RuntimeError('Unreachable retry state')


def fetch_wikipedia(now=None):
    now=now or datetime.now(UTC)
    end=hour_floor(now)-timedelta(hours=1)
    start=hour_floor(now)-timedelta(days=35)
    url='https://wikimedia.org/api/rest_v1/metrics/pageviews/aggregate/en.wikipedia/all-access/user/hourly/'+start.strftime('%Y%m%d%H')+'/'+end.strftime('%Y%m%d%H')
    points=parse_pageviews(pageview_response(url,now)['items'])
    return result(points,now,source='Wikimedia Analytics',name='English Wikipedia hourly readership',url='https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html',units='pageviews',lag=6,
                  transformation='English Wikipedia, all access methods, agent=user. Explicit hourly pageviews, not unique readers. Automated-agent filtering follows Wikimedia methodology. Missing hours are never counted as zero.',
                  geography='Global / English Wikipedia',revisionPolicy='The full rolling 35-day window is re-fetched for revisions. Wikimedia commonly publishes a few hours behind real time; forecasts advance with the latest complete published hour within a six-hour limit.')


def fetch_san_francisco(now=None):
    now=now or datetime.now(UTC)
    end=hour_floor(now)
    start=end-timedelta(days=35)
    middle=end-timedelta(days=17)
    rows=[]
    for lower,upper in [(start,middle),(middle,end)]:
        params={'product':'water_level','application':'onetil','begin_date':lower.strftime('%Y%m%d %H:%M'),'end_date':upper.strftime('%Y%m%d %H:%M'),'datum':'MLLW','station':'9414290','time_zone':'gmt','units':'metric','format':'json'}
        response=read_json('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'+urlencode(params))
        if 'error' in response: raise ValueError('NOAA could not supply observed water levels')
        if response.get('metadata',{}).get('id')!='9414290': raise ValueError('Unexpected tide-gauge station')
        rows.extend(response['data'])
    return result(parse_sea_level(rows),now,source='NOAA CO-OPS',name='San Francisco hourly sea level',url='https://tidesandcurrents.noaa.gov/stationhome.html?id=9414290',units='m above MLLW',lag=2,
                  transformation='Station 9414290, San Francisco. Arithmetic mean of all ten published six-minute observed water levels per UTC hour. Datum: local Mean Lower Low Water (MLLW), not global mean sea level. Preliminary and verified numerical readings are retained; current, missing and incomplete hours are excluded. This is observed water_level data, never NOAA tide predictions.',
                  geography='San Francisco, California, United States',revisionPolicy='Both recent and historical measurements in the full 35-day window are re-fetched for revisions. Preliminary readings and quality flags may be revised by NOAA. Negative values relative to MLLW are possible.')
