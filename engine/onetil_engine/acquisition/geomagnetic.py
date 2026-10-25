"""Complete UTC-day summaries of NOAA SWPC's observed three-hour Kp index.

Kp is a quasi-logarithmic planetary activity index, not a linear physical
quantity. The daily arithmetic mean is a descriptive summary of the eight
reported indices, not an official daily Kp measurement. The live endpoint is
rolling; history accumulation belongs to the pipeline.
"""

from __future__ import annotations

import json
import math
import urllib.request
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"


@dataclass(frozen=True)
class GeomagneticKpSource:
    id: str = "geomagnetic-kp-index"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            rows = json.loads(response.read())
        now = datetime.now(UTC)
        if not isinstance(rows, list) or not rows or not isinstance(rows[0], list):
            raise ValueError("NOAA Kp response has no tabular header")
        header = rows[0]
        if "time_tag" not in header or "Kp" not in header:
            raise ValueError("NOAA Kp response lacks time_tag or Kp column")
        time_index, value_index = header.index("time_tag"), header.index("Kp")
        days: dict[str, dict[int, float]] = defaultdict(dict)
        for row in rows[1:]:
            try:
                timestamp = datetime.fromisoformat(str(row[time_index]))
                timestamp = timestamp.replace(tzinfo=UTC) if timestamp.tzinfo is None else timestamp.astimezone(UTC)
                value = float(row[value_index])
            except (ValueError, TypeError, IndexError):
                continue
            if (
                not math.isfinite(value)
                or not 0 <= value <= 9
                or timestamp.date() >= now.date()
                or timestamp.hour % 3
                or timestamp.minute
                or timestamp.second
            ):
                continue
            days[timestamp.date().isoformat()][timestamp.hour] = value

        observations = [
            ObservationPoint(date=day, value=round(sum(readings.values()) / 8, 4))
            for day, readings in sorted(days.items())
            if set(readings) == set(range(0, 24, 3))
        ]
        if not observations:
            raise ValueError("NOAA Kp response contains no complete UTC days")
        return RawSeries(
            observations=observations,
            provenance=ProvenanceMeta(
                source="NOAA Space Weather Prediction Center",
                source_url=URL,
                dataset_name="Planetary Kp geomagnetic index, daily mean",
                retrieved_at=now.strftime("%Y-%m-%dT%H:%M:%SZ"),
                frequency="daily",
                units="Kp (0–9 quasi-logarithmic index)",
                geography="global (planetary index)",
                transformation=(
                    "arithmetic mean of all eight observed three-hour Kp indices in each UTC day; "
                    "a descriptive summary, not an official daily Kp index"
                ),
                missing_value_treatment=(
                    "current UTC day and days with fewer than eight distinct valid readings omitted; "
                    "no interpolation"
                ),
            ),
        )
