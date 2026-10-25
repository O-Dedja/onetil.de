# Chronos-2 on Cloudflare Containers

The website runs in the existing `web` Worker. PyTorch cannot run inside that
JavaScript Worker, so `forecast-worker/` provides a separate, authenticated
Cloudflare Containers gateway for the Python service in `Dockerfile.forecast`.
The website calls that gateway server-to-server; no service token reaches the
browser. The container also runs the existing AutoETS and AutoARIMA models.

This is an optional deployment target for the same service described in
[forecast-service.md](forecast-service.md). It does not create another website,
change the `onetil.de` domain, or require a separate hosting provider.

## What is configured

- Worker name: `onetil-forecast`.
- One container Durable Object (`ForecastContainer`), one named instance
  (`chronos-2`), `max_instances: 1`.
- `standard-2`: one vCPU and 6 GiB memory, using Wrangler's current instance
  definitions. Python uses one CPU thread; adjust only after measuring latency.
- Shutdown after ten idle minutes. The model reloads on the next cold start;
  requests can receive a retriable 503 during startup. Active requests extend
  the activity deadline.
- Official public Amazon Chronos-2 weights are downloaded during the Docker
  build. Runtime inference is offline (`enableInternet = false`).
- Container service port 8000. Model preload completes before the port opens.
- A shared `FORECAST_SERVICE_TOKEN`, at least 32 characters, is required. The
  gateway checks it before starting a container and passes it into Python.
- The Python service admits one inference at a time; excess concurrent model
  requests receive 429 rather than an uncontrolled queue.

Cloudflare Containers must be available and enabled for the account, and the
account must support the configured instance type and image size. Containers
are billed separately from ordinary Worker requests. This deployment is not
started by the website's current build command: creating the service is an
explicit deployment step.

## Check the gateway locally

From the repository root:

```sh
cd forecast-worker
npm ci
npm run typecheck
npm test
npx --no-install wrangler deploy --dry-run --containers-rollout none --outdir dist
```

The dry run with `--containers-rollout none` validates and bundles the Worker
and its configuration, skipping the container image. Without that flag,
Wrangler also attempts to build the Docker image even in dry-run mode.
This check does not download weights or prove model readiness. A real model
check requires the image build and an authenticated `/ready` request.

For a local container run, use `wrangler dev`; Docker must be running and model
image downloads must be allowed. Put a generated development-only token in
`forecast-worker/.dev.vars` (ignored by Git). Do not reuse a production secret
in a local example or put secret values in tracked files. The Python image
must download its weights successfully before inference can run.

## Deploy and connect the existing website

Use an authenticated Cloudflare machine with Docker running. Preserve the
existing website Worker and domain settings.

```sh
cd forecast-worker
npm ci
npm run check
npm run deploy
npx --no-install wrangler secret put FORECAST_SERVICE_TOKEN
```

`deploy` builds the model image from the repository root, uploads it, and
creates the separate Worker/container Durable Object. Supply a strong shared
secret through Wrangler's secure prompt. The gateway rejects inference until
that secret is configured. Keep the gateway's exact HTTPS `workers.dev` URL
from deployment output.

In the existing `web` Worker's settings configure:

- `FORECAST_SERVICE_URL`: that HTTPS gateway base URL, without `/forecast`.
- `FORECAST_SERVICE_TOKEN`: the same shared secret, entered as a Cloudflare
  secret.

The URL can be a non-secret Worker variable. Retain it in deployment config or
use `keep_vars: true` so subsequent uploads do not remove dashboard-set values.
Secrets are never committed. Do not point the browser at the gateway directly.

Verify `GET /health` on the gateway returns `gateway-ok`; this is liveness only
and deliberately does not start or claim a ready model. Then make an
authenticated `GET /ready` through secure tooling and expect
`{"status":"ready","model":"amazon/chronos-2"}`. Avoid putting a literal
secret in shell history or sharing it in logs. Finally select Chronos-2 on a
website dataset, choose a historical origin, and verify a forecast and the
held-out comparison appear. A healthy gateway alone is insufficient evidence.

Cold starts include model loading, not a weight download. The gateway waits
up to 90 seconds for the Python listener; the site's API request has its own
bounded timeout. If timeouts recur, check container logs, memory/CPU capacity,
and readiness rather than silently substituting another model.

## Optional GitHub deployment

`.github/workflows/deploy-forecast.yml` provides a manual **Deploy forecast
service** workflow. It is disabled until repository variable
`CLOUDFLARE_FORECAST_DEPLOY_ENABLED` is explicitly set to `true`. It never runs
from the website's push build or a data refresh.

Configure the GitHub `production` environment with:

- Secret `CLOUDFLARE_API_TOKEN`, scoped to the intended account, able to deploy
  Workers/Durable Objects and manage Containers/images. Current Wrangler uses
  `workers_scripts:write` and `containers:write` capabilities; a token limited
  to ordinary Worker script uploads may not suffice. Retain existing account
  and environment protection rules.
- Secret `FORECAST_SERVICE_TOKEN`, a generated strong token of at least 32
  characters, shared only with the website's server-side configuration.
- Variable `CLOUDFLARE_ACCOUNT_ID`, the existing Cloudflare account ID.

Run the workflow manually after those settings are supplied. It type checks,
unit tests, and dry-run bundles the gateway, then builds the official model
image and deploys with a temporary secrets file. Secret values are never
written to tracked files or printed. The temporary file is removed even after
failure. Docker and model download access are prerequisites on the runner.

The workflow does not alter the existing `web` Worker's variables or secrets.
After deployment, connect its returned HTTPS URL and the shared secret as
above, then validate a real Chronos-2 request. It does not prove successful
hosting merely because the workflow file exists.

Cloudflare API operations require `api.cloudflare.com`; the production image
registry is `registry.cloudflare.com`. The public model build also needs
Hugging Face and its model-artifact hosts, PyPI, the official PyTorch CPU
wheel index, and the Python base image registry. Runtime model inference does
not need those destinations once the image has been built.

## Validation limits

Type checking, gateway authentication/body-limit tests, and Wrangler's local
bundle dry run are independent of a remote deployment. Neither those checks nor
a prepared Dockerfile establish that a Cloudflare account has been provisioned,
that the official model was downloaded, or that the live website has the service
URL and secret. Report each of those stages separately.

References: [Cloudflare Containers library](https://github.com/cloudflare/containers),
[Containers configuration](https://developers.cloudflare.com/containers/get-started/),
[environment variables and secrets](https://developers.cloudflare.com/containers/examples/env-vars-and-secrets/).
