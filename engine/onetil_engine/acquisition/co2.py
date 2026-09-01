"""
Monthly mean atmospheric CO2 at Mauna Loa Observatory — NOAA Global
Monitoring Laboratory, continuing C. David Keeling's original record.

    https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.txt

Whitespace-separated, comment lines start with '#'. Columns: year,
month, decimal_date, average, deseasonalized, ndays, sdev, unc.
`average` (column index 3, zero-based) is the published monthly
mean; missing months carry a negative sentinel and are dropped.

UNVERIFIED: gml.noaa.gov's robots.txt declines this sandbox's fetch
tooling specifically. A normal HTTP client — what
`scripts/run_pipeline.py` actually runs as — is not bound by
robots.txt the way a well-behaved crawler is, so the live pipeline is
not blocked by this; this sandbox just could not prove the parse
against a live response. See docs/architecture.md.

Public domain (NOAA); attribution requested, not legally required.
"""

from __future__ import annotations

import urllib.request
from dataclasses import dataclass
from datetime import UTC, datetime

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta

URL = "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.txt"


@dataclass(frozen=True)
class Co2Source:
    id: str = "co2-mauna-loa"

    def fetch(self) -> RawSeries:
        req = urllib.request.Request(URL, headers={"User-Agent": "onetil.de data pipeline"})
        with urllib.request.urlopen(req, timeout=30) as response:
            text = response.read().decode("utf-8")

        observations: list[ObservationPoint] = []
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            if len(parts) < 4:
                continue
            year, month = int(parts[0]), int(parts[1])
            average = float(parts[3])
            if average < 0:
                continue  # sentinel for a missing month
            observations.append(ObservationPoint(date=f"{year:04d}-{month:02d}-01", value=average))

        provenance = ProvenanceMeta(
            source="NOAA Global Monitoring Laboratory",
            source_url=URL,
            dataset_name="Mauna Loa monthly mean atmospheric CO2",
            retrieved_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            frequency="monthly",
            units="ppm (dry-air mole fraction)",
            geography="Mauna Loa Observatory, Hawaii",
            transformation="published monthly-mean column used as-is; deseasonalized column not used",
            missing_value_treatment="months carrying NOAA's negative sentinel dropped",
        )
        return RawSeries(observations=observations, provenance=provenance)
