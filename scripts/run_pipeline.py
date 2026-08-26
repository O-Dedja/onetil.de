#!/usr/bin/env python3
"""
Run every configured dataset through the pipeline and publish the
results to data/registry/. This is the one script a cron job, a
GitHub Action, or a human runs to refresh the site's data.

    python scripts/run_pipeline.py

Add a new dataset by adding one entry to DATASETS below — nothing
else in this file needs to change, and nothing outside the engine
needs to know a new dataset exists until it appears in the registry.
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))

from onetil_engine.acquisition.synthetic_fixture import SyntheticElectricityPriceFixture
from onetil_engine.forecasting.seasonal_naive import SeasonalNaiveForecaster
from onetil_engine.pipeline import run_pipeline

REGISTRY_DIR = Path(__file__).resolve().parent.parent / "data" / "registry"

DATASETS = [
    dict(
        source=SyntheticElectricityPriceFixture(),
        forecaster=SeasonalNaiveForecaster(),
        title="Illustrative day-ahead electricity price",
        summary=(
            "A synthetic monthly series standing in for a live feed from the ENTSO-E "
            "Transparency Platform, forecast with a seasonal-naive baseline."
        ),
        illustrative=True,
    ),
]


def main() -> None:
    for spec in DATASETS:
        artifact = run_pipeline(registry_dir=REGISTRY_DIR, **spec)
        print(f"published {artifact.id} -> data/registry/{artifact.id}.json")
        for metric in artifact.evaluation:
            print(f"  {metric.metric}: {metric.value}")


if __name__ == "__main__":
    main()
