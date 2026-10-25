# onetil.de — engine

Data acquisition, forecasting, and evaluation. See the
[repository root README](../README.md) for the full picture and
[docs/architecture.md](../docs/architecture.md) for the reasoning
behind specific choices made in this directory.

## Commands

```bash
pip install -e ".[dev]"     # core has zero required dependencies
pytest                       # deterministic unit + published-artifact regression tests
ruff check .                 # lint
python ../scripts/run_pipeline.py   # regenerate ../data/registry/*.json
```

Optional extras, each opt-in because of what they pull in:

```bash
pip install -e ".[chronos]"   # chronos-forecasting + pandas (torch-sized)
pip install -e ".[openai]"    # openai SDK
```

## Where things live

- `contracts.py` — the data contract, mirrored by hand in
  `../web/lib/types.ts`.
- `acquisition/` — `DataSource` protocol; five active sources
  (`sunspots.py`, `co2.py`, `electricity.py`, `geomagnetic.py`, `earthquakes.py`),
  the annual Nile archive (`nile.py`), plus
  `synthetic_fixture.py`, kept only as a fast/deterministic test
  double (see docs/architecture.md).
- `history.py` — accumulates rolling-window sources across runs.
- `processing/` — calendar-gap filling, month/day/week arithmetic,
  event-to-daily-count aggregation.
- `forecasting/` — `Forecaster` protocol; `seasonal_naive.py` and
  `naive_drift.py` are real, tested baselines; `chronos2.py` is a
  documented adapter, used automatically once installed.
- `models/` — `ModelProvider` protocol; `openai_provider.py` is a
  documented stub, deliberately with no hardcoded model name.
- `evaluation/metrics.py` — MAE, RMSE, MASE, pinball loss, interval
  coverage. All pure functions over plain floats.
- `pipeline.py` — orchestrates one dataset end to end, trying
  forecasters in preference order (`select_forecast`).

## Adding a dataset

1. Write a class with a `fetch() -> RawSeries` method (see
   `acquisition/base.py`).
2. Add an entry to `DATASETS` in `../scripts/run_pipeline.py`,
   listing forecaster candidates in preference order.
3. Run the script. It appears on the homepage, `/data`, and the
   sitemap automatically.

## Production data rules

The registry contains source observations only. Missing calendar periods may
be forward-filled for model input, with an explicit provenance note; those
fills are never published as measurements or scored as held-out truth.
The same selected model is evaluated and published. Scores come from one
fixed-origin holdout, not rolling-origin cross-validation or a calibration
guarantee. MASE compares holdout error with a training-series scale; it is
omitted when that scale is zero.

The Nile archive is annual minima from AD 622–1284. Its chronology was
corrected against the [CRAN longmemo documentation](https://raw.githubusercontent.com/cran/longmemo/master/man/NileMin.Rd);
the earlier adapter incorrectly mapped calendar years to month indices.
It has no current forecast and scheduled refreshes retain it. Use
`python ../scripts/run_pipeline.py --include-archives` only to deliberately
refetch historical sources.

NOAA Kp summaries require eight three-hour readings for each complete UTC
day. USGS earthquake counts omit the partial rolling boundary and current
day; catalogue completeness varies geographically. Retained older snapshots
have a provenance warning because their underlying intraday observations
cannot be independently verified.

AutoETS and AutoARIMA are experimental in-house implementations with
approximate intervals, not validated replacements for full state-space or
maximum-likelihood solvers. The production pipeline uses the documented
statistical baselines unless the optional Chronos dependency is installed.
