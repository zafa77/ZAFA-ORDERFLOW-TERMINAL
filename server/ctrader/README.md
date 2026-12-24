# zafa-ctrader Worker

Lets a visitor of https://zafaterminal.com see their own cTrader quotes without ZAFA Bridge. Not part of `dist/`; it is deployed separately.

| File | What it does |
|---|---|
| `worker.mjs` | `/api/ctrader/login`, `/callback`, `/status`, `/logout`, `/ws`, and the Durable Object `CTraderRelay` |
| `relay.mjs` | One cTrader connection per signed-in browser, shared by its tabs. Read only: symbols, symbol details, quotes, bars |
| `cookie.mjs` | The encrypted session cookie |

## cTrader app
- At openapi.ctrader.com, permission "Access any available account info", redirect URL `https://zafaterminal.com/api/ctrader/callback`.
- cTrader needs the Client Secret on every connection, so the page can never talk to cTrader directly.

## Cloudflare
- Worker `zafa-ctrader`, main module `worker.mjs`, compatibility date 2026-06-01, Durable Object binding `RELAY` to class `CTraderRelay` (SQLite migration `v1`), route `zafaterminal.com/api/ctrader/*`. Keep `keep_bindings: ["secret_text"]` when uploading again, or the secrets are lost.
- Secrets, typed by the owner in the dashboard: `CTRADER_CLIENT_ID`, `CTRADER_CLIENT_SECRET`. Without them `/status` answers `configured: false` and the page shows "Available soon". A new Client Secret signs everybody out.
- Leave request logs off: the callback address carries a one-time code.

## Limits
- One Durable Object serves everybody, so its time stays inside the free daily allowance (13,000 GB-s; one object running all day uses about 11,000). It refuses new sessions above 400. For more, spread the keys over several object names and move to the paid Workers plan.
- cTrader allows about 50 requests a second per connection and 5 for history; the relay spaces them.
- Access keys are renewed when fewer than 7 days are left.
