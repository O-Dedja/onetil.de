"""Official German daily realised electricity consumption, SMARD filter 410.

Use SMARD's daily energy aggregates (MWh), converted to GWh. Dates are local
Europe/Berlin delivery dates. Today's incomplete day and null values are excluded.
"""
from __future__ import annotations

import itertools
import json
import math
from datetime import UTC, datetime, timedelta
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

BASE = "https://www.smard.de/app/chart_data/410/DE"
BERLIN = ZoneInfo("Europe/Berlin")


def load_json(url):
    with urlopen(Request(url, headers={"User-Agent": "onetil.de public data instrument"}), timeout=60) as response:
        return json.load(response)


def parse_days(rows, today, allow_zero=False):
    points = {}
    for timestamp, value in rows:
        day = datetime.fromtimestamp(timestamp / 1000, BERLIN).date()
        if day >= today or value is None:
            continue
        if not isinstance(value, (int, float)) or isinstance(value,bool) or not math.isfinite(value) or value < 0 or (value == 0 and not allow_zero):
            raise ValueError("SMARD returned an invalid daily consumption value")
        points[day.isoformat()] = {"date": day.isoformat(), "value": value / 1000}
    result = sorted(points.values(), key=lambda p: p["date"])
    if not result or (today - datetime.fromisoformat(result[-1]["date"]).date()).days > 3:
        raise ValueError("SMARD's most recent complete observation is more than three days old")
    dates = [datetime.fromisoformat(p["date"]).date() for p in result]
    if any(b-a != timedelta(days=1) for a,b in itertools.pairwise(dates)):
        raise ValueError("SMARD daily history has a gap; refusing to impute observations")
    return result


def fetch_daily(now=None, filter_id="410"):
    base = f"https://www.smard.de/app/chart_data/{filter_id}/DE"
    now = now or datetime.now(UTC)
    today = now.astimezone(BERLIN).date()
    timestamps = load_json(f"{base}/index_day.json")["timestamps"]
    # Daily chunks are yearly. Include the preceding chunk at the cutoff.
    cutoff = int((now - timedelta(days=4*366)).timestamp()*1000)
    earlier = [t for t in timestamps if t < cutoff]
    selected = ([max(earlier)] if earlier else []) + [t for t in timestamps if t >= cutoff]
    rows = []
    for stamp in selected:
        rows.extend(load_json(f"{base}/{filter_id}_DE_day_{stamp}.json")["series"])
    observations = parse_days(rows, today, allow_zero=filter_id != "410")
    if len(observations) < 730:
        raise ValueError("SMARD history is too short for the comparison")
    return {"observations": observations, "provenance": {
        "source": "Bundesnetzagentur / SMARD", "datasetName": "Germany daily realised electricity consumption",
        "sourceUrl": "https://www.smard.de/home/downloadcenter/download-marktdaten/",
        "apiUrl": f"{base}/index_day.json", "retrievedAt": now.isoformat(), "frequency": "daily",
        "units": "GWh", "geography": "Germany", "lastObservation": observations[-1]["date"],
        "transformation": "SMARD filter 410, Germany, daily MWh divided by 1000; Europe/Berlin delivery dates; excludes current day and null values",
        "missingValueTreatment": "No imputation. Gaps and source lag over three days fail the refresh; previous complete artifact is retained.",
        "licence": "CC BY 4.0, Bundesnetzagentur / SMARD; provisional values may be revised",
    }}


def combine_wind(onshore, offshore):
    """Both observed components must exist on exactly the same delivery days."""
    if [p["date"] for p in onshore] != [p["date"] for p in offshore]:
        raise ValueError("SMARD onshore/offshore wind calendars differ; refusing partial totals")
    return [{"date": a["date"], "value": a["value"]+b["value"]} for a,b in zip(onshore,offshore)]


def fetch_wind_daily(now=None):
    now = now or datetime.now(UTC)
    onshore = fetch_daily(now, "4067")
    offshore = fetch_daily(now, "1225")
    observations = combine_wind(onshore["observations"], offshore["observations"])
    provenance = dict(onshore["provenance"])
    provenance.update({
        "datasetName": "Germany daily wind-power generation, onshore plus offshore",
        "apiUrl": ["https://www.smard.de/app/chart_data/4067/DE/index_day.json", "https://www.smard.de/app/chart_data/1225/DE/index_day.json"],
        "transformation": "Sum of observed SMARD onshore (4067) and offshore (1225) daily generation, Germany; MWh divided by 1000 to GWh; Europe/Berlin delivery dates; only matching, complete days",
    })
    return {"observations": observations, "provenance": provenance}
