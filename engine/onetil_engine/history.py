"""
Accumulated raw history for datasets whose live source only exposes
a recent window, such as a rolling external feed.

Persisted to data/history/<id>.csv and merged by date on every run,
so a published series can grow across runs even though no single
fetch ever returns more than a slice of it. Full-history sources
(SILSO sunspots, NOAA's Mauna Loa file) pass through the same merge
unchanged — folding a complete series into itself is a no-op — so
every DataSource goes through this step regardless of whether it
happens to need it. One code path, not two.
"""

from __future__ import annotations

import csv
from pathlib import Path

from onetil_engine.contracts import ObservationPoint


def load_history(path: Path) -> list[ObservationPoint]:
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as f:
        return [ObservationPoint(date=row["date"], value=float(row["value"])) for row in csv.DictReader(f)]


def save_history(path: Path, observations: list[ObservationPoint]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    with temporary.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["date", "value"], lineterminator="\n")
        writer.writeheader()
        for o in observations:
            writer.writerow({"date": o.date, "value": o.value})
    temporary.replace(path)


def merge(existing: list[ObservationPoint], new: list[ObservationPoint]) -> list[ObservationPoint]:
    """New values win on overlapping dates: a source finalizing a
    provisional reading should be reflected, not shadowed
    by whatever was recorded first."""
    merged = {o.date: o.value for o in existing}
    merged.update({o.date: o.value for o in new})
    return [ObservationPoint(date=d, value=v) for d, v in sorted(merged.items())]
