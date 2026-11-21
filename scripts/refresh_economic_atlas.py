"""Refresh the published, period-aligned observations behind the economic atlas."""
import csv
import io
import json
import math
import re
import sys
import time
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

OUT = Path(__file__).resolve().parents[1] / "web/public/studies/economic-indicators.json"
# ISO alpha-2 (BIS), alpha-3 (World Bank) and numeric (Natural Earth).
ECONOMIES = [
    ("AR","ARG","032","Argentina"), ("AU","AUS","036","Australia"), ("BR","BRA","076","Brazil"),
    ("CA","CAN","124","Canada"), ("CL","CHL","152","Chile"), ("CN","CHN","156","China"),
    ("CO","COL","170","Colombia"), ("CZ","CZE","203","Czechia"), ("EG","EGY","818","Egypt"),
    ("FR","FRA","250","France"), ("DE","DEU","276","Germany"), ("IN","IND","356","India"),
    ("ID","IDN","360","Indonesia"), ("IT","ITA","380","Italy"), ("JP","JPN","392","Japan"),
    ("KE","KEN","404","Kenya"), ("MY","MYS","458","Malaysia"), ("MX","MEX","484","Mexico"),
    ("NZ","NZL","554","New Zealand"), ("NG","NGA","566","Nigeria"), ("NO","NOR","578","Norway"),
    ("PL","POL","616","Poland"), ("SA","SAU","682","Saudi Arabia"), ("ZA","ZAF","710","South Africa"),
    ("KR","KOR","410","South Korea"), ("ES","ESP","724","Spain"), ("SE","SWE","752","Sweden"),
    ("CH","CHE","756","Switzerland"), ("TH","THA","764","Thailand"), ("TR","TUR","792","Türkiye"),
    ("GB","GBR","826","United Kingdom"), ("US","USA","840","United States"),
]
WDI = {"growth": "NY.GDP.MKTP.KD.ZG", "jobs": "SL.UEM.TOTL.ZS"}
BIS = {"prices": "WS_LONG_CPI", "rates": "WS_CBPOL"}


def download(url):
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "onetil.de/1.0 (+https://onetil.de)"})
            with urlopen(req, timeout=50) as response:
                return response.read()
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def wdi(code, year):
    countries = ";".join(row[1] for row in ECONOMIES)
    url = f"https://api.worldbank.org/v2/country/{countries}/indicator/{code}?source=2&format=json&date={year-11}:{year-1}&per_page=1000"
    meta, rows = json.loads(download(url))
    if int(meta["pages"]) != 1 or len(rows) != int(meta["total"]):
        raise ValueError("Incomplete World Bank response")
    ids = {iso3: iso2 for iso2, iso3, _, _ in ECONOMIES}
    values = {}
    for row in rows:
        if row["indicator"]["id"] != code:
            raise ValueError("Unexpected indicator")
        key, period, value = ids[row["countryiso3code"]], row["date"], row["value"]
        if value is not None and year-11 <= int(period) < year and math.isfinite(value):
            values.setdefault(key, {})[period] = value
    return values


def bis(flow, now):
    url = f"https://data.bis.org/static/bulk/{flow}_csv_col.zip"
    with zipfile.ZipFile(io.BytesIO(download(url))) as archive:
        name = next(n for n in archive.namelist() if n.lower().endswith(".csv"))
        with archive.open(name) as stream:
            reader = csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig"))
            fields = reader.fieldnames or []
            print("::notice::", flow, "columns", fields[:14], "last", fields[-2:], flush=True)
            values = {}
            ids = {row[0] for row in ECONOMIES}
            for i, row in enumerate(reader):
                if i < 2:
                    print("::notice::", flow, "dimensions", [str(row[k])[:90] for k in fields[:10]], flush=True)
                dims = {k.upper().split(":")[0].strip(): (v or "").split(":")[0].strip() for k,v in row.items() if k and not k[:1].isdigit()}
                if dims.get("FREQUENCY", dims.get("FREQ")) != "M":
                    continue
                region = dims.get("REFERENCE AREA", dims.get("REF_AREA"))
                if region not in ids and region != "XM":
                    continue
                if flow == "WS_LONG_CPI" and dims.get("UNIT OF MEASURE", dims.get("UNIT_MEASURE")) != "771":
                    continue
                series = {}
                for period, value in row.items():
                    if period and re.fullmatch(r"\d{4}-\d{2}", period) and str(now.year-11) <= period < now.strftime("%Y-%m"):
                        if value and value.strip() not in ("", "NaN", "..."):
                            number = float(value)
                            if math.isfinite(number):
                                series[period] = number
                if series:
                    if region in values:
                        raise ValueError(f"Ambiguous monthly series for {region}")
                    values[region] = series
            if flow == "WS_CBPOL" and "XM" in values:
                for member in ("DE","ES","FR","IT"):
                    # Members share the ECB rate throughout the displayed window.
                    values[member] = values["XM"]
            values.pop("XM", None)
            return values


def main():
    now = datetime.now(UTC)
    snapshot = json.loads(OUT.read_text()) if OUT.exists() else {"indicators": {}}
    snapshot["economies"] = [{"id": a, "mapId": n, "name": name} for a, _, n, name in ECONOMIES]
    failed = []
    for key, code in (WDI | BIS).items():
        try:
            series = wdi(code, now.year) if key in WDI else bis(code, now)
            if len(series) < len(ECONOMIES)//2:
                raise ValueError(f"Only {len(series)} economies returned")
            snapshot["indicators"][key] = {"checked": now.isoformat(), "series": series, "retained": False}
            print(key, len(series), max(max(s) for s in series.values()), flush=True)
        except Exception as exc:
            print(f"::warning::{key}: {exc}", flush=True)
            if key in snapshot["indicators"]:
                snapshot["indicators"][key]["retained"] = True
            failed.append(key)
    if snapshot["indicators"]:
        snapshot["checked"] = now.isoformat()
        OUT.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n")
    return bool(failed)


if __name__ == "__main__":
    sys.exit(main())
