# onetil.de — engine

Data acquisition, forecasting, and evaluation. See the
[repository root README](../README.md) for the full picture and
[docs/architecture.md](../docs/architecture.md) for the reasoning
behind specific choices made in this directory.

## Commands

```bash
pip install -e ".[dev]"     # core has zero required dependencies
pytest                       # 25 tests, pure-Python, no network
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
- `acquisition/` — `DataSource` protocol; four live sources
  (`sunspots.py`, `co2.py`, `earthquakes.py`, `kp_index.py`) plus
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
