"""Read-only source diagnostics; public schemas and freshness evidence."""
import concurrent.futures
import gzip
import json
import os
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
 'stack-info':'https://api.stackexchange.com/2.3/info?site=stackoverflow',
 'ice-index':'https://noaadata.apps.nsidc.org/NOAA/G02135/north/daily/data/',
 'ice-v4':'https://noaadata.apps.nsidc.org/NOAA/G02135/north/daily/data/N_seaice_extent_daily_v4.0.csv',
 'fraser-inline-current':'https://wateroffice.ec.gc.ca/services/real_time_graph/json/inline?station=08MF005&start_date=2026-11-15&end_date=2026-11-16&param1=47',
 'fraser-inline-archive':'https://wateroffice.ec.gc.ca/services/real_time_graph/json/inline?station=08MF005&start_date=2025-03-01&end_date=2025-03-03&param1=47',
 'fraser-code':'https://wateroffice.ec.gc.ca/js/dist/real_time_graph.bundle.min.js',
 'fraser-form':'https://wateroffice.ec.gc.ca/js/real_time_modify.js',
 'fraser-page':'https://wateroffice.ec.gc.ca/report/real_time_e.html?stn=08MF005',
 'fraser-history-page':'https://wateroffice.ec.gc.ca/report/historical_e.html?stn=08MF005',
 'canada-docs':'https://eccc-msc.github.io/open-data/msc-data/obs_hydrometric/readme_obs_hydrometric-datamart_en/',
 'canada-csv-index':'https://dd.weather.gc.ca/hydrometric/csv/BC/',
 'canada-collections':'https://api.weather.gc.ca/collections?f=json',
 'fraser-earliest':'https://api.weather.gc.ca/collections/hydrometric-realtime/items?STATION_NUMBER=08MF005&limit=1&sortby=DATETIME&f=json',
 'ice':'https://noaadata.apps.nsidc.org/NOAA/G02135/north/daily/data/N_seaice_extent_daily_v3.0.csv',
 'hong-kong':'https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv',
 'fraser-daily':'https://api.weather.gc.ca/collections/hydrometric-daily-mean/items?STATION_NUMBER=08MF005&limit=2&sortby=-DATE&f=json',
 'fraser-realtime':'https://api.weather.gc.ca/collections/hydrometric-realtime/items?STATION_NUMBER=08MF005&limit=2&sortby=-DATETIME&f=json',
 'nyc':'https://data.cityofnewyork.us/resource/erm2-nwe9.json?'+urlencode({'$select':'max(created_date) as latest'}),
 'nyc-metadata':'https://data.cityofnewyork.us/api/views/erm2-nwe9.json',
}


def get(item):
 name,url=item
 if name.startswith('stack') and os.environ.get('STACKEXCHANGE_API_KEY') and name != 'stack-explorer':
  url += '&'+urlencode({'key':os.environ['STACKEXCHANGE_API_KEY']})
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
   if name == 'canada-collections':
    result={'source':name,'collections':[{k:c.get(k) for k in ['id','title','extent']} for c in json.loads(body).get('collections',[]) if 'hydro' in c.get('id','')]}
   if name == 'stack-info':
    v=json.loads(body); result={'source':name,'key_configured':bool(os.environ.get('STACKEXCHANGE_API_KEY')),'quota_max':v.get('quota_max'),'quota_remaining':v.get('quota_remaining'),'backoff':v.get('backoff')}
   if name == 'ice-index':
    import re
    result={'source':name,'files':re.findall(r'href=[\"\']([^\"\']+)',body.decode(errors='replace'))}
   if name in ('fraser-code','fraser-form'):
    import re
    t=body.decode(errors='replace')
    result={'source':name,'status':response.status,'matches':[t[max(0,m.start()-150):m.end()+150] for m in re.finditer(r'json_data|\.php|earliest|startDate|minDate|availability|service',t)][:40]}
   if name.startswith('fraser-') and name.endswith('page') or name=='canada-docs':
    import re
    text=body.decode(errors='replace')
    result={'source':name,'status':response.status,'scriptUrls':re.findall(r'<script[^>]+src=[\"\']([^\"\']+)',text),'dataLines':[line.strip()[:1000] for line in text.splitlines() if any(word in line.lower() for word in ['json_data','startdate','enddate','archive','years','historical','month','parameter'])][:70]}
   if name == 'canada-csv-index':
    import re
    result={'source':name,'status':response.status,'stationFiles':re.findall(r'href=[\"\']([^\"\']*08MF005[^\"\']*)',body.decode(errors='replace'))}
   if name == 'hong-kong':
    import csv
    from collections import defaultdict
    days=defaultdict(list)
    for row in csv.DictReader(body.decode('utf-8-sig').splitlines()):
     days[datetime.strptime(row['Date'],'%d-%m-%Y').date().isoformat()].append(row)
    result['days']=len(days); result['lastDays']={k:days[k] for k in sorted(days)[-2:]}
   return result
 except Exception as error:
  return {'source':name,'error':str(error)}

with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 results=list(pool.map(get,urls.items()))
for result in results:print(json.dumps(result,ensure_ascii=False),flush=True)
OUT.joinpath('summary.json').write_text(json.dumps(results,indent=2))
