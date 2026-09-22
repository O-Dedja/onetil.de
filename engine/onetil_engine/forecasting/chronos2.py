"""
Chronos-2 adapter — not yet wired to a real environment.

Chronos-2 (Amazon Web Services / Amazon Science, released 20 Oct
2025) is a 120M-parameter, encoder-only time series foundation model
for zero-shot univariate, multivariate, and covariate-informed
forecasting, producing multi-step quantile forecasts directly from a
pandas DataFrame.

    Model card: https://huggingface.co/amazon/chronos-2
    Paper:      https://arxiv.org/abs/2510.15821
    Package:    chronos-forecasting  (pip install "chronos-forecasting>=2.1.0")

Declared as the `chronos` extra in pyproject.toml so the heavy ML
dependencies (torch included) stay opt-in — importing this module
does not require them; only calling `forecast()` does.

This is deliberately a stub. The sandbox this repository was first
built in has no GPU and no access to Hugging Face's servers, so the
call below is written against the package's documented DataFrame-in
/ DataFrame-out interface but has not been executed end-to-end.
Treat the method body as a strong, literature-grounded draft, not a
verified contract — confirm `predict_df`'s exact keyword arguments
and quantile-column naming against whatever `chronos-forecasting`
version you install; ML library APIs move faster than this comment
will be updated, and claiming otherwise would be exactly the kind of
false certainty this whole project argues against.

To activate: `pip install -e ".[chronos]"`, then swap
`SeasonalNaiveForecaster()` for `Chronos2Forecaster()` in
`pipeline.py`. Nothing else changes — that is what `forecasting/base.py`
is for.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from onetil_engine.contracts import ForecastPoint, ObservationPoint


@dataclass(frozen=True)
class Chronos2Forecaster:
    model_id: str = "amazon/chronos-2"
    name: str = "chronos-2"
    version: str = "unverified"  # replace with the installed chronos-forecasting version on first real run

    def forecast(
        self,
        observations: Sequence[ObservationPoint],
        horizon: int,
        quantile_levels: Sequence[float],
    ) -> list[ForecastPoint]:
        try:
            import pandas as pd
            from chronos import Chronos2Pipeline
        except ImportError as exc:
            raise ImportError(
                "Chronos2Forecaster requires the optional 'chronos' extra: "
                'pip install -e ".[chronos]"'
            ) from exc

        pipeline = Chronos2Pipeline.from_pretrained(self.model_id)

        context = pd.DataFrame(
            {
                "item_id": "series",
                "timestamp": [o.date for o in observations],
                "target": [o.value for o in observations],
            }
        )

        # UNVERIFIED (see module docstring): `predict_df` is the unified
        # DataFrame API chronos-forecasting converged on from v2.1.0.
        # Confirm the quantile-column naming (commonly the level itself,
        # e.g. "0.1") before trusting `forecast_df` below.
        forecast_df = pipeline.predict_df(
            context,
            prediction_length=horizon,
            quantile_levels=list(quantile_levels),
        )

        lower_level, upper_level = min(quantile_levels), max(quantile_levels)
        return [
            ForecastPoint(
                date=str(row["timestamp"])[:10],
                median=float(row.get("0.5", row.get("mean"))),
                lower=float(row[str(lower_level)]),
                upper=float(row[str(upper_level)]),
            )
            for _, row in forecast_df.iterrows()
        ]
