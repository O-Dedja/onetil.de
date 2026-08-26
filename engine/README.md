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
- `acquisition/` — `DataSource` protocol; `synthetic_fixture.py` is
  the only implementation so far (see docs/architecture.md, "Why a
  synthetic fixture").
- `processing/` — calendar-gap filling, month arithmetic.
- `forecasting/` — `Forecaster` protocol; `seasonal_naive.py` is a
  real, tested baseline; `chronos2.py` is a documented stub.
- `models/` — `ModelProvider` protocol; `openai_provider.py` is a
  documented stub, deliberately with no hardcoded model name.
- `evaluation/metrics.py` — MAE, RMSE, MASE, pinball loss, interval
  coverage. All pure functions over plain floats.
- `pipeline.py` — orchestrates one dataset end to end.

## Adding a dataset

1. Write a class with a `fetch() -> RawSeries` method (see
   `acquisition/base.py`).
2. Add an entry to `DATASETS` in `../scripts/run_pipeline.py`.
3. Run the script. Nothing else needs to change.
