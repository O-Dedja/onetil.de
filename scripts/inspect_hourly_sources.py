"""Manual, read-only source assessment. Does not register or publish new labs."""
from __future__ import annotations

import csv
import io
import json
import math
import re
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.parse import urlencode
from urllib.request import Request, urlopen

NOW = datetime.now(UTC)
HOUR = NOW.replace(minute=0, second=0, microsecond=0)
START = HOUR - timedelta(days=35)


def get(url):
    request = Request(url, headers={'User-Agent': 'onetil.de hourly-source assessment (+https://onetil.de)'})
    with urlopen(request, timeout=35) as response:
        raw = response.read(16 * 1024 * 1024 + 1)
        if len(raw) > 16 * 1024 * 1024:
            raise ValueError('Response exceeded assessment size limit')
        return raw


def data(url):
    return json.loads(get(url))


def stamp(value):
    return datetime.fromisoformat(value).astimezone(UTC)


def summary(points):
    points = {t: v for t, v in points.items() if START <= t < HOUR and math.isfinite(v)}
    if not points:
        return {'hours': 0}
    latest = max(points)
    count, cursor = 0, latest
    while cursor in points:
        count += 1
        cursor -= timedelta(hours=1)
    return {'hours': len(points), 'consecutiveLatestHours': count,
            'latest': latest.isoformat(), 'lagHours': (HOUR-latest).total_seconds()/3600,
            'latestValue': points[latest], 'first': min(points).isoformat()}


def means(samples, minute_offsets):
    groups = {}
    for instant, value in samples.items():
        groups.setdefault(instant.replace(minute=0, second=0, microsecond=0), {})[instant.minute] = value
    return {hour: sum(values.values())/len(values) for hour, values in groups.items()
            if sorted(values) == minute_offsets}


def wikipedia():
    url = ('https://wikimedia.org/api/rest_v1/metrics/pageviews/aggregate/en.wikipedia/all-access/user/hourly/'
           + START.strftime('%Y%m%d%H') + '/' + (HOUR-timedelta(hours=1)).strftime('%Y%m%d%H'))
    result = data(url)
    return {'url': url, **summary({datetime.strptime(row['timestamp'][:10], '%Y%m%d%H').replace(tzinfo=UTC): row['views'] for row in result['items']})}


def dwd(element,station,column):
    points = {}
    feeds = []
    for folder,suffix in [('recent','akt'),('now','jetzt')]:
        url = f'https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/hourly/{element}/{folder}/stundenwerte_{"TU" if element=="air_temperature" else "FF"}_{station}_{suffix}.zip'
        with zipfile.ZipFile(io.BytesIO(get(url))) as archive:
            name = next(name for name in archive.namelist() if name.startswith('produkt_'))
            rows = csv.DictReader(io.StringIO(archive.read(name).decode('utf-8-sig')), delimiter=';')
            parsed = {}
            for original in rows:
                row = {key.strip(): value.strip() for key, value in original.items()}
                value = float(row[column])
                if value != -999:
                    parsed[datetime.strptime(row['MESS_DATUM'], '%Y%m%d%H').replace(tzinfo=UTC)] = value
            points.update(parsed)
            feeds.append({'url':url,**summary(parsed)})
    return {'feeds':feeds,**summary(points)}


def temperature():
    return dwd('air_temperature','00433','TT_TU')


def wind():
    return dwd('wind','01975','F')


def sea_level():
    samples = {}
    base = 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?'
    for start, end in [(START, HOUR-timedelta(days=17)), (HOUR-timedelta(days=17), HOUR)]:
        params = {'product': 'water_level', 'application': 'onetil', 'begin_date': start.strftime('%Y%m%d %H:%M'), 'end_date': end.strftime('%Y%m%d %H:%M'), 'datum': 'MLLW', 'station': '9414290', 'time_zone': 'gmt', 'units': 'metric', 'format': 'json'}
        response = data(base+urlencode(params))
        for row in response['data']:
            if row['v']:
                samples[datetime.strptime(row['t'], '%Y-%m-%d %H:%M').replace(tzinfo=UTC)] = float(row['v'])
    return {'url': base, 'definition': 'Mean of all ten observed six-minute readings per UTC hour; incomplete hours excluded.', **summary(means(samples, list(range(0, 60, 6))))}


