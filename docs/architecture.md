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
fetch → merge into accumulated history → fill calendar gaps →
backtest-evaluate → forecast → persist
```

"Validate" and "time-series representation" collapse into the
acquisition boundary: `DataSource.fetch()` already returns data in
the shape `SeriesArtifact` expects. "Interpretation" — turning a
forecast into a written sentence via an LLM — still isn't
implemented; `models/openai_provider.py` is an adapter nothing calls
yet, because writing the calling code before there's a real reader
to check the prompt against just means guessing.

## Why history accumulation instead of always refetching everything

SILSO (sunspots) and NOAA's Mauna Loa file return their entire
history on every request. USGS's earthquake feed and NOAA SWPC's Kp
index do not — they're rolling windows (roughly the last 30 days).
Forecasting either honestly needs more history than one fetch of a
rolling-window source ever contains, so `onetil_engine/history.py`
persists each dataset's raw observations to `data/history/<id>.csv`
and merges newly fetched points into it by date, new values winning
on overlap (a source finalizing a provisional reading should be
reflected, not shadowed by what was recorded first).

Full-history sources pass through the same merge unchanged — folding
a complete series into itself is a no-op — so every `DataSource`
takes the same path through the pipeline regardless of which kind it
is. One code path, not a special case for "sources that need this."

## Why earthquakes become a daily count, not a series of magnitudes

An earthquake feed is irregular events, not a value at every period.
Forecasting "how big will the next one be, and when" is a
fundamentally different and much harder problem than forecasting
"how many M2.5+ events happen per day" — this project does the
second, explicitly, rather than quietly substituting it for the
first. `processing/aggregate.daily_event_counts` gives every day in
range an explicit count, including zero: "nothing happened" is a
real observation here, not a gap to fill in later.

## Why Chronos-2 is a fallback list, not a single hardcoded choice

Every dataset in `scripts/run_pipeline.py` lists its forecasters in
preference order:

```python
forecaster_candidates=[Chronos2Forecaster(), NaiveDriftForecaster(frequency="daily")]
```

`pipeline.select_forecast` tries each in turn and uses the first
that doesn't raise `ImportError`. This is what makes "forecast with
Chronos-2, with no code change required when it becomes available"
literally true rather than aspirational: install the `chronos` extra
anywhere this runs, and every dataset switches over on its own. The
statistical baseline is never a placeholder for Chronos — it's real,
tested, and it's what `evaluation/metrics.py`'s MASE checks a
fancier model against, so "Chronos is worth its complexity here" is
a number, not an assumption.

## Why two statistical baselines, not one

`SeasonalNaiveForecaster` needs a fixed season length — sensible for
CO2's clear annual cycle (m=12), meaningless for sunspots (an ~11-year
cycle, not a fixed period), earthquake counts, or the Kp index (no
strong fixed periodicity in any of them). `NaiveDriftForecaster`
(a straight line through the first and last observation, Hyndman &
Athanasopoulos §5.2) is the general-purpose fallback for exactly
those cases. Getting its interval right required subtracting the
drift estimate from each residual before computing their variance —
skip that and a noise-free trending series reports a wide interval
purely for having a slope, mistaking trend for uncertainty. See the
hand-verified test in `tests/test_naive_drift.py` for the failure
mode this guards against.

## On endpoints verified by research rather than execution

This sandbox can reach package registries (npm, PyPI, GitHub) but not
most of the open-data APIs this project publishes from — SILSO and
NOAA's GML either aren't reachable at all or actively decline
automated fetches from this tooling specifically (gml.noaa.gov's
robots.txt does; a normal HTTP client, which is what
`scripts/run_pipeline.py` actually is, is not bound by that the way a
crawler is). USGS's earthquake feed *was* reachable and fetched live
while building `acquisition/earthquakes.py` — its format is confirmed,
not just documented. The other three adapters (sunspots, CO2, Kp) are
written against each source's own published format documentation,
and exercised locally by unit tests that mock the HTTP call with a
realistic sample of that documented shape (`tests/test_acquisition_*.py`)
— real coverage of the parsing logic, honest about not being a live
network test. The first scheduled run of `refresh-data.yml`, on
GitHub's infrastructure with no such restriction, is this project's
actual first live-network proof for the other three.

## Why there's now a scheduler, and why it's this one

`.github/workflows/refresh-data.yml` runs `scripts/run_pipeline.py`
on a cron schedule and commits whatever changed. This is the whole
automation layer — no queue, no bespoke orchestrator, no database.
With four datasets on one schedule, GitHub Actions' own cron is
already more infrastructure than the problem needs; a real scheduler
(Airflow, Dagster) would earn its keep once different datasets need
different cadences, retries, or failure alerting that a single
`if git diff --cached --quiet` can't express. `select_forecast`'s
per-dataset candidate list and `run_pipeline.py`'s per-source
try/except (one bad source logs and continues, not fails the run)
are already the seams a real scheduler would hang retries and
alerting off, so adopting one later shouldn't require rewriting
either.

`ci.yml` (PR gating) and `refresh-data.yml` (the actual automation)
are deliberately separate workflows: the first must be fast and
network-free to be a fair merge gate, the second is allowed to be
slow and occasionally fail on someone else's API being down.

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

## MDX compiled by hand instead of next-mdx-remote

`web/lib/mdx.ts` calls `@mdx-js/mdx`'s `evaluate()` directly. It's
the same handful of lines that library wraps, and writing them out
means there's no black box between a file in `content/notes/` and
the page it renders as.

## Evaluation: why coverage is a first-class metric, not a footnote

`interval_coverage` is the only metric here that checks this
project's central claim — that uncertainty is shown honestly —
against held-out data instead of taking the forecaster's word for
it. A model can post an excellent MAE and still misrepresent its own
uncertainty; the two are measured independently on purpose, and both
are shown on every dataset page.

## Versioning

No version negotiation between `web/` and `engine/` yet — one
`SeriesArtifact` shape, one implicit version. If the contract ever
needs a breaking change, add a top-level `schemaVersion` field
*before* making it, not after.
