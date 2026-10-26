"""Incremental, prefix-only model forecasts for static publication.

These files contain completed model inference, never a substitute prediction.
The browser selects a saved origin; GitHub's scheduled job does the computation.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import struct
import time
from bisect import bisect_right
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Any

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting.auto_arima import AutoARIMAForecaster
from onetil_engine.forecasting.auto_ets import AutoETSForecaster
from onetil_engine.pipeline import validate_observations
from onetil_engine.processing.dates import add_months, add_periods
from onetil_engine.service import run_forecast

SCHEMA_VERSION = 1
MODELS = ("chronos-2", "autoets", "autoarima")
QUANTILES = [0.1, 0.5, 0.9]
MIN_TRAINING = 24


@dataclass
class GenerationReport:
    computed: int = 0
    reused: int = 0
    deferred: int = 0
    pruned: int = 0
    written: int = 0
    chronos_runs: int = 0
    failures: list[str] = field(default_factory=list)


def input_hash(frequency: str, observations: Iterable[ObservationPoint]) -> str:
    """Cross-language hash of raw inputs, excluding every future observation.

    SHA256 of ASCII cadence + newline + newline-separated date, tab, and the
    big-endian IEEE754 float64 value encoded as lowercase hex. No final newline.
    JavaScript can produce each number with DataView.setFloat64(..., false).
    """
    result = hashlib.sha256((frequency + "\n").encode("ascii"))
    for index, point in enumerate(observations):
        if index:
            result.update(b"\n")
        result.update((point.date + "\t" + struct.pack(">d", float(point.value)).hex()).encode("ascii"))
    return result.hexdigest()


def prefix_hashes(frequency: str, observations: list[ObservationPoint], origins: set[str]) -> dict[str, str]:
    """Calculate many checkpoint hashes in one pass through a long history."""
    result = hashlib.sha256((frequency + "\n").encode("ascii"))
    hashes = {}
    for index, point in enumerate(observations):
        if index:
            result.update(b"\n")
        result.update((point.date + "\t" + struct.pack(">d", float(point.value)).hex()).encode("ascii"))
        if point.date in origins:
            hashes[point.date] = result.hexdigest()
    return hashes


def select_origins(
    observations: list[ObservationPoint], frequency: str, *, historical_count: int = 12,
    recent_quarters: int = 21, annual_recent: int = 10, min_training: int = MIN_TRAINING,
) -> list[str]:
    """Stable calendar checkpoints plus the latest available observation.

    Twelve widely spaced historical checkpoints and quarterly checkpoints over
    roughly five recent years keep CPU use and the published bundle bounded.
    Annual archives use their last ten observations. Calendar anchoring prevents
    appending one day from invalidating every historical checkpoint.
    """
    if min_training < 3 or historical_count < 2 or recent_quarters < 1 or annual_recent < 1:
        raise ValueError("invalid checkpoint-grid settings")
    if len(observations) < min_training:
        return []
    dates = [point.date for point in observations]
    first_index = min_training - 1
    first = date.fromisoformat(dates[first_index])
    last = date.fromisoformat(dates[-1])
    selected = {dates[first_index], dates[-1]}

    def at_or_before(target: date) -> None:
        index = bisect_right(dates, target.isoformat()) - 1
        if index >= first_index:
            selected.add(dates[index])

    span = last.year - first.year
    year_step = max(1, math.ceil(span / (historical_count - 1)))
    for year in range(first.year, last.year + 1, year_step):
        at_or_before(date(year, 1, 1))
    if frequency == "annual":
        selected.update(dates[max(first_index, len(dates) - annual_recent):])
    else:
        quarter = date(last.year, ((last.month - 1) // 3) * 3 + 1, 1)
        for step in range(recent_quarters):
            try:
                at_or_before(add_months(quarter, -3 * step))
            except ValueError:
                break
    return sorted(selected)


def model_version(model: str) -> str:
    if model == "chronos-2":
        try:
            return version("chronos-forecasting")
        except PackageNotFoundError:
            return "not-installed"
    return AutoETSForecaster.version if model == "autoets" else AutoARIMAForecaster.version


def _load(path: Path, dataset_id: str) -> dict[str, Any]:
    if not path.exists():
        return {"schemaVersion": SCHEMA_VERSION, "id": dataset_id, "models": {}}
    body = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(body, dict) or body.get("schemaVersion") != SCHEMA_VERSION or body.get("id") != dataset_id:
        raise ValueError("existing forecast cache has an incompatible schema or dataset id")
    models = body.get("models")
    if not isinstance(models, dict) or any(name not in MODELS for name in models):
        raise ValueError("existing forecast cache contains an invalid model catalogue")
    for catalogue in models.values():
        if not isinstance(catalogue, dict) or not isinstance(catalogue.get("entries"), list):
            raise TypeError("existing forecast cache entries must be arrays")
    return body


def _valid_entry(entry: Any, model: str, points: list[ObservationPoint], frequency: str, hashes: dict[str, str]) -> bool:
    if not isinstance(entry, dict) or entry.get("model") != model:
        return False
    origin = entry.get("origin")
    if not isinstance(origin, str) or entry.get("inputHash") != hashes.get(origin) or origin not in hashes:
        return False
    forecast, training = entry.get("forecast"), entry.get("training")
    if not isinstance(forecast, list) or not 1 <= len(forecast) <= 120 or not isinstance(training, dict):
        return False
    if entry.get("quantileLevels") != QUANTILES or not isinstance(entry.get("modelVersion"), str):
        return False
    if not isinstance(entry.get("methodology"), str) or not isinstance(entry.get("computedAt"), str):
        return False
    try:
        date.fromisoformat(training["start"])
        if not points[0].date <= training["start"] <= origin or training["end"] != origin:
            return False
        count = sum(training["start"] <= point.date <= origin for point in points)
        if training["count"] != count or count < 3:
            return False
        for step, point in enumerate(forecast, 1):
            if point["date"] != add_periods(date.fromisoformat(origin), frequency, step).isoformat():
                return False
            bounds = [point["lower"], point["median"], point["upper"]]
            if any(isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) for value in bounds):
                return False
            if not bounds[0] <= bounds[1] <= bounds[2]:
                return False
    except (ValueError, KeyError, TypeError, OverflowError):
        return False
    return True


def _write_if_changed(path: Path, body: dict[str, Any]) -> bool:
    serialized = json.dumps(body, indent=2, allow_nan=False, ensure_ascii=False) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == serialized:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".json.tmp")
    try:
        temporary.write_text(serialized, encoding="utf-8")
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
    return True


def generate_caches(
    registry_dir: Path, output_dir: Path, *, models: tuple[str, ...] = MODELS,
    horizon: int = 120, max_chronos_runs: int = 32, max_seconds: float = 1800,
    dataset_ids: set[str] | None = None, predictor: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    version_for: Callable[[str], str] = model_version, progress: Callable[[str], None] | None = None,
    min_training: int = MIN_TRAINING,
) -> GenerationReport:
    """Retain valid results, compute only missing/changed checkpoints, and save.

    Unavailable models never receive baseline substitutes. Errors preserve all
    still-valid completed entries; stale prefixes are removed even on failure.
    A bounded per-invocation budget defers work without fabricating availability.
    """
    if not models or any(model not in MODELS for model in models) or len(set(models)) != len(models):
        raise ValueError("choose unique supported cached models")
    if not 1 <= horizon <= 120 or max_chronos_runs < 0 or max_seconds < 0:
        raise ValueError("invalid horizon or computation budget")
    predictor = predictor or run_forecast
    report = GenerationReport()
    started = time.monotonic()
    datasets = []
    paths = sorted(registry_dir.glob("*.json"))
    for path in paths:
        if dataset_ids is not None and path.stem not in dataset_ids:
            continue
        try:
            artifact = json.loads(path.read_text(encoding="utf-8"))
            dataset_id = artifact["id"]
            if dataset_id != path.stem or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", dataset_id):
                raise ValueError("registry id must match its filename-safe slug")
            points = validate_observations([ObservationPoint(**point) for point in artifact["observations"]])
            frequency = artifact["provenance"]["frequency"]
            origins = select_origins(points, frequency, min_training=min_training)
            old = _load(output_dir / path.name, dataset_id)
            old_origins = {entry.get("origin") for catalogue in old["models"].values() for entry in catalogue["entries"] if isinstance(entry, dict)}
            hashes = prefix_hashes(frequency, points, set(origins) | old_origins)
            entries = {}
            for model in MODELS:
                retained = {}
                for entry in old["models"].get(model, {}).get("entries", []):
                    if _valid_entry(entry, model, points, frequency, hashes):
                        retained[entry["origin"]] = entry
                    else:
                        report.pruned += 1
                # Keep the previous latest completed origin if the new latest
                # cannot run, without unbounded daily cache growth.
                previous_latest = max(retained, default=None)
                entries[model] = {origin: entry for origin, entry in retained.items() if origin in origins or origin == previous_latest}
            datasets.append({"id": dataset_id, "points": points, "frequency": frequency,
                             "origins": list(reversed(origins)), "hashes": hashes,
                             "entries": entries, "path": output_dir / path.name})
        except (ValueError, TypeError, KeyError, OSError) as exc:
            report.failures.append(f"{path.stem}: {exc}")

    unavailable = set()
    # Round-robin datasets, latest first, so a short budget does not starve
    # every dataset after the first long solar history.
    for rank in range(max((len(dataset["origins"]) for dataset in datasets), default=0)):
        for dataset in datasets:
            if rank >= len(dataset["origins"]):
                continue
            origin = dataset["origins"][rank]
            prefix = [point for point in dataset["points"] if point.date <= origin]
            for model in models:
                cached = dataset["entries"][model].get(origin)
                if cached and cached["modelVersion"] == version_for(model) and len(cached["forecast"]) >= horizon:
                    report.reused += 1
                    continue
                exhausted = max_seconds > 0 and time.monotonic() - started >= max_seconds
                if model in unavailable or exhausted or model == "chronos-2" and report.chronos_runs >= max_chronos_runs:
                    report.deferred += 1
                    continue
                if model == "chronos-2":
                    report.chronos_runs += 1
                try:
                    result = predictor({"model": model, "frequency": dataset["frequency"], "origin": origin,
                                        "horizon": horizon, "observations": [
                                            {"date": point.date, "value": point.value} for point in prefix
                                        ]})
                    entry = {**result, "model": model, "origin": origin,
                             "inputHash": dataset["hashes"][origin],
                             "computedAt": datetime.now(UTC).isoformat().replace("+00:00", "Z")}
                    if result.get("model") != model or result.get("origin") != origin or len(entry.get("forecast", [])) != horizon:
                        raise ValueError("model returned a different model, origin, or horizon")
                    if not _valid_entry(entry, model, dataset["points"], dataset["frequency"], dataset["hashes"]):
                        raise ValueError("model returned invalid forecast values or training metadata")
                    dataset["entries"][model][origin] = entry
                    report.computed += 1
                    if progress:
                        progress(f"computed {dataset['id']} {model} at {origin}")
                except Exception as exc:  # noqa: BLE001 — preserve independent completed results
                    report.failures.append(f"{dataset['id']} {model} at {origin}: {exc}")
                    if isinstance(exc, (ImportError, OSError)):
                        unavailable.add(model)
    for dataset in datasets:
        body = {"schemaVersion": SCHEMA_VERSION, "id": dataset["id"], "models": {
            model: {"entries": [entries[origin] for origin in sorted(entries)]}
            for model, entries in dataset["entries"].items()
        }}
        if _write_if_changed(dataset["path"], body):
            report.written += 1
    return report
