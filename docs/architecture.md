# Architecture

This collects reasoning that doesn't fit naturally inside any single
file's docstring — decisions that span the repository, and the
conditions under which each one should be revisited. Read a module's
own docstring for anything scoped to that file; read this for
anything bigger than one file.

## The pipeline, as built vs. as sketched

The project brief this repository was built from described:

```
fetch → validate → transform → time-series representation →
forecast → uncertainty → evaluation → visualization → interpretation
```

`engine/onetil_engine/pipeline.py` implements:

```
fetch → fill calendar gaps → backtest-evaluate → forecast → persist
```

Two stages are implicit rather than separate functions. "Validate" and
"time-series representation" both collapse into the acquisition
boundary: `DataSource.fetch()` already returns data in the shape
`SeriesArtifact` expects — `ObservationPoint` records with an ISO date
and a float — so there is no separate representation step to write.
Representation *is* the contract. Splitting it into its own module
before there is a second, different data shape to reconcile against
would be solving a problem that does not exist yet.

"Interpretation" — turning a forecast into a written sentence via an
LLM — is deliberately not implemented. `models/openai_provider.py`
exists as an adapter, but nothing calls it. Writing the calling code
before there is a real page that needs the interpretation would mean
guessing at a prompt with no real reader to check it against.

## Why a synthetic fixture instead of a live data source

Two honest reasons. First, environment: the sandbox this repository
was first built in can reach package registries (npm, PyPI) but not
arbitrary open-data APIs — there was no way to write a live adapter
and prove it actually works, and an adapter that has never
successfully run is a worse placeholder than one labeled as such.
Second, and more durable: a fixture explicitly marked `illustrative`,
with a `provenance.source` that says so in plain words, is honest. A
demo dataset quietly posing as live economic data would violate this
project's own stated principle before a single real dataset was ever
added to it.

`SyntheticElectricityPriceFixture` anchors its date range to "today"
at call time rather than a fixed historical window, so the demo looks
current whenever it's regenerated — trading exact day-to-day
reproducibility (see the CI note below) for never looking obviously
stale in a screenshot taken years from now.

**When to replace it**: the moment there is real network access to
ENTSO-E (or any comparable source), write a `DataSource` against it,
wire it into `scripts/run_pipeline.py`, and either retire the
synthetic fixture or keep it as a test double — `tests/test_pipeline.py`
depends on it being fast, deterministic, and network-free, properties
a live adapter should not try to have.

## Why the data contract isn't generated (yet)

`web/lib/types.ts` and `engine/onetil_engine/contracts.py` define the
same `SeriesArtifact` shape twice, by hand, in each language's own
idiom. That is a real maintenance cost, accepted deliberately rather
than overlooked: the two can drift. Generating one from the other —
a JSON Schema as the single source of truth, with codegen for both
sides — is a legitimate future upgrade, but it is infrastructure that
pays for itself only once there is more than one producer or consumer
of the contract. Right now there is exactly one of each. Building a
schema pipeline today would spend this year's attention on next
year's problem.

**When to revisit**: the second time a field is added on one side and
forgotten on the other. One drift is a mistake; a second is a signal.

## Why there's no scheduler yet

`pipeline.py` is a function, not a class, a queue consumer, or a DAG
node, and `scripts/run_pipeline.py` is a plain script meant to be run
by hand or by the simplest possible cron job or CI schedule. With one
dataset, orchestration tooling — Airflow, Dagster, even a bespoke
task queue — would add a system to operate for no scheduling problem
it actually solves yet.

**When to add one**: once there are enough datasets that they need
different refresh cadences, retries, or failure alerting — not
before. At that point `run_pipeline()`'s signature (a `DataSource`
and a `Forecaster` in, a `SeriesArtifact` out) is already the unit of
work a scheduler would orchestrate; adopting one shouldn't require
rewriting the pipeline function itself.

## Design system: CSS custom properties instead of a framework

`web/app/globals.css` defines every color, size, and spacing value as
a custom property; nothing is hardcoded outside that file. A utility
framework (Tailwind) or component library was considered and rejected
for this project specifically — a utility-class system optimizes for
speed of assembly, and the fastest way to assemble an interface is
usually the one that ends up looking like every other interface
assembled the same way. A dozen explicit tokens are easier to audit
against the standard this project holds itself to — does every
visual decision trace back to a documented reason — and they carry no
framework version to eventually migrate off of.

## Fonts: vendored via @fontsource instead of next/font/google

`next/font/google` still needs to reach Google's servers at build
time, every time. `@fontsource/*` packages vendor the same font files
through npm, so `npm install` is the only network dependency the type
system ever has, once. The build works offline afterward, indefinitely
— even somewhere without general internet access, which is exactly
the constraint this repository was first built under. Three weights
each of Libre Caslon Text, IBM Plex Sans, and IBM Plex Mono are the
entire type system; see `web/app/layout.tsx`.

## MDX compiled by hand instead of next-mdx-remote

`web/lib/mdx.ts` calls `@mdx-js/mdx`'s `evaluate()` directly rather
than adding `next-mdx-remote` as a dependency. It's the same handful
of lines that library wraps: read a file, compile MDX with the math
plugins, run the result. Writing them out means there is no black box
between "a file in `content/notes/`" and "a rendered page" that a
future maintainer has to trust instead of read.

## Evaluation: why coverage is a first-class metric, not a footnote

`evaluation/metrics.py` computes MAE, RMSE, and MASE like any
forecasting library would, but `interval_coverage` is not a
convenience add-on. This project's central claim is that uncertainty
should be visible and honest; coverage is the only metric here that
actually checks that claim against held-out data instead of taking
the forecaster's word for it. A model can post an excellent MAE and
still misrepresent its own uncertainty — the two are measured
independently on purpose, and both are shown on every dataset page.

## Versioning

There is no version negotiation between `web/` and `engine/` yet — one
`SeriesArtifact` shape, one implicit version. If the contract ever
needs a breaking change, add a top-level `schemaVersion` field to
`SeriesArtifact` *before* making that change, not after — retrofitting
a version field once two incompatible shapes already exist in the
wild is the harder order to do it in.
