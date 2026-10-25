# Interactive model service

Cloudflare Workers serves the website and validates the selected dataset and
forecast origin. Amazon Chronos-2 inference runs in a separate Python service:
PyTorch cannot execute inside the existing JavaScript Worker. AutoETS and the
experimental ARIMA-style engine use that same service. The website implements
its small statistical baselines directly in the Worker. No selected model is
silently replaced with another.

The repository did not previously contain a deployed inference service. The old
script was a stdin bridge to a local Python process, which Workers cannot start.
`onetil_engine.service` now provides an authenticated HTTP boundary and a Docker
image for a host with a normal Python/CPU runtime. These files prepare deployment;
they do not provision a cloud host or supply its HTTPS URL or access token.

## Run locally

From the repository root, use Python 3.12 and the CPU build of Torch:

```sh
python -m venv .venv
.venv/bin/pip install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install -e './engine[chronos,dev]'
# Download public official weights once; TLS and Hub integrity checks stay enabled.
.venv/bin/python -c "from huggingface_hub import snapshot_download; print(snapshot_download('amazon/chronos-2'))"
.venv/bin/python -m onetil_engine.service --port 8000 --preload
```

The service binds to loopback by default. It caches the pretrained model once
per process, uses four CPU threads by default, and permits one model request at
a time. `GET /health` checks the HTTP service. `GET /ready` actually loads the
model and returns 503 when weights or dependencies are unavailable. Model tests
that use mocks establish the adapter's shape and calendar handling, not that
Amazon's weights have executed; test a real `/forecast` request before claiming
that a deployment is ready.

Set `CHRONOS_MODEL_PATH` to a retained official model snapshot if weights are
stored outside the Hub cache. Runtime downloads are disabled by default;
`CHRONOS_LOCAL_FILES_ONLY=0` explicitly allows the standard Hugging Face loader
to download missing official weights. `CHRONOS_DEVICE` defaults to `cpu` and
can be set to a supported GPU device on a GPU host.

## Deploy behind HTTPS

```sh
docker build -f Dockerfile.forecast -t onetil-forecast .
# Supply FORECAST_SERVICE_TOKEN securely through the hosting service's settings.
# Do not put its value into the Docker image or a committed file.
docker run --rm -p 8000:8000 --env FORECAST_SERVICE_TOKEN onetil-forecast
```

The image downloads the official `amazon/chronos-2` snapshot at build time, then
loads it with `local_files_only` at startup. Supply
`--build-arg CHRONOS_REVISION=<official-Hub-commit>` to pin the exact upstream
weights. A host needs several GB of memory and enough request time for CPU
inference; validate latency on that host before exposing it to visitors.

The non-loopback listener refuses to start without `FORECAST_SERVICE_TOKEN`.
Publish it behind your host's HTTPS ingress, with request-size/time limits and
one process per model replica. Set the frontend Worker's `FORECAST_SERVICE_URL`
to the service's HTTPS base URL and bind the same `FORECAST_SERVICE_TOKEN` as a
Worker secret. These variables remain server-side. The browser calls its own
`/api/forecast` route; it never sees the service token or chooses an arbitrary
upstream URL. A missing/unreachable service is an explicit error for the
requested model, never a disguised baseline forecast.

Required network access during installation/model download includes PyPI,
`download.pytorch.org`, `huggingface.co`, and the Hugging Face model-download
hosts returned by the official Hub client. Use the platform's supported network
settings; do not bypass TLS, artifact verification, or proxy access controls.

## Protocol and leakage boundary

`POST /forecast`, JSON, `Authorization: Bearer <service token>`:

```json
{
  "model": "chronos-2",
  "frequency": "monthly",
  "origin": "2020-12-01",
  "horizon": 12,
  "observations": [
    {"date": "2020-10-01", "value": 412.2},
    {"date": "2020-11-01", "value": 413.1},
    {"date": "2020-12-01", "value": 414.0}
  ]
}
```

The frontend API selects and sends only observations through the chosen origin.
The service rejects an origin differing from the last supplied observation. It
uses at most the model's context length (capped at 8,192 calendar periods) for
Chronos, and 2,048 periods for the small-grid statistical models. Gaps are
forward-filled for model input only, using prior values. Response `training`
metadata states the retained observation count, model-input count, fill count,
context limit, start and end. Dates come from the stated cadence, so annual
historical dates need no pandas timestamp conversion.

The response contains the actual requested `model`, its `modelVersion`, `origin`,
quantiles `[0.1,0.5,0.9]`, forecast points, and training metadata. The frontend API
scores overlapping forecast dates against the separately retained actual
observations after the origin. Future observations never enter model input.
AutoETS intervals are approximate; AutoARIMA is the repository's experimental
ARIMA-style small-grid method, not a maximum-likelihood AutoARIMA solver.


## Real-model smoke test

`python scripts/check_chronos.py` downloads the official public weights and
runs pretrained inference on 96 retained CO2 observations, forecasting 12
subsequent monthly dates. It verifies real finite quantiles and model reuse;
it does not assert model accuracy from a single run or write published data.
The CI `chronos` job runs this check on a network-capable GitHub runner. A
failed download or skipped job does not establish model readiness.
