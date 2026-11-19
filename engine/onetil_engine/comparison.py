"""Common-cutoff, original-unit evaluation of pretrained and fitted quantile forecasts."""
import hashlib
import itertools
import json
import math

LEVELS = (0.1, 0.5, 0.9)
HORIZON = 28
CONTEXT = 512
MODELS = {
    "chronos-2": "amazon/chronos-2",
    "timesfm-2.5": "google/timesfm-2.5-200m-pytorch",
    "timestral": "mistralai/Timestral-209M",
    "autoarima": "StatsForecast AutoARIMA",
}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def checkpoints(observations, frequency="daily", horizon=HORIZON):
    from datetime import datetime, timedelta

    if frequency not in ("daily", "hourly"):
        raise ValueError("Unsupported comparison cadence")
    minimum=CONTEXT+6*horizon+(24 if frequency=="hourly" else 0)
    if len(observations) < minimum:
        raise ValueError(f"Comparison requires at least {minimum} {frequency} observations")
    dates = [p["date"] for p in observations]
    if dates != sorted(set(dates)) or any(not math.isfinite(p["value"]) for p in observations):
        raise ValueError("Observations must be finite, unique and ordered")
    step=timedelta(hours=1) if frequency=="hourly" else timedelta(days=1)
    if any(datetime.fromisoformat(b)-datetime.fromisoformat(a)!=step for a,b in itertools.pairwise(dates)):
        raise ValueError(f"Comparison requires a complete {frequency} calendar; no imputation")
    # Six non-overlapping holdouts, then the current origin.
    latest = len(observations)-1
    anchor=latest
    if frequency=="hourly":
        # Fixed UTC-day holdouts permit fit reuse throughout the day. All
        # historical outcomes precede the live cutoff; no scoring-based selection.
        anchor-=datetime.fromisoformat(dates[-1]).hour
    ends = [anchor - horizon*k for k in range(6, 0, -1)] + [latest]
    return [{"origin": dates[i], "context": observations[i-CONTEXT+1:i+1],
             "actual": observations[i+1:i+1+horizon]} for i in ends]


def validate(rows, horizon=HORIZON):
    if len(rows) != horizon or any(len(r) != 3 or not all(math.isfinite(v) for v in r) or not r[0] <= r[1] <= r[2] for r in rows):
        raise ValueError(f"Expected {horizon} finite, ordered q10/q50/q90 rows")


def score(context, actual, rows, season_length=7, horizon=HORIZON):
    validate(rows,horizon)
    if len(actual) != horizon:
        return None
    if not 1 <= season_length < len(context):
        raise ValueError("Invalid training scale lag")
    errors = [abs(a["value"] - r[1]) for a, r in zip(actual, rows)]
    scale = sum(abs(a["value"] - b["value"]) for a, b in zip(context[season_length:], context[:-season_length])) / (len(context)-season_length)
    pinball = sum(max(q*(a["value"]-v), (q-1)*(a["value"]-v)) for a, row in zip(actual, rows) for q, v in zip(LEVELS, row)) / (horizon*3)
    return {"mae": sum(errors)/horizon, "mase": sum(errors)/horizon/scale if scale else None,
            "pinball": pinball, "coverage": sum(r[0] <= a["value"] <= r[2] for a, r in zip(actual, rows))/horizon,
            "width": sum(r[2]-r[0] for r in rows)/horizon}
