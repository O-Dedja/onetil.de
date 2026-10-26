# onetil.de

A mathematical notebook, a forecasting laboratory, a philosophical cabinet,
and a public data instrument. Original observations, conditional forecasts,
and the evidence about their errors belong together.

```
source → accumulated raw history → model input → holdout evaluation → published artifact → website
```

The site reads versioned artifacts; it never fits models in the visitor's
browser or launches Python inside a Cloudflare Worker. Scheduled published forecasts run in GitHub Actions. Interactive Chronos-2 and
automated statistical models use the authenticated Python inference service.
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

The checked-in registry provides four series without credentials or live network
calls. MDX notes compile before development/build commands; after editing a note
in an already running dev session, restart the server or run
`node scripts/build-notes.mjs` from `web`.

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
| Nile annual minimum water level | historical Roda gauge record, AD 622–1284 | annual archive, no current forecast |

Three active adapters are scheduled every six hours in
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

On a dataset page, choose a model and move the forecast origin with the vertical
chart handle, the date field, or the observation slider. Choose the horizon and
press **Run forecast**. The observed series stays visible after the origin;
comparison scores use only dates where the selected forecast and later actual
observations overlap. The published forecast and its backtest remain separate.

Naive drift and seasonal-naive run in the Worker without additional services.
Seasonal-naive is offered only where a fixed season is specified. Amazon’s
pretrained Chronos-2, experimental AutoETS and AutoARIMA use the Python service.
An unavailable selected model reports an error; it is never replaced silently.

See [local inference service](docs/forecast-service.md) and
[scheduled model computation](docs/scheduled-forecasts.md). Run the service
locally, set `FORECAST_SERVICE_URL=http://127.0.0.1:8000` in `web/.env.local`, then
restart the web dev server. The service URL and access token are server-only.
For production, deploy the model container and bind its URL and matching secret
to the existing frontend Worker. Building the website alone cannot create the
separate inference runtime or download the pretrained model.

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
