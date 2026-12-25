# ZAFA Orderflow Terminal

Static order-flow trading terminal (https://zafaterminal.com on Cloudflare Pages, Paper only) plus a local Node bridge that connects it to Rithmic (R | Protocol API) and cTrader.

- Talk to the user in Romanian, short and plain.
- For any browser work use Claude in Chrome (`mcp__claude-in-chrome__*`), never the built-in browser.
- In a cloud session the owner's PC is off: read `HANDOFF.md` first, work on the public site, never try the local bridge.

## Layout

| Area | Files |
|---|---|
| Chart, indicators, footprint, heatmap, replay | `terminal.html`, `terminal.js` (one long minified line per block) |
| Trade panel, accounts, journal, broker login | `zafa-trade.js`, `zafa-trade.css`, `exec-core.js`, `prop-rules.js` |
| Replay from any candle (data rules, shared clock) | `candle-replay.js`; UI in `terminal.js` (`cr*` functions) and `multi.js` |
| Footprint, heatmap, book column and hover card drawing (rules tested in `scripts/flow-render-tests.mjs`) | `flow-render.js`, called from `paint` in `terminal.js` |
| Theme, toolbar, holo effect | `zen.js`, `zen.css`, `holo.js`, `holo.css` |
| Other modules | `advanced-flow.js`, `flow-alerts.js`, `strategy.js`, `market-data.js`, `chart-link.js`, `multi.js`, `alpaca.js` (real QQQ, user's own key) |
| Which data sources the public sites may show (Alpaca and Binance are off there until they approve; the bridge page keeps all) | `sources.js`, one switch per source in `PUBLIC` |
| Forex, gold and US shares from Twelve Data, each user's own key (never through a ZAFA server: their condition) | `twelve.js`; browser check `scripts/twelve-qa.mjs` (fake data) |
| Site effects (hover/click only, never scroll) | `fx.js` (runner and drawing helpers), `home-fx.js`, `play.js`, `globe.js`, `dial.js`, `card.js`, `home.js`, `story.js` |
| Evaluation simulator page | `evaluation.html`, `evaluation.js`; `journal-data.js` reads the platform's journal (read-only) for it and for the trader card. `monte-carlo.js` draws a Strategy Builder backtest again under the evaluation rules |
| "How it works" page: where data comes from, what works today, tools, order path | `how.html` (text in EN and RO), `how.js`, `how-screen.js` (footprint, heatmap and order on simulated data); update it when a source opens or closes |
| Robots (Paper only): menu rules or a user's own .js file, run in a sandbox | `robot.js`, `robot-box.html` (its script hash is in its policy; the build prints the new one), `robot-example.js` (the file format) |
| Claude link, trial (a person's own Claude app writes robots and tests them in the open page) | `ai-link.js` (page), `robot-test.js` (robot file on past candles), `server/mcp/` (Cloudflare Worker `zafa-mcp`, see its README) |
| Rithmic logos and notices (required while connected or showing Rithmic data) | `rithmic-brand.js`, `brand/` (Rithmic's own artwork, never redraw) |
| ZAFA logo (master file; where it is drawn: `HANDOFF.md`, "Logo") | `brand/zafa-logo.svg` |
| Classic indicators (moving averages, Bollinger, RSI, MACD, ATR), the panes for them, open interest and funding, and bars of any size built from smaller candles | `studies.js` (formulas, tested), called from the `study*`, `oi*` and `fund*` functions in `terminal.js` |
| Order book in 3D (cube button): surface maths (tested in `scripts/depth3d-tests.mjs`) and its window | `depth3d.js`, samples from `book3d` in `terminal.js` |
| Another timeframe (+), picture and link of the chart (`#go=market,minutes,indicators`, opened by `palette.js`) | `chart-tools.js` |
| Market menu in the platform header: search, favourites, live prices (it replaced the Watchlist) | `market-menu.js`, `market-menu.css` |
| Quick command, Ctrl+K (site and platform) | `palette.js`, `palette.css` |
| cTrader on the public site (view only, no bridge) | `ct-web.js` (page), `server/ctrader/` (Cloudflare Worker `zafa-ctrader`, see its README) |
| Community messages (`community.html`) | `community.js` (page), `server/feedback/` (Cloudflare Worker `zafa-feedback`, see its README for reading them) |
| Past trades of XYZ100 (Range, Renko, Tick, Volume, footprint) | `tape.js` (page), `server/tape/` (Cloudflare Worker `zafa-tape`, see its README), `scripts/update-tape.py` (daily import) |
| Past of the heatmap on BTC and ETH (book every 5 s, 20 largest orders a minute) | `heat-past.js` (reader), `heatPast*` in `terminal.js`, `server/book/` (Cloudflare Worker `zafa-book`, see its README) |
| Liquidations, stops and targets of followed Hyperliquid traders, BTC and ETH | `liq-map.js` (reader and drawing), `liq*` functions in `terminal.js`, `server/liq/` (Cloudflare Worker `zafa-liq`, started by the cron of `zafa-book`, see its README), `scripts/update-liq.py` (list of traders, four times a day) |
| Game leaderboard on the home page | `game-board.js` (page), `server/game/` (Cloudflare Worker `zafa-game`, see its README) |
| Terms, questions and answers, privacy: each must match what works today, EN and RO | `terms.html`, `faq.html`, `privacy.html` |
| Economic calendar (`calendar.html`) | `calendar.js` shows `calendar-data.json`; `scripts/update-calendar.mjs` + `scripts/calendar-sources.mjs` refresh it daily through `.github/workflows/update-calendar.yml` |
| Local bridge | `bridge/zafa-bridge.mjs`, `bridge/rithmic.mjs`, `bridge/proto.mjs`, `bridge/vault.mjs` |
| Tests and tools | `scripts/*-tests.mjs`, `scripts/build.mjs`, `scripts/fake-rithmic.mjs`, `scripts/bridge-demo.mjs`, `scripts/conformance-check.mjs` |

## Commands (run from this folder)

- Build and all tests: `node scripts/build.mjs` — must print 27 "passed" suites. Only the assets listed in it go to `dist/` and Pages.
- Demo bridge with simulated Rithmic: `node scripts/bridge-demo.mjs 8779` (run in background, stop it after testing). Login: any user, password `good-pass`.
- Real bridge (user's PC only): `node bridge/zafa-bridge.mjs --kit "<kit>\proto" --approved --gateway wss://rprotocol.rithmic.com:443 --log live-session.jsonl` on port 8770 (conformance passed as `anza:ZAFA Terminal`). Never start a second copy; a restart changes the token, so the user must press Ctrl+F5 and log in again.
- Conformance log: `node scripts/conformance-check.mjs --since 2026-12-10T19`.

## Code rules

- `terminal.js` and the trade files are minified one-liners: never add `//` comments inside them; edit with small Python `io.open(..., newline='')` replacements that assert the match count.
- Internal chart price is `p = real / TICK`.
- After changing a JS/CSS file, bump its `?v=` number in every HTML page that loads it.
- Branch `redesign-zen`; after each change fast-forward `main` and push both. No force-push.

## Safety (binding)

- Never commit secrets or the Rithmic kit (`*.proto`, `RProtocolAPI*/`) or session logs (`*.jsonl`).
- Never read or type the user's broker passwords, cTrader secret or tokens.
- Claude never places real orders; the user places every order. Production Rithmic systems stay blocked unless the bridge runs with `--approved`.
- No paid services, domains or new heavy dependencies without the user's approval. Install nothing on the user's PC.
- Don't copy other platforms' code, graphics or trademarks.

## Subagents and workflows

- Subagents in `.claude/agents/`: `zafa-scout` (find code, return short snippets), `zafa-verifier` (build, tests, conformance), `zafa-reviewer` (review a diff), `zafa-ui-checker` (check a page in Chrome on the demo bridge).
- Saved workflows in `.claude/workflows/`: `zafa-understand`, `zafa-review`, `zafa-verify`. Run them only when the user asks for a workflow.
- Delegate wide reading of the minified files to `zafa-scout` so the main conversation keeps only conclusions.
