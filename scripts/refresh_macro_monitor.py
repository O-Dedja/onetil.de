"""Publish observed macro series and a compact index for the study."""
import argparse
import csv
import hashlib
import io
import json
import math
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DESTINATION = ROOT / "web/public/studies/macro-monitor"
START = "2018-01-01"
ECB = "https://data-api.ecb.europa.eu/service/data/"
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
BLS = "https://api.bls.gov/publicAPI/v2/timeseries/data/"
TREASURY = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates"
EIA = "https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=pet&s=rbrte&f=d"
PLACES = "&geo=EA21&geo=DE"
MINIMUM = {"daily": 275, "weekly": 80, "monthly": 40, "quarterly": 16}


@dataclass(frozen=True)
class Series:
    id: str
    name: str
    region: str
    frequency: str
    unit: str
    precision: int
    feed: str
    column: str
    source: str
    source_url: str
    note: str
    move: str
    lag: int
    transform: str = ""


def ecb(id, name, region, unit, precision, key, note, move):
    dataset, key = key.split("/")
    return Series(id, name, region, "daily", unit, precision, id, "OBS_VALUE",
                  "ECB Data Portal", f"https://data.ecb.europa.eu/data/datasets/{dataset}/{dataset}.{key}",
                  note, move, 7)


def euro(id, name, geo, unit, precision, feed, table, note, move, lag, frequency="monthly"):
    return Series(id, name, {"EA21": "Euro area", "DE": "Germany"}[geo], frequency, unit, precision,
                  feed, geo, "Eurostat", f"https://ec.europa.eu/eurostat/databrowser/view/{table}/default/table?lang=en",
                  note, move, lag)


def treasury(id, name, key, unit, note):
    return Series(id, name, "United States", "daily", unit, 2, "treasury", key,
                  "US Treasury", f"{TREASURY}/TextView?type=daily_treasury_yield_curve",
                  note, "bps", 7)


def bls(id, name, unit, precision, key, note, move, transform=""):
    return Series(id, name, "United States", "monthly", unit, precision, id, key,
                  "US Bureau of Labor Statistics", f"https://data.bls.gov/timeseries/{key}",
                  note, move, 45, transform)


ECB_SERIES = {
    "eurusd": "EXR/D.USD.EUR.SP00.A",
    "eurgbp": "EXR/D.GBP.EUR.SP00.A",
    "eurjpy": "EXR/D.JPY.EUR.SP00.A",
    "ea10y": "YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_10Y",
}

SERIES = [
    ecb("eurusd", "Euro / US dollar", "Euro area", "USD per EUR", 4, ECB_SERIES["eurusd"],
        "ECB reference rate. An increase means one euro buys more US dollars.", "percent"),
    ecb("eurgbp", "Euro / pound sterling", "Euro area", "GBP per EUR", 4, ECB_SERIES["eurgbp"],
        "ECB reference rate. An increase means one euro buys more pounds.", "percent"),
    ecb("eurjpy", "Euro / Japanese yen", "Euro area", "JPY per EUR", 2, ECB_SERIES["eurjpy"],
        "ECB reference rate. An increase means one euro buys more yen.", "percent"),
    ecb("ea10y", "Euro-area 10-year yield", "Euro area", "%", 2, ECB_SERIES["ea10y"],
        "ECB estimate of the 10-year spot yield from its basket of AAA-rated euro-area government bonds.", "bps"),
    treasury("us10y", "US 10-year yield", "10 Yr", "%",
             "Ten-year yield at constant maturity from the US Treasury par yield curve."),
    treasury("us-curve", "US 10-year minus 2-year yield", "spread", "pp",
             "The gap between the 10-year and 2-year Treasury yields. A negative spread means the shorter yield is higher."),
    Series("brent", "Brent crude oil", "Global", "daily", "USD / barrel", 2, "eia-oil", "Brent",
           "US Energy Information Administration", EIA,
           "Europe Brent spot price. The EIA may publish several trading days together.", "percent", 12),
    bls("us-jobs", "US nonfarm payrolls", "thousand jobs", 0, "CES0000000001",
        "Total nonfarm payroll employment, seasonally adjusted. The change shows net jobs added or lost over the month.", "absolute"),
    bls("us-prices", "US consumer inflation", "%", 2, "CUUR0000SA0",
        "All-items CPI compared with the same month a year earlier, calculated from the unadjusted index.", "pp", "year-on-year"),
    euro("ea-prices", "Euro-area consumer inflation", "EA21", "%", 1, "inflation-v2", "prc_hicp_minr",
         "All-items HICP compared with the same month a year earlier, for the 21-country euro area.", "pp", 42),
    euro("de-prices", "German consumer inflation", "DE", "%", 1, "inflation-v2", "prc_hicp_minr",
         "Germany’s harmonised all-items consumer price index compared with the same month a year earlier.", "pp", 42),
    euro("ea-jobs", "Euro-area unemployment", "EA21", "%", 1, "labor-total", "une_rt_m",
         "Seasonally adjusted unemployment rate, ages 15 to 74.", "pp", 48),
    euro("de-industry", "German industrial production", "DE", "index (2021 = 100)", 1, "industry", "sts_inpr_m",
         "Industry excluding construction. The production index is seasonally and calendar adjusted.", "percent", 60),
    euro("ea-gdp", "Euro-area real GDP growth", "EA21", "%", 2, "eu-gdp", "namq_10_gdp",
         "Growth from the previous quarter, seasonally and calendar adjusted.", "pp", 60, "quarterly"),
    euro("de-gdp", "German real GDP growth", "DE", "%", 2, "eu-gdp", "namq_10_gdp",
         "Growth from the previous quarter, seasonally and calendar adjusted.", "pp", 60, "quarterly"),
]


