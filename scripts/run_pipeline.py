#!/usr/bin/env python3
"""
Run every configured dataset through the pipeline and publish the
results to data/registry/. This is the one script a scheduled
GitHub Action (see .github/workflows/refresh-data.yml) or a human
runs to refresh the site's data — and the only place a new dataset
needs to be registered.

    python scripts/run_pipeline.py

Each dataset lists its forecaster candidates in preference order.
Chronos2Forecaster is tried first everywhere; it raises ImportError
until `pip install -e ".[chronos]"` has been run, at which point
every dataset below starts using it automatically — no code changes,
here or anywhere else. See onetil_engine/pipeline.select_forecast.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))

from onetil_engine.acquisition.co2 import Co2Source
from onetil_engine.acquisition.earthquakes import EarthquakeSource
from onetil_engine.acquisition.electricity import GermanyElectricityDemandSource
from onetil_engine.acquisition.geomagnetic import GeomagneticKpSource
from onetil_engine.acquisition.nile import NileWaterLevelSource
from onetil_engine.acquisition.sunspots import SunspotSource
from onetil_engine.forecasting.chronos2 import Chronos2Forecaster
from onetil_engine.forecasting.naive_drift import NaiveDriftForecaster
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.pipeline import run_pipeline

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_DIR = ROOT / "data" / "registry"
HISTORY_DIR = ROOT / "data" / "history"

DATASETS = [
    {
        "source": SunspotSource(),
        "forecaster_candidates": [Chronos2Forecaster(), NaiveDriftForecaster(frequency="daily")],
        "title": "Daily sunspot number",
        "summary": (
            "How active the sun's surface is, day to day. The longest continuously "
            "measured series in this registry — SILSO's record runs back to 1818."
        ),
        "mase_season_length": 1,
        "horizon": 30,
    },
    {
        "source": Co2Source(),
        "forecaster_candidates": [Chronos2Forecaster(), SeasonalNaiveForecaster(frequency="monthly")],
        "title": "Atmospheric CO2 (Mauna Loa)",
        "summary": "The Keeling Curve, continued: monthly atmospheric CO2 with its clear annual cycle.",
        "mase_season_length": 12,
        "horizon": 12,
    },
    {
        "source": NileWaterLevelSource(),
        "forecaster_candidates": [],
        "title": "Nile annual minimum water level",
        "summary": "A historical record from the Roda gauge near Cairo, AD 622–1284. An archive, not a live forecast.",
        "mase_season_length": 1,
        "horizon": 12,
    },
    {
        "source": GermanyElectricityDemandSource(),
        "forecaster_candidates": [Chronos2Forecaster(), SeasonalNaiveForecaster(frequency="monthly")],
        "title": "Germany monthly electricity demand",
        "summary": "Monthly electricity demand in Germany, a long-run record of how much power the country uses.",
        "mase_season_length": 12,
        "horizon": 12,
    },
    {
        "source": GeomagneticKpSource(),
        "forecaster_candidates": [NaiveDriftForecaster(frequency="daily")],
        "title": "Geomagnetic activity (Kp index)",
        "summary": "Daily descriptive mean of eight NOAA planetary Kp readings; a quasi-logarithmic activity index.",
        "mase_season_length": 1,
        "horizon": 14,
    },
    {
        "source": EarthquakeSource(),
        "forecaster_candidates": [NaiveDriftForecaster(frequency="daily")],
        "title": "Reported earthquakes, M2.5+",
        "summary": "Daily M2.5+ events in the USGS catalogue. Global reporting completeness varies by region and magnitude.",
        "mase_season_length": 1,
        "horizon": 14,
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--include-archives", action="store_true",
        help="also refetch immutable historical sources (Nile); skipped by the scheduled refresh",
    )
    args = parser.parse_args()
    failures = []
    for spec in DATASETS:
        source = spec["source"]
        if source.id == "nile-water-level" and not args.include_archives:
            print("retained nile-water-level: immutable historical archive (AD 622–1284)")
            continue
        try:
            artifact = run_pipeline(
                registry_dir=REGISTRY_DIR,
                history_dir=HISTORY_DIR,
                **spec,
            )
        except Exception as exc:  # noqa: BLE001 — one bad source must not sink the rest
            print(f"FAILED {source.id}: {exc}")
            failures.append(source.id)
            continue

        model = artifact.forecast_meta.model if artifact.forecast_meta else "historical archive"
        print(f"published {artifact.id} -> data/registry/{artifact.id}.json  (model: {model})")
        for metric in artifact.evaluation:
            print(f"  {metric.metric}: {metric.value}")

    if failures:
        print(f"\n{len(failures)} of {len(DATASETS)} dataset(s) failed: {', '.join(failures)}")
        sys.exit(1)


if __name__ == "__main__":
    main()
