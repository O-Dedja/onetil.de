"""
Orchestrates one dataset from acquisition to a persisted artifact:
fetch -> fill gaps -> backtest-evaluate -> forecast -> persist.

Deliberately one function, not a class or a workflow-engine DAG —
with a handful of datasets and one schedule, a scheduler is a
solution in search of a problem. Reach for real orchestration (see
docs/architecture.md, "When to add a scheduler") once there is
enough of both to justify it.
"""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from onetil_engine.acquisition.base import DataSource
from onetil_engine.contracts import (
    EvaluationMetric,
    ForecastMeta,
    ProvenanceMeta,
    SeriesArtifact,
)
from onetil_engine.evaluation.metrics import (
    interval_coverage,
    mean_absolute_error,
    mean_absolute_scaled_error,
    root_mean_squared_error,
)
from onetil_engine.forecasting.base import Forecaster
from onetil_engine.processing.transform import fill_calendar_gaps
from onetil_engine.seasonality import season_length_for

QUANTILE_LEVELS: tuple[float, ...] = (0.1, 0.5, 0.9)
DEFAULT_HORIZON = 12
BACKTEST_HOLDOUT = 12


def run_pipeline(
    source: DataSource,
    forecaster: Forecaster,
    *,
    title: str,
    summary: str,
    registry_dir: Path,
    horizon: int = DEFAULT_HORIZON,
    backtest_holdout: int = BACKTEST_HOLDOUT,
    illustrative: bool = False,
) -> SeriesArtifact:
    raw = source.fetch()
    observations, fill_note = fill_calendar_gaps(raw.observations, raw.provenance.frequency)

    provenance = raw.provenance
    if provenance.missing_value_treatment is None:
        provenance = replace(provenance, missing_value_treatment=fill_note)

    evaluation = _backtest(observations, forecaster, backtest_holdout, provenance, QUANTILE_LEVELS)

    forecast = forecaster.forecast(observations, horizon, QUANTILE_LEVELS)
    forecast_meta = ForecastMeta(
        model=forecaster.name,
        model_version=forecaster.version,
        forecast_horizon=horizon,
        quantile_levels=list(QUANTILE_LEVELS),
        evaluation_methodology=(
            f"{backtest_holdout}-point holdout backtest: the model is fit on every point "
            "before the holdout and scored against the actual held-out values, never against "
            "its own future forecast."
        ),
    )

    artifact = SeriesArtifact(
        id=source.id,
        title=title,
        summary=summary,
        illustrative=illustrative,
        provenance=provenance,
        observations=observations,
        forecast_meta=forecast_meta,
        forecast=forecast,
        evaluation=evaluation,
    )

    registry_dir.mkdir(parents=True, exist_ok=True)
    (registry_dir / f"{source.id}.json").write_text(
        json.dumps(artifact.to_json_dict(), indent=2) + "\n"
    )
    return artifact


def _backtest(
    observations,
    forecaster: Forecaster,
    holdout: int,
    provenance: ProvenanceMeta,
    quantile_levels: tuple[float, ...],
) -> list[EvaluationMetric]:
    m = season_length_for(provenance.frequency)
    if len(observations) <= holdout + m:
        return []  # not enough history left to fit after holding out a full season

    train, test = observations[:-holdout], observations[-holdout:]
    backtest_forecast = forecaster.forecast(train, holdout, quantile_levels)

    actual = [o.value for o in test]
    predicted = [f.median for f in backtest_forecast]
    lower = [f.lower for f in backtest_forecast]
    upper = [f.upper for f in backtest_forecast]
    training_values = [o.value for o in train]
    nominal_coverage = max(quantile_levels) - min(quantile_levels)

    return [
        EvaluationMetric(
            metric="MAE",
            value=round(mean_absolute_error(actual, predicted), 4),
            description=f"Mean absolute error over the last {holdout} held-out points.",
        ),
        EvaluationMetric(
            metric="RMSE",
            value=round(root_mean_squared_error(actual, predicted), 4),
            description="Root mean squared error over the same holdout.",
        ),
        EvaluationMetric(
            metric="MASE",
            value=round(mean_absolute_scaled_error(actual, predicted, training_values, m), 4),
            description="Holdout MAE relative to in-sample seasonal-naive MAE. Below 1.0 beats that baseline.",
        ),
        EvaluationMetric(
            metric="coverage",
            value=round(interval_coverage(actual, lower, upper), 4),
            description=f"Share of held-out points inside the interval; nominal target is {nominal_coverage:.0%}.",
        ),
    ]
