# onetil.de

A mathematical notebook, a forecasting laboratory, a philosophical cabinet,
and a public data instrument. Original observations, conditional forecasts,
and the evidence about their errors belong together.

```
source → accumulated raw history → model input → holdout evaluation → published artifact → website
```

The forecast pages read versioned artifacts and do not launch Python inside a
Cloudflare Worker. Chronos-2 and automated statistical forecasts run in GitHub
Actions; visitors select their saved results without an inference service.
Visitors can choose a historical origin and compare the selected model against
the observations that followed it, without feeding those outcomes to the model. A successful data refresh requires a new website
build to reach readers. See [deployment](docs/deployment.md) for the complete
Cloudflare setup, including the refresh-to-deployment connection.

## Develop

Node 22.12+ and Python 3.11+ (CI uses Python 3.12):

```bash
python -m venv .venv
.venv/bin/pip install -e './engine[dev]'
cd web
npm ci
npm run dev
```

The checked-in registry provides five series without credentials or live network
calls. MDX notes compile before development/build commands; after editing a note
in an already running dev session, restart the server or run
`node scripts/build-notes.mjs` from `web`.

The home page and `/data` combine those five records with all nine forecasting
lab series in one observation register. Build-generated summaries contain only
source metadata, actual last-observed dates and at most 48 genuine preview
readings per series. Full model artifacts remain static downloads, outside
the browse-page module graph. Daily publication lag, monthly records, archives
and incomplete collection are labelled separately. The Data page supports
search, cadence/theme filters, sorting and list/card views; its URL preserves
the selected view and filters when returning from a series.

```bash
# From web/
npm run lint
npm test
npm run typecheck
npm run build                 # Next.js build and type checking
npm run build:vinext          # Cloudflare Workers build
npm run start:vinext          # local built Worker
# In another terminal, test that Worker:
TEST_BASE_URL=http://127.0.0.1:8787 npm run test:production

# From engine/
../.venv/bin/ruff check . ../scripts
../.venv/bin/pytest -q
```

Run Next and Vinext build/type-generation commands sequentially: both generate
Next-compatible route types. Deployment uses the pinned lockfile, with no
install-latest step. No deployment credentials are needed to build or test.

## Published series

| Series | Source | Observation cadence |
|---|---|---|
| Sunspot number | SILSO, Royal Observatory of Belgium | daily |
| Atmospheric CO2 | NOAA Global Monitoring Laboratory | monthly |
| Germany electricity demand | Our World in Data / Ember | monthly |
| Rhine water level at Kaub | WSV PEGELONLINE | complete daily mean gauge levels |
| Nile annual minimum water level | historical Roda gauge record, AD 622–1284 | annual archive, no current forecast |

Four active adapters are scheduled every six hours in
`.github/workflows/refresh-data.yml`. The Nile is retained as a historical
archive, and is only refetched with `--include-archives`. Source retrieval date
and last observation date are distinct. An upstream feed can lag or fail;
check both dates and the Actions logs before claiming the data is current.

To refresh live sources manually from the repository root:

```bash
.venv/bin/python scripts/run_pipeline.py
```

This writes tracked `data/history/*.csv` and `data/registry/*.json`. Review the
diff. Each dataset is isolated: failures preserve that dataset's prior artifact,
other successful refreshes are committed, and the run still fails visibly.
Deployment also listens to the refresh workflow's completion, because commits
created with GitHub's `GITHUB_TOKEN` do not trigger another push workflow.

## Interactive forecasting

Select a model and move the forecast origin into history. The later actual
observations remain visible for comparison. Drift and seasonal-naive run at any
supported date. Chronos-2, AutoETS and AutoARIMA are calculated on GitHub and
saved in `data/forecasts`; their origins snap to the available checkpoints.
There is no model server or model-service API key required by the website.

The **Compute forecasts** job runs daily, supports manual refresh, reuses
unchanged results and publishes successful computations. Chronos appears pending
until its first successful run. See [scheduled forecasts](docs/scheduled-forecasts.md).
Private repositories consume the account’s included GitHub Actions allowance.
No paid cloud resources or billing settings are enabled by this repository.

## Eclipse study

