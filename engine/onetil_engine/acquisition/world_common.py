"""Shared public-data I/O and complete-calendar validation. No gap filling."""
from __future__ import annotations

import gzip
import json
import math
from datetime import UTC, date, timedelta
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from onetil_engine.retry import with_retry


class SourcePending(RuntimeError):
    def __init__(self, message, *, last=None, count=None, condition='unavailable'):
        super().__init__(message)
        self.last=last
        self.count=count
        self.condition=condition


def text(url, *, user_agent='onetil.de public forecasting laboratory'):
    def read():
        with urlopen(Request(url,headers={'User-Agent':user_agent,'Accept-Encoding':'identity'}),timeout=90) as response:
            return response.read()
    body=with_retry(read)
    if body[:2]==b'\x1f\x8b': body=gzip.decompress(body)
    return body.decode('utf-8-sig')


def read_json(url, **options):
    return json.loads(text(url,**options))


def local_yesterday(now, zone):
    return now.astimezone(ZoneInfo(zone)).date()-timedelta(days=1)


def complete_history(points, now, zone, minimum=680):
    yesterday=local_yesterday(now,zone)
    by_day={}
    for point in points:
        day=date.fromisoformat(point['date'])
        value=point['value']
        if day>yesterday or day<yesterday-timedelta(days=4*366): continue
        if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value):
            raise ValueError('Nonfinite or invalid observation')
        if day.isoformat() in by_day and by_day[day.isoformat()]['value']!=value:
            raise ValueError('Conflicting duplicate daily observation')
        by_day[day.isoformat()]={'date':day.isoformat(),'value':value}
    values=sorted(by_day.values(),key=lambda p:p['date'])
    start=0
    for i in range(1,len(values)):
        if date.fromisoformat(values[i]['date'])-date.fromisoformat(values[i-1]['date'])!=timedelta(days=1): start=i
    values=values[start:]
    latest=values[-1]['date'] if values else None
    if len(values)<minimum:
        raise SourcePending(f'Only {len(values)} consecutive complete observations are available; {minimum} are required.',last=latest,count=len(values),condition='insufficient-history')
    if latest>yesterday.isoformat(): raise ValueError('Current-day observation entered history')
    return values


def source_result(points, now, zone, *, source, name, url, units, transformation, **extra):
    points=complete_history(points,now,zone)
    expected=local_yesterday(now,zone).isoformat()
    return {'observations':points,'provenance':{
        'source':source,'datasetName':name,'sourceUrl':url,'retrievedAt':now.astimezone(UTC).isoformat(),
        'frequency':'daily','units':units,'dayTimeZone':zone,'lastObservation':points[-1]['date'],
        'expectedObservation':expected,'publicationStatus':'current' if points[-1]['date']==expected else 'delayed',
        'transformation':transformation,'missingValueTreatment':'No imputation. Only a consecutive, complete trailing history is modelled; incomplete current days are excluded.',**extra}}
