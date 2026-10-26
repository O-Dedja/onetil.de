# Optional local Python tool

The website uses [scheduled GitHub forecasts](scheduled-forecasts.md), and no
long-running Python service is required. The retained `onetil_engine.service`
module provides shared model execution code for the checkpoint generator and
can also run locally for development. It is not part of the production request
path. The former Cloudflare container configuration has been removed.

To test the actual pretrained model locally, install the chronos extra and CPU
Torch as specified by the Compute forecasts workflow, then run
`python scripts/check_chronos.py`. That downloads official model weights and
executes real pretrained forecasts; a mocked unit test is a separate check.
