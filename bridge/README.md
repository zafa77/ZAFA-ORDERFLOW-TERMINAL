# ZAFA Bridge (local Rithmic connector)

ZAFA Bridge connects the ZAFA terminal to Rithmic R|Protocol. It runs **only on your computer**.

## What it does

- Serves the terminal at `http://127.0.0.1:8770/terminal.html` (127.0.0.1 only).
- Adds a **Live** account to the Trade panel:
  - CME data (trades, best bid/offer, order book, history bars) for NQ, MNQ, ES, MES, YM, MYM, RTY, M2K, GC, MGC, CL and MCL, front month;
  - orders: market, limit, stop and bracket (TP/SL);
  - drag an order line to move it, ✕ to cancel;
  - flatten, cancel all and STOP TOTAL;
  - positions and P&L from Rithmic.
- Checks every live order with a **local risk guard** before it reaches Rithmic:
  - SL required (on by default), max contracts including working orders, max risk per trade;
  - daily loss limit and trailing drawdown (taken from Rithmic account P&L);
  - stale price, off-tick price, fat-finger distance (more than 2% from the last price);
  - STOP TOTAL locks the account until 18:00 New York.

  The broker's own risk system (RMS) still applies.

## Requirements

- Node.js 22 or newer. There is nothing to install: no npm packages.
- Your R|Protocol API kit, kept on your computer. The licensed `.proto` files are **not** in this repository and must never be committed. Point to the kit's `proto` folder with `--kit`.
- Rithmic credentials for the chosen system. Start with **Rithmic Test**, then your evaluation account. Use a funded account only after the prop firm confirms in writing that a self-built application is allowed.
- For production systems, Rithmic requires conformance and an approved app name. Set the name with `--app-name` and the gateway address Rithmic gives you with `--gateway`.
  The bridge refuses production systems (anything other than Rithmic Test / Paper Trading) until it is started with `--approved`. See [CONFORMANCE.md](CONFORMANCE.md) for the test run and the session log (`--log`).

## Run

```
node bridge/zafa-bridge.mjs --kit "E:\RProtocolAPI\0.90.0.0\proto"
```

Options: `--log session.jsonl` records every Rithmic request and response (user and password redacted; add `--log-md` for market data). `--approved` allows production systems after Rithmic's approval.

Then open the address it prints, and in the terminal:

1. Open **Trade (Paper / Live)**.
2. Log in to Rithmic in the panel.
3. Choose a Rithmic contract from **Market**.
4. Choose the **LIVE** account.

Ctrl+C stops the bridge and logs out.

Options:

- `--port 8770`
- `--gateway wss://rituz00100.rithmic.com:443` (Rithmic Test, the default)
- `--app-name "ZAFA Terminal"`
- `--app-version 0.1.0`

## Security

- **Network:**
  - listens on 127.0.0.1 only;
  - refuses other Host headers (DNS rebinding);
  - the WebSocket needs the page's own origin plus a random token, created at each start and placed only in pages served by the bridge.
- **Credentials:**
  - you type them in the local page;
  - they are passed to the login call and then dropped;
  - they are never written to disk, logged, or sent anywhere but Rithmic;
  - the gateway connection verifies TLS.
- **What is saved on disk:** only risk-guard state (rules, peak balance, locks), in `~/.zafa-bridge/guard.json`. No secrets.
- **What is not served:** the bridge source, scripts and dotfiles.
- **Market data:** data received through your broker is for your personal use. It is not published on the public site.

## Tests

- `node scripts/bridge-tests.mjs` runs the codec, guard, session and local-server tests against a fake gateway with a synthetic schema. It needs no kit, no credentials and no network.
- `ZAFA_RITHMIC_KIT=<kit>/proto node scripts/bridge-tests.mjs` also checks your real kit.
- `node scripts/bridge-demo.mjs` runs the UI against the fake gateway with **synthetic** prices, for checking the screens only. Log in with any user and the password `good-pass`.

## Connection loss

If a plant drops, the bridge reports it and the panel asks you to log in again. Tick **Reconnect automatically** at login to let the bridge log in again by itself (backoff up to ~2 minutes). It then restores accounts, order and P&L updates and market data. With that option the password stays in the bridge's memory on this computer only, until you log out. After a `ForcedLogout` from Rithmic the bridge never reconnects.

## cTrader (CFDs: forex, indices, gold, oil)

The same bridge also connects to cTrader through the official **cTrader Open API** (JSON over `wss://demo.ctraderapi.com:5036` / `wss://live.ctraderapi.com:5036`). Any broker that offers cTrader works with one login.

1. Open a free cTrader demo account with a cTrader broker.
2. At https://openapi.ctrader.com register an application (free). Spotware must approve it before it works. You get a **Client ID** and a **Client Secret**.
3. In the app's **Playground**, sign in with your cTrader ID and press *Get token* (scope `trading`). Copy the **access token** (it lasts about 30 days).
4. Start the bridge. With Rithmic as before, or cTrader only, without the Rithmic kit:
   `node bridge/zafa-bridge.mjs --ctrader`
5. In the local terminal (http://127.0.0.1:8770/terminal.html) open **Trade → cTrader · CFDs**, choose Demo, and paste the Client ID, the Client Secret and the access token. The broker's popular symbols then appear in **Market → CFD · cTrader**.

- Demo accounts only, unless the bridge starts with `--ctrader-live`.
- Client Secret and access token stay in the bridge memory for the session and are never logged.
- **Keep me signed in** (ticked by default): the bridge saves the Client ID, Client Secret and access token in `%APPDATA%\ZAFA\ctrader.vault`, encrypted with Windows DPAPI for the current Windows user (useless on another account or computer, never inside the project folder). At the next start the bridge signs in by itself. *Forget saved login* in the Trade panel, or unticking the box at the next login, deletes the file. When the access token expires (about 30 days), log in again with a new token.
- **History** (Trade → Account, orders and risk → History): the broker's own deal list for the last 7 days, with the realised P&L (commission and swap included) and the balance after each close.
- Local guard for every cTrader order: max 5 lots per order, price/SL/TP within a fat-finger distance of the market, a fresh quote (under 30 s), SL on the right side of the market. The kill switch closes positions, cancels orders and blocks new orders until the bridge restarts.
- Volumes are in lots with the broker's minimum and step. A position's SL/TP show on the chart as orders: drag to amend, ✕ to remove.
- CFDs have no public trade prints: the chart is built from bid ticks (volume = tick count), and history comes from cTrader trendbars (1m, 5m, 15m, 30m, 1h, 4h, 1D).
- Tests: `node scripts/bridge-tests.mjs` runs the cTrader flow against a fake Open API server (`scripts/fake-ctrader.mjs`), with no network and no credentials.

## Iceberg detector and order-by-order depth

After you pick a futures market, the page asks the bridge for order-by-order depth (Rithmic "depth by order").
If the Rithmic user has that permission, the bridge watches each resting order: the same exchange order id coming
back to full size with a new queue priority is how CME shows a native iceberg refill (marked ● on the chart).
Without that permission the bridge still looks at the best bid/ask and the trades: more traded at one price than
was shown, while the level held and refilled. Both are heuristics. Detections go to the page (Indicators →
Iceberg Detector) and to the bridge window. Nothing is stored.
