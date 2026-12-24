# Moving the site to zafaterminal.com

Done on 2026-12-24: Cloudflare Pages (free plan), domain in the same Cloudflare account. The GitHub Pages address stays up so that people can export the data saved there.

## What depends on the address
- **Nothing in the bridge.** It serves its own copy at `http://127.0.0.1:8770` and accepts only that origin. Rithmic, cTrader and the live journal on the owner's PC are not affected. No cTrader redirect address exists in the code.
- **Browser storage.** Settings, drawings, Paper history and journals belong to one address. Privacy page: "Export local data" on the old address, "Import data from a file" on the new one. The Alpaca key is left out on purpose and is typed again.
- **Page names.** Cloudflare Pages redirects `/terminal.html` to `/terminal`; `site.js` and `palette.js` accept both.
- **Security headers.** `_headers` is ignored by GitHub Pages and applied by Cloudflare. A new data source must be added to the CSP of the page and to `_headers`. A rule for one page needs both names (`/robot-box` and `/robot-box.html`), because the address without `.html` is the one that answers.

`ZAFA_TEST_HOST=cloudflare node scripts/browser-qa.mjs` runs the browser checks with those redirects and headers (also in CI).

## Setup
1. Pages project from `zafa77/ZAFA-ORDERFLOW-TERMINAL`, production branch `main`, build command `node scripts/build.mjs`, output directory `dist`, no environment variables. Never publish the repository root: only `dist` is checked for secrets.
2. Custom domains: `zafaterminal.com` and `www.zafaterminal.com`.
3. Redirect `www` and the `*.pages.dev` address to `https://zafaterminal.com`, path and query kept. Without this a visitor gets a separate, empty browser storage on each address.
4. Checks: `ZAFA_TEST_LIVE=1 ZAFA_TEST_BASE=https://zafaterminal.com/ node scripts/browser-qa.mjs`; response headers present; live BTCUSDT chart; Multi-chart; export from the old address and import on the new one.

## Later
- When the old address is no longer needed, turn off GitHub Pages in the repository settings and remove the note in `palette.js`. Ask the owner first: data saved there becomes unreachable.
- Paid plans, ads and public marketing stay blocked by the data licences, not by the host (`SECURITY-LAUNCH.md`).
