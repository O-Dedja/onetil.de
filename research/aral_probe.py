from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.parse import urlencode
import json

out = Path("research/samples")
out.mkdir(exist_ok=True)
sources={
 'nasa':'https://earthobservatory.nasa.gov/world-of-change/AralSea',
 'science':'https://science.nasa.gov/earth/earth-observatory/world-of-change/aral-sea/',
 'worldbank':'https://www.worldbank.org/en/results/2005/09/01/saving-a-corner-of-the-aral-sea',
 'dahiti':'https://dahiti.dgfi.tum.de/en/',
 'dahiti_search':'https://dahiti.dgfi.tum.de/en/targets/',
 'hydrate':'https://hydroweb.next.theia-land.fr/api/catalog/collections/HYDROWEB_LAKES_OPE/items?bbox=57.4,43.45,62.0,46.9&limit=100',
 'hydro':'https://hydroweb.next.theia-land.fr/api/catalog/stac/collections/HYDROWEB_LAKES_OPE/items?bbox=57.4,43.45,62.0,46.9&limit=100',
 'hydro_r':'https://hydroweb.next.theia-land.fr/api/catalog/stac/collections/HYDROWEB_LAKES_RESEARCH/items?bbox=57.4,43.45,62.0,46.9&limit=100',
 'cawater':'https://www.cawater-info.net/aral/data/index_e.htm',
 'cawater_water':'https://www.cawater-info.net/aral/data/water.htm',
 'cawater_levels':'https://www.cawater-info.net/aral/data/aral-db_e.htm',
 'g-realm':'https://ipad.fas.usda.gov/cropexplorer/global_reservoir/',
 'openalex':'https://api.openalex.org/works?search=Aral%20Sea%20bathymetry%20satellite%20altimetry&per_page=15',
 'datacite':'https://api.datacite.org/dois?query=Aral+Sea+bathymetry&page%5Bsize%5D=14',
 'pc':'https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=landsat-c2-l2&bbox=57.4,43.45,62.0,46.9&datetime=1987-07-01T00:00:00Z/1987-09-30T00:00:00Z&limit=30',
 'pcnew':'https://planetarycomputer.microsoft.com/api/stac/v1/search?collections=landsat-c2-l2&bbox=57.4,43.45,62.0,46.9&datetime=2026-09-01T00:00:00Z/2026-11-24T00:00:00Z&limit=30',
 'snapshot.jpg':'https://wvs.earthdata.nasa.gov/api/v1/snapshot?' + urlencode({'REQUEST':'GetSnapshot','TIME':'2026-11-22','BBOX':'43.42,57.42,46.93,62.15','CRS':'EPSG:4326','LAYERS':'MODIS_Terra_CorrectedReflectance_TrueColor','WRAP':'day','FORMAT':'image/jpeg','WIDTH':850,'HEIGHT':850}),
 'swot':'https://podaac.jpl.nasa.gov/dataset/SWOT_L2_HR_LakeSP_D',
}
def fetch(pair):
 k,u=pair
 try:
  req=Request(u,headers={'User-Agent':'onetil.de (https://onetil.de) Aral Sea source research'})
  with urlopen(req,timeout=22) as r:
   b=r.read(4000000); (out/k).write_bytes(b); return (k,r.status,r.url,len(b))
 except Exception as ex:return (k,str(ex))
with ThreadPoolExecutor(max_workers=9) as p: results=list(p.map(fetch,sources.items()))
(out/"summary.json").write_text(json.dumps(results,indent=2))
print(results)