def feeds(year):
    return {
        **{id: f"{ECB}{key}?format=csvdata&startPeriod={START}" for id, key in ECB_SERIES.items()},
        **{f"treasury-{y}": f"{TREASURY}/daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv"
           for y in range(max(2024, year - 4), year + 1)},
        **{series.id: f"{BLS}{series.column}?startyear={max(2018, year - 9)}&endyear={year}"
           for series in SERIES if series.source == "US Bureau of Labor Statistics"},
        "eia-oil": EIA,
        "inflation-v2": f"{EUROSTAT}prc_hicp_minr?lang=EN&freq=M&unit=RCH_A&coicop18=TOTAL{PLACES}&sinceTimePeriod=2018-01",
        "labor-total": f"{EUROSTAT}une_rt_m?lang=EN&freq=M&unit=PC_ACT&sex=T&age=TOTAL&s_adj=SA{PLACES}&sinceTimePeriod=2018-01",
        "industry": f"{EUROSTAT}sts_inpr_m?lang=EN&freq=M&unit=I21&s_adj=SCA&nace_r2=B-D{PLACES}&sinceTimePeriod=2018-01",
        "eu-gdp": f"{EUROSTAT}namq_10_gdp?lang=EN&freq=Q&unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ{PLACES}&sinceTimePeriod=2018-Q1",
    }


