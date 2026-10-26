"""Complete daily means from the official PEGELONLINE Kaub Rhine gauge."""
from __future__ import annotations

import json
import math
import urllib.request
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from itertools import pairwise
from zoneinfo import ZoneInfo

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

BASE = "https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/KAUB"
METADATA_URL = BASE + ".json?includeTimeseries=true"
URL = BASE + "/W/measurements.json?start=P31D"
ZONE = ZoneInfo("Europe/Berlin")


def read_json(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "onetil.de scientific data notebook"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


@dataclass(frozen=True)
class RhineKaubSource:
    id: str = "rhine-kaub-water-level"

    def fetch(self) -> RawSeries:
        metadata = read_json(METADATA_URL)
        if metadata.get("shortname", "").upper() != "KAUB":
            raise ValueError("PEGELONLINE returned a different gauge")
        series = next((s for s in metadata.get("timeseries", []) if s.get("shortname") == "W"), None)
        if not series or series.get("unit") != "cm":
            raise ValueError("Kaub W series must declare centimetres")
        minutes = series.get("equidistance")
        if not isinstance(minutes, (int, float)) or not 1 <= minutes <= 60:
            raise ValueError("Kaub must declare a regular sampling interval")
        step = timedelta(minutes=minutes)
        rows = read_json(URL)
        if not isinstance(rows, list):
            raise TypeError("PEGELONLINE measurements must be an array")
        daily = defaultdict(dict)
        for row in rows:
            try:
                instant = datetime.fromisoformat(row["timestamp"])
                value = row["value"]
                if instant.tzinfo is None or isinstance(value, bool) or not math.isfinite(value):
                    continue
                daily[instant.astimezone(ZONE).date()][instant.astimezone(UTC)] = float(value)
            except (KeyError, TypeError, ValueError):
                continue
        now = datetime.now(UTC)
        today = now.astimezone(ZONE).date()
        observations = []
        for day, samples in sorted(daily.items()):
            if day >= today:
                continue
            start = datetime.combine(day, time(), ZONE).astimezone(UTC)
            end = datetime.combine(day + timedelta(days=1), time(), ZONE).astimezone(UTC)
            times = sorted(samples)
            expected = (end - start) / step
            if (len(times) != expected or times[0] - start >= step or end - times[-1] > step
                    or any(b - a != step for a, b in pairwise(times))):
                continue
            observations.append(ObservationPoint(day.isoformat(), sum(samples.values()) / len(samples)))
        if len(observations) < 24:
            raise ValueError("Kaub source has fewer than 24 complete observed days")
        return RawSeries(observations, ProvenanceMeta(
            source="German Federal Waterways and Shipping Administration (WSV), PEGELONLINE",
            source_url=URL, dataset_name="Rhine at Kaub: daily mean gauge water level",
            retrieved_at=now.strftime("%Y-%m-%dT%H:%M:%SZ"), frequency="daily",
            units="cm above gauge zero", geography="Rhine at Kaub, Germany",
            transformation=("Arithmetic mean of all regularly sampled W readings per Europe/Berlin calendar day. "
                            "Gauge height above local gauge zero, not absolute elevation or river discharge. "
                            "Provisional source observations; rolling 31-day feed accumulated across refreshes. "
                            f"Source sample range: {min(v for samples in daily.values() for v in samples.values())} to "
                            f"{max(v for samples in daily.values() for v in samples.values())} cm."),
            missing_value_treatment=("Current day, partial boundary days and days with missing sample intervals excluded. "
                                     "DST days require their actual 23/25-hour sample counts. No observation interpolation."),
        ))
