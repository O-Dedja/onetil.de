"""Monthly electricity demand for Germany from Our World in Data."""

from __future__ import annotations

import csv
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = (
    "https://ourworldindata.org/grapher/electricity-mix.csv?"
    "v=1&csvType=full&useColumnShortNames=false&frequency=monthly&metric=demand&source=total"
)


@dataclass(frozen=True)
class GermanyElectricityDemandSource:
    id: str = "germany-electricity-demand"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            text = response.read().decode("utf-8")

        reader = csv.DictReader(text.splitlines())
        value_column = "Electricity demand"
        if value_column not in (reader.fieldnames or []):
            raise ValueError("OWID electricity-demand response has no demand column")

        observations: list[ObservationPoint] = []
        for row in reader:
            if row.get("Entity") != "Germany":
                continue
            try:
                month = row["Month"]
                value = float(row[value_column])
            except (KeyError, TypeError, ValueError):
                continue
            observations.append(ObservationPoint(date=f"{month}-01", value=value))

        provenance = ProvenanceMeta(
            source="Our World in Data, adapted from Ember and other providers",
            source_url=URL,
            dataset_name="Monthly electricity demand in Germany",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="monthly",
            units="terawatt-hours (TWh)",
            geography="Germany",
            transformation="filtered OWID's monthly total electricity-demand series to Germany",
            missing_value_treatment="rows with missing or non-numeric demand are dropped",
        )
        return RawSeries(observations=observations, provenance=provenance)
