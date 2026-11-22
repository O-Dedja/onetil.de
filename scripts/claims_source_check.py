from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import urllib.request as u, time
base='https://fred.stlouisfed.org/graph/fredgraph.csv?id='
urls={'fredICSA':base+'ICSA','fredCCSA':base+'CCSA','fredpair':base+'ICSA,CCSA','fredtext':'https://fred.stlouisfed.org/data/ICSA.txt','dol':'https://oui.doleta.gov/unemploy/csv/ar539.csv','dolreport':'https://oui.doleta.gov/unemploy/claims.asp','dbn':'https://api.db.nomics.world/v22/series/FRED/ICSA?observations=1','settled':'https://api.elections.kalshi.com/trade-api/v2/markets?series_ticker=KXJOBLESSCLAIMS&status=settled&limit=2'}
def work(kv):
 k,url=kv;t=time.monotonic()
 try:
  with u.urlopen(u.Request(url,headers={'User-Agent':'onetil.de source research (https://onetil.de)'}),timeout=55) as r: 
   b=r.read(600000);Path('research/sources/'+k).write_bytes(b)
  result=f'bytes {len(b)}'
 except Exception as e:result=str(e)
 return f'{k}: {result} after {time.monotonic()-t:.1f}s'
with ThreadPoolExecutor(max_workers=10) as pool: out=list(pool.map(work,urls.items()))
Path('research/claims-results.txt').write_text('\n'.join(out))
