# zafa-book Worker

Past of the heatmap for BTC and ETH in the terminal (`heat-past.js`). Hyperliquid gives browsers no past order book. Public market data only: no accounts, no user data. Not part of `dist/`; deployed separately.

| Piece | What it does |
|---|---|
| `worker.mjs`, cron every minute | The run at minute M listens for minute M+1, one call per market through the binding `SELF`, and writes one row per market to D1 |
| `/api/book/<btc or eth>/hour/<n>` | One hour of recorded minutes, one line each (`n` = unix ms / 3600000) |
| `schema.sql` | The only table. Rows older than 21 days are deleted |

- A minute holds: the wide book every 5 s (20 levels a side; BTC below 100,000: rows of 10 USDC, ETH: 1 USDC), the 20 largest orders (trades joined by exchange transaction), and what was bought and sold per price row. Format: `encode` in `worker.mjs`, read by `heat-past.js`; `scripts/heat-past-tests.mjs` checks both. About 3 KB a minute, 200 MB for 21 days and two markets.
- The cron also starts `zafa-liq` (binding `LIQ`), because the free plan has no cron left. If that fails, the recording goes on.
- The unfinished minute is written every 10 s as well, so a page opened now misses only a few seconds.
- `whole` = 0: the minute is unfinished, or the connection dropped or started late. The page leaves holes longer than 11 s empty.

## Cloudflare
- Worker `zafa-book`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/book/*`, no workers.dev address, cron `* * * * *`, bindings `DB` (D1 database `zafa-book`) and `SELF` (this Worker; upload once without it on a new account).
- Free plan, checked 2026-12-25: about 17,000 of 100,000 daily row writes, 200 of 500 MB per database, the fifth of 5 cron triggers. A limit stops the service and never costs money.
