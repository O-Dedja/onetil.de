# Architecture

Reasoning that spans the repository rather than fitting in one file's
docstring, and the conditions under which each decision should be
revisited.

## The pipeline, as built vs. as sketched

The original brief described:

```
fetch → validate → transform → time-series representation →
forecast → uncertainty → evaluation → visualization → interpretation
```

`engine/onetil_engine/pipeline.py` implements:

```
fetch → validate → merge raw history → prepare model input →
forecast + fixed-origin holdout evaluation → persist published artifact
```

Acquisition adapters return dated observations and provenance. The pipeline
then rejects empty responses, duplicate or invalid dates, and nonfinite
values before replacing published data. It checks forecast ordering, horizon,
finite values, and uncrossed quantiles as well. Failed source/model operations
leave the previous published artifact available.

Raw observations and regular model inputs are separate. Calendar gaps may be
forward-filled for a model that requires a regular series; those fills never
become published observations. Evaluation excludes filled dates from the
held-out truth, and provenance states the treatment. The serialized artifact
is written through a temporary file so readers do not see partial JSON.

"Interpretation" — turning a forecast into a written sentence via an LLM —
still isn't implemented; `models/openai_provider.py` remains an optional
adapter rather than a source of unsupported conclusions.

## Why history accumulation instead of always refetching everything

SILSO (sunspots) and NOAA's Mauna Loa file return their entire
history on every request. Sources that expose only a rolling window do
not, so forecasting them honestly needs more history than one fetch
ever contains. `onetil_engine/history.py`
persists each dataset's raw observations to `data/history/<id>.csv`
and merges newly fetched points into it by date, new values winning
on overlap (a source finalizing a provisional reading should be
reflected, not shadowed by what was recorded first).

The three active adapters are sunspots, CO2, and Germany electricity demand.

The Nile record is an immutable annual archive, AD 622–1284. It is not a
monthly live feed and has no current forecast. Scheduled refreshes retain
it; `--include-archives` explicitly refetches historical sources. See
[data audit](data-audit.md) for the chronology correction and the distinction
between source retrieval and offline recomputation of derived outputs.

Full-history sources take the same merge path as rolling feeds. Overlapping
source readings can be revised without losing the longer accumulated record.

## Why Chronos-2 is a fallback list, not a single hardcoded choice

Forecastable datasets in `scripts/run_pipeline.py` list their configured
forecasters in preference order, for example:

```python
forecaster_candidates=[Chronos2Forecaster(), NaiveDriftForecaster(frequency="daily")]
```

`pipeline.select_forecast` tries each in turn and uses the first
that doesn't raise `ImportError`. This is what makes "forecast with
Chronos-2, with no code change required when it becomes available"
literally true rather than aspirational: install the `chronos` extra
anywhere this runs, and datasets with a configured Chronos candidate can
use it. The Nile has no current published forecast. Selection falls back only on missing optional dependencies, not on
arbitrary model failures. The same selected model is used for the published
forecast and its holdout evaluation.

A baseline is a real model, not a placeholder for a larger one. MASE scales
holdout error by an in-sample seasonal-naive error scale; it does not by itself
prove a larger model beats a competing forecast on the same holdout.

## Why two statistical baselines, not one

`SeasonalNaiveForecaster` needs a fixed season length — sensible for
CO2 and electricity's annual cycle in monthly data (m=12), meaningless
for sunspots (an ~11-year cycle, not a fixed period), or snapshot signals
(no fixed periodicity).
`NaiveDriftForecaster`
(a straight line through the first and last observation, Hyndman &
Athanasopoulos §5.2) is the general-purpose fallback for exactly
those cases. Getting its interval right required subtracting the
drift estimate from each residual before computing their variance —
skip that and a noise-free trending series reports a wide interval
purely for having a slope, mistaking trend for uncertainty. See the
hand-verified test in `tests/test_naive_drift.py` for the failure
mode this guards against.

## Network evidence and source independence

Acquisition parsing is covered by deterministic mocked-HTTP tests. Those tests
do not establish live access to an upstream service. The development environment
can access package registries, but observed proxy restrictions can block public
source endpoints and the custom domain. A proxy 403 is connectivity evidence,
not proof of a source outage or a production-site defect. Live refresh and
custom-domain verification remain separate from local validation.

The website renders the checked-in artifacts without contacting any live
source or running a model during a request. A transient source failure therefore
does not remove the last published series. Source retrieval time, the last
observation, and the forecast vintage remain visible as separate dates.

## Scheduling and publication

`.github/workflows/refresh-data.yml` runs `scripts/run_pipeline.py` every six
hours. There is no queue, bespoke orchestrator, or database. Three active
adapters on one schedule fit GitHub Actions; different per-source cadences,
retries, or failure alerting could justify a dedicated scheduler later.

The runner isolates datasets: a failed source logs an error and processing
continues, but the command exits nonzero if any source failed. The workflow
commits independently successful registry/history changes before reporting
the failure. Prior artifacts for failed datasets remain available.

`ci.yml` validates engine and web changes on pushes to `master` and pull
requests. Source refresh remains separate because it can fail on upstream
availability. Website changes require a build and deployment: the running
Worker does not read a mutable Git checkout.

The supported deployment target is the existing Cloudflare Worker, using the
pinned Vinext toolchain. Next.js is also retained as a development server and
an independent production build check. `npm run deploy` builds and uploads
the generated Worker configuration; it does not install an unpinned framework.

