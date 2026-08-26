# onetil.de

A mathematical notebook, a forecasting laboratory, a philosophical cabinet,
and a public data instrument, in that order of how often each gets used.

onetil.de is a personal, evolving repository combining statistics,
econometrics, time-series forecasting, data visualization, and writing on
mathematics and epistemology. It is not a portfolio and it is not a SaaS
dashboard. It is designed to be worked on for years, by one person, and to
still make sense to a stranger long after that.

```
data  →  model  →  prediction  →  understanding
```

Every dataset on the site carries that whole chain with it: where the number
came from, what touched it, what predicted it, and how well that prediction
actually did once reality arrived. None of those four things is allowed to
stand in for another — a forecast is not an observation, a correlation is not
an explanation, and a model's confidence is only ever displayed as wide as
its track record earns.

## Philosophy: MUTU

Four principles, applied to design and to code equally:

- **Minimal** — remove anything that doesn't earn its place.
- **Universal** — favor structures (a type scale, a data contract) that
  generalize across many future datasets and pages, not one-off solutions.
- **Useful** — a visualization reveals something or it doesn't belong.
- **Timeless** — no design trend with a shelf life, no dependency kept
  around out of inertia.

Durability follows from taking the other four seriously for long enough:
code and design that a competent stranger could pick up in twenty years
without an oral history of why anything is the way it is. The full
philosophy — including how it maps to Dieter Rams' ten principles and to
Gödel, Escher, Bach's interest in self-reference and formal systems — is
written out at [`/colophon`](web/app/colophon/page.tsx) on the live site.
This file stays focused on how the repository actually works.

## Repository layout

Two languages, two toolchains, one seam between them:

```
onetil/
├── web/                  Next.js + TypeScript site (what visitors see)
│   ├── app/               routes: /, /notes, /notes/[slug], /data, /data/[id], /colophon
│   ├── components/        TimeSeriesChart (server-rendered SVG), Nav, Footer
│   ├── content/notes/      essays, as MDX with LaTeX via remark-math/rehype-katex
│   └── lib/                lib/types.ts (the data contract) + lib/data.ts, lib/mdx.ts
├── engine/                Python: acquisition, forecasting, evaluation
│   └── onetil_engine/
│       ├── contracts.py         Python half of the same data contract
│       ├── acquisition/          DataSource protocol + the synthetic fixture
│       ├── processing/           calendar-gap filling, date arithmetic
│       ├── forecasting/          Forecaster protocol, seasonal-naive, Chronos-2 (stub)
│       ├── models/               ModelProvider protocol, OpenAI adapter (stub)
│       ├── evaluation/           MAE, RMSE, MASE, pinball loss, interval coverage
│       └── pipeline.py           fetch → fill gaps → backtest → forecast → persist
├── data/registry/          JSON artifacts, one per dataset — the seam itself
├── scripts/run_pipeline.py  the one script that refreshes data/registry
├── docs/architecture.md    the "why," collected in one place
└── .github/workflows/ci.yml
```

**Why two languages instead of one.** Next.js and a Python forecasting stack
(Chronos-2 is PyTorch) do not share a runtime; pretending otherwise with the
brief's illustrative `app/ | forecasting/ | models/` flat layout would just
hide the seam instead of designing it. `data/registry/` **is** the designed
seam: the website only ever reads JSON files from that directory, and the
engine only ever writes them. Either half can be rewritten in a different
language without the other noticing, as long as the JSON shape holds.

## The data contract

[`web/lib/types.ts`](web/lib/types.ts) and
[`engine/onetil_engine/contracts.py`](engine/onetil_engine/contracts.py)
define the same `SeriesArtifact` shape by hand, in each language's own
idiom (Python `snake_case` dataclasses, serialized to the `camelCase` JSON
TypeScript expects). They are kept in sync manually rather than generated
from a single schema — see docs/architecture.md, "Why the contract isn't
generated (yet)," for when that stops being the right call.

## Getting started

**The site**, using the sample data already committed in `data/registry/`:

```bash
cd web
npm install
npm run dev        # http://localhost:3000
```

**The engine**, to regenerate that sample data or add a new dataset:

```bash
cd engine
pip install -e ".[dev]"
pytest                        # 25 tests, all pure-Python, no network
cd ..
python scripts/run_pipeline.py   # writes data/registry/*.json
```

Core engine dependencies are zero — `pip install -e .` with no extras works
with nothing beyond the standard library. `chronos-forecasting` (PyTorch)
and the `openai` SDK are optional extras (`.[chronos]`, `.[openai]`) so the
heavy dependencies stay opt-in; see the docstrings in
`forecasting/chronos2.py` and `models/openai_provider.py` before activating
either.

Copy `.env.example` to `.env` before activating the OpenAI provider —
nothing else in the repository needs environment variables.

## The forecasting baseline, and why it's not a placeholder

The default forecaster is seasonal-naive with a closed-form prediction
interval (Hyndman & Athanasopoulos, *Forecasting: Principles and Practice*,
3rd ed., §5.5), not a stand-in for Chronos-2. It needs no fitting, its
uncertainty has a derivation instead of a tunable knob, and — most
importantly — it is the baseline every more powerful model this project
adds has to beat. `evaluation/metrics.py` includes MASE (mean absolute
scaled error) precisely so that claim is checkable rather than assumed:
below 1.0 means a model beat this baseline on real held-out data, above 1.0
means it didn't, regardless of how sophisticated it is.

## Extending

**Add a dataset** — write a class satisfying `DataSource` (one `fetch()`
method), add an entry to `DATASETS` in `scripts/run_pipeline.py`. Nothing
else changes.

**Swap the forecaster** — write a class satisfying `Forecaster`
(`forecasting/base.py`), pass it to `run_pipeline()` instead of
`SeasonalNaiveForecaster()`. `Chronos2Forecaster` in `forecasting/chronos2.py`
is that swap, already drafted against the real `chronos-forecasting` API —
see its docstring for the one caveat before trusting it blindly.

**Add a page** — the site is a normal Next.js App Router tree; nothing
about `/notes` or `/data` is special beyond what's already there to copy.

## Testing and CI

`.github/workflows/ci.yml` runs three jobs on every push: ESLint + a
production build for `web/`, `ruff` + `pytest` for `engine/`, and a smoke
test that runs the pipeline end-to-end on a clean checkout and validates the
artifact shape — not a byte-diff against committed data, since the
synthetic fixture deliberately anchors to "today" and is never identical
two days running (see its docstring).

## License

MIT — see [`LICENSE`](LICENSE). onetil.de itself, the writing and the
specific datasets it publishes, is not software and isn't covered by it.
