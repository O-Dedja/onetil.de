import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen,Request
from concurrent.futures import ThreadPoolExecutor
p=Path('research/samples')
sources={'bathy':'https://doi.pangaea.de/10.1594/PANGAEA.694002?format=textfile','bathy_east':'https://doi.pangaea.de/10.1594/PANGAEA.855779?format=textfile','bathy_page':'https://doi.pangaea.de/10.1594/PANGAEA.694002','bathy_east_page':'https://doi.pangaea.de/10.1594/PANGAEA.855779','pangaea_meta':'https://api.datacite.org/dois/10.1594/pangaea.694002','grel':'https://ipad.fas.usda.gov/cropexplorer/global_reservoir/Default.aspx','dahiti_aral':'https://dahiti.dgfi.tum.de/en/products/water-level-altimetry/'}
h=json.loads((p/'hydro_r').read_text())
for f in h['features']:
 name,d=next(iter(f['assets'].items()));sources[name]=d['href']
for dates,k in [('1989-06-15T00:00:00Z/1989-10-01T00:00:00Z','pc1989'),('2026-06-15T00:00:00Z/2026-10-01T00:00:00Z','pc2026')]:
 sources[k]='https://planetarycomputer.microsoft.com/api/stac/v1/search?'+urlencode({'collections':'landsat-c2-l2','bbox':'57.4,43.45,62.0,46.9','datetime':dates,'limit':100})
item=json.loads((p/'pcnew').read_text())['features'][1]
asset=item['assets']['red']['href']
sources['pcsig']='https://planetarycomputer.microsoft.com/api/sas/v1/sign?'+urlencode({'href':asset})
def f(pair):
 k,url=pair
 try:
  with urlopen(Request(url,headers={'User-Agent':'onetil.de Aral Sea atlas'}),timeout=20) as r:
   data=r.read(3000000); (p/k).write_bytes(data); return k,r.status,r.url.split('?')[0],len(data)
 except Exception as e:return k,str(e)
with ThreadPoolExecutor(max_workers=12) as pool:results=list(pool.map(f,sources.items()))
(p/'extra.json').write_text(json.dumps(results,indent=2))
