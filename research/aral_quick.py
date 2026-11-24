import json, traceback
from pathlib import Path
from time import monotonic
import refresh_aral_sea as a
from concurrent.futures import ThreadPoolExecutor

a.OUTPUT.mkdir(parents=True,exist_ok=True)
log=Path("research/samples/small-run.log")
token=a.landsat_token()
frames=[]
def worker(year):
 start=monotonic()
 try:
  frame=a.build_frame(year,token)
  return frame, f"{year}: spent {monotonic()-start:.1f}s"
 except Exception:
  return None, f"{year} failed after {monotonic()-start:.1f}s\n"+traceback.format_exc()
with ThreadPoolExecutor(max_workers=3) as pool:
 for frame,info in pool.map(worker,[1987,2014,2026]):
  with log.open("a") as f:print(info,file=f)
  if frame:frames.append(frame)
(a.OUTPUT/"small.json").write_text(json.dumps(frames,indent=2))
