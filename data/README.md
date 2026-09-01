# data/

Two directories, both written only by `engine/onetil_engine/pipeline.py`
(via `scripts/run_pipeline.py`) — nothing in `web/` ever writes here.

- **registry/** — one JSON file per dataset, matching the `SeriesArtifact`
  contract (`web/lib/types.ts` / `engine/onetil_engine/contracts.py`).
  This is what the website reads. Safe to delete and regenerate at
  any time by rerunning the pipeline.

- **history/** — one CSV per dataset that has a rolling-window source
  (earthquakes, Kp — see their acquisition modules). Accumulates
  across runs so the published series can grow even though any
  single fetch only returns a recent slice. Full-history sources
  (sunspots, CO2) still pass through this unchanged; see
  `onetil_engine.history` and docs/architecture.md.

Both are tracked in git on purpose — they're published data, not a
build artifact — and both are refreshed automatically by
`.github/workflows/refresh-data.yml`.
