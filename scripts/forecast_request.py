"""Run one engine forecaster for the web API."""

from __future__ import annotations

import json
import sys

from onetil_engine.contracts import ObservationPoint
from onetil_engine.forecasting import (
    AutoARIMAForecaster,
    AutoETSForecaster,
    Chronos2Forecaster,
    NaiveDriftForecaster,
    SeasonalNaiveForecaster,
)


def main() -> None:
    request = json.load(sys.stdin)
    observations = [ObservationPoint(**point) for point in request["observations"]]
    frequency = request["frequency"]
    model = request["model"]
    forecasters = {
        "chronos-2": Chronos2Forecaster(),
        "autoets": AutoETSForecaster(frequency=frequency),
        "autoarima": AutoARIMAForecaster(frequency=frequency),
        "seasonal-naive": SeasonalNaiveForecaster(frequency=frequency),
        "naive-drift": NaiveDriftForecaster(frequency=frequency),
    }
    if model not in forecasters:
        raise ValueError(f"Unknown forecasting model: {model}")

    forecast = forecasters[model].forecast(observations, int(request["horizon"]), (0.1, 0.5, 0.9))
    print(json.dumps({"model": model, "forecast": [point.__dict__ for point in forecast]}))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise
