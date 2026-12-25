# zafa-liq Worker

The liquidation and stop map of the terminal (`liq-map.js`), for BTC and ETH on Hyperliquid. Public blockchain data only. The site gets sums per price, never an address. Not part of `dist/`; deployed separately.

| Piece | What it does |
|---|---|
| `scripts/update-liq.py`, `.github/workflows/update-liq.yml` | Four times a day: reads the 7,000 largest accounts of Hyperliquid's leaderboard that traded this month and writes those holding BTC or ETH to `traders.txt`, largest first, at most 800 |
| `worker.mjs`, `/run/<minute>` | Started each minute by the cron of `zafa-book` (binding `LIQ`; the free plan has no cron left). Asks 100 traders for their positions and 30 for their orders, in turn, and writes one row for each to D1 |
| `worker.mjs`, `/api/liq/btc`, `/eth` | Sums per price row, kept 60 s in the cache. Format: see `sum` |
| `schema.sql` | The only table. One row per part of the list, replaced at each turn; older than a day are deleted |

- A turn takes up to 8 minutes for positions, 14 minutes for the orders of the 200 largest traders and about 40 for the rest.
- It is partial: only these traders are seen. The page says which share of the open interest they hold.
- The liquidation price is Hyperliquid's own estimate; with cross margin it moves with the trader's whole account.
- Trailing stops have no fixed price and are left out.
- Weight on Hyperliquid's limit (1,200 a minute per IP): 100 x 2 + 30 x 22 = 860.

## Cloudflare
- Worker `zafa-liq`, main module `worker.mjs`, compatibility date 2026-06-01, route `zafaterminal.com/api/liq/*`, binding `DB` (D1 database `zafa-liq`), no cron.
- Free plan: about 2,900 of 100,000 daily row writes. A limit stops the service and never costs money.
