import json, re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import urlopen, Request

p=Path("research/samples")
host="https://dahiti.dgfi.tum.de"
sources={
 "targets":host+"/en/search/init-autocomplete/",
 "openalex_aral":"https://api.openalex.org/works?search=Aral%20Sea%20water%20levels%20storage%20Singh%20Cr%C3%A9taux&per_page=22",
 "paper":"https://www.mdpi.com/2072-4292/7/12/15872",
 "bathyread":"https://hdl.handle.net/10013/epic.46456.d001",
}
def request(url):
 return urlopen(Request(url,headers={"User-Agent":"Mozilla/5.0 onetil.de","Accept":"*/*"}),timeout=24)
def f(pair):
 k,url=pair
 try:
  with request(url) as r:
   b=r.read(3900000); (p/k).write_bytes(b); return k,r.status,len(b)
 except Exception as e:return k,str(e)
for d in json.loads((p/'hydro_r').read_text())['features']:
 code=d['id'].split('@')[0]; name,data=next(iter(d['assets'].items())); u=urlsplit(data['href'])
 sources.update({code+'_quoted':u.scheme+'://'+u.netloc+quote(u.path)+'?'+u.query,
                 code+'_legacy1':'https://hydroweb.theia-land.fr/hydroweb/files/hydroprd_'+code+'.txt',
                 code+'_legacy2':'https://hydroweb.theia-land.fr/hydroweb/view/'+code,
                 code+'_legacy3':'https://hydroweb.theia-land.fr/hydroweb/files/'+code+'.txt',
                 code+'_cnes':'http://hydroweb.cls.fr/hydo_datav2/'+code+'.txt'})
with ThreadPoolExecutor(max_workers=12) as pool: results=list(pool.map(f,sources.items()))
try:
 targets=json.loads((p/'targets').read_text())['targets']
 matches=[(k,v) for k,v in targets.items() if 'aral' in k.lower()]
 (p/'aral_targets.json').write_text(json.dumps(matches,indent=2))
 with ThreadPoolExecutor(max_workers=8) as pool:
  results+=list(pool.map(f,[('dahiti_'+str(i),url if url.startswith('https') else host+url) for i,(_,url) in enumerate(matches[:12])]))
except Exception as e:results.append(('target search',str(e)))
(p/'depth_probe.json').write_text(json.dumps(results,indent=2))
