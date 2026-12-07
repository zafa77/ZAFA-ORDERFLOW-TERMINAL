# ZAFA Execution

`trade.html` is the execution workspace (an alternative to trading from TradingView). **Version 1 is simulation only.**
No order leaves the browser, the page holds no credentials, and it only reads public market data.

## Stage 1: available now (simulation)

- Markets: BTCUSDT (Binance Futures) and Hyperliquid HIP-3 `xyz:XYZ100`, `xyz:SP500`, `xyz:GOLD`, all from public feeds.
- Practice contract specs (MNQ/NQ, MES/ES, MGC/GC, MBT-style): only the dollar value per point is used. Prices come from
  the venue shown and are **not** CME prices.
- Chart:
  - candles from 1m, 5m or 15m public history, updated live from public trades;
  - right-click to place a limit or stop order;
  - drag an order line to move it, click ✕ to cancel;
  - position line shows open P&L.
- DOM ladder:
  - shows bid/ask size from the public book, traded volume at each price and your working orders;
  - click the Bid column to buy (limit below the market, stop above it);
  - click the Ask column to sell (limit above the market, stop below it);
  - click one of your own orders to cancel it.
- Order ticket:
  - order types: market, limit, stop, with an optional bracket (TP + SL as OCO);
  - Flatten, Cancel all, Reverse;
  - **STOP TOTAL**: closes everything and blocks trading until the next trading day, which starts at 18:00 New York;
  - per-order confirmation (on by default);
  - optional hotkeys (B/S/F/C).
- Risk guard. The user enters their own account rules; the default values are examples:
  - daily loss limit;
  - max drawdown (trailing EOD, trailing intraday or static, optionally capped at the start balance);
  - max contracts, including working orders;
  - SL required, and max risk per trade;
  - commission and stop slippage;
  - a stale feed blocks new orders.

  When a rule is breached, the guard flattens and locks. A drawdown lock is only lifted by resetting the account.
- Fill model (simulated):
  - market orders fill at the best ask or bid;
  - limit orders fill only when a public trade prints through the price (configurable);
  - stop orders fill at the worse of the trigger and the trade price, plus slippage ticks.
- Journal: positions, orders, fills, statistics, equity curve and CSV export. State is kept only in this browser
  (`localStorage`).
- Code:
  - `exec-core.js` holds the logic, tested by `scripts/exec-tests.mjs`;
  - `exec-app.js` holds the UI;
  - the browser QA checks that an order is rejected when there is no live data, and that STOP TOTAL locks entries.

## Stage 2: live execution (not built)

The `SimBroker` methods are the contract a live adapter must implement:
`place`, `cancel`, `cancelAll`, `modify`, `flatten`, `kill`, `unlock`, plus `quote`/`trade` market input and events
(`order`, `fill`, `reject`, `lock`).

Conditions before any live adapter is written:

1. The owner explicitly lifts the "no real order execution" rule.
2. The prop firm confirms in writing that API connection from a self-built application is allowed for the account type
   (evaluation and funded).
3. Rithmic grants developer access to R|Protocol, and the application passes Rithmic conformance on their test system.
   Tradovate's API is reported to exclude prop and evaluation accounts.
4. The owner approves any costs (API, conformance, market data).
5. The live adapter runs as a **local application** on the owner's computer, never on GitHub Pages:
   - the owner types the credentials only into that local app;
   - credentials are never committed, logged or sent to an LLM.
6. The risk guard stays in front of every live order. Testing goes through the Rithmic test system, then the
   evaluation account, before any funded account.

Live market data obtained through a broker is for the owner's personal use and is not published on the public sites.
