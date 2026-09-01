"""
Daily count of M2.5+ earthquakes worldwide — USGS Earthquake Hazards
Program.

    https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson

One of USGS's 20 pre-built summary feeds: the Cartesian product of
magnitude {significant, 4.5, 2.5, 1.0, all} and period {hour, day,
week, month}. This is a *rolling 30-day window*, not a full history —
every run only sees the last month, so the published series is built
up over repeated runs via `onetil_engine.history` rather than
reconstructed from scratch each time.

GeoJSON FeatureCollection; each feature's `properties.time` is a Unix
epoch in milliseconds. Aggregated here to a daily count via
`processing/aggregate.daily_event_counts` — forecasting "how many
M2.5+ events per day" rather than "when/how big is the next one",
which is a different and much harder problem this project isn't
claiming to solve.

VERIFIED: fetched live against the `2.5_week.geojson` sibling feed
while building this adapter — `properties.mag`, `properties.time`
(epoch milliseconds), and the top-level `features` array all match
what's parsed below exactly. `2.5_month.geojson` (used here, for a
longer window) is the same shape, just more of it.

Public domain (USGS).
"""

from __future__ import annotations

import json
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ProvenanceMeta
from onetil_engine.processing.aggregate import daily_event_counts

URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson"


@dataclass(frozen=True)
class EarthquakeCountSource:
    id: str = "earthquakes-m2-5"
    minimum_magnitude: float = 2.5

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            payload = json.loads(response.read().decode("utf-8"))

        timestamps = [
            datetime.fromtimestamp(feature["properties"]["time"] / 1000, tz=UTC)
            for feature in payload["features"]
            if feature["properties"].get("mag") is not None
            and feature["properties"]["mag"] >= self.minimum_magnitude
        ]
        observations = daily_event_counts(timestamps)

        provenance = ProvenanceMeta(
            source="USGS Earthquake Hazards Program",
            source_url=URL,
            dataset_name=f"Daily count of M{self.minimum_magnitude}+ earthquakes worldwide",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="daily",
            units="events / day",
            geography="global",
            transformation=(
                f"event timestamps aggregated to a daily count, magnitude >= {self.minimum_magnitude}"
            ),
            missing_value_treatment="none needed — every day in range gets an explicit count, including zero",
        )
        return RawSeries(observations=observations, provenance=provenance)
