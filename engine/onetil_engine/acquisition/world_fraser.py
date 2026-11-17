"""Fraser at Hope: join published HYDAT means and complete provisional LST days.

The source's historical/realtime coverage gap is retained, never interpolated.
"""
from __future__ import annotations

import json
import math
import os
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode

from onetil_engine.acquisition.world_common import read_json, source_result

ROOT=Path(__file__).resolve().parents[3]
CACHE=ROOT/'data/comparison-bootstrap/fraser.json'
BASE='https://api.weather.gc.ca/collections/'
STATION='08MF005'


def features(collection,params):
    url=BASE+collection+'/items?'+urlencode({'STATION_NUMBER':STATION,'f':'json','limit':10000,**params})
    result=[]
    while url:
        page=read_json(url)
        result.extend(feature['properties'] for feature in page.get('features',[]))
        url=next((link['href'] for link in page.get('links',[]) if link.get('rel')=='next'),None)
        if len(result)>200000: raise ValueError('Hydrometric response exceeded bounded station history')
    return result


def complete_realtime_days(rows):
    days=defaultdict(dict)
    for row in rows:
        if row.get('STATION_NUMBER')!=STATION: raise ValueError('Wrong Fraser station')
        value=row.get('DISCHARGE')
        if value is None: continue
        if isinstance(value,bool) or not math.isfinite(value) or value<0: raise ValueError('Invalid river discharge')
        moment=datetime.fromisoformat(row['DATETIME_LST'])
        if moment.utcoffset()!=timedelta(hours=-8): raise ValueError('Unexpected station local-standard-time offset')
        days[moment.date()][moment]=value
    result=[]
    for day,values in sorted(days.items()):
        start=datetime.combine(day,datetime.min.time(),next(iter(values)).tzinfo)
        expected=[start+timedelta(minutes=5*i) for i in range(288)]
        if sorted(values)!=expected: continue
        result.append({'date':day.isoformat(),'value':sum(values.values())/288})
    return result


def fetch_fraser(now=None):
    now=now or datetime.now(UTC)
    previous=json.loads(CACHE.read_text()) if CACHE.exists() else {'observations':[]}
    historical=features('hydrometric-daily-mean',{'datetime':(now.date()-timedelta(days=4*366)).isoformat()+'T00:00:00Z/..','sortby':'DATE'})
    points={p['date']:p for p in previous['observations']}
    for row in historical:
        if row.get('STATION_NUMBER')!=STATION: raise ValueError('Wrong HYDAT station')
        value=row.get('DISCHARGE')
        if isinstance(value,(int,float)) and not isinstance(value,bool) and math.isfinite(value) and value>=0:
            points[row['DATE'][:10]]={'date':row['DATE'][:10],'value':value}
    realtime=features('hydrometric-realtime',{'sortby':'DATETIME'})
    for point in complete_realtime_days(realtime): points[point['date']]=point
    # Retain real complete days across refreshes, including while the archive join is incomplete.
    observations=sorted(points.values(),key=lambda p:p['date'])
    CACHE.parent.mkdir(parents=True,exist_ok=True)
    temporary=CACHE.with_suffix('.tmp');temporary.write_text(json.dumps({'observations':observations},indent=2)+'\n');os.replace(temporary,CACHE)
    return source_result(observations,now,'Etc/GMT+8',source='Environment and Climate Change Canada / Water Survey of Canada',name='Fraser River discharge at Hope',url='https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=08MF005',units='m³/s',transformation='Station 08MF005. Published HYDAT daily mean discharge joined to arithmetic means of all 288 five-minute provisional discharge samples per complete station local-standard-time day (UTC−8, year-round). Incomplete days and null readings are excluded.',geography='Hope, British Columbia, Canada',revisionPolicy='Provisional complete days are accumulated. Historical gaps are exposed; older separated records never masquerade as a current consecutive training window.')
