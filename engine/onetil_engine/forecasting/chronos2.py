"""Amazon Chronos-2 zero-shot quantile forecasts, with cached model weights.

The tensor interface is deliberately used instead of pandas timestamps: the
same pretrained model can therefore forecast the Nile archive's early dates.
Only values enter the neural model; dates are advanced using the stated cadence.
See https://github.com/amazon-science/chronos-forecasting for predict_quantiles.
"""

from __future__ import annotations

import math
import os
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from importlib.metadata import PackageNotFoundError, version
from itertools import pairwise

from onetil_engine.contracts import ForecastPoint, ObservationPoint
from onetil_engine.processing.dates import add_periods

MODEL_ID = "amazon/chronos-2"
MAX_CONTEXT = 8192


@lru_cache(maxsize=1)
def load_pipeline():
    """One read-only pretrained model per process; never fit on a request.

    Runtime network loading is opt-in. Production images should retain verified
    Hub weights at CHRONOS_MODEL_PATH or in HF_HOME before accepting traffic.
    """
    try:
        import torch
        from chronos import Chronos2Pipeline
    except ImportError as exc:
        raise ImportError(
            "Chronos-2 requires the chronos extra: pip install -e 'engine[chronos]'"
        ) from exc
    threads = int(os.environ.get("CHRONOS_CPU_THREADS", "4"))
    if not 1 <= threads <= 64:
        raise ValueError("CHRONOS_CPU_THREADS must be from 1 to 64")
    torch.set_num_threads(threads)
    return Chronos2Pipeline.from_pretrained(
        os.environ.get("CHRONOS_MODEL_PATH", MODEL_ID),
        device_map=os.environ.get("CHRONOS_DEVICE", "cpu"),
        torch_dtype=torch.float32,
        local_files_only=os.environ.get("CHRONOS_LOCAL_FILES_ONLY", "1") != "0",
    )


def infer_frequency(observations: Sequence[ObservationPoint]) -> str:
    """Infer only an unambiguous regular calendar; explicit cadence is preferred."""
    dates = [date.fromisoformat(point.date) for point in observations[-32:]]
    if len(dates) < 2:
        raise ValueError("Chronos-2 needs at least two observations or an explicit frequency")
    for frequency in ("daily", "weekly", "monthly", "quarterly", "annual"):
        if all(add_periods(a, frequency, 1) == b for a, b in pairwise(dates)):
            return frequency
    raise ValueError("Chronos-2 requires a stated frequency for irregular observations")


@dataclass(frozen=True)
class Chronos2Forecaster:
    frequency: str | None = None
    name: str = "chronos-2"

    @property
    def version(self) -> str:
        try:
            return version("chronos-forecasting")
        except PackageNotFoundError:
            return "not-installed"

    def forecast(
        self,
        observations: Sequence[ObservationPoint],
        horizon: int,
        quantile_levels: Sequence[float],
    ) -> list[ForecastPoint]:
        if not observations or not 1 <= horizon <= 120:
            raise ValueError("Chronos-2 needs observations and a horizon from 1 to 120")
        levels = sorted(set(quantile_levels) | {0.5})
        if len(levels) < 2 or any(level < 0.1 or level > 0.9 for level in levels):
            raise ValueError("Chronos-2 quantiles must lie between 0.1 and 0.9")
        if any(not math.isfinite(point.value) for point in observations):
            raise ValueError("Chronos-2 observations must be finite")
        frequency = self.frequency or infer_frequency(observations)
        try:
            import torch
        except ImportError as exc:
            raise ImportError("Chronos-2 requires the optional chronos dependencies") from exc
        pipeline = load_pipeline()
        # Shape from the upstream API: one series -> (1, horizon, n_quantiles).
        values = torch.tensor([point.value for point in observations[-MAX_CONTEXT:]], dtype=torch.float32)
        with torch.inference_mode():
            quantiles, _ = pipeline.predict_quantiles(
                inputs=[values], prediction_length=horizon, quantile_levels=levels,
                context_length=MAX_CONTEXT, batch_size=1,
            )
        rows = quantiles[0][0].detach().cpu().tolist()
        if len(rows) != horizon or any(len(row) != len(levels) for row in rows):
            raise RuntimeError("Chronos-2 returned an unexpected quantile shape")
        lower_index, median_index, upper_index = 0, levels.index(0.5), len(levels) - 1
        last_date = date.fromisoformat(observations[-1].date)
        result = []
        for step, row in enumerate(rows, 1):
            lower, median, upper = row[lower_index], row[median_index], row[upper_index]
            if not all(math.isfinite(value) for value in (lower, median, upper)) or not lower <= median <= upper:
                raise RuntimeError("Chronos-2 returned invalid or crossed quantiles")
            result.append(ForecastPoint(
                date=add_periods(last_date, frequency, step).isoformat(),
                median=float(median), lower=float(lower), upper=float(upper),
            ))
        return result
