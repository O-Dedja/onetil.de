# Living economic forecast comparison

`/studies/forecast-comparison` compares German daily realised electricity consumption in GWh, fetched from the Bundesnetzagentur's official SMARD feed (filter 410, Germany). This replaces the lagging OWID monthly archive. The chart defaults to the most recent origin and uses Plotly for date-range zoom, pan, a range slider, unified hover values/intervals, reset and image export. The accessible table and download remain available independently of the chart.

## Refresh to publication

`Forecast comparison` runs every six hours, on relevant code pushes, or manually:

1. `scripts/refresh_comparison_source.py` fetches the official daily aggregates, converts MWh to GWh and uses Europe/Berlin delivery dates. It excludes the current local day and null values. A missing date, invalid value, short history, or last observation more than three days old fails the run. No observations are imputed.
2. `scripts/compare_foundation_models.py` runs genuine `amazon/chronos-2`, `google/timesfm-2.5-200m-pytorch` and `mistralai/Timestral-209M` weights on CPU in separate processes. Unchanged input hashes, model revisions, package versions and recipe permit prediction reuse; scores are recomputed from the snapshot. Otherwise inference runs again.
3. Only a complete success atomically replaces the public JSON and commits both source and forecast artifacts. Failures preserve the last complete publication, with its original observation and check timestamps.
4. Cloudflare Workers Builds watches the repository and deploys the commits. The optional GitHub `Deploy web` workflow also listens to completion of the comparison job when enabled. Verify the actual Cloudflare check and deployed artifact; a Git push alone proves neither.

The page separately shows last observation, source check and forecast calculation timestamps. It flags observation lag over three days or source checks older than twelve hours. Open pages check for new complete publications every five minutes and on returning to the tab. This is an automatically refreshed public feed, not an instantaneous meter: source publication delays and provisional revisions remain possible.

## Fair scores

All models receive the same 512 daily values ending at the origin, and predict the next 28 days. Six consecutive, non-overlapping 28-day historical windows precede the latest origin. Historical windows use all 28 observed outcomes; the current live origin is unscored. Aggregate scores average only complete, matched model checkpoints, regardless of visible curves.

MAE scores q50; MASE uses the mean absolute lag-seven difference in training data only; mean pinball loss gives equal weight to q10, q50 and q90; coverage measures the central 80% band and width reports its sharpness. Zero seasonal scale produces null MASE. Input hashes, exact weight revisions and package versions accompany every publication. These are revised-data retrospective tests; foundation-model pretraining may have included public observations. They are not an independently unseen benchmark or a real-time data-vintage backtest.

## Official models

- Amazon: https://github.com/amazon-science/chronos-forecasting — Chronos-2, direct quantiles.
- Google: https://github.com/google-research/timesfm/tree/v2.0.2 — TimesFM 2.5, continuous quantile head, upstream crossing correction, normalization and flip invariance. Its weights are Apache 2.0; the newer 3.0 weights prohibit self-hosted production use. CPU torch compilation is disabled.
- Mistral: https://github.com/mistralai/timestral — Timestral-209M, official standalone CPU inference. Source is Apache 2.0; weights use Modified MIT as linked in the model card. Uses upstream symmetric averaging. Both TimesFM and Timestral nonnegative clipping are disabled; no intervals are fitted to the holdouts.

There is no paid inference endpoint, API key, model server, or fourth model. Source attribution: Bundesnetzagentur / SMARD, CC BY 4.0; provisional observations can be revised.

## Reproduce and validate

Use the existing checkout and Python 3.12. From the repository root:

```sh
.venv/bin/pip install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install -e './engine[dev]' -r scripts/requirements-comparison.txt
.venv/bin/python scripts/refresh_comparison_source.py
HF_HOME=/workspace/.cache/comparison-hub .venv/bin/python scripts/compare_foundation_models.py
.venv/bin/pytest -q engine/tests/test_comparison.py engine/tests/test_smard.py
```

Source requests require `www.smard.de`; weights require Hugging Face and its CDN hosts. Readiness tests cover DST dates, energy-unit conversion, current-day exclusion, stale/gapped sources, prefix isolation, finite ordered quantiles and hand-checked scores.

From `web`, run lint, unit tests, typecheck, Next build, then Vinext build sequentially. Start the built Worker, then:

```sh
TEST_BASE_URL=http://127.0.0.1:8787 npm run test:production
TEST_BASE_URL=http://127.0.0.1:8787 CHROMIUM_PATH=/usr/bin/chromium node tests/comparison-browser.mjs
TEST_BASE_URL=https://onetil.de node tests/verify-deployment.mjs
```

