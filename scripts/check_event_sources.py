import concurrent.futures, json, pathlib, urllib.request, time
out=pathlib.Path('/tmp/event-source-samples')
out.mkdir(exist_ok=True)
api='https://api.elections.kalshi.com/trade-api/v2'
urls={
 'series':api+'/series?category=Economics',
 'poly':'https://gamma-api.polymarket.com/events?tag_slug=economy&active=true&closed=false&limit=100',
 'bls':'https://api.bls.gov/publicAPI/v2/timeseries/data/LNS14000000?startyear=2020&endyear=2026',
 'jobless':'https://fred.stlouisfed.org/graph/fredgraph.csv?id=ICSA',
 'fed':'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU',
 'noaa':'https://api.weather.gov/points/40.779,-73.969',
 'ensemble':'https://ensemble-api.open-meteo.com/v1/ensemble?latitude=40.78&longitude=-73.97&daily=temperature_2m_max&models=gfs_seamless&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=3',
}
for series in ['KXCPI','KXCPIYOY','KXU3','KXUNRATE','KXPAYROLLS','KXJOBLESSCLAIMS','KXFED','KXHIGHNY','KXHIGHCHI','KXHIGHMIA']:
 urls[series]=api+'/markets?series_ticker='+series+'&status=open&limit=100'
for tag,series_id in [('cpi','CUSR0000SA0'),('core','CUSR0000SA0L1E'),('participation','LNS11300000')]:
 urls[tag]='https://api.bls.gov/publicAPI/v2/timeseries/data/'+series_id+'?startyear=2018&endyear=2026'
urls['ccsa']='https://fred.stlouisfed.org/graph/fredgraph.csv?id=CCSA'
def run(item):
 k,url=item
 try:
  with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'onetil.de source research (https://onetil.de)'}),timeout=25) as r:
   b=r.read();(out/k).write_bytes(b);print(k,r.status,len(b))
 except Exception as ex:print(k,ex)
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(run,urls.items()))
