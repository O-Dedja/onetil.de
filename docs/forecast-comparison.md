# Economic forecasting comparison

`/studies/forecast-comparison` compares Germany monthly electricity demand in TWh.
It deliberately uses exactly three pretrained models and no fallback forecast.

Official sources checked 2026-11-16:

- https://github.com/amazon-science/chronos-forecasting — `amazon/chronos-2`.
- https://github.com/google-research/timesfm/tree/v2.0.2 — `google/timesfm-2.5-200m-pytorch` (Apache 2.0). Google's current README states that 3.0 weights prohibit self-hosted production use; 2.5 is intentional.
- https://github.com/mistralai/timestral — `mistralai/Timestral-209M`, officially released with CPU inference. Repository code is Apache 2.0; weights use Modified MIT as linked from the official README/model card.

## Reproduce

Use Python 3.12 and the existing checkout. From the repository root:

```sh
.venv/bin/pip install torch==2.14.1 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install -e './engine[dev]' -r scripts/requirements-comparison.txt
HF_HOME=/workspace/.cache/comparison-hub .venv/bin/python scripts/compare_foundation_models.py
.venv/bin/pytest -q engine/tests/test_comparison.py
```

Downloads require huggingface.co and its Hub/CDN subdomains. Packages/source are pinned; each generated artifact records resolved weight commit IDs and package versions. No API keys or paid inference service. Each model runs in a separate process, two CPU threads, to release model memory before the next one. TimesFM torch compilation is disabled to avoid CPU compilation overhead. Both TimesFM and Timestral nonnegative clipping are disabled; TimesFM uses its official continuous quantile head, flip invariance, normalization and crossing correction. Timestral uses its official symmetric averaging and quantile processing. No additional interval fitting is performed.

`Forecast comparison` runs weekly, manually, or on changes to its implementation. All three models must succeed for every checkpoint before an atomic artifact replacement. Failure leaves the last complete comparison untouched and fails the workflow. The initial checked-in artifact explicitly says pending and contains no model predictions. The job commits the full JSON under `web/public/studies`; `Deploy web` listens to this workflow's completion because GITHUB_TOKEN commits do not trigger push workflows. Production deployment still uses the existing Cloudflare bindings and gate. No new cloud resources are created.

After a successful job, verify all three model revisions and entries in the public JSON, then verify the deployed page and JSON match the generated artifact. A successful push or build alone does not prove inference or deployment completed.

## Evaluation

The input series must have a complete, unique monthly calendar. Contexts end exactly at the forecast origin, with a common maximum of 120 values. December 2019–2024 origins supply complete, non-overlapping 12-month holdouts; the final observed month supplies an unscored live origin. The source snapshot travels with the forecast, so data refreshes do not silently change the plotted/scored outcomes. Updating the comparison recomputes from the latest snapshot.

Score each complete window on all 12 observed months: median MAE; seasonal MASE using mean absolute lag-12 differences in training only; mean pinball at q10/q50/q90; central 80% coverage and mean interval width. Zero seasonal scale yields null MASE. Aggregate scores average matched complete windows equally; hiding a curve does not change the scoring cohort. No live or partially observed window is scored.

This is revised-data retrospective evaluation. Public pretraining contamination is possible; it is not an independently unseen benchmark, a data-vintage backtest, or evidence of general superiority.

## Web validation

From `web`, run lint, tests, typecheck, Next build and Vinext build sequentially, then start the built Worker. Run:

```sh
TEST_BASE_URL=http://127.0.0.1:8787 npm run test:production
TEST_BASE_URL=http://127.0.0.1:8787 CHROMIUM_PATH=/usr/bin/chromium node tests/comparison-browser.mjs
```

The browser test needs Playwright in the tooling environment (`PLAYWRIGHT_MODULE` may point to it). It checks desktop/mobile layout, hydration, model visibility, table access, and checkpoint controls when a ready artifact is present. Pending output cannot validate real inference or ready-state interaction.

To exercise the ready-state controls without downloading weights, run the same browser script with `--fixture`. It bundles the actual component against explicitly synthetic, in-memory test quantiles; nothing is written to the public artifact. This does not validate pretrained inference.

Production deployment now waits for the exact comparison JSON to propagate at `https://onetil.de`, then runs the full deployed functional smoke suite. A successful run uploads a `deployment-verification` artifact containing the deployed commit, comparison digest, model revisions and timestamp. Local validation of this verifier proves its checks work; inspect the production Actions result before claiming the public deployment was verified.
