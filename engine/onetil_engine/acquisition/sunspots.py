"""
Daily total sunspot number — SILSO / WDC-SILSO, Royal Observatory of
Belgium.

    https://www.sidc.be/SILSO/DATA/SN_d_tot_V2.0.csv
    (format documented at https://www.sidc.be/SILSO/infosndtot)

Semicolon-separated, no header row:
year;month;day;decimal_year;SN_value;std_dev;n_stations;definitive_flag
A value of -1 in the SN_value column means "no observation that day"
(not zero sunspots) and is dropped rather than treated as a reading.

Full history in one file (1818-present), so this source does not need
`onetil_engine.history` to accumulate anything across runs — every fetch
already returns everything.

UNVERIFIED: this sandbox has no route to sidc.be to confirm the
parse against a live response (see docs/architecture.md, "On
endpoints verified by research rather than execution"). The column
layout above is taken directly from SILSO's own format
documentation, not guessed.

Licensed CC BY-NC 4.0 — attribution required, non-commercial use.
Solar Influences Data Analysis Center, Royal Observatory of Belgium.
"""

from __future__ import annotations

import csv
import time
import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://www.sidc.be/SILSO/DATA/SN_d_tot_V2.0.csv"


@dataclass(frozen=True)
class SunspotSource:
    id: str = "sunspots"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=30) as response:
                    text = response.read().decode("utf-8")
                break
            except OSError:
                if attempt == 2:
                    raise
                time.sleep(5 * (attempt + 1))

        observations: list[ObservationPoint] = []
        for row in csv.reader(text.splitlines(), delimiter=";"):
            if len(row) < 5:
                continue
            year, month, day = int(row[0]), int(row[1]), int(row[2])
            sn_value = float(row[4])
            if sn_value < 0:
                continue  # -1 sentinel: no observation that day
            observations.append(
                ObservationPoint(date=f"{year:04d}-{month:02d}-{day:02d}", value=sn_value)
            )

        provenance = ProvenanceMeta(
            source="SILSO / WDC-SILSO, Royal Observatory of Belgium",
            source_url=URL,
            dataset_name="Daily total sunspot number",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="daily",
            units="sunspot number (Wolf number)",
            geography="global (disk-integrated solar observation)",
            transformation="rows carrying the -1 missing-observation sentinel dropped",
            missing_value_treatment="dropped, not interpolated — see transformation",
        )
        return RawSeries(observations=observations, provenance=provenance)
