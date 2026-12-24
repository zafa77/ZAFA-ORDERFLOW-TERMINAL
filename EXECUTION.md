# ZAFA Execution

Trading happens **on the terminal's own chart and DOM**: Orderflow Terminal → **Trade (Paper / Live)**.
`trade.html` now redirects there.

## Paper (public site and local)

- **Simulated broker** (`exec-core.js`). It works on the prices the terminal is already showing:
  - Hyperliquid BTC, ETH, SOL, XYZ100, SP500 and GOLD on every page; Binance BTCUSDT and QQQUSDT and Alpaca QQQ only on the page served by the local bridge, until those sources approve the public site (`sources.js`);
  - CME contracts streamed by the local bridge (see Live).
- **Practice contract specs** for the public markets: MNQ/NQ, MES/ES, MGC/GC and MBT-style. Only the dollar value per point is used. These prices are **not** CME prices.
- **Fill model:**
  - market orders fill at the best bid or ask;
  - limit orders fill when a trade prints through the price;
  - stop orders fill at the worse of the trigger and the trade price, plus slippage;
  - brackets are OCO.
- **Risk rules:**
  - daily loss limit;
  - trailing drawdown: EOD, intraday or static;
  - max contracts;
  - SL required, and max risk per trade;
  - STOP TOTAL locks until 18:00 New York.
- **Journal:** fills, CSV export and reset. The state is stored in this browser only.

## Live (local only, through ZAFA Bridge)

- `bridge/zafa-bridge.mjs` runs on the owner's computer. See [bridge/README.md](bridge/README.md).
- **Serving:**
  - it serves the same terminal on `127.0.0.1`;
  - it adds Rithmic contracts (NQ, MNQ, ES, MES, YM, MYM, RTY, M2K, GC, MGC, CL, MCL) to **Market**;
  - it adds a **LIVE** account to the Trade panel.
- **Order flow:**
  - Real orders go to Rithmic R|Protocol: market, limit, stop and bracket.
  - Orders can be moved by dragging their line, cancelled with ✕, and placed from right-click on the chart or a click on the DOM.
  - Flatten, cancel all and STOP TOTAL are available.
- **Local risk guard:**
  - Every live order passes it first. The SL requirement is on by default.
  - The broker's RMS still applies.
- **The public site:**
  - It has no login and no broker connection.
  - Its CSP only allows public feeds.
  - The `ws://127.0.0.1` permission exists only in pages served by the bridge.
- **The Rithmic kit:**
  - The licensed protocol definitions are read from the owner's local kit.
  - They are never committed.

### Status

- **Verified:**
  - TLS connection and system list on the Rithmic Test gateway;
  - login encoding: a made-up user received Rithmic's `13 permission denied`;
  - the full UI flow against a fake gateway: login, market data, brackets, drag-to-modify, guard refusals and STOP TOTAL.
  - on **Rithmic Test** with the owner's account (7 Dec 2026), each step confirmed by Rithmic:
    - login, account list, MNQZ6 market data and history;
    - a limit bracket order placed, moved by dragging its line, and cancelled with ✕;
    - a market buy filled with its stop-loss leg working, then closed: flatten filled the exit and cancelled the stop.
- **Not yet verified:** STOP TOTAL and the daily-loss lock on Rithmic.

### Before trading a real account

1. Test on **Rithmic Test**, then on the evaluation account.
2. ✅ The prop firm (Lucid) confirmed in writing (7 Dec 2026) that a self-built app is allowed on evaluation and funded accounts, as long as trading follows its rules. Rithmic system **LucidTrading**, gateway **Chicago Area**. The platform choice is locked once an account is funded.
3. Rithmic approves the app name and passes conformance for production systems. The owner approves any cost.
4. Enter your firm's exact rules in **Reguli** (daily loss, drawdown, max contracts).

Market data received through a broker is for the owner's personal use and is not published on the public sites.

## Code and tests

| Area | Code | Tests |
|---|---|---|
| Simulated broker | `exec-core.js` | `scripts/exec-tests.mjs` |
| Trade panel, chart lines, DOM click | `zafa-trade.js`, `zafa-trade.css` | |
| Hooks in the terminal | `terminal.js` (`window.ZafaTerminal`, draw hook, Rithmic feed) | |
| Bridge: codec, client, guard, local server | `bridge/proto.mjs`, `bridge/rithmic.mjs`, `bridge/guard.mjs`, `bridge/zafa-bridge.mjs` | `scripts/bridge-tests.mjs` (fake gateway, synthetic schema) |
| Panel in the browser (offline order rejected, STOP TOTAL locks) | | `scripts/browser-qa.mjs` |
