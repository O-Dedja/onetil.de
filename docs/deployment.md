# Cloudflare website and GitHub forecasting

Keep the existing Worker and custom domain. The connected Workers build uses
repository O-Dedja/onetil.de, branch master, root web, and Node 22.12 or newer.

- Install: `npm ci`
- Build: `npm run build:vinext`
- Deploy: `npx --no-install vinext-cloudflare deploy --skip-build --config dist/server/wrangler.json`

No separate model Worker, container, inference endpoint or token is required.
GitHub Actions computes Chronos-2 and automated statistical checkpoints daily.
The site bundles the resulting `data/forecasts` files and serves them directly.
Native statistical baselines remain interactive at any supported date.

See [scheduled forecasts](scheduled-forecasts.md) for the schedule, historical
origin snapping, first-run availability, data hashing and usage limits. The
existing Cloudflare Git integration must build data-only commits to publish
new results. The optional Deploy web Actions workflow also listens to both data
refresh and forecast completion; its Cloudflare credential settings apply only
if you choose that deployment owner. They are not model API requirements.

Validate from web with `npm run lint`, `npm test`, `npm run build`, then
`npm run build:vinext`. Run Next and Vinext builds sequentially. A local Worker
can serve saved model results without Python running. Browser tests use the
tool-provided Playwright/Chromium described in tests/browser-smoke.mjs.
