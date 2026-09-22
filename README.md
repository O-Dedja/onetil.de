# onetil.de

A mathematical notebook, a forecasting laboratory, a philosophical cabinet,
and a public data instrument.

Measured phenomena — sunspots, atmospheric CO2, the Nile's water level, and
a monthly Germany electricity-demand series — fetched, forecast, and scored
from its original source. No dataset is hand-typed or synthetic; anything shown as
"illustrative" says so explicitly in its own provenance.

```
fetch  →  accumulate history  →  forecast  →  backtest  →  publish
```

That whole chain runs unattended on a schedule
(`.github/workflows/refresh-data.yml`). Nobody runs a script by hand for
the site to stay current.

## Repository layout

```
onetil/
├── web/                    Next.js + TypeScript site
│   ├── app/                  /, /notes, /notes/[slug], /data, /data/[id], /colophon
│   ├── components/charts/    TimeSeriesChart — server-rendered SVG, zero client JS
│   └── lib/types.ts          the data contract
├── engine/onetil_engine/
│   ├── contracts.py           Python half of the same contract
│   ├── acquisition/           one module per live source (see below)
│   ├── forecasting/           Forecaster protocol + seasonal-naive, drift, Chronos-2
│   ├── evaluation/metrics.py  MAE, RMSE, MASE, pinball loss, interval coverage
│   ├── history.py             accumulates rolling-window sources across runs
│   └── pipeline.py            fetch → history → backtest → forecast → persist
├── data/registry/           published JSON, one file per dataset (site reads this)
├── data/history/            accumulated raw history for rolling-window sources
├── scripts/run_pipeline.py  the only script; the only place a dataset is registered
└── .github/workflows/
    ├── ci.yml                 lint + test on every push (no live network calls)
    └── refresh-data.yml       scheduled: runs the pipeline, commits what changed
```

## Datasets, live

| Dataset | Source | Frequency |
|---|---|---|
| Daily sunspot number | [SILSO](https://www.sidc.be/SILSO/), Royal Observatory of Belgium | daily |
| Atmospheric CO2 (Mauna Loa) | [NOAA GML](https://gml.noaa.gov/ccgg/trends/) | monthly |
| Nile water level | [TU Berlin ML repository](https://mldata-static.ml.tu-berlin.de/repository/data/download/csv/nile-water-level/index.html) | monthly, historical |
| Germany monthly electricity demand | [Our World in Data](https://ourworldindata.org/grapher/electricity-mix?metric=Demand&source=total&frequency=monthly) | monthly |

Add another: write a class with a `fetch() -> RawSeries` method
(`acquisition/base.py`), add one entry to `DATASETS` in
`scripts/run_pipeline.py`. Nothing else changes — the pipeline, the
homepage grid, `/data`, and the sitemap all pick it up automatically.

Sunspots, CO2, the Nile source, and electricity demand return their available
history on every fetch. `onetil_engine.history` merges each run's fetch into
`data/history/<id>.csv` — the published series grows across runs even
though no single fetch ever returns more than a slice of it.

## Forecasting

Every dataset lists its forecasters in preference order — Chronos-2 first,
a statistical baseline always last:

```python
forecaster_candidates=[Chronos2Forecaster(), NaiveDriftForecaster(frequency="daily")]
```

`pipeline.select_forecast` tries each in turn and uses the first that
doesn't raise `ImportError`. Install `chronos-forecasting`
(`pip install -e "engine[chronos]"`) and every forecastable dataset starts using it —
no code changes, here or anywhere else. Until then, the baseline runs:
seasonal-naive with a closed-form interval (Hyndman & Athanasopoulos) for
CO2's clear annual cycle, naive-with-drift for everything without a fixed
season (sunspots' cycle is ~11 years, not a fixed period). Both baselines
are real, tested, always-available methods,
not placeholders — see their docstrings for the derivations, and
`evaluation/metrics.py`'s MASE for how "beats the baseline" gets checked
rather than assumed.

`refresh-data.yml` does not install the `chronos` extra by default —
running PyTorch and downloading a model on every scheduled run has a real
cost. Uncomment one line in that workflow to make Chronos the production
forecaster; the code path is already there.

## Getting started

```bash
cd web && npm install && npm run dev        # http://localhost:3000

cd engine && pip install -e ".[dev]" && pytest   # 44 tests, all mocked/deterministic, no network

python scripts/run_pipeline.py    # needs real internet — fetches all four live sources
```

The registry starts empty in this repository. It fills in the moment the
pipeline runs somewhere with real internet access — locally, or via the
first scheduled GitHub Action run after this repo is pushed and the
workflow is enabled.

## On honesty

Nothing here is allowed to look more certain than it is. A dashed line is
always a projection, never an observation; a shaded band is always the
model's stated uncertainty, checked against what actually happened
(`interval_coverage`), not just claimed. Anything synthetic is labeled
`illustrative` in its own data, not just in prose about it — see
`docs/architecture.md` for what that flag is for and when it's used.

## License

MIT — see [`LICENSE`](LICENSE). The specific datasets published here are
not software and aren't covered by it.
