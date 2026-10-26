# Production: Cloudflare Workers

The production target is the existing Cloudflare Worker (`web`), built with
Vinext and Cloudflare's Vite plugin. Next.js remains the local development
server and an independent build/type check. All deployment dependencies are
pinned in `web/package-lock.json`; deployment never installs an unversioned
framework or optional model.

## Connected Workers Builds

In the existing Worker's Git integration, select `O-Dedja/onetil.de`, production
branch **master**, and root directory **web**. Use Node **22.12 or newer**:

- Install: `npm ci`
- Build: `npm run build:vinext`
- Deploy: `npx --no-install vinext-cloudflare deploy --skip-build --config dist/server/wrangler.json`

The generated `dist/server/wrangler.json` is the deploy configuration. Uploading
the source `wrangler.jsonc` without building does not produce the application.
Keep the existing Worker name and custom-domain connection; do not create a
second Worker or change DNS to test these changes. Worker logs are enabled for
investigating runtime failures.

For a manual deployment from an authenticated machine, `cd web && npm ci && npm
run deploy` performs the same build and upload. Build-time notes compilation is
included in the scripts. No Python runtime, model cache, data-source credentials, R2 bucket, or
response-store Worker is required to serve the pages and lightweight baselines.
Interactive Chronos-2, AutoETS and AutoARIMA require the separate inference
service described below.

## Deployment after scheduled refresh

The refresh workflow publishes data to `data/registry` on `master`. GitHub
prevents a commit made with `GITHUB_TOKEN` from triggering another Actions
`push` workflow. `Deploy web` therefore listens to the completion of `Refresh
data` explicitly and checks out the latest `master`, including the new data
commit. It also handles partial refresh failures: independently successful data
can still be built and deployed, while the failed refresh remains visible in
Actions. No deployment happens unless lint, tests, both builds, and a local
Workers smoke test succeed.

If the connected Cloudflare Git build does not rebuild after those bot commits,
use the included GitHub deployment workflow as the deployment owner. Configure:

- Repository variable `CLOUDFLARE_DEPLOY_ENABLED`: `true` (the workflow is disabled
  until this is explicitly set).
- Repository variable `CLOUDFLARE_ACCOUNT_ID`: the existing Worker's account ID.
- GitHub **production** environment secret `CLOUDFLARE_API_TOKEN`: a Cloudflare
  token scoped to deploy Workers in that account. Enter it in GitHub settings,
  never in repository files or chat.

Use one automatic deployment owner to avoid duplicate deployments of the same
commit. Keep the GitHub production environment's review/protection settings
appropriate for the site's ownership. A manual `Deploy web` workflow dispatch
can validate the connection after these settings are supplied.

## What is bundled

Registry JSON is imported into the Worker, and repository-authored MDX notes are
compiled before either build. Request handling never reads checkout paths or
evaluates MDX. A refresh becomes visible after a new deployment; running a
pipeline on an unrelated machine cannot update the already deployed bundle.

The charts show published forecasts alongside the model, vintage, quantiles,
and held-out evaluation that produced them. `GET /api/forecast?id=sunspots`
returns the published results. `POST /api/forecast` accepts a dataset id, selected
model, observed cutoff date, and horizon. The server selects only that dataset’s
observations through the cutoff; later actuals are reserved for scoring. Native
drift and seasonal-naive execute within the Worker. Chronos-2 and automated
statistical models are sent to the authenticated Python service. Experimental
scores are computed from the returned forecast and later actuals, never copied
from the published model’s backtest.

## Interactive model hosting

The actual pretrained Amazon Chronos-2 model needs PyTorch, which cannot run in
the JavaScript Worker. [The service guide](forecast-service.md) contains the
Python HTTP API and Docker image. [The scheduled computation guide](scheduled-forecasts.md)
provides a separate model Worker and container, hosted in the same Cloudflare
account without changing the website’s custom domain.

Deploy the model service, verify its authenticated `/ready` and a real Chronos-2
forecast request, then configure the existing web Worker with server-only
`FORECAST_SERVICE_URL` and matching secret `FORECAST_SERVICE_TOKEN`. The source
`keep_vars: true` preserves dashboard variables across deploys; secrets persist
through Cloudflare’s secret bindings. Without a configured and healthy backend,
Chronos-2 reports an explicit availability error. A website push by itself does
not provision the model container or establish pretrained inference readiness.

## Validate before upload

From `web/`:

```sh
npm ci
npm run lint
npm test
npm run build
npm run build:vinext
npm run start:vinext -- --ip 127.0.0.1 --port 8787
# In another terminal:
TEST_BASE_URL=http://127.0.0.1:8787 npm run test:production
```

The smoke suite exercises rendered routes, a compiled essay with mathematics,
the published forecast API, rejected input, and actual 404 responses in the
Workers runtime. Local runtime success does not establish that a remote upload,
Git integration, custom domain, or production account settings have changed.

The optional `npm run test:browser` checks the real rendered charts, keyboard
and touch selection, zoom, downloads, theme, and narrow layouts. It needs
Playwright and Chromium supplied by your development/test tooling; set
`PLAYWRIGHT_MODULE` to the Playwright module's absolute path and
`CHROMIUM_PATH` to the browser executable if they are not available locally.
Set `TEST_BASE_URL` to the running server as above. Screenshots and downloads
are saved under `/tmp/production-browser-qa` by default.

Security updates are pinned in the lockfile. The KaTeX override makes the math
plugins use the same patched renderer as the site; the Undici and fflate
overrides supply compatible patches for the Workers tooling and its bundled
image renderer. Revalidate both builds, note rendering, and the Workers smoke
suite when refreshing these dependencies. `npm audit` reported no advisories
in the installed dependency graph after this update.


The default forecasting architecture now uses scheduled GitHub computation; see
[scheduled forecasts](scheduled-forecasts.md). The prior external inference service is optional development tooling and is not required by the website. No model-hosting Cloudflare token is required.
