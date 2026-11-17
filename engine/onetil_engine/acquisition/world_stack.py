"""Quota-aware Stack Exchange daily question-count backfill, never inferred totals."""
from __future__ import annotations

import json
import os
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode

from onetil_engine.acquisition.world_common import (
    SourcePending,
    local_yesterday,
    read_json,
    source_result,
)

BASE='https://api.stackexchange.com/2.3/'
CACHE=Path(__file__).resolve().parents[3]/'data/comparison-bootstrap/stackoverflow.json'


def save_cache(data):
    CACHE.parent.mkdir(parents=True,exist_ok=True)
    temporary=CACHE.with_suffix('.tmp');temporary.write_text(json.dumps(data,indent=2)+'\n');os.replace(temporary,CACHE)


def fetch_stack(now=None):
    now=now or datetime.now(UTC)
    yesterday=local_yesterday(now,'UTC')
    cache=json.loads(CACHE.read_text()) if CACHE.exists() else {'counts':{}}
    counts=cache.setdefault('counts',{})
    today=now.date().isoformat()
    if cache.get('quotaDay')!=today: cache.update(quotaDay=today,requestsToday=0)
    if cache.get('resumeAfter') and datetime.fromisoformat(cache['resumeAfter'])>now:
        raise SourcePending('Stack Exchange requested a backoff; the saved history will resume on a later run.',last=max(counts) if counts else None,count=len(counts),condition='backfilling')
    key=os.environ.get('STACKEXCHANGE_API_KEY')
    cache['keyConfigured']=bool(key)
    def api(path,params):
        if key: params={**params,'key':key}
        result=read_json(BASE+path+'?'+urlencode(params))
        cache['requestsToday']=cache.get('requestsToday',0)+1
        if result.get('backoff'):
            cache['resumeAfter']=(now+timedelta(seconds=int(result['backoff']))).isoformat()
            save_cache(cache)
        if 'error_id' in result:
            save_cache(cache)
            raise SourcePending('Stack Exchange API declined the request; quota-aware backfill will retry on a later scheduled run.',last=max(counts) if counts else None,count=len(counts),condition='quota-limited')
        return result
    started=time.monotonic()
    quota=api('info',{'site':'stackoverflow'})
    remaining=int(quota.get('quota_remaining',0))
    # A persistent app-wide daily budget prevents IP changes between runners from bypassing quotas.
    daily_budget=9000 if key else 250
    budget=min(max(0,daily_budget-cache['requestsToday']),max(0,remaining-20))
    if not cache.get('filter') and budget>1:
        filters=api('filters/create',{'base':'none','include':'.total;.quota_remaining;.quota_max;.backoff'})
        cache['filter']=filters['items'][0]['filter'];budget-=1
    needed=[yesterday-timedelta(days=i) for i in range(680)]
    requests=needed[:14]+[day for day in needed[14:] if day.isoformat() not in counts]
    for done,day in enumerate(requests[:budget],1):
        if time.monotonic()-started>240: break
        start=int(datetime.combine(day,datetime.min.time(),UTC).timestamp())
        result=api('questions',{'site':'stackoverflow','fromdate':start,'todate':start+86399,'filter':cache.get('filter','total')})
        total=result.get('total')
        if isinstance(total,bool) or not isinstance(total,int) or total<0: raise ValueError('Stack Exchange did not return an explicit daily total')
        counts[day.isoformat()]=total
        if done%5==0: save_cache(cache)
        if result.get('quota_remaining',21)<=20 or result.get('backoff'): break
        time.sleep(.35)
    save_cache(cache)
    points=[{'date':day,'value':value} for day,value in sorted(counts.items())]
    if len(points)<680:
        raise SourcePending(f'Stack Overflow history is backfilling within the API quota: {len(points)} of 680 daily counts collected. A free Stack Exchange API key can accelerate the initial backfill.',last=max(counts) if counts else None,count=len(points),condition='backfilling')
    return source_result(points,now,'UTC',source='Stack Exchange API / Stack Overflow',name='New Stack Overflow questions per day',url='https://api.stackexchange.com/docs/questions',units='questions',transformation='Explicit API total of currently publicly available Stack Overflow questions whose creation timestamps fall within each completed UTC day; explicit returned zero counts are retained.',geography='Global',revisionPolicy='Last 14 creation dates are re-fetched each refresh. Deletions and moderation can change counts retrospectively; older counts retain their retrieval snapshot.',apiKeyConfigured=bool(key))