def earthquakes():
    url = 'https://earthquake.usgs.gov/fdsnws/event/1/query?'+urlencode({'format': 'geojson', 'starttime': START.isoformat(), 'endtime': HOUR.isoformat(), 'minmagnitude': 4})
    features = data(url)['features']
    points = {START+timedelta(hours=i): 0 for i in range(int((HOUR-START).total_seconds()/3600))}
    for feature in features:
        moment = datetime.fromtimestamp(feature['properties']['time']/1000, UTC).replace(minute=0, second=0, microsecond=0)
        if moment in points:
            points[moment] += 1
    return {'url': url, 'events': len(features), 'qualification': 'Currently catalogued events; recent hours are provisional and revised. Zero is a successful catalogue count.', **summary(points)}


def carbon():
    samples = {}
    for start, end in [(START, HOUR-timedelta(days=17)), (HOUR-timedelta(days=17), HOUR)]:
        url = 'https://api.carbonintensity.org.uk/intensity/'+start.strftime('%Y-%m-%dT%H:%MZ')+'/'+end.strftime('%Y-%m-%dT%H:%MZ')
        for row in data(url)['data']:
            value = row['intensity']['actual']
            if value is not None:
                samples[stamp(row['from'])] = value
    return {'definition': 'Time mean of both half-hour actual-intensity estimates; excludes forecast-only values.', **summary(means(samples, [0, 30]))}


def ethereum():
    points = {}
    cursor = START
    while cursor < HOUR:
        end = min(cursor+timedelta(days=10), HOUR)
        url = 'https://api.exchange.coinbase.com/products/ETH-USD/candles?'+urlencode({'granularity': 3600, 'start': cursor.isoformat(), 'end': end.isoformat()})
        for row in data(url):
            points[datetime.fromtimestamp(row[0], UTC)] = float(row[4])
        cursor = end
        time.sleep(.4)
    return summary(points)


def colorado():
    url = 'https://waterservices.usgs.gov/nwis/iv/?format=json&sites=09380000&parameterCd=00060&period=P35D&siteStatus=all'
    result = data(url)
    samples = {}
    for series in result['value']['timeSeries']:
        missing = series['variable'].get('noDataValue')
        for block in series['values']:
            for row in block['value']:
                value = float(row['value'])
                if value != missing:
                    instant = datetime.fromisoformat(row['dateTime']).astimezone(UTC)
                    samples[instant] = value
    return {'url': url, 'definition': 'Hourly mean of four quarter-hour flow readings; native source units ft3/s.', **summary(means(samples, [0, 15, 30, 45]))}


