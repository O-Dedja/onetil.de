"""Historical monthly Nile water-level measurements from TU Berlin's ML repository."""

from __future__ import annotations

import csv
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://mldata-static.ml.tu-berlin.de/repository/data/download/csv/nile-water-level/index.html"
START_YEAR = 1900


@dataclass(frozen=True)
class NileWaterLevelSource:
    id: str = "nile-water-level"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            text = response.read().decode("utf-8")

        observations: list[ObservationPoint] = []
        for row in csv.reader(text.splitlines()):
            if len(row) < 2:
                continue
            try:
                index, value = int(row[0]), float(row[1])
            except ValueError:
                continue
            month_index = index - 1
            year = START_YEAR + month_index // 12
            month = month_index % 12 + 1
            observations.append(ObservationPoint(date=f"{year:04d}-{month:02d}-01", value=value))

        provenance = ProvenanceMeta(
            source="TU Berlin Machine Learning Repository",
            source_url=URL,
            dataset_name="Nile water level",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="monthly",
            units="water level (dataset units)",
            geography="Nile River",
            transformation=(
                "two-column index/value file; sequential index mapped to monthly dates "
                f"starting {START_YEAR}-01"
            ),
            missing_value_treatment="rows that cannot be parsed are dropped",
        )
        return RawSeries(observations=observations, provenance=provenance)
