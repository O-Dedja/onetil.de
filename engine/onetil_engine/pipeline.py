"""Acquire observations, evaluate a model on held-out observations, and publish.

Missing calendar points may be forward-filled for model input only. They never
become published observations or held-out ground truth. Optional forecasters
fall back only when their dependencies are unavailable.
"""

from __future__ import annotations

import json
import math
import re
from dataclasses import replace
from datetime import date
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


def validate_observations(observations: list[ObservationPoint]) -> list[ObservationPoint]:
    """Reject unusable source responses before they replace last known good data."""
    if not observations:
        raise ValueError("source returned no observations")
    for point in observations:
        if date.fromisoformat(point.date).isoformat() != point.date:
            raise ValueError(f"non-canonical observation date: {point.date}")
        if not math.isfinite(point.value):
            raise ValueError(f"non-finite observation value on {point.date}")
    dates = [point.date for point in observations]
    if len(set(dates)) != len(dates):
        raise ValueError("duplicate observation dates")
    return sorted(observations, key=lambda point: point.date)


def select_forecast(
    candidates: list[Forecaster],
    observations: list[ObservationPoint],
    horizon: int,
    quantile_levels: tuple[float, ...],
) -> tuple[list[ForecastPoint], Forecaster]:
    last_error: Exception | None = None
    for forecaster in candidates:
        try:
            result = forecaster.forecast(observations, horizon, quantile_levels)
        except ImportError as exc:
            last_error = exc
            continue
        if len(result) != horizon:
            raise ValueError(f"{forecaster.name} returned the wrong forecast horizon")
        previous_date = observations[-1].date
        for point in result:
            date.fromisoformat(point.date)
            if point.date <= previous_date:
                raise ValueError(f"{forecaster.name} returned unordered forecast dates")
            if not all(math.isfinite(v) for v in (point.lower, point.median, point.upper)):
                raise ValueError(f"{forecaster.name} returned non-finite forecasts")
            if not point.lower <= point.median <= point.upper:
                raise ValueError(f"{forecaster.name} returned crossed quantiles")
            previous_date = point.date
        return result, forecaster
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
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", source.id):
        raise ValueError("dataset id must be a filename-safe slug")
    if min(horizon, backtest_holdout, mase_season_length) < 1:
        raise ValueError("horizon, holdout, and season length must be positive")
    raw = source.fetch()
    fresh = validate_observations(raw.observations)
    history_path = history_dir / f"{source.id}.csv" if history_dir else None
    observations = validate_observations(
        merge(load_history(history_path), fresh) if history_path else fresh
    )
    model_input, fill_note = fill_calendar_gaps(observations, raw.provenance.frequency)
    provenance = raw.provenance
    if history_path and source.id in {"earthquakes-m2-5", "geomagnetic-kp-index"}:
        # Earlier versions retained daily summaries without enough source
        # detail to verify complete days. A successful new fetch cannot verify
        # older days outside that feed's rolling coverage window.
        retained = [point for point in observations if point.date < fresh[0].date]
        if retained:
            provenance = replace(
                provenance,
                missing_value_treatment=(
                    (provenance.missing_value_treatment or "")
                    + "; older accumulated daily summaries retained; complete-day coverage "
                    "of legacy readings cannot be independently verified"
                ),
            )
    if len(model_input) != len(observations):
        provenance = replace(
            provenance,
            missing_value_treatment=(
                (provenance.missing_value_treatment or "Missing source readings omitted")
                + f"; model input only: {fill_note}. Published observations contain no filled values."
            ),
        )

    evaluation = []
    forecast_meta = None
    forecast = []
    if forecaster_candidates:
        forecast, used = select_forecast(forecaster_candidates, model_input, horizon, QUANTILE_LEVELS)
        # Score the same model that produced the published forecast.
        evaluation = _backtest(
            model_input, [used], backtest_holdout, mase_season_length, QUANTILE_LEVELS,
            observed_dates={point.date for point in observations},
        )
        forecast_meta = ForecastMeta(
            model=used.name,
            model_version=used.version,
            forecast_horizon=horizon,
            quantile_levels=list(QUANTILE_LEVELS),
            evaluation_methodology=(
                f"Single fixed-origin holdout over the final {backtest_holdout} calendar periods. "
                "Fit on preceding history and score only actual observed dates, excluding "
                "model-input fills. This small sample does not establish long-run calibration."
                if evaluation else "Not evaluated: insufficient observed holdout or training history."
            ),
        )

    artifact = SeriesArtifact(
        id=source.id, title=title, summary=summary, illustrative=illustrative,
        provenance=provenance, observations=observations, forecast_meta=forecast_meta,
        forecast=forecast, evaluation=evaluation,
    )
    # Serialize before touching either retained output. Strict JSON cannot carry NaN/Infinity.
    serialized = json.dumps(artifact.to_json_dict(), indent=2, allow_nan=False) + "\n"
    registry_dir.mkdir(parents=True, exist_ok=True)
    output = registry_dir / f"{source.id}.json"
    temporary = output.with_suffix(".json.tmp")
    temporary.write_text(serialized, encoding="utf-8")
    temporary.replace(output)
    if history_path:
        save_history(history_path, observations)
    return artifact


def _backtest(
    observations: list[ObservationPoint],
    forecaster_candidates: list[Forecaster],
    holdout: int,
    mase_season_length: int,
    quantile_levels: tuple[float, ...],
    *,
    observed_dates: set[str] | None = None,
) -> list[EvaluationMetric]:
    if len(observations) <= holdout + max(mase_season_length, 2):
        return []
    train, test = observations[:-holdout], observations[-holdout:]
    backtest_forecast, used = select_forecast(forecaster_candidates, train, holdout, quantile_levels)
    pairs = [
        (observation, forecast) for observation, forecast in zip(test, backtest_forecast)
        if observed_dates is None or observation.date in observed_dates
    ]
    if not pairs:
        return []
    if any(actual.date != predicted.date for actual, predicted in pairs):
        raise ValueError("backtest forecast dates do not align with the held-out calendar")
    actual = [o.value for o, _ in pairs]
    predicted = [f.median for _, f in pairs]
    lower = [f.lower for _, f in pairs]
    upper = [f.upper for _, f in pairs]
    nominal_coverage = max(quantile_levels) - min(quantile_levels)
    metrics = [
        EvaluationMetric(
            metric="MAE", value=round(mean_absolute_error(actual, predicted), 4),
            description=f"Mean absolute error on {len(pairs)} observed holdout points ({used.name}).",
        ),
        EvaluationMetric(
            metric="RMSE", value=round(root_mean_squared_error(actual, predicted), 4),
            description="Root mean squared error over the same observed holdout.",
        ),
    ]
    training_values = [o.value for o in train]
    try:
        mase = mean_absolute_scaled_error(actual, predicted, training_values, mase_season_length)
    except ValueError:
        # Constant seasonal histories have no scale; undefined is not a model failure.
        pass
    else:
        metrics.append(EvaluationMetric(
            metric="MASE", value=round(mase, 4),
            description=("Holdout MAE divided by in-sample seasonal-naive MAE; below 1 means "
                         "smaller error than that training scale, not a head-to-head holdout win."),
        ))
    metrics.append(EvaluationMetric(
        metric="coverage", value=round(interval_coverage(actual, lower, upper), 4),
        description=(f"Share of {len(pairs)} observed holdout points inside the interval; "
                     f"nominal target {nominal_coverage:.0%}. One holdout cannot establish calibration."),
    ))
    return metrics
