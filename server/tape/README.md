# zafa-tape Worker

Past trades of Hyperliquid XYZ100 for the terminal (`tape.js`). Hyperliquid's API gives only the last 10 trades. Public market data only: no accounts, no user data. Not part of `dist/`; deployed separately.

| Piece | What it does |
|---|---|
| `worker.mjs`, cron every minute | The run at minute M listens to Hyperliquid for minute M+1 and writes one row to D1 |
| `worker.mjs`, `/api/tape/xyz100/block/<n>` | Six hours of recorded minutes (`n` = unix ms / 21600000) |
| `/api/tape/xyz100/day/YYYY-MM-DD`, `/days` | Whole past days, read from the assets of the GitHub release `tape-xyz100` |
| `scripts/update-tape.py`, `.github/workflows/update-tape.yml` | Daily: imports new days from Hydromancer Reservoir (Hugging Face) into that release. A day is refused when its number of trades does not match Hyperliquid's own daily candle |
| `schema.sql` | The only table. Rows older than 60 days are deleted |

- `whole` = 0: the connection dropped or started late, so the minute may miss trades. The page treats it as a hole.
- Text format: see `encode` in `worker.mjs`; it is read by `decode` in `tape.js` and written the same way by `update-tape.py` (`scripts/tape-tests.mjs` compares them).
- Reservoir is CC BY 4.0: keep the credit on the chart and in `terms.html`. Its copy on Hugging Face is updated irregularly, so the days between its last day and our recorder can be missing for a while.

## Cloudflare
- Worker `zafa-tape`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/tape/*`, cron `* * * * *`, binding `DB` (D1 database `zafa-tape`).
- Free plan: about 1,440 of 100,000 daily row writes. A limit stops the service and never costs money. No Durable Object on purpose: the cTrader relay uses most of that allowance.
