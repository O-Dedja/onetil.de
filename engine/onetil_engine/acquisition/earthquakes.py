"""Daily counts from the USGS M2.5+ past-30-days GeoJSON feed.

Only complete UTC days inside the feed's rolling coverage are counted. A zero
means no matching events in that feed, not proof that no earthquakes occurred.
The global catalogue is not uniformly complete at M2.5; detection and reporting
coverage vary by region and time. This is not an earthquake-warning model.
"""

from __future__ import annotations

import json
import math
import urllib.request
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson"


@dataclass(frozen=True)
class EarthquakeSource:
    id: str = "earthquakes-m2-5"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            payload = json.loads(response.read())
        now = datetime.now(UTC)
        try:
            metadata = payload["metadata"]
            generated = datetime.fromtimestamp(float(metadata["generated"]) / 1000, UTC)
            features = payload["features"]
        except (KeyError, TypeError, ValueError, OverflowError) as exc:
            raise ValueError("USGS feed lacks a valid generated timestamp or features") from exc
        if not isinstance(features, list) or metadata.get("status") != 200:
            raise ValueError("USGS feed did not return a successful feature collection")
        if metadata.get("count", len(features)) != len(features):
            raise ValueError("USGS feed count does not match its feature collection")
        if generated > now + timedelta(minutes=10) or now - generated > timedelta(days=1):
            raise ValueError("USGS feed generation timestamp is stale or in the future")

        # The first day intersects a sliding-window boundary and is incomplete.
        first_day = (generated - timedelta(days=30)).date() + timedelta(days=1)
        last_day = generated.date() - timedelta(days=1)
        counts: Counter[str] = Counter()
        seen = set()
        for feature in features:
            try:
                properties = feature["properties"]
                magnitude = float(properties["mag"])
                event_time = datetime.fromtimestamp(float(properties["time"]) / 1000, UTC)
            except (KeyError, TypeError, ValueError, OverflowError) as exc:
                raise ValueError("USGS feed contains an invalid event; refusing to publish incomplete counts") from exc
            if not math.isfinite(magnitude):
                raise ValueError("USGS feed contains a non-finite magnitude")
            event_id = feature.get("id")
            if event_id is not None and event_id in seen:
                continue
            if event_id is not None:
                seen.add(event_id)
            if magnitude >= 2.5 and first_day <= event_time.date() <= last_day:
                counts[event_time.date().isoformat()] += 1
        observations = []
        day = first_day
        while day <= last_day:
            observations.append(ObservationPoint(date=day.isoformat(), value=float(counts[day.isoformat()])))
            day += timedelta(days=1)
        return RawSeries(
            observations=observations,
            provenance=ProvenanceMeta(
                source="USGS Earthquake Hazards Program",
                source_url=URL,
                dataset_name="Daily reported M2.5+ earthquake count",
                retrieved_at=now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                frequency="daily",
                units="reported events / UTC day",
                geography="worldwide catalogue; detection completeness varies by region",
                transformation=(
                    "catalogue events with reported magnitude >= 2.5 counted per complete UTC day; "
                    "not a complete census of global M2.5 earthquakes and not a hazard forecast"
                ),
                missing_value_treatment=(
                    "sliding-window boundary and current UTC day excluded; zero-event days inside "
                    "the complete coverage window explicitly counted as zero"
                ),
            ),
        )
