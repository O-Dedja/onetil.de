"""Exercise official pretrained Chronos-2 on retained CO2 observations.

Downloads use the standard verified Hub client. This check does not replace
forecast evaluation; it demonstrates that the actual pretrained model runs.
"""
from __future__ import annotations

import json
import math
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine"))


def main() -> None:
    from huggingface_hub import snapshot_download

    from onetil_engine.contracts import ObservationPoint
    from onetil_engine.forecasting.chronos2 import (
        MODEL_ID,
        Chronos2Forecaster,
        load_pipeline,
    )
    from onetil_engine.processing.dates import add_periods

    snapshot_download(repo_id=MODEL_ID)
    artifact = json.loads((ROOT / "data/registry/co2-mauna-loa.json").read_text())
    observations = [ObservationPoint(**point) for point in artifact["observations"][-108:-12]]
    model = Chronos2Forecaster(frequency="monthly")
    forecast = model.forecast(observations, 12, (0.1, 0.5, 0.9))
    assert len(forecast) == 12
    for step, point in enumerate(forecast, 1):
        assert point.date == add_periods(date.fromisoformat(observations[-1].date), "monthly", step).isoformat()
        assert all(math.isfinite(value) for value in (point.lower, point.median, point.upper))
        assert point.lower <= point.median <= point.upper
    assert load_pipeline() is load_pipeline(), "The pretrained model must be reused across requests"
    print(f"Real {MODEL_ID} inference passed ({model.version}): {len(observations)} training observations, 12 forecasts.")


if __name__ == "__main__":
    main()
