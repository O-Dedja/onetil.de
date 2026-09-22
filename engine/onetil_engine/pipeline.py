"""
Orchestrates one dataset from acquisition to a persisted artifact:
fetch -> merge into accumulated history -> fill gaps -> backtest
-> forecast -> persist.

Deliberately one function, not a class or a workflow-engine DAG —
with a handful of datasets and one schedule, a scheduler is a
solution in search of a problem. Reach for real orchestration (see
docs/architecture.md, "When to add a scheduler") once there is
enough of both to justify it.

Forecaster selection is a list, tried in order, not a single
argument: `run_pipeline` calls `.forecast()` on each candidate and
uses the first that doesn't raise `ImportError`. In practice this
means "use Chronos-2 if `chronos-forecasting` happens to be
installed in whatever environment this runs in, otherwise fall back
to the dataset's own statistical baseline" — with no branch anywhere
that says so explicitly, and no code to change when Chronos becomes
available. See `scripts/run_pipeline.py` for how each dataset orders
its candidates.
"""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from onetil_engine.acquisition.base import DataSource
from onetil_engine.contracts import (
    EvaluationMetric,
    ForecastMeta,
    ForecastPoint,
    ObservationPoint,
    SeriesArtifact,
)
from onetil_engine.evaluation.metrics import (
    interval_coverage,
    mean_absolute_error,
    mean_absolute_scaled_error,
    root_mean_squared_error,
)
from onetil_engine.forecasting.base import Forecaster
from onetil_engine.history import load_history, merge, save_history
from onetil_engine.processing.transform import fill_calendar_gaps

QUANTILE_LEVELS: tuple[float, ...] = (0.1, 0.5, 0.9)
DEFAULT_HORIZON = 12
BACKTEST_HOLDOUT = 12


def select_forecast(
    candidates: list[Forecaster],
    observations: list[ObservationPoint],
    horizon: int,
    quantile_levels: tuple[float, ...],
) -> tuple[list[ForecastPoint], Forecaster]:
    """Try each candidate in order; use the first that runs. An
    unavailable optional dependency (Chronos-2's torch, say) raises
    `ImportError` and this moves on to the next candidate rather than
    failing the whole pipeline."""
    last_error: Exception | None = None
    for forecaster in candidates:
        try:
            return forecaster.forecast(observations, horizon, quantile_levels), forecaster
        except ImportError as exc:
            last_error = exc
            continue
    raise RuntimeError(f"no forecaster candidate could run: {last_error}")


def run_pipeline(
    source: DataSource,
    forecaster_candidates: list[Forecaster],
    *,
    title: str,
    summary: str,
    registry_dir: Path,
    history_dir: Path | None = None,
    horizon: int = DEFAULT_HORIZON,
    backtest_holdout: int = BACKTEST_HOLDOUT,
    mase_season_length: int = 1,
    illustrative: bool = False,
) -> SeriesArtifact:
    raw = source.fetch()

    if history_dir is not None:
        history_path = history_dir / f"{source.id}.csv"
        observations = merge(load_history(history_path), raw.observations)
        save_history(history_path, observations)
    else:
        observations = raw.observations

    observations, fill_note = fill_calendar_gaps(observations, raw.provenance.frequency)

    provenance = raw.provenance
    if provenance.missing_value_treatment is None:
        provenance = replace(provenance, missing_value_treatment=fill_note)

    evaluation = (
        _backtest(observations, forecaster_candidates, backtest_holdout, mase_season_length, QUANTILE_LEVELS)
        if forecaster_candidates
        else []
    )

    forecast_meta = None
    forecast = []
    if forecaster_candidates:
        forecast, used = select_forecast(forecaster_candidates, observations, horizon, QUANTILE_LEVELS)
        forecast_meta = ForecastMeta(
            model=used.name,
            model_version=used.version,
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
    observations: list[ObservationPoint],
    forecaster_candidates: list[Forecaster],
    holdout: int,
    mase_season_length: int,
    quantile_levels: tuple[float, ...],
) -> list[EvaluationMetric]:
    if len(observations) <= holdout + mase_season_length:
        return []  # not enough history left to fit after holding out the backtest window

    train, test = observations[:-holdout], observations[-holdout:]
    backtest_forecast, used = select_forecast(forecaster_candidates, train, holdout, quantile_levels)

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
            description=f"Mean absolute error over the last {holdout} held-out points ({used.name}).",
        ),
        EvaluationMetric(
            metric="RMSE",
            value=round(root_mean_squared_error(actual, predicted), 4),
            description="Root mean squared error over the same holdout.",
        ),
        EvaluationMetric(
            metric="MASE",
            value=round(
                mean_absolute_scaled_error(actual, predicted, training_values, mase_season_length), 4
            ),
            description="Holdout MAE relative to in-sample naive MAE. Below 1.0 beats that baseline.",
        ),
        EvaluationMetric(
            metric="coverage",
            value=round(interval_coverage(actual, lower, upper), 4),
            description=f"Share of held-out points inside the interval; nominal target is {nominal_coverage:.0%}.",
        ),
    ]