def ordinal(period, frequency):
    year = int(period[:4])
    month = int(period[5:7])
    return year * (4 if frequency == "quarterly" else 12) + ((month - 1) // 3 if frequency == "quarterly" else month - 1)


def period_date(label):
    if "-Q" in label:
        return f"{label[:4]}-{1 + 3 * (int(label[-1]) - 1):02d}-01"
    return f"{label}-01" if len(label) == 7 else label


def period_end(period, frequency):
    start = date.fromisoformat(period)
    if frequency not in {"monthly", "quarterly"}:
        return period
    month = start.year * 12 + start.month - 1 + (3 if frequency == "quarterly" else 1)
    return date.fromordinal(date(month // 12, month % 12 + 1, 1).toordinal() - 1).isoformat()


def finite(raw):
    if raw in {"", ".", ":", "-", None}:
        return None
    value = float(raw)
    if not math.isfinite(value):
        raise ValueError("non-finite observation")
    return value


def eurostat_points(payload, geo):
    result = json.loads(payload)
    keys, sizes = result["id"], result["size"]
    time_dim, geo_dim = keys.index("time"), keys.index("geo")
    dims = [result["dimension"][key]["category"]["index"] for key in keys]
    for dimension, size in enumerate(sizes):
        if dimension not in (geo_dim, time_dim) and size != 1:
            raise ValueError(f"ambiguous dimension {keys[dimension]}")
    values = result["value"]
    for label, slot in dims[time_dim].items():
        flat = 0
        for i, size in enumerate(sizes):
            index = dims[geo_dim][geo] if i == geo_dim else slot if i == time_dim else 0
            flat = flat * size + index
        value = values.get(str(flat)) if isinstance(values, dict) else values[flat]
        yield period_date(label), finite(value)


def csv_points(payload, column):
    reader = csv.DictReader(io.StringIO(payload))
    dates = next((key for key in ("TIME_PERIOD", "observation_date", "DATE") if key in (reader.fieldnames or [])), None)
    if not dates or column not in reader.fieldnames:
        raise ValueError(f"missing expected CSV columns for {column}")
    for row in reader:
        if row.get(dates):
            yield period_date(row[dates]), finite(row[column])


def bls_points(payload, column):
    result = json.loads(payload)
    if result.get("status") != "REQUEST_SUCCEEDED":
        raise ValueError("BLS request failed")
    series = next(series for series in result["Results"]["series"] if series["seriesID"] == column)
    for row in series["data"]:
        month = int(row["period"][1:])
        if row["period"].startswith("M") and 1 <= month <= 12:
            yield f"{row['year']}-{month:02d}-01", finite(row["value"])


def treasury_points(payloads, column):
    for payload in payloads:
        reader = csv.DictReader(io.StringIO(payload))
        if not {"Date", "10 Yr", "2 Yr"}.issubset(reader.fieldnames or []):
            raise ValueError("unexpected US Treasury columns")
        for row in reader:
            day = datetime.strptime(row["Date"], "%m/%d/%Y").date().isoformat()
            value = finite(row["10 Yr"])
            if column == "spread":
                short = finite(row["2 Yr"])
                value = round(value - short, 8) if value is not None and short is not None else None
            yield day, value


class BrentTable(HTMLParser):
    week = re.compile(r"^(\d{4} [A-Za-z]{3}- *\d{1,2}) to ")

    def __init__(self):
        super().__init__()
        self.cells = None
        self.in_cell = False
        self.points = []

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cells = []
            self.in_cell = False
        if tag == "td" and self.cells is not None:
            self.cells.append("")
            self.in_cell = True

    def handle_data(self, data):
        if self.in_cell and self.cells:
            self.cells[-1] += data

    def handle_endtag(self, tag):
        if tag == "td":
            self.in_cell = False
        if tag == "tr" and self.cells:
            week = self.week.match(self.cells[0].strip())
            if week and len(self.cells) == 6:
                start = datetime.strptime(re.sub(r"- +", "-", week[1]), "%Y %b-%d").date()
                if start.weekday() != 0:
                    raise ValueError("unexpected Brent week start")
                for offset, raw in enumerate(self.cells[1:]):
                    day = (start + timedelta(days=offset)).isoformat()
                    if day >= START:
                        self.points.append((day, finite(raw.strip())))
            self.cells, self.in_cell = None, False


def observations(series, payload, today):
    if series.feed == "treasury":
        parsed = treasury_points(payload, series.column)
    elif series.feed == "eia-oil":
        table = BrentTable()
        table.feed(payload)
        parsed = table.points
    elif series.column in {"EA21", "DE"}:
        parsed = eurostat_points(payload, series.column)
    elif series.source == "US Bureau of Labor Statistics":
        parsed = bls_points(payload, series.column)
    else:
        parsed = csv_points(payload, series.column)
    points = {}
    for period, value in parsed:
        date.fromisoformat(period)
        if value is None or period > today:
            continue
        if period in points:
            raise ValueError(f"duplicate observation {period}")
        points[period] = value

    raw_latest = max(points, default=None)
    if series.transform:
        offset = 12
        keyed = {ordinal(period, series.frequency): value for period, value in points.items()}
        transformed = {}
        for period, value in points.items():
            earlier = keyed.get(ordinal(period, series.frequency) - offset)
            if earlier is not None and earlier > 0:
                transformed[period] = round(100 * (value / earlier - 1), 6)
        points = transformed
    if len(points) < MINIMUM[series.frequency]:
        raise ValueError(f"only {len(points)} observations")
    return sorted(points.items()), raw_latest


def change(series, end, start):
    if series.frequency == "daily" and (date.fromisoformat(end[0]) - date.fromisoformat(start[0])).days > 12:
        return None
    if series.frequency == "weekly" and (date.fromisoformat(end[0]) - date.fromisoformat(start[0])).days != 7:
        return None
    if series.frequency in {"monthly", "quarterly"} and ordinal(end[0], series.frequency) - ordinal(start[0], series.frequency) != 1:
        return None
    if series.move == "percent":
        return round(100 * (end[1] / start[1] - 1), 8) if start[1] > 0 else None
    return round((end[1] - start[1]) * (100 if series.move == "bps" else 1), 8)


def summarize(series, points, raw_latest, previous, today, digest):
    window = 5 if series.frequency == "daily" else 1
    latest, earlier = points[-1], points[-1 - window]
    move = change(series, latest, earlier)
    baseline = []
    if series.frequency == "daily":
        # Comparison windows end no later than the start of the current move.
        for i in range(window, len(points) - window):
            historical = change(series, points[i], points[i - window])
            if historical is not None:
                baseline.append(abs(historical))
    baseline = baseline[-252:]
    percentile = None
    if move and len(baseline) == 252:
        magnitude = abs(move)
        percentile = round(100 * sum(1 if value < magnitude else .5 if value == magnitude else 0
                                   for value in baseline) / len(baseline), 1)

    first_seen = previous.get("firstSeenOn")
    if previous and latest[0] > previous["date"]:
        first_seen = today
    return {
        "id": series.id, "name": series.name, "region": series.region,
        "frequency": series.frequency, "unit": series.unit, "precision": series.precision,
        "source": series.source, "sourceUrl": series.source_url, "note": series.note,
        "date": latest[0], "inputDate": raw_latest, "periodEnd": period_end(latest[0], series.frequency), "value": latest[1],
        "earlier": earlier[0] if move is not None else None, "change": move,
        "changeUnit": {"bps": "bp", "pp": "pp", "percent": "%", "absolute": series.unit}[series.move],
        "percentile": percentile, "checkedOn": today, "firstSeenOn": first_seen,
        "lagDays": series.lag, "sourceOk": True, "digest": digest,
        "preview": points[-45:] if series.frequency == "daily" else points[-16:],
    }


def download(item, responses):
    key, url = item
    try:
        if responses:
            return key, (responses / key).read_text(encoding="utf-8-sig")
        request = Request(url, headers={"User-Agent": "onetil.de macro monitor"})
        with urlopen(request, timeout=30) as response:
            return key, response.read(5_000_001).decode("utf-8-sig")
    except (OSError, UnicodeError) as error:
        print(f"{key}: {error}", file=sys.stderr)
        return key, None


def write(path, value):
    if not path.exists() or path.read_text() != value:
        temp = path.with_suffix(".tmp")
        temp.write_text(value, encoding="utf-8")
        temp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--responses", type=Path, help="Previously downloaded responses from the same public feeds")
    args = parser.parse_args()
    now = datetime.now(timezone.utc).date()
    as_of = now.isoformat()
    index_file = DESTINATION / "snapshot.json"
    previous = json.loads(index_file.read_text()) if index_file.exists() else {"series": []}
    prior = {entry["id"]: entry for entry in previous["series"]}
    inputs = feeds(now.year)
    with ThreadPoolExecutor(max_workers=8) as pool:
        payloads = dict(pool.map(lambda item: download(item, args.responses), inputs.items()))
    rows, files, failed = [], {}, []
    for series in SERIES:
        try:
            required = [key for key in inputs if key.startswith("treasury-")] if series.feed == "treasury" else [series.feed]
            bodies = [payloads[key] for key in required]
            if any(not body or len(body) > 5_000_000 for body in bodies):
                raise ValueError("feed unavailable or unexpectedly large")
            payload = bodies if series.feed == "treasury" else bodies[0]
            points, raw_latest = observations(series, payload, as_of)
            old = prior.get(series.id, {})
            if old and points[-1][0] < old["date"]:
                raise ValueError("feed ends before the saved reading")
            buffer = io.StringIO()
            csv.writer(buffer, lineterminator="\n").writerows([("date", "value"), *points])
            content = buffer.getvalue()
            digest = hashlib.sha256(content.encode()).hexdigest()
            rows.append(summarize(series, points, raw_latest, old, as_of, digest))
            files[series.id] = content
            print(f"{series.id}: {len(points)} readings through {points[-1][0]}")
        except (ValueError, KeyError, TypeError, IndexError, StopIteration, csv.Error) as error:
            failed.append(series.id)
            print(f"{series.id}: {error}", file=sys.stderr)
            if series.id in prior:
                rows.append({**prior[series.id], "sourceOk": False})

    if len(rows) != len(SERIES):
        raise SystemExit("Initial publication requires every configured series")
    DESTINATION.mkdir(parents=True, exist_ok=True)
    for id, content in files.items():
        write(DESTINATION / f"{id}.csv", content)
    checked_on = as_of if len(failed) < len(SERIES) else previous["checkedOn"]
    write(index_file, json.dumps({"checkedOn": checked_on, "series": rows}, separators=(",", ":"), ensure_ascii=False) + "\n")
    if failed:
        raise SystemExit(f"Retained saved data for {', '.join(failed)}")


if __name__ == "__main__":
    main()
