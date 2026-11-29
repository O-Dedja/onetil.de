from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

eurostat = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'
ecb = 'https://data-api.ecb.europa.eu/service/data/'
fred = 'https://fred.stlouisfed.org/graph/fredgraph.csv'
monthly = '&geo=EA21&geo=EA20&geo=DE&sinceTimePeriod=2018-01'
urls = {
    'de10y-daily': f'{ecb}FM/D.DE.EUR.4F.BB.DE10YT_RR.YLD?format=csvdata&startPeriod=2018-01-01',
    'ea10y': f'{ecb}YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y?format=csvdata&startPeriod=2018-01-01',
    'labor-total': f'{eurostat}une_rt_m?lang=EN&freq=M&unit=PC_ACT&sex=T&age=TOTAL&s_adj=SA&geo=EA21&geo=DE&sinceTimePeriod=2018-01',
    'labor-all': f'{eurostat}une_rt_m?lang=EN&freq=M&unit=PC_ACT&sex=T&s_adj=SA&geo=EA21&geo=DE&sinceTimePeriod=2018-01',
    'bls-prices-full': 'https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0?startyear=2018&endyear=2026',
    'bls-jobs-full': 'https://api.bls.gov/publicAPI/v2/timeseries/data/CES0000000001?startyear=2018&endyear=2026',
    'treasury-2024': 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2024/all?type=daily_treasury_yield_curve&field_tdr_date_value=2024&page&_format=csv',
    'treasury-2025': 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2025/all?type=daily_treasury_yield_curve&field_tdr_date_value=2025&page&_format=csv',
    'treasury-2026': 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv',
    'unemployment-weekly': 'https://oui.doleta.gov/unemploy/claims.asp',
    'eia-oil': 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=pet&s=rbrte&f=d',
}

def probe(item):
    key, url = item
    try:
        with urlopen(Request(url, headers={'User-Agent':'onetil.de macro research'}), timeout=17) as response:
            raw = response.read(8_000_001)
            if len(raw) > 8_000_000:
                raise ValueError("feed exceeds probe budget")
        Path(f'/tmp/macro-probe/{key}').write_bytes(raw)
        print(key, len(raw), raw[:95], raw[-140:], flush=True)
    except Exception as error:
        print(key, type(error).__name__, error, flush=True)
        Path(f"/tmp/macro-probe/{key}.error").write_text(str(error))

Path('/tmp/macro-probe').mkdir(exist_ok=True)
with ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(probe, urls.items()))
