from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

eurostat = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'
ecb = 'https://data-api.ecb.europa.eu/service/data/'
fred = 'https://fred.stlouisfed.org/graph/fredgraph.csv'
monthly = '&geo=EA21&geo=EA20&geo=DE&sinceTimePeriod=2018-01'
urls = {
    'eurusd': f'{ecb}EXR/D.USD.EUR.SP00.A?format=csvdata&startPeriod=2018-01-01',
    'de10y': f'{ecb}FM/B.DE.EUR.4F.BB.DE10YT_RR.YLD?format=csvdata&startPeriod=2018-01-01',
    'ecb-policy': f'{ecb}FM/B.U2.EUR.4F.KR.DFR.LEV?format=csvdata&startPeriod=2018-01-01',
    'inflation': f'{eurostat}prc_hicp_manr?lang=EN&freq=M&unit=RCH_A&coicop=CP00&coicop=TOTAL{monthly}',
    'inflation-v2': f'{eurostat}prc_hicp_minr?lang=EN&freq=M&unit=RCH_A&coicop18=TOTAL{monthly}',
    'inflation-ecb': f'{ecb}ICP/M.U2.N.000000.4.ANR?format=csvdata&startPeriod=2018-01',
    'inflation-de-ecb': f'{ecb}ICP/M.DE.N.000000.4.ANR?format=csvdata&startPeriod=2018-01',
    'labor': f'{eurostat}une_rt_m?lang=EN&freq=M&unit=PC_ACT&sex=T&age=Y15-74&s_adj=SA{monthly}',
    'industry': f'{eurostat}sts_inpr_m?lang=EN&freq=M&unit=I21&s_adj=SCA&nace_r2=B-D{monthly}',
    'eu-gdp': f'{eurostat}namq_10_gdp?lang=EN&freq=Q&unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ&geo=EA21&geo=EA20&geo=DE&sinceTimePeriod=2018-Q1',
    'fred': f'{fred}?id=DGS10,T10Y2Y,DCOILBRENTEU,ICSA,PAYEMS,CPIAUCSL,UNRATE,GDPC1&cosd=2018-01-01',
    'claims': f'{fred}?id=ICSA&cosd=2018-01-01',
    'oil': f'{fred}?id=DCOILBRENTEU&cosd=2018-01-01',
    'us-gdp': f'{fred}?id=GDPC1&cosd=2018-01-01',
    'us-jobs': f'{fred}?id=PAYEMS&cosd=2018-01-01',
    'us-prices': f'{fred}?id=CPIAUCSL,CPIAUCNS&cosd=2017-01-01',
    'us-yields': f'{fred}?id=DGS10,T10Y2Y&cosd=2018-01-01',
}

def probe(item):
    key, url = item
    try:
        with urlopen(Request(url, headers={'User-Agent':'onetil.de macro research'}), timeout=17) as response:
            raw = response.read()
        Path(f'/tmp/macro-probe/{key}').write_bytes(raw)
        print(key, len(raw), raw[:95], raw[-140:], flush=True)
    except Exception as error:
        print(key, type(error).__name__, error, flush=True)

Path('/tmp/macro-probe').mkdir(exist_ok=True)
with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(probe, urls.items()))
