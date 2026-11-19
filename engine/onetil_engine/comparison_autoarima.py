"""Likelihood-fitted StatsForecast AutoARIMA, isolated to each training prefix."""
from __future__ import annotations

import json
import math
from importlib.metadata import version

from onetil_engine.comparison import HORIZON, digest, score, validate

SETTINGS = {
    "max_p": 3, "max_q": 3, "max_P": 1, "max_Q": 1,
    "max_d": 2, "max_D": 1, "nmodels": 40,
    "stepwise": True, "approximation": False, "ic": "aicc", "method": "CSS-ML",
    "allowdrift": True, "allowmean": True,
}
SOURCE = "https://github.com/Nixtla/statsforecast"


def fit_prefix(context, season_length, horizon=HORIZON):
    import numpy as np
    from statsforecast.models import AutoARIMA

    values = np.array([p["value"] for p in context], dtype=np.float64)
    if len(values) < 20 or not np.isfinite(values).all():
        raise ValueError("AutoARIMA requires a finite training prefix")
    model = AutoARIMA(**SETTINGS, season_length=season_length, seasonal=season_length > 1).fit(values)
    forecast = model.predict(h=horizon, level=[80])
    # Native Gaussian forecast mean is also q50; bounds are the native 80% interval.
    rows = np.column_stack([forecast["lo-80"], forecast["mean"], forecast["hi-80"]]).astype(float).tolist()
    validate(rows,horizon)
    p, q, big_p, big_q, period, d, big_d = (int(v) for v in model.model_["arma"])
    aicc = float(model.model_["aicc"])
    return rows, {"order": [p,d,q], "seasonalOrder": [big_p,big_d,big_q,period],
                  "aicc": aicc if math.isfinite(aicc) else None}


def infer_autoarima(tasks, target, season_length, horizon=HORIZON):
    dependencies = {name: version(name) for name in ("statsforecast", "numpy", "scipy", "numba")}
    config = {**SETTINGS, "season_length": season_length, "seasonal": season_length > 1}
    if horizon!=HORIZON: config["horizon"]=horizon
    revision = digest({"adapterVersion": 1, "settings": config, "dependencies": dependencies})
    previous = json.loads(target.read_text()) if target.exists() else {}
    cached = next((m for m in previous.get("models",[]) if m["id"] == "autoarima" and m["revision"] == revision), {})
    entries = []
    for task in tasks:
        input_hash = digest(task["context"])
        prior = next((e for e in cached.get("entries",[]) if e["origin"] == task["origin"] and e["inputHash"] == input_hash), None)
        if prior:
            rows, fit = prior["quantiles"], prior["fit"]
            validate(rows,horizon)
        else:
            rows, fit = fit_prefix(task["context"], season_length) if horizon==HORIZON else fit_prefix(task["context"], season_length,horizon)
        entries.append({"origin": task["origin"], "inputHash": input_hash, "quantiles": rows, "fit": fit,
                        "scores": score(task["context"], task["actual"], rows, season_length,horizon)})
    return {"id": "autoarima", "model": "StatsForecast AutoARIMA", "kind": "fitted", "sourceUrl": SOURCE,
            "revision": revision, "packageVersion": dependencies["statsforecast"], "dependencies": dependencies,
            "settings": config, "intervalMethod": "Native Gaussian 80% ARIMA prediction interval; mean equals q50",
            "entries": entries}