`/studies/eclipse` is a historical natural-experiment case study using ten-minute
incoming sunlight measurements from Jena around 20 March 2015. It includes
one visible observation/difference plot at a time, results first, reference-day selection, an optional
outside-window fit, a non-eclipse placebo, keyboard inspection, and CSV/table
access. Comparison calculations run in the browser from an immutable snapshot;
no API key, forecast model or live source call is needed.

Results are explicitly conditional on the comparison, not isolated weather-free
causal effects. Source-clock limitations, attribution and fitting/integration
assumptions appear on the page. See the [research and reproduction record](docs/research/eclipse-causality.md).
`npm run test:eclipse:browser` checks the interactions against a running build,
using the same Playwright/Chromium tooling as `npm run test:browser`.

## Forecasts and honesty

Solid lines connect recorded observations. Dashed lines mark the published forecast or the explicitly selected experiment,
anchored at its stated origin. The shaded band is the model's
nominal 80% prediction interval; it is not a guarantee of 80% empirical coverage.
Full downloads retain original resolution; chart lines may be downsampled.

Seasonal-naive is used for CO2 and electricity, naive-with-drift for nonseasonal
series. Installing the optional `engine[chronos]` extra enables Chronos candidates
where configured; deployment does not install that heavy extra. A published
model is evaluated on a single fixed-origin holdout of actual observed dates.
Missing calendar points may be forward-filled for model input only, never
published as observations or used as held-out truth. MAE, RMSE, MASE and coverage
remain separate measurements. MASE compares holdout error to a training error
scale, not to a competing forecast on the same holdout. One small holdout cannot
establish long-run calibration. Gaussian baseline bands can cross physical bounds;
the site shows that limitation instead of clipping it away.

See [architecture](docs/architecture.md) for design decisions and
[data audit](docs/data-audit.md) for corrections to the historical artifacts.

## Layout

- `web/`: Next App Router, React, TypeScript, D3 SVG; deployed with Vinext to Workers.
- `web/content/notes/`: repository-authored MDX, compiled to ESM at build time.
- `engine/onetil_engine/`: acquisition, forecasting, evaluation and data contracts.
- `data/history/`: retained raw readings; `data/registry/`: published JSON contract.
- `scripts/run_pipeline.py`: source registration and refresh runner.
- `.github/workflows/`: CI, source refresh and optional validated Workers deployment.

When adding a dataset later, register its adapter in the pipeline and its
build-time JSON import in `web/lib/data.ts`; add presentation metadata in
`web/lib/presentation.ts`. The existing routes, charts and sitemap then use it.

## License

MIT — see [LICENSE](LICENSE). Source datasets have their own terms.


The default forecasting architecture now uses scheduled GitHub computation; see
[scheduled forecasts](docs/scheduled-forecasts.md). The prior external inference service is optional development tooling and is not required by the website. No model-hosting Cloudflare token is required.

## Economic forecast comparison

The [forecast comparison](docs/forecast-comparison.md) overlays genuine Chronos-2, Google TimesFM 2.5 and Mistral Timestral predictions of Germany electricity demand, with common historical checkpoints and distribution scores. Its dedicated GitHub Actions job publishes complete static artifacts for `/studies/forecast-comparison`.

Hourly Wikipedia readership and San Francisco sea level use 512 hours of context,
a 48-hour horizon, and six matched 48-hour holdouts anchored to UTC days. Their
source checks and model updates run hourly; daily labs keep the six-hour schedule.
Wikimedia's publication delay is displayed explicitly. NOAA inputs are complete
hourly means of observed six-minute readings, not tide predictions.

## Event forecasts

The [event desk](https://onetil.de/events) follows upcoming U.S. releases. Every
six hours, `scripts/refresh_event_forecasts.py` reads public Kalshi quotes and
paired official series from BLS or FRED. The collector selects one two-sided
threshold per release and saves its first paired forecast, the latest eligible
update, the contract rules and the matched historical periods in
`web/public/events/record.json`. Source failures retain the previous forecast.
The site reads the saved record and needs no exchange account or API key.

The notebook assigns 75% weight to the market midpoint and 25% to an empirical
estimate from 24 similar historical periods. The method and the actual inputs
are available on each question. Scores compare the first forecasts at identical
times using the exchange's final binary outcomes. Visitors can explore other
weights locally. Run the collector's offline regression tests with
`python -m unittest discover -s scripts -p 'test_event_forecasts.py'`.
