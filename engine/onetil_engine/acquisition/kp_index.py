"""
Daily mean planetary Kp geomagnetic index — NOAA Space Weather
Prediction Center.

    https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json

A rolling window of 3-hourly estimated Kp (roughly the last 30 days),
in NOAA SWPC's common "header row + data rows" JSON convention used
across most of their /products/*.json endpoints: a list of lists,
row 0 holding column names and every following row one 3-hourly
reading. Column position is looked up by name from that header row
rather than hardcoded by index, since this sandbox could not fetch a
live response to confirm the exact column order (see
docs/architecture.md) — a defensive choice that costs nothing if the
guessed order was right, and saves the adapter if it wasn't.

Aggregated to a daily mean (eight 3-hourly readings per day) so this
dataset shares a frequency with the rest of the daily-cadence sources
here, rather than introducing a fourth date-stepping case for one
dataset. It is also, like the earthquake feed, a rolling window —
built up across runs via `onetil_engine.history`.

Public domain (NOAA); official Kp values are maintained by GFZ
Potsdam — this is SWPC's real-time estimate, not the definitive
retrospective series.
"""

from __future__ import annotations

import json
import urllib.request
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"


@dataclass(frozen=True)
class KpIndexSource:
    id: str = "geomagnetic-kp-index"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            rows = json.loads(response.read().decode("utf-8"))

        daily_values: dict[str, list[float]] = defaultdict(list)
        if rows and isinstance(rows[0], dict):
            data_rows = ((row.get("time_tag"), row.get("Kp")) for row in rows)
        else:
            header, *legacy_rows = rows
            time_idx = header.index("time_tag")
            kp_idx = next(i for i, name in enumerate(header) if "kp" in name.lower())
            data_rows = ((row[time_idx], row[kp_idx]) for row in legacy_rows)

        for timestamp, kp in data_rows:
            day = str(timestamp)[:10]  # "YYYY-MM-DD ..." -> date part
            try:
                daily_values[day].append(float(kp))
            except (TypeError, ValueError):
                continue

        observations = [
            ObservationPoint(date=day, value=round(sum(vals) / len(vals), 3))
            for day, vals in sorted(daily_values.items())
        ]

        provenance = ProvenanceMeta(
            source="NOAA Space Weather Prediction Center",
            source_url=URL,
            dataset_name="Planetary Kp geomagnetic index, daily mean",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="daily",
            units="Kp (0-9 scale)",
            geography="global (planetary index)",
            transformation="eight 3-hourly readings per day averaged to a daily mean",
            missing_value_treatment="days with no readings simply do not appear (no interpolation)",
        )
        return RawSeries(observations=observations, provenance=provenance)