def text_evidence(url):
    text = get(url).decode('utf-8-sig', errors='replace')
    text = re.sub(r'<script\b[^>]*>.*?</script>', '', text, flags=re.DOTALL)
    text = re.sub(r'<style\b[^>]*>.*?</style>', '', text, flags=re.DOTALL)
    lines = [re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', line)).strip() for line in text.splitlines()]
    lines = [line for line in lines if line]
    return {'url': url, 'bytes': len(text), 'head': lines[:8], 'tail': lines[-3:]}


def london_air():
    import pandas as pd
    import rdata
    url=f'https://uk-air.defra.gov.uk/openair/R_data/MY1_{NOW.year}.RData'
    objects=rdata.read_rda(io.BytesIO(get(url)))
    frames=[value for value in objects.values() if isinstance(value,pd.DataFrame)]
    frame=next(value for value in frames if 'date' in value and 'no2' in value)
    dates=pd.to_datetime(frame['date'],utc=True)
    values=pd.to_numeric(frame['no2'],errors='coerce')
    points={moment.to_pydatetime():float(value) for moment,value in zip(dates,values,strict=True) if pd.notna(value)}
    return {'url':url,**summary(points)}


def geomagnetism():
    points={}
    for month in [START.strftime('%Y%m'), NOW.strftime('%Y%m')]:
        text=get(f'https://wdc.kugi.kyoto-u.ac.jp/dst_realtime/{month}/dst{month[2:]}.for.request').decode('ascii')
        for line in text.splitlines():
            if not line.startswith('DST') or len(line)<120:
                continue
            day=datetime(2000+int(line[3:5]),int(line[5:7]),int(line[8:10]),tzinfo=UTC)
            base=int(line[16:20])*100
            for hour in range(24):
                value=int(line[20+hour*4:24+hour*4])
                if value!=9999:
                    points[day+timedelta(hours=hour)]=base+value
    return summary(points)


class Rows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows=[]
        self.row=None
        self.cell=None

    def handle_starttag(self,tag,attrs):
        if tag=='tr':
            self.row=[]
        if tag in ('td','th') and self.row is not None:
            self.cell=''

    def handle_data(self,value):
        if self.cell is not None:
            self.cell+=value

    def handle_endtag(self,tag):
        if tag in ('td','th') and self.cell is not None:
            self.row.append(self.cell.strip())
            self.cell=None
        if tag=='tr' and self.row:
            self.rows.append(self.row)
            self.row=None


def tokyo_rain():
    zone=timezone(timedelta(hours=9))
    day=START.astimezone(zone).date()
    final_day=NOW.astimezone(zone).date()
    points={}
    sample=[]
    while day<=final_day:
        url='https://ds.data.jma.go.jp/stats/etrn/view/hourly_s1.php?'+urlencode({'prec_no':'44','block_no':'47662','year':day.year,'month':day.month,'day':day.day,'view':''})
        parser=Rows()
        parser.feed(get(url).decode('utf-8'))
        if not sample:
            sample=parser.rows[:4]
        for row in parser.rows:
            if len(row)<5 or not re.fullmatch(r'[0-9]{1,2}',row[0]):
                continue
            hour=int(row[0])
            if not 1<=hour<=24:
                continue
            cell=row[3]
            # JMA's '--' means no precipitation phenomenon, unlike missing/flagged data.
            if cell=='--':
                value=0.0
            elif re.fullmatch(r'[0-9]+(?:\.[0-9]+)?',cell):
                value=float(cell)
            else:
                continue
            instant=(datetime.combine(day,datetime.min.time(),zone)+timedelta(hours=hour-1)).astimezone(UTC)
            points[instant]=value
        day+=timedelta(days=1)
        time.sleep(.1)
    return {'headerSample':sample,**summary(points)}


def inspect(item):
    name, function = item
    try:
        result = {'name': name, 'ok': True, **function()}
    except Exception as error:  # noqa: BLE001 - source failures are assessment results, isolated per provider.
        result = {'name': name, 'ok': False, 'error': type(error).__name__, 'detail': str(error)[:250]}
    print('::notice title=Hourly source assessment::'+json.dumps(result, ensure_ascii=True), flush=True)
    return result


def main():
    candidates = [('English Wikipedia pageviews', wikipedia), ('Berlin Tempelhof air temperature', temperature), ('San Francisco sea level', sea_level), ('Global M4+ earthquakes', earthquakes), ('Great Britain carbon intensity', carbon), ('Ethereum dollar hourly close', ethereum), ('Colorado River at Lees Ferry', colorado), ('London Marylebone Road NO2', london_air), ('Kyoto hourly Dst', geomagnetism), ('Tokyo hourly rainfall', tokyo_rain), ('Hamburg Fuhlsbuettel wind speed', wind)]
    with ThreadPoolExecutor(max_workers=5) as pool:
        result = list(pool.map(inspect, candidates))
    with open('/tmp/hourly-source-assessment.json', 'w') as handle:
        json.dump({'checkedAt': NOW.isoformat(), 'sources': result}, handle, indent=2)


if __name__ == '__main__':
    main()
