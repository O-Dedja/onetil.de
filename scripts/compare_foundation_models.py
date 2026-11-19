"""CPU-only official inference. Publish only after all models complete all origins."""
import argparse
import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path

from onetil_engine.comparison import (
    CONTEXT,
    HORIZON,
    MODELS,
    checkpoints,
    digest,
    score,
    validate,
)
from onetil_engine.comparison_series import SERIES

ROOT = Path(__file__).resolve().parents[1]


def infer(key, tasks, target, season_length, horizon=HORIZON, frequency="daily"):
    if key == "autoarima":
        from onetil_engine.comparison_autoarima import infer_autoarima
        return infer_autoarima(tasks, target, season_length,horizon)
    import numpy as np
    import torch
    from huggingface_hub import snapshot_download
    torch.set_num_threads(2)
    torch.manual_seed(0)
    snapshot = Path(snapshot_download(MODELS[key]))
    revision = snapshot.name
    inputs = [np.array([p["value"] for p in t["context"]], dtype=np.float32) for t in tasks]
    if key == "chronos-2":
        from chronos import Chronos2Pipeline
        model = Chronos2Pipeline.from_pretrained(str(snapshot), device_map="cpu", torch_dtype=torch.float32, local_files_only=True)
        def predict(x):
            q, _ = model.predict_quantiles(inputs=[torch.tensor(x)], prediction_length=horizon,
                                           quantile_levels=[0.1, 0.5, 0.9], context_length=CONTEXT, batch_size=1)
            return q[0][0].detach().cpu().numpy()
        package = "chronos-forecasting"
    elif key == "timesfm-2.5":
        import timesfm
        model = timesfm.TimesFM_2p5_200M_torch.from_pretrained(str(snapshot), torch_compile=False)
        model.compile(timesfm.ForecastConfig(max_context=CONTEXT, max_horizon=horizon,
                      normalize_inputs=True, use_continuous_quantile_head=True,
                      force_flip_invariance=True, infer_is_positive=False, fix_quantile_crossing=True))
        def predict(x):
            _, q = model.forecast(horizon=horizon, inputs=[x])
            return q[0][:, [1, 5, 9]]
        package = "timesfm"
    else:
        from timestral import TimestralForecaster
        model = TimestralForecaster.from_pretrained(str(snapshot), device="cpu")
        def predict(x):
            result = model.forecast(x, prediction_length=horizon, clip_nonnegative=False)
            return np.stack([np.asarray(result.quantile(q)).reshape(-1) for q in (0.1, 0.5, 0.9)], axis=-1)
        package = "timestral"
    previous = json.loads(target.read_text()) if target.exists() else {}
    cached = next((m for m in previous.get("models", []) if m["id"] == key and m["revision"] == revision and m["packageVersion"] == version(package)), {}) if previous.get("recipe") == ("hourly-v1" if frequency=="hourly" else "daily-v2") and previous.get("horizon")==horizon else {}
    entries = []
    with torch.inference_mode():
        for task, x in zip(tasks, inputs):
            prior = next((e for e in cached.get("entries", []) if e["inputHash"] == digest(task["context"]) and e["origin"] == task["origin"]), None)
            rows = prior["quantiles"] if prior else predict(x).astype(float).tolist()
            validate(rows,horizon)
            entries.append({"origin": task["origin"], "inputHash": digest(task["context"]), "quantiles": rows,
                            "scores": score(task["context"], task["actual"], rows, season_length,horizon)})
    return {"id": key, "model": MODELS[key], "kind": "pretrained", "sourceUrl": "https://huggingface.co/"+MODELS[key], "revision": revision, "packageVersion": version(package), "entries": entries}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--series",choices=list(SERIES),default="demand")
    parser.add_argument("--model", choices=list(MODELS))
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    profile = SERIES[args.series]
    source_path = ROOT / "data/comparison" / (profile["sourceFile"]+".json")
    target = ROOT / "web/public/studies" / (profile["artifact"]+".json")
    source = json.loads(source_path.read_text())
    frequency=profile.get("frequency","daily")
    horizon=profile.get("horizon",HORIZON)
    tasks = checkpoints(source["observations"],frequency,horizon)
    if args.model:
        args.output.write_text(json.dumps(infer(args.model, tasks, target, profile["seasonLength"],horizon,frequency), allow_nan=False))
        return
    import tempfile
    models = []
    # Separate processes bound peak memory and release each set of weights.
    with tempfile.TemporaryDirectory() as directory:
        for key in MODELS:
            path = Path(directory) / f"{key}.json"
            subprocess.run([sys.executable, __file__, "--series", args.series, "--model", key, "--output", str(path)], check=True)
            models.append(json.loads(path.read_text()))
    artifact = {"schemaVersion": 2, "frequency": frequency, "seasonLength": profile["seasonLength"], "seriesId": args.series, "title": profile["name"], "artifactUrl": "/studies/"+profile["artifact"]+".json", "recipe": "hourly-v1" if frequency=="hourly" else "daily-v2", "status": "ready", "generatedAt": datetime.now(UTC).isoformat(),
                "sourceHash": digest(source["observations"]), "source": source["provenance"],
                "observations": source["observations"], "horizon": horizon, "contextLimit": CONTEXT,
                "checkpoints": [{"origin": t["origin"], "inputHash": digest(t["context"]), "contextCount": len(t["context"]),
                                 "actual": t["actual"]} for t in tasks], "models": models}
    temporary = target.with_suffix(".tmp")
    temporary.write_text(json.dumps(artifact, indent=2, allow_nan=False) + "\n")
    os.replace(temporary, target)


if __name__ == "__main__":
    main()
