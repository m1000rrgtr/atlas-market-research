# ATLAS contributor guide

## Start here

Run `npm test` and `npm run build` before opening a pull request. The Worker entry point is `worker/index.js`. The browser application is assembled from `web/` by `build.mjs`.

## Product rules

- Keep all visitor-facing content in Traditional Chinese.
- Keep market data sources legal, free to use, and visibly attributed with their retrieval time.
- Do not invent prices, news, company events, forecast probabilities, or missing financial values.
- Handle each external source independently. Preserve the most recent verified response and show a clear freshness state when refresh fails.
- Keep forecasts reproducible and preserve their input cutoff date and evaluation results.
- Do not add paid APIs, access tokens, or secrets to tracked files.

## Delivery rules

- Work in a branch and open a pull request. GitHub Actions tests each change.
- A merge or push to `main` builds and deploys the Cloudflare Worker after the repository secrets are configured.
- `wrangler.jsonc` requires the R2 bucket `atlas-market-research-data`. Create it once before the first production deployment.
