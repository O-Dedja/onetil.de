#!/usr/bin/env python3
"""Rebuild derived registry data from retained raw history without fetching.

Defaults to a dry run. Use --write to apply reviewed corrections. Acquisition
retrievedAt timestamps stay unchanged: recomputing a forecast is not a fetch.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine"))

from run_pipeline import DATASETS

from onetil_engine.acquisition.base import RawSeries
from onetil_engine.contracts import ObservationPoint, ProvenanceMeta
from onetil_engine.history import load_history, save_history
from onetil_engine.pipeline import run_pipeline


def _snake(key: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", key).lower()


def retained_source(dataset_id: str) -> RawSeries:
    previous = json.loads((ROOT / "data/registry" / f"{dataset_id}.json").read_text())
    provenance = ProvenanceMeta(**{_snake(key): value for key, value in previous["provenance"].items()})
    points = load_history(ROOT / "data/history" / f"{dataset_id}.csv")
    # Remove the prior derived note before recomputing it, so repeated offline
    # runs do not duplicate the model-input provenance text.
    provenance = replace(
        provenance,
        missing_value_treatment=(provenance.missing_value_treatment or "").split("; model input only:")[0],
    )
    if dataset_id == "nile-water-level" and provenance.frequency == "monthly":
        if len(points) != 663 or points[0].date != "1951-10-01" or points[-1].date != "2006-12-01":
            raise ValueError("Nile legacy chronology does not match the audited migration")
        # Undo the old adapter's year=1900+(index-1)//12,
        # month=(index-1)%12+1; 'index' was an actual historical year.
        points = [ObservationPoint(
            f"{(int(point.date[:4]) - 1900) * 12 + int(point.date[5:7]):04d}-01-01", point.value
        ) for point in points]
        provenance = replace(
            provenance, frequency="annual",
            dataset_name="Annual minimum Nile water level, AD 622–1284",
            geography="Roda gauge near Cairo, Nile River",
            transformation=(
                "Original year/value file retained in dataset units. Corrected earlier erroneous "
                "monthly mapping; annual chronology AD 622–1284 cross-checked against "
                "https://raw.githubusercontent.com/cran/longmemo/master/man/NileMin.Rd. No new source fetch."
            ),
        )
    if dataset_id in {"earthquakes-m2-5", "geomagnetic-kp-index"}:
        # One-time conservative removal of legacy partial-day boundaries.
        # The marker ensures reruns never trim another day from the archive.
        if "Legacy rolling-feed snapshot:" not in (provenance.missing_value_treatment or ""):
            first, retrieval_day = points[0].date, provenance.retrieved_at[:10]
            points = [point for point in points if first < point.date < retrieval_day]
            provenance = replace(
                provenance, missing_value_treatment=(
                    "Legacy rolling-feed snapshot: first boundary day and retrieval day omitted "
                    "because coverage may be partial. Full daily completeness of retained legacy "
                    "values cannot be independently verified. No new source fetch."
                ),
            )
        if dataset_id == "earthquakes-m2-5":
            provenance = replace(
                provenance, dataset_name="Daily reported M2.5+ earthquakes in the USGS catalogue",
                transformation=(
                    "event timestamps aggregated to a daily count, magnitude >= 2.5; not a uniform "
                    "global census: reporting completeness varies by region and magnitude"
                ),
            )
        else:
            provenance = replace(
                provenance, units="Kp (0–9 quasi-logarithmic index)",
                transformation=(
                    "Arithmetic mean of available three-hour Kp indices per day in legacy snapshot; "
                    "descriptive summary, not an official daily Kp index. Eight-reading completeness "
                    "cannot be independently verified for retained legacy values."
                ),
            )
    return RawSeries(observations=points, provenance=provenance)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="apply corrections (otherwise dry-run)")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="onetil-registry-") as temporary:
        for spec in DATASETS:
            dataset_id = spec["source"].id
            raw = retained_source(dataset_id)

            class RetainedSource:
                id = dataset_id

                def __init__(self, retained: RawSeries):
                    self.retained = retained

                def fetch(self):
                    return self.retained

            artifact = run_pipeline(
                **{**spec, "source": RetainedSource(raw)}, registry_dir=Path(temporary),
            )
            destination = ROOT / "data/registry" / f"{dataset_id}.json"
            serialized = (Path(temporary) / f"{dataset_id}.json").read_text()
            changed = serialized != destination.read_text()
            print(f"{dataset_id}: {len(raw.observations)} source readings; "
                  f"{'updated' if changed else 'unchanged'}; retrievedAt {raw.provenance.retrieved_at}")
            if args.write:
                destination.write_text(serialized)
                save_history(ROOT / "data/history" / f"{dataset_id}.csv", artifact.observations)


if __name__ == "__main__":
    main()
