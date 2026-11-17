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


def checkpoints(observations):
    from datetime import date

    if len(observations) < CONTEXT + 6*HORIZON:
        raise ValueError("Comparison requires at least 680 daily observations")
    dates = [p["date"] for p in observations]
    if dates != sorted(set(dates)) or any(not math.isfinite(p["value"]) for p in observations):
        raise ValueError("Observations must be finite, unique and ordered")
    if any((date.fromisoformat(b)-date.fromisoformat(a)).days != 1 for a,b in itertools.pairwise(dates)):
        raise ValueError("Comparison requires a complete daily calendar; no imputation")
    # Six consecutive, non-overlapping 28-day holdouts, then the current origin.
    latest = len(observations)-1
    ends = [latest - HORIZON*k for k in range(6, 0, -1)] + [latest]
    return [{"origin": dates[i], "context": observations[i-CONTEXT+1:i+1],
             "actual": observations[i+1:i+1+HORIZON]} for i in ends]


def validate(rows):
    if len(rows) != HORIZON or any(len(r) != 3 or not all(math.isfinite(v) for v in r) or not r[0] <= r[1] <= r[2] for r in rows):
        raise ValueError("Expected 28 finite, ordered q10/q50/q90 rows")


def score(context, actual, rows, season_length=7):
    validate(rows)
    if len(actual) != HORIZON:
        return None
    if not 1 <= season_length < len(context):
        raise ValueError("Invalid training scale lag")
    errors = [abs(a["value"] - r[1]) for a, r in zip(actual, rows)]
    scale = sum(abs(a["value"] - b["value"]) for a, b in zip(context[season_length:], context[:-season_length])) / (len(context)-season_length)
    pinball = sum(max(q*(a["value"]-v), (q-1)*(a["value"]-v)) for a, row in zip(actual, rows) for q, v in zip(LEVELS, row)) / (HORIZON*3)
    return {"mae": sum(errors)/HORIZON, "mase": sum(errors)/HORIZON/scale if scale else None,
            "pinball": pinball, "coverage": sum(r[0] <= a["value"] <= r[2] for a, r in zip(actual, rows))/HORIZON,
            "width": sum(r[2]-r[0] for r in rows)/HORIZON}
