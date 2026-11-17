"""Read-only source diagnostics; public schemas and freshness evidence."""
import concurrent.futures
import gzip
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

OUT=Path('/tmp/world-source-probes')
OUT.mkdir(exist_ok=True)
today=datetime.now(UTC).date()
start=int(datetime.combine(today-timedelta(days=1),datetime.min.time(),UTC).timestamp())
urls={
 'stack': 'https://api.stackexchange.com/2.3/questions?'+urlencode({'site':'stackoverflow','fromdate':start,'todate':start+86399,'filter':'total'}),
 'stack-explorer':'https://data.stackexchange.com/stackoverflow/queries?search=questions+per+day',
 'ice':'https://noaadata.apps.nsidc.org/NOAA/G02135/north/daily/data/N_seaice_extent_daily_v3.0.csv',
 'hong-kong':'https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv',
 'fraser-daily':'https://api.weather.gc.ca/collections/hydrometric-daily-mean/items?STATION_NUMBER=08MF005&limit=2&sortby=-DATE&f=json',
 'fraser-realtime':'https://api.weather.gc.ca/collections/hydrometric-realtime/items?STATION_NUMBER=08MF005&limit=2&sortby=-DATETIME&f=json',
 'nyc':'https://data.cityofnewyork.us/resource/erm2-nwe9.json?'+urlencode({'$select':'max(created_date) as latest'}),
 'nyc-metadata':'https://data.cityofnewyork.us/api/views/erm2-nwe9.json',
}


def get(item):
 name,url=item
 try:
  request=Request(url,headers={'User-Agent':'onetil.de source validation','Accept-Encoding':'identity'})
  with urlopen(request,timeout=100) as response:
   body=response.read(64*1024*1024)
   if body[:2]==b'\x1f\x8b': body=gzip.decompress(body)
   OUT.joinpath(name+'.txt').write_bytes(body)
   result={'source':name,'status':response.status,'bytes':len(body),'head':body[:450].decode(errors='replace'),'tail':body[-450:].decode(errors='replace')}
   try:
    value=json.loads(body)
    if isinstance(value,dict):
     result['keys']=list(value)
     if 'features' in value: result['properties']=[f['properties'] for f in value['features']]
     if name=='nyc-metadata':result={k:result[k] for k in ['source','status','bytes']};result['metadata']={k:value.get(k) for k in ['name','rowsUpdatedAt','dataUpdatedAt']}
   except (ValueError,KeyError): pass
   if name == 'stack-explorer':
    import re
    result = {'source':name,'status':response.status,'bytes':len(body),'queryLinks':re.findall(r'/stackoverflow/query/[0-9]+[^\" <]*',body.decode(errors='replace'))[:20]}
   return result
 except Exception as error:
  return {'source':name,'error':str(error)}

with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 results=list(pool.map(get,urls.items()))
for result in results:print(json.dumps(result,ensure_ascii=False),flush=True)
OUT.joinpath('summary.json').write_text(json.dumps(results,indent=2))
