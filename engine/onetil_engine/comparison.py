"""Common-cutoff, original-unit evaluation of pretrained quantile forecasts."""
import hashlib
import itertools
import json
import math

LEVELS = (0.1, 0.5, 0.9)
HORIZON = 12
CONTEXT = 120
MODELS = {
    "chronos-2": "amazon/chronos-2",
    "timesfm-2.5": "google/timesfm-2.5-200m-pytorch",
    "timestral": "mistralai/Timestral-209M",
}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def checkpoints(observations):
    dates = [p["date"] for p in observations]
    if dates != sorted(set(dates)):
        raise ValueError("Observations must be unique and ordered")
    from datetime import date

    from onetil_engine.processing.dates import add_periods
    if any(add_periods(date.fromisoformat(a), "monthly", 1).isoformat() != b for a, b in itertools.pairwise(dates)):
        raise ValueError("Comparison requires a complete monthly calendar; no imputation")
    ends = [i for i, p in enumerate(observations) if p["date"] in [f"{y}-12-01" for y in range(2019, 2025)] and i + HORIZON < len(observations)]
    ends.append(len(observations) - 1)
    return [{"origin": dates[i], "context": observations[max(0, i-CONTEXT+1):i+1],
             "actual": observations[i+1:i+1+HORIZON]} for i in ends]


def validate(rows):
    if len(rows) != HORIZON or any(len(r) != 3 or not all(math.isfinite(v) for v in r) or not r[0] <= r[1] <= r[2] for r in rows):
        raise ValueError("Expected 12 finite, ordered q10/q50/q90 rows")


def score(context, actual, rows):
    validate(rows)
    if len(actual) != HORIZON:
        return None
    errors = [abs(a["value"] - r[1]) for a, r in zip(actual, rows)]
    scale = sum(abs(a["value"] - b["value"]) for a, b in zip(context[12:], context[:-12])) / (len(context)-12)
    pinball = sum(max(q*(a["value"]-v), (q-1)*(a["value"]-v)) for a, row in zip(actual, rows) for q, v in zip(LEVELS, row)) / (HORIZON*3)
    return {"mae": sum(errors)/HORIZON, "mase": sum(errors)/HORIZON/scale if scale else None,
            "pinball": pinball, "coverage": sum(r[0] <= a["value"] <= r[2] for a, r in zip(actual, rows))/HORIZON,
            "width": sum(r[2]-r[0] for r in rows)/HORIZON}
