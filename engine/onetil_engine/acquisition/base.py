"""
The acquisition boundary.

Every real data source — ENTSO-E, FRED, Eurostat, a scraped CSV —
implements `DataSource`. Everything downstream (processing,
forecasting, evaluation) only ever sees the `RawSeries` this protocol
returns, so adding a source never touches downstream code and
swapping a source never touches this file.

`synthetic_fixture.py` is the only source implemented so far. It
exists so the pipeline has something honest to run end-to-end before
a live source is wired up — see docs/architecture.md, "Why a
synthetic fixture."
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from onetil_engine.contracts import ObservationPoint, ProvenanceMeta


@dataclass(frozen=True)
class RawSeries:
    observations: list[ObservationPoint]
    provenance: ProvenanceMeta


class DataSource(Protocol):
    id: str

    def fetch(self) -> RawSeries:
        """Return the full available history. Pagination/incremental
        fetch is a real future concern, deliberately out of scope for
        the single-shot pipeline in v1 — see docs/architecture.md."""
        ...
