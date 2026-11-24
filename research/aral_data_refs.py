from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen,Request
import json
p=Path('research/samples')
sources={
'essd':'https://essd.copernicus.org/articles/12/1141/2020/',
'hydrometadata':'https://hydroweb.next.theia-land.fr/api/catalog/stac/collections/HYDROWEB_LAKES_RESEARCH',
'cawater_ru':'http://www.cawater-info.net/aral/data/index_e.htm',
'g-realm-aral':'https://ipad.fas.usda.gov/cropexplorer/global_reservoir/gr_regional_chart.aspx?regionid=casia&reservoir_name=Aral',
'yahoo': 'https://www.usgs.gov/landsat-missions/landsat-collection-2-quality-assessment-bands',
}
def fetch(pair):
 k,u=pair
 try:
  with urlopen(Request(u,headers={'User-Agent':'onetil.de Aral Sea atlas'}),timeout=14) as r:
   b=r.read(1500000);(p/k).write_bytes(b);return k,r.status,r.url,len(b)
 except Exception as e:return k,str(e)
with ThreadPoolExecutor(max_workers=5) as pool:r=list(pool.map(fetch,sources.items()))
(p/'refs.json').write_text(json.dumps(r,indent=2))
