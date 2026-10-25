"""Historical annual minimum Nile levels (AD 622–1284).

The source's first column is a calendar year, not a sequential monthly index.
Chronology cross-check: CRAN longmemo's NileMin documentation,
https://raw.githubusercontent.com/cran/longmemo/master/man/NileMin.Rd
The archived source values are retained in their original dataset units.
"""

from __future__ import annotations

import csv
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://mldata-static.ml.tu-berlin.de/repository/data/download/csv/nile-water-level/index.html"
START_YEAR = 622
END_YEAR = 1284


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
                year, value = int(row[0]), float(row[1])
            except ValueError:
                continue
            if not START_YEAR <= year <= END_YEAR:
                raise ValueError("Nile response year outside documented AD 622–1284 range")
            observations.append(ObservationPoint(date=f"{year:04d}-01-01", value=value))


        provenance = ProvenanceMeta(
            source="TU Berlin Machine Learning Repository",
            source_url=URL,
            dataset_name="Annual minimum Nile water level, AD 622–1284",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="annual",
            units="water level (dataset units)",
            geography="Roda gauge near Cairo, Nile River",
            transformation=(
                "two-column year/value file; annual minima, AD 622–1284; "
                "calendar chronology cross-checked against CRAN longmemo NileMin documentation"
            ),
            missing_value_treatment="rows that cannot be parsed are dropped",
        )
        return RawSeries(observations=observations, provenance=provenance)
