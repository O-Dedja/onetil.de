"""Daily sea ice, Hong Kong visitor arrivals and provisional NYC noise counts."""
from __future__ import annotations

import csv
from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlencode

from onetil_engine.acquisition.world_common import read_json, source_result, text

ICE='https://noaadata.apps.nsidc.org/NOAA/G02135/north/daily/data/N_seaice_extent_daily_v4.0.csv'
HK='https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv'
NYC='https://data.cityofnewyork.us/resource/erm2-nwe9.json'


def parse_ice(content):
    result=[]
    for row in csv.reader(content.splitlines()):
        if len(row)<5 or not row[0].strip().isdigit(): continue
        day=date(int(row[0]),int(row[1]),int(row[2])).isoformat()
        extent,missing=float(row[3]),float(row[4])
        # Source sentinels and nonzero missing coverage are not valid complete observations.
        if extent<0 or missing!=0: continue
        result.append({'date':day,'value':extent})
    return result


def fetch_ice(now=None):
    now=now or datetime.now(UTC)
    return source_result(parse_ice(text(ICE)),now,'UTC',source='NSIDC / NOAA Sea Ice Index v4',name='Daily Arctic sea ice extent',url=ICE,units='million km²',transformation='Northern Hemisphere daily Sea Ice Index v4 extent; only finite, nonnegative extent with zero missing coverage; source daily values, not interpolated historical alternate days.',geography='Arctic / Northern Hemisphere')


def parse_visitors(content):
    days=defaultdict(dict)
    for row in csv.DictReader(content.lstrip('\ufeff').splitlines()):
        day=datetime.strptime(row['Date'].strip(),'%d-%m-%Y').date().isoformat()
        port=row['Control Point'].strip();direction=row['Arrival / Departure'].strip()
        if port.lower() in ('total','all control points'): continue
        if direction not in ('Arrival','Departure'): raise ValueError('Unknown passenger direction')
        key=(port,direction)
        if key in days[day]: raise ValueError('Duplicate Hong Kong control-point record')
        numbers=[int(row[column].replace(',','').strip()) for column in ['Hong Kong Residents','Mainland Visitors','Other Visitors','Total']]
        if any(n<0 for n in numbers) or sum(numbers[:3])!=numbers[3]: raise ValueError('Inconsistent passenger total')
        days[day][key]=numbers
    points=[]
    for day,rows in sorted(days.items()):
        arrivals={port for port,direction in rows if direction=='Arrival'}
        departures={port for port,direction in rows if direction=='Departure'}
        if not arrivals or arrivals!=departures: continue
        points.append({'date':day,'value':sum(rows[(port,'Arrival')][1]+rows[(port,'Arrival')][2] for port in arrivals)})
    return points


def fetch_visitors(now=None):
    now=now or datetime.now(UTC)
    return source_result(parse_visitors(text(HK)),now,'Asia/Hong_Kong',source='Hong Kong Immigration Department',name='Daily visitor arrivals in Hong Kong',url=HK,units='visitors',transformation='Sum Mainland Visitors plus Other Visitors on Arrival rows across individual control points; excludes returning Hong Kong residents, departure rows and aggregate totals; paired arrival/departure coverage required.',geography='Hong Kong',revisionPolicy='The complete official CSV is re-fetched each refresh, including historical revisions.')


def parse_noise(rows, last_complete):
    points=[]
    for row in rows:
        day=row['day'][:10]
        value=int(row['value'])
        if value<0: raise ValueError('Negative complaint count')
        if day<=last_complete.isoformat(): points.append({'date':day,'value':value})
    return points


def fetch_noise(now=None):
    now=now or datetime.now(UTC)
    latest=read_json(NYC+'?'+urlencode({'$select':'max(created_date) as latest'}))
    if not latest or not latest[0].get('latest'): raise ValueError('NYC publication watermark unavailable')
    watermark=latest[0]['latest']
    # Merely seeing one record on a date does not establish a complete reporting day.
    last_complete=date.fromisoformat(watermark[:10])-timedelta(days=1)
    start=(now.date()-timedelta(days=4*366)).isoformat()
    query={'$select':'date_trunc_ymd(created_date) as day, count(*) as value',
           '$where':f"created_date >= '{start}T00:00:00' AND created_date < '{(last_complete+timedelta(days=1)).isoformat()}T00:00:00' AND upper(complaint_type) like '%NOISE%'",
           '$group':'day','$order':'day','$limit':5000}
    rows=read_json(NYC+'?'+urlencode(query))
    if not isinstance(rows,list) or len(rows)>=5000: raise ValueError('NYC grouped response is invalid or truncated')
    return source_result(parse_noise(rows,last_complete),now,'America/New_York',source='NYC Open Data / 311',name='Daily NYC noise complaints',url='https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9',units='complaints',transformation="Count of currently published 311 records by local created_date, across complaint types containing NOISE; only dates strictly before the latest observed record date. No addresses or individual complaint details are retained.",geography='New York City',publicationWatermark=watermark,revisionPolicy='Provisional published counts, not a guarantee of exhaustive reporting. The full historical aggregation is re-fetched each refresh to detect late records and revisions.')
