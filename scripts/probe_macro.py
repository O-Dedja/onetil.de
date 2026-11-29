from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

eurostat = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/'
ecb = 'https://data-api.ecb.europa.eu/service/data/'
fred = 'https://fred.stlouisfed.org/graph/fredgraph.csv'
monthly = '&geo=EA21&geo=EA20&geo=DE&sinceTimePeriod=2018-01'
urls = {
    'de10y-bbk': 'https://api.statistiken.bundesbank.de/rest/download/BBK01/WT1010?format=csv&startPeriod=2018-01-01&lang=en',
    'eurgbp': f'{ecb}EXR/D.GBP.EUR.SP00.A?format=csvdata&startPeriod=2018-01-01',
    'eurjpy': f'{ecb}EXR/D.JPY.EUR.SP00.A?format=csvdata&startPeriod=2018-01-01',
    'eurchf': f'{ecb}EXR/D.CHF.EUR.SP00.A?format=csvdata&startPeriod=2018-01-01',
    'treasury': 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv',
    'treasury-history': 'https://home.treasury.gov/system/files/276/yield-curve-rates-1990-2023.csv',
    'fed': 'https://www.federalreserve.gov/datadownload/Output.aspx?rel=H15&filetype=csv&label=include&layout=seriescolumn&lastobs=3000',
    'bls-cpi': 'https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0?startyear=2025&endyear=2026',
    'bls-job': 'https://api.bls.gov/publicAPI/v2/timeseries/data/CES0000000001?startyear=2025&endyear=2026',
    'bls-pr': 'https://download.bls.gov/pub/time.series/cu/cu.data.1.AllItems',
    'bls-pay': 'https://download.bls.gov/pub/time.series/ce/ce.data.0.AllCESSeries',
    'bea-gdp': 'https://apps.bea.gov/national/Release/XLS/Section1All_xls.xlsx',
    'bea-gdp-csv': 'https://apps.bea.gov/national/Release/TXT/Section1All_csv.zip',
    'eia-oil': 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=pet&s=rbrte&f=d',
    'eia-oil-old': 'https://www.eia.gov/dnav/pet/hist_xls/RBRTEd.xls',
    'fred-alt': 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10',
    'eia-claims': 'https://oui.doleta.gov/unemploy/claims.asp',
    'oecd-us': f'{eurostat}namq_10_gdp?lang=EN&freq=Q&unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ&geo=US&sinceTimePeriod=2018-Q1',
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