The optional `Deploy web` workflow validates both builds and a local Worker
before uploading. It listens explicitly to `Refresh data` completion because
commits made with `GITHUB_TOKEN` do not trigger another Actions push workflow.
It can publish successful partial refreshes while preserving the failed
refresh status. Deployment is disabled until repository configuration enables
it and supplies the existing Cloudflare account binding and scoped secret.
See [deployment](deployment.md) for settings and the alternative connected
Workers Builds integration; choose one automatic deployment owner.

## Bundled data instead of request-time filesystem access

`web/lib/data.ts` imports the published registry JSON at build time. The
Worker needs neither checkout files nor Python. Dataset routes and the read-only
forecast API expose the same artifact, including its recorded model and
scores; the removed request-time Python endpoint cannot run inside Workers.

Adding a dataset requires its acquisition registration and a build-time JSON
import, plus presentation metadata. A data refresh is visible after the next
website deployment. The home grid receives small chart previews rather than
serializing centuries of full-resolution readings into every card; dataset
downloads retain the original resolution.

## Why the data contract isn't generated (yet)

`web/lib/types.ts` and `engine/onetil_engine/contracts.py` define the
same `SeriesArtifact` shape twice, by hand. Generating one from the
other is a legitimate future upgrade that pays for itself once there
is more than one producer or consumer of the contract; right now
there is exactly one of each, so a schema pipeline today would spend
this year's attention on next year's problem.

**Revisit when**: the second time a field is added on one side and
forgotten on the other.

## Design system: CSS custom properties instead of a framework

`web/app/globals.css` defines every color, size, and spacing value as
a custom property; nothing is hardcoded outside that file. A dozen
explicit tokens are easier to audit against "does every visual
decision trace back to a documented reason" than a utility-class
system optimized for speed of assembly, and they carry no framework
version to migrate off of later.

## Fonts: vendored via @fontsource instead of next/font/google

`next/font/google` needs to reach Google's servers at build time,
every time. `@fontsource/*` vendors the same font files through npm,
so `npm install` is the only network dependency the type system ever
has. Three weights each of Libre Caslon Text, IBM Plex Sans, and IBM
Plex Mono are the entire type system; see `web/app/layout.tsx`.

## Notes compiled at build time

`web/scripts/build-notes.mjs` compiles repository-authored MDX into ordinary
ESM modules under ignored `web/.generated/notes/`. It validates frontmatter,
preserves mathematical typesetting with KaTeX and accessible MathML, and emits
a slug manifest used by `web/lib/mdx.ts`. Unknown slugs never become arbitrary
filesystem paths.

Development, build, and type-check npm scripts run the generator first.
A running development session needs the generator rerun or a restart after
editing notes. Compilation stays outside request handling: the deployed
Worker reads no MDX files and performs no dynamic code evaluation. The source
note remains the only authored copy.

## Evaluation: why coverage is a first-class metric, not a footnote

The engine evaluates the selected model on one fixed-origin holdout over the
final configured calendar periods (normally 12). It fits preceding model-input
history, forecasts that holdout once, and scores only dates with actual source
observations. It is not a rolling-origin study. A short or unusable history
can leave evaluation absent rather than manufacture a score.

`interval_coverage` checks stated uncertainty against held-out observations.
A model can post an excellent MAE and still have poor coverage; both are shown
independently. A nominal 80% interval is a model claim, not a measured coverage
rate. One small holdout cannot establish long-run calibration, and coverage
alone cannot measure interval sharpness or prove future skill.

Baseline intervals use model assumptions; they are not empirical quantiles
estimated from future observations. Gaussian bands can cross physical bounds.
The site shows that limitation rather than clipping bounds and implying the
same nominal coverage. Solid observations, dashed projections, source dates,
and evaluation descriptions make those distinctions visible.

## Versioning

No version negotiation between `web/` and `engine/` yet — one
`SeriesArtifact` shape, one implicit version. If the contract ever
needs a breaking change, add a top-level `schemaVersion` field
*before* making it, not after.


## Interactive historical forecasts

Published artifacts remain reproducible snapshots. The interactive chart is a
separate experiment: the visitor selects a model, a cutoff observation and a
horizon. `POST /api/forecast` reads the dataset on the server and selects only
observations through that cutoff. Caller-provided observations are rejected;
actual outcomes after the cutoff remain available for the chart and scoring.
Changing those later outcomes cannot change a model’s prediction.

The Worker computes the small drift and seasonal-naive baselines. The Python
service runs Amazon’s pretrained Chronos-2 and the experimental ETS/ARIMA
implementations. The service retains and reuses one model per process, caps
context and concurrency, and authenticates public requests. No unavailable
selected model is silently replaced by a baseline. Response metadata states the
actual model, cutoff, retained context, fills, and comparison count. Interactive
scores never reuse the published model’s backtest.

See [forecast service](forecast-service.md) and [Cloudflare Containers](scheduled-forecasts.md)
for deployment. A local HTTP health check is distinct from loading the official
weights and successfully running pretrained inference.


The default forecasting architecture now uses scheduled GitHub computation; see
[scheduled forecasts](scheduled-forecasts.md). The prior external inference service is optional development tooling and is not required by the website. No model-hosting Cloudflare token is required.
