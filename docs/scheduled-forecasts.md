# Forecasts calculated on GitHub

The daily **Compute forecasts** GitHub Actions job loads official Chronos-2
weights and calculates saved historical forecasts. It also supports manual runs
and bootstraps when its implementation changes. No Cloudflare model container,
model API key, or inference service token is needed.

AutoETS and AutoARIMA results are also saved. Lightweight drift and seasonal
models remain available at arbitrary observation dates in the website. For
saved models, the origin snaps to available checkpoints, shown explicitly in
the chart. Only observations at or before that origin enter the model.

Results in `data/forecasts` include input hashes, training windows, model
versions and calculation times. Changed historical inputs invalidate stale
results. Existing checkpoints are reused; new results are committed and the
existing connected Cloudflare build publishes them. The optional Actions web
deployment also listens for completion of Compute forecasts.

The job uses a standard Ubuntu runner, caches model downloads, caps inference
work and has a 35-minute timeout. Private repositories consume the account's
included GitHub Actions allowance; this is not a guarantee of unlimited free
compute. Check account billing/spending limits before enabling paid overages.
No billing settings or paid cloud resources are changed by this implementation.

Until the first successful GitHub model computation, Chronos is marked pending;
no statistical forecast is presented as a Chronos result. Actual local AutoETS
and AutoARIMA forecasts are included. A failed model run retains independently
successful results and reports failure in Actions.


The recent grid contains monthly checkpoints over five years, plus the latest
observation. Older history retains a sparse spread of checkpoints. Annual
archives retain annual dates; monthly measurements are never invented. Stable
calendar anchors let subsequent runs reuse the existing model computations.