The browser test needs Playwright in the tooling environment (`PLAYWRIGHT_MODULE` can point to it). It exercises desktop/mobile layout, hydration, visibility controls, genuine drag zoom, reset, pan mode, checkpoint selection, scores and table access. `--fixture` uses synthetic in-memory quantiles only for component interaction tests and never writes public model artifacts. The deployment verifier compares the exact public JSON with the checkout and runs all functional smoke tests; a successful GitHub deployment workflow uploads a verification receipt.

## Additional labs

The lab navigation now includes German wind-power generation and Bitcoin alongside electricity demand:

- `/studies/forecast-comparison/wind` reads `/studies/forecast-wind.json`: SMARD daily onshore (4067) plus offshore (1225) observations, in GWh. The components must have identical complete Europe/Berlin delivery dates. Zero generation is valid; missing components are not treated as zero.
- `/studies/forecast-comparison/bitcoin` reads `/studies/forecast-bitcoin.json`: Coinbase Exchange BTC-USD daily candle closes, in USD per bitcoin. The closing trade is the candle's close field, not its opening price or volume. Only complete UTC days are used. This is a single exchange's price, not a global market fixing.

Each lab uses the same three genuine pretrained models plus StatsForecast AutoARIMA, 512 observations and 28-day horizon with six matched historical holdouts and an unscored live origin. Wind and demand use a training-only lag-seven MASE scale. Bitcoin uses the daily naive lag-one scale. Scores remain specific to their series and units.

The Bitcoin adapter uses public, unauthenticated historical candles in windows below the 300-candle limit. Initial setup retrieves four years; later updates retain older observations and refetch the last week for corrections. It rejects missing dates, invalid candles and a missing yesterday close. It does not manufacture candles or substitute another market.

The six-hour workflow runs `scripts/refresh_forecast_labs.py`. Sources refresh independently; only successful source/forecast pairs are staged and committed. If a lab fails, other successful labs publish and the job still fails visibly. The failed lab keeps its previous public artifact. No paid inference endpoint or new credentials are introduced.

To refresh one lab manually, pass `--series demand`, `--series wind` or `--series bitcoin` to both source refresh and model computation scripts. Client polling and downloads use each lab's own artifact URL and reject a mismatched series identity.

Production smoke tests cover all three routes, units, scoring lags and ready/pending states. The deployment verifier checks all three exact public artifacts; set `REQUIRE_COMPLETE_LABS=1` to require successful inference for every lab. For browser tests, set `LAB_PATH`, `LAB_FILE` and `LAB_HEADING` to select a lab. The common tests check zoom, reset, pan, hover, model visibility, historical checkpoint controls and correct polling endpoints on desktop and mobile.

Full forecast histories are static assets fetched by the browser. A build-time index contains only small per-lab metadata for server rendering; no full model JSON is imported by the page modules or serialized into the initial React payload. This keeps three labs within the existing Cloudflare Worker resource budget. Loading failures retry automatically, and the JSON download remains available. Once loaded, the existing five-minute background refresh takes over.


## AutoARIMA statistical reference

The fourth model is genuine `statsforecast==2.0.3` AutoARIMA. It is fitted separately to each 512-observation training prefix, rather than pretrained. The lab does not use the engine's older experimental ARIMA-style forecaster.

The adapter uses bounded stepwise AICc selection, likelihood fits (`CSS-ML`), no approximate likelihood, p/q up to 3 and seasonal P/Q up to 1, with at most 40 models. Electricity and wind allow weekly seasonal candidates; Bitcoin uses nonseasonal candidates. AutoARIMA may select a nonseasonal model even when seasonal candidates are allowed. Model selection and parameter fitting see no held-out values. Forecasts stay in original units.

q10/q90 come directly from the native Gaussian 80% prediction interval; the conditional mean is also q50 under that assumption. There is no holdout-based interval fitting or clipping. These intervals omit some model-selection/parameter uncertainty and are not guaranteed to achieve 80% coverage. The same MAE, MASE, pinball, coverage and width calculations use matched checkpoints for all four models.

Artifacts include the selected ARIMA order, seasonal order, training AICc, input hash, complete fitting settings and dependency versions. AutoARIMA provenance identifies a fitted statistical model and hashes its fitting recipe; it does not claim a Hugging Face weight revision. Cached fits are reused only for identical training inputs and recipe/dependency hashes, while scores are recomputed from the current observations.

The scheduled workflow installs the pinned AutoARIMA dependency and runs native-fit, cutoff-isolation and cache-invalidation tests. Lightweight server metadata and static forecast downloads are retained, so no fitting or heavy model data is added to the Cloudflare request path. The lab displays four model toggles and score rows, with AutoARIMA explicitly labelled as fitted at each cutoff.
