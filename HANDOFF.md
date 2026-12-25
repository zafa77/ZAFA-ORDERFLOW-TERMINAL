# ZAFA Terminal: handoff for cloud sessions

Written 2026-12-21, when work moved from the owner's PC to cloud sessions (project "Zafa Terminal" on claude.ai/code) for a few weeks. Read `CLAUDE.md` first; it holds the binding rules.

## What runs where

| Piece | Where | Works from the cloud? |
|---|---|---|
| Platform front end (`terminal.html`, `terminal.js`, trade panel, indicators) | This repo, published by Cloudflare Pages: https://zafaterminal.com/terminal (project `zafaterminal`, builds `main` by itself). The old GitHub Pages address still works and says that the site moved | Yes: edit, run `node scripts/build.mjs`, push `main` |
| Local bridge (`bridge/`) to Rithmic and cTrader | Owner's PC only, http://127.0.0.1:8770 | No. Code can be edited and its tests run, but nothing can connect to Rithmic or cTrader |
| FIN Dashboard (separate site) | Repo `zafa77/FIN-DASHBOARD`, https://zafa77.github.io/FIN-DASHBOARD/ | Yes; it has its own `HANDOFF.md` |

Public pages work on Paper with live Hyperliquid data (BTC, ETH, SOL, XYZ100, SP500, GOLD); that is the place to check chart and indicator changes from the cloud.

## Working rules in the cloud

- Talk to the owner in Romanian, short and plain.
- The PC is off: do not try to reach port 8770, the Rithmic kit or any local path. Browser checks, if any browser tool exists, go to the public Pages URL.
- Branches: `redesign-zen` holds the work; `main` is what Cloudflare Pages and GitHub Pages publish. After a change: commit on `redesign-zen`, fast-forward `main`, push both. Never force-push.
- `node scripts/build.mjs` must print 27 "passed" suites before any push.
- Bump `?v=` in every HTML page that loads a changed JS/CSS file.
- `terminal.js` and the trade files are minified one-liners: small exact replacements that assert one match; no `//` comments inside them.

## State on 2026-12-21

### Liquidations and stops map (2026-12-26)
- Owner's choice on a card: a map of where Hyperliquid traders get liquidated and where their SL and TP wait, BTC and ETH. Indicator "Liquidations & Stops" (`liq`), over candles or the heatmap, with a switch on the chart: Liquidations or SL / TP.
- Data: `server/liq/README.md`. Only the largest traders are followed, so the chart always says which share of the open interest is seen. Only sums per price leave the server.
- Bars start at the right edge; the longest is the largest row within 30% of the price, on screen or not. Below the price longs are sold, above it shorts are bought back. ▲ ▼ show the largest level outside the view; a click or tap zooms out to it.
- Live only: no history and nothing in replay.

### Heatmap: same look at every zoom (2026-12-26)
- Owner's ask: "La zoom in se vede cumva, la zoom out altfel". The colours were scaled by what was on screen, so one wall of 250 BTC made the rest nearly black when zoomed out.
- Now the automatic scale comes from the last 15 minutes of the whole book (`usualSize` in `flow-render.js`, `heatUsual` in `terminal.js`), without the largest tenth, so a wall keeps its colour at any zoom and only walls go to white. A maximum typed by hand still wins. When the row size changes (finer book), the scale follows the rows.
- Circles are scaled by the large orders of the last 30 minutes (`heatFullSize`), not by those on screen, and are a little smaller.
- The empty stripe between the recording and the live book was the unfinished minute: `zafa-book` now writes it every 10 s, and the page asks again after 12 s instead of about 66.

### Heatmap history (2026-12-26)
- Owner's ask: does the heatmap have history. Worker `zafa-book` (`server/book/`) records BTC and ETH all day since 2026-12-25 22:44 UTC; nothing exists from before. Hyperliquid's support allowed storing and showing its data (ticket of 2026-12-25).
- The page loads it hour by hour when the heatmap is open: the last 15 minutes at the start, older hours as the view moves back, at most a day (hours older than three are thinned to one sample per 30 s). Kept on the server for 21 days.
- The past has the wide book only, one sample every 5 s, and the 20 largest orders of each minute, so a smaller minimum size than those shows fewer circles in the past than live. Zoomed in to the finest book, only what this browser recorded is drawn.
- Free plan: the account now uses all 5 cron triggers it allows.

### Heatmap with big trades (2026-12-26)
- Owner's ask: a heatmap "of this kind" (Senzoukria screenshots). Own design and colours; nothing copied.
- Colours: resting buy orders and resting sell orders in the chart's own two colours (`sideLut`), small size almost black, walls bright. Settings > Colours brings back the single scale. The "How it works" page still draws the single scale.
- Circles are whole orders, not time slices: on Hyperliquid all trades of one exchange transaction (`h`, from the trade's `hash`) are one circle. Checked on the live feed: each such group had one time and one taker. Where there is no transaction id (Rithmic, past trades from our recorder) same-side trades within 100 ms are joined and the card says "estimate".
- Smallest size: the chip at the bottom left (minus, automatic or fixed, plus; steps 1-2-5) or Settings > Trade circles. Automatic picks the smallest round size that leaves few circles for the screen width. Saved per market.
- Column "Traded" beside the book: what traded at each price in the time on screen. Setting to hide it.
- Tap on a phone (or hover on a PC) shows the card of a circle or of a heat cell.
- Not possible with this data: single resting orders with their ids (MBO), icebergs or stops proven by order id. The Hyperliquid book gives totals per price, 20 levels a side. The new parts were not checked on real Rithmic data.

### Two-finger zoom on the chart (2026-12-25)
- On touch screens, two fingers zoom the main chart: side by side or diagonal changes the candle width (as the mouse wheel does), one above the other changes the price scale. The candle or price between the fingers stays there, and moving both fingers moves the chart. When one finger lifts, the other goes on moving the chart.
- `pinch*` functions in `terminal.js`. They listen on `#plot` before every other chart listener, so the second finger never reaches a drawing tool, an alert or an order. What the first finger had just started is undone (`pinchUndo`; `ZafaTrade.cancelDrag` drops an order drag without sending a new price).
- Check: `node scripts/pinch-qa.mjs` (phone screen in Chromium, invented prices). Not tried on a real iPhone from here.

### Order book in 3D (2026-12-25)
- Cube button in the chart toolbar, or Ctrl+K "3d". Price across, time into the distance, resting size as height; buy orders teal, sell orders red, traded price as a line. `depth3d.js`: `build`, `camera` and `order` are pure and tested, the rest is the window. No library: a painter's drawing on a 2D canvas.
- Data is `ZafaTerminal.book3d({minutes, wide})`, the same samples as the heatmap (up to 30 minutes, only what this browser recorded). "Wide" uses the wide Hyperliquid book (20 levels a side, coarser step). While the window is open the book is read every second, as for the heatmap.
- Prices the book did not reach are left out, not drawn as zero. Heights stop at the 99th percentile, so one huge order does not flatten the rest ("+" on the height label).
- `build` takes any `{ms, step, last, slices}`, so an options surface can reuse it once a source allows public display (none does without written consent as of today).

### Chart basics (2026-12-25)
- New indicators in the catalog: moving averages (three, EMA or SMA), Bollinger, RSI, MACD, ATR, open interest, funding. Formulas in `studies.js`. All panes together take at most half of the chart.
- Timeframes: 1W, plus any number of whole minutes that divides a day, 2 or 3 days (the + button). They are built in the page from the largest smaller candle the exchange sends (`sourceTf`), so `period` is what the chart shows and `srcP()` is what the loaders ask for and store. Weeks start on Monday; Hyperliquid's own weekly candles start on Thursday. Our 2h and 3d candles matched Hyperliquid's own ones exactly (200 of 200, BTC).
- Camera button: picture (copy or download) and link `https://zafaterminal.com/terminal#go=BTC,45,ema.rsi`. The link holds market, timeframe and indicators only; opening it adds those indicators and removes none.
- Open interest: Hyperliquid gives only the present figure. The page records one value a minute while it is open and keeps two days in the browser (`zafa-oi-v1:<market>`). A history for everybody would need a recorder on our server, like the one for XYZ100 trades. Funding has real history from Hyperliquid, about 250 days.
- Checked live on Hyperliquid only. Rithmic, cTrader and Twelve Data use the same loaders but were not checked with real data on the new timeframes.

### Real past trades for XYZ100 (2026-12-24)
- Range, Renko, Tick, Volume and footprint now use recorded trades on XYZ100 (`tape.js`). Two sources: our recorder (Worker `zafa-tape`, one row a minute) and, for older days, Hydromancer Reservoir (CC BY 4.0, credit on the chart and in the terms), imported daily by `update-tape.yml` into the GitHub release `tape-xyz100`. Details: `server/tape/README.md`.
- The page loads up to 160,000 rows. Before them, and inside holes, Range and Renko are still estimated from 1 minute candles, between dotted lines; Tick and Volume skip the hole and mark it.
- First hole: 21 December until the recorder started on 24 December. It closes when Reservoir publishes those days.
- Other markets work as before.

### Range and Renko show history (2026-12-24)
- Before: these bars were built only from trades received since the page opened, so a quiet market showed one candle.
- Now the bars before the first received trade are estimated from 1 minute candles (`boxHistory` in `market-data.js`, called by `flowSeed` in `terminal.js`); a dotted line on the chart marks where they end. They carry no volume, delta or footprint: none is invented. Past about 3000 bars the oldest hours are left out.
- Choosing Range or Renko moves the period to 1m (Hyperliquid: up to 5000 candles, about 3.5 days); choosing Time goes back to the old period. Not used in Replay.
- Tick and Volume bars still start when the page opens. Checked on live Hyperliquid (XYZ100); Rithmic, cTrader and Alpaca use the same code but were not checked live.

### Drawing action bar can be moved (2026-12-24)
- The bar shown for a selected drawing (Properties, Lock, Duplicate, ×) drags by its grip, name or edge, mouse and touch (`dsBarDrag` in `terminal.js`). Position kept in localStorage `zafa-draw-bar-v1`, always clamped inside the window; double-click puts it back.

### Footprint and heatmap redrawn (2026-12-24)
- Owner's ask: real, professional footprint and heatmap, at the level of detail of the big platforms, own design (Senzoukria's terms forbid copying).
- Why the old heatmap looked empty: Hyperliquid now pushes full `l2Book` snapshots only every ~18 s, and each sample was drawn for 1.5 s. `hyperBookPoll` asks for the book on the open socket every second while heatmap, DOM or L2 zones are on, every 3 s otherwise. Two books per sample: the near one (20 levels a side) and a wide one, one price figure coarser (BTC: 10 USDC rows, about ±200). `heatSource` picks which one is drawn.
- Heatmap opens zoomed on the recorded time (max 5 min, follows by itself until the user zooms): trade line, circles for the largest trades per time slice, current book beside the price scale, scale legend. Settings > Price > Candles puts it behind candles. Black = nothing recorded there, dark blue = recorded and small.
- Footprint: rows about 15 px, candle beside its cells, bright cell = 3:1 diagonal imbalance, side mark = three in a row, gold frame = POC, delta and volume strip under the chart (setting "Delta and volume under the chart"). One giant print saturates instead of flattening the others (`barScale`). Profile modes keep no cell boxes. The price scale follows only the candles that have trades.
- `zafa-flow-look` in localStorage marks the one-time move of saved settings to this look.
- Footprint on Hyperliquid still starts when the page opens: the exchange gives no trade history to browsers.

### Rithmic and Lucid
- Rithmic conformance PASSED for app name `anza:ZAFA Terminal` (version 0.1.0). The bridge sends that name.
- The owner's bridge was last run in approved mode against the Chicago gateway (`--approved --gateway wss://rprotocol.rithmic.com:443`). It stops when the PC is off.
- The owner has no live Rithmic login yet. Lucid says: buy an evaluation, choose Rithmic as platform, then sign the Rithmic agreements and read the user name and password in the Lucid dashboard. No white-listing mentioned, no monthly platform fee. Buying is the owner's decision.
- A friend using the platform with their own Rithmic account: the owner was given a draft email to Rithmic asking whether that is allowed under the current approval. No answer known yet.
- Claude never places real orders and never handles broker passwords.

### Recently built (all published)
- Session Volume Profile, TPO Profile, LVN Spotter (`profiles.js`, tests in `scripts/profiles-tests.mjs`): sessions day/RTH/ETH/split/week/Asia/London/NY, colour templates, right-edge placement against the price scale, POC/VAH/VAL price tags, TPO POC line.
- Trade-history cache in IndexedDB (about 26 h) so the footprint and bubbles appear quickly on reopen.
- FVG Identifier in ticks/pips with filled-gap options; Key Levels with Asia, London, London open, week open, PWH/PWL.
- Indicator catalog by category with icons; footprint cell styling for black themes.
- SL/TP on pending Paper orders, draggable; ✕ on order previews.
- Performance: session profile updates incrementally; Big Trades clusters only the visible range, at most once a second.
- Sessions Marker: OPEN/CLOSE labels per session, optional shaded New York lunch.
- Alerts: one click from the + by the price scale or right-click; ✕ on the alert line deletes it; simple Alerts window (order-flow alerts hidden).

### Community messages (2026-12-24)
- The two forms on `community.html` now work: `POST /api/feedback`, Worker `zafa-feedback`, D1 database in the EU. How to read, close or delete a message: `server/feedback/README.md`.
- No email field, on purpose: the site does not name its operator or a privacy contact yet. No notification is sent when a message arrives.
- Only on zafaterminal.com. The old address and the local platform show a link to it.

### Terms rewritten, questions and answers page (2026-12-24)
- `terms.html` and `faq.html` say only what works today, in English and Romanian (two `data-lang` blocks: change both). When a source opens or closes, or real orders, accounts or payments reach the public site, change them in the same commit as `privacy.html`.
- The owner asked for pages as professional as Senzoukria's. Their text may not be copied; ours is written from scratch. There are no sales terms, because nothing is sold: a paid plan needs its own terms first (price, renewal, cancellation, withdrawal, refunds, seller's details).
- The Terms promise an answer within one month and a person's review when a leaderboard nickname is removed; the owner does this by hand. Keep the Rithmic notices in section 9. Not reviewed by a lawyer.

### "How it works" page and new footer (2026-12-24)
- `how.html` explains ZAFA with diagrams: the way of each data source, what works today, the tools, the way of a Paper order, questions. Own layout and words.
- It must stay true: when cTrader or Rithmic opens, or a source is added in `sources.js`, change its row in the diagram and its detail text, in EN and RO, together with the Privacy page. Binance and Alpaca are left out until they approve.
- `site.js` draws the footer of every site page: links by category, contact address, risk warning, and the line that no named company endorses ZAFA.
- The owner asked for a simpler page, then for charts that look like a professional terminal instead of drawings (2026-12-24). `how-screen.js` draws one simulated market three ways: footprint, heatmap, and a Paper order whose TP and SL lines can be dragged. The footprint, heatmap, book column and delta strip come from `flow-render.js`, the platform's own renderer, so the page follows the platform's look. After a change there, raise its `?v=` in `how.html` too and look at the page. It always says "Simulated data" and must show only what the platform can do. It runs under the pointer or after Run, never on load or scroll.

### Privacy page rewritten (2026-12-24)
- `privacy.html` says, for each kind of data, what, why and how long, in English and Romanian (two `data-lang` blocks: change both). It must match the code: update it in the same change as any new data, cookie, server or price source.
- The owner chose to show their name (24 Dec 2026). contact@zafaterminal.com is forwarded by Cloudflare Email Routing to the owner's ZAFA Gmail. The page promises an answer within a month and deletion 12 months after a request is solved: the owner does this by hand. Not reviewed by a lawyer.
- "Delete local ZAFA data" now removes every `zafa-*` key and database, and ends the cTrader session. Before, the live journal, notes, tags and trade archives stayed behind.

### Economic calendar (2026-12-24)
- `calendar-data.json` holds the dates; a GitHub Actions job refreshes it daily and commits to `main`. Official sources only (BLS schedule pages, BEA machine-readable file, Fed FOMC page and news calendar), no logos, no forecasts, nothing from private calendars.
- A source that fails or suddenly returns far fewer dates keeps its last good list and its old "checked" time, shown on the page. After 7 days the page warns and the job fails.
- BLS refuses programs that do not say whose they are. The job gives the site's address to BLS (owner's choice); never pretend to be a browser. If BLS still refuses, it wants an email: ask the owner. The BLS iCal feed lags (no 2027 dates in December 2026), so the job reads the per-release pages.

### Twelve Data with each user's own key (2026-12-24)
- Twelve Data allowed it in writing, free Basic users and later paid ZAFA features included, on one condition: the data goes straight from Twelve Data to the user's browser and never passes through or is stored on a ZAFA server (caching included). A proxy, a shared cache or any shared feature with this data needs their business plan. No OAuth.
- `twelve.js`: markets `td:*` (6 forex pairs, XAU/USD, QQQ, SPY, AAPL, NVDA, TSLA), key card in the "Connect data" window (own window on the bridge page), key in sessionStorage or, if asked, localStorage, never in the export. "Data provided by Twelve Data" shows under the chart (their attribution rule).
- Free plan: 8 requests a minute and 800 a day; `twelve.js` counts them for all tabs and waits. Live prices use their WebSocket where the plan streams the market; otherwise one candle request a minute while the page is visible. Panes of the multi-chart only poll, every 2 minutes.
- No trades or depth, so no footprint, CVD or bubbles. Paper works on pairs quoted in dollars; USD/JPY, USD/CAD and USD/CHF are chart only.
- In `terminal.js` `isUS()` covers `us:*` and `td:*` (charts without closed hours); `isTD()` and `isStock()` tell them apart.
- Built from their documentation and tested on fake data (`node scripts/twelve-qa.mjs`). Not yet checked with a real key.

### Alpaca and Binance off on the public sites (2026-12-24)
- Alpaca answered that a public app needs their written approval first, even with each user's own key. Binance was asked and has not answered. The owner chose to hide both on the public sites; Hyperliquid stays.
- `sources.js` decides. A page with the `zafa-bridge` meta (served by ZAFA Bridge) keeps every source; any other page uses the `PUBLIC` switches. **After an approval: set `alpaca` or `binance` to `true` in `PUBLIC`, bump `sources.js?v=` in every page, and put the source back in the privacy text.** The connect-src lists in `terminal.html` and `_headers` still name their hosts.
- New instrument `BTC` (Hyperliquid, tick 1) is the first chart on the public sites. A saved BTCUSDT chart opens on it, QQQUSDT and QQQ open on `xyz:XYZ100`, with the same timeframe and a note; drawings, alerts and layouts of the old instrument stay stored. The note and the Privacy page can delete a saved Alpaca key.
- `xyz:XYZ100`, `xyz:SP500` and `xyz:GOLD` (Hyperliquid HIP-3) are back in the list. They left on 2026-12-07 with the "futures only" redesign (23f0641); crypto came back a day later without them. They follow the index or gold and are labelled as not CME prices.
- A Paper position left on a hidden instrument cannot be closed on the public site (no price); the note names it.
- `scripts/ui-audit.mjs` switches Binance on for its synthetic feed.

### Move to zafaterminal.com (2026-12-24, done)
- The site runs on Cloudflare Pages at zafaterminal.com; `www` and `zafaterminal.pages.dev` redirect there (account-level bulk redirect `zafaterminal_redirects`). Setup and what depends on the address: `docs/MOVE-DOMAIN.md`.
- On the old address `palette.js` shows a "we moved" note with a link to the export. Do not redirect it: data saved there could no longer be exported.
- That Cloudflare account also holds other live sites of the owner: touch only this project and zone.
- Ready in the code: import next to export on the Privacy page (the export now takes every `zafa-*` key, journal included, except the Alpaca key), page names without `.html`, `404.html`, browser checks in Cloudflare mode.
- Known: the phone check of the home page sometimes times out at the bull/bear click on a slow machine; it does so on the code before this change too.

### Bottom dock simplified, market menu (2026-12-24)
- At the owner's request Trade, Search, Watchlist and Academy left the dock. Trade is in the header on every screen, Ctrl+K still opens the quick command, Academy is on the home page and in Ctrl+K. Do not add them back unless he asks. On phones the dock keeps Home, Indicators, Journal, Alerts and More.
- Layouts, Multi-chart, Calendar and Theme are under More on every screen (Claude's proposal, easy to undo: the `rare` list in `zen.js`).
- `market-menu.js` replaces the Watchlist window: the instrument button in the header opens a list with search, stars (`zafa-fav-v1`) and prices. The pin (`zafa-market-pin-v1`, from 1100 px) keeps it open beside the chart. `#marketSelect` stays in the page, visually hidden, and is still the source of the list and of every switch; multi-chart panes show it as before.
- Prices: Hyperliquid through one socket that is open only with the menu (change since 24 h ago); futures only for the starred contracts, after the Rithmic login (ticks since login; `ZafaTrade.watch`, saved in `zafa-watch-v1`). cTrader markets show a price only for the market on the chart.

### Layout audit, phone and PC (2026-12-24)
- Site and terminal checked in EN and RO at 9-10 sizes (320 to 1920 wide, phone on its side) with fonts measured like Segoe UI (Windows) and Roboto (Android). Manrope is not shipped, so visitors see their system font: check text with those, not only with the fonts of the cloud machine.
- Site `h2` paints its gradient only inside its own box: keep the `padding-bottom` in `holo.css`, or the tails of g, y, p are cut.
- Trade panel: the order button (and its confirmation) sticks to the bottom of the panel on screens taller than 560 px.
- With the "Futures are not open here yet" card on screen the chart's own Rithmic line (`#chartNote`) is hidden; the card sits in the middle of the chart when a side panel is open.
- Drawing bar and Theme panel scroll inside the screen on low windows; settings menus show their whole choice.

### History of the 20-second game (2026-12-24)
- "Your rounds" under the game: rounds played, market beaten, best score and the last 50 rounds. No account; key `zafa-game-history-v1` (`{played, beat, rounds:[[time, result, buy and hold]]}`), cleared by "Clear history" or on the Privacy page, moved by its export and import. The best score stays in `zafa-game-best-v1`. Rounds played before this change were not counted.

### Leaderboard of the 20-second game (2026-12-24)
- The owner chose a public leaderboard with a nickname and no account. Page: `game-board.js`; server: `server/game/` (Worker `zafa-game` on `zafaterminal.com/api/game/*`, D1 database `zafa-game`). Setup, limits, how to hide or delete an entry: its README. It works only on zafaterminal.com.
- "For the leaderboard" rounds run on the server: it makes the price step by step and fills the orders, then signs the result for that player's key. The page can only pass on that result, after the player presses Send. A program that plays the round fairly but fast cannot be told from a person.
- Entry key in `zafa-game-player-v1` (`{name, key}`); moved by the export, and deleting local data on the Privacy page removes the entry first.
- Checks: `scripts/game-board-tests.mjs` (in the build) and `scripts/game-board-qa.mjs` (real page and Worker; needs miniflare, not in CI).

### Home page simplified (2026-12-24)
- At the owner's request these left `index.html`: the Buy / "Push the market" / Sell bar on the hero, the 3D liquidity mountains (`#depth`), and the "Try the chart" and "Alerts" cards. Do not add them back unless he asks. The code is in git before this change (commit f801116).
- The owner also asked that the page promise only what visitors can use now: live charts and order flow, plus Paper. **After Rithmic approves public use**, the old texts (EN and RO) are in `git show f801116:index.html`: meta description, hero label ("CME futures · Rithmic") and hero text, the "12 contracts" figure, and "How it works" (Bridge, Rithmic login). The figure "6 live markets" counts the Hyperliquid instruments in the public list: update it when a source is added.

### cTrader on the public site (2026-12-24)
- A visitor presses "Connect data" (or "Connect cTrader…" in the market list), signs in at cTrader, and gets forex, indices and metals from their own broker. View only: OAuth scope `accounts`, and the relay has no operation that trades or reads balances. Orders on these markets are Paper.
- Page: `ct-web.js`. Server: `server/ctrader/` (Worker `zafa-ctrader` on `zafaterminal.com/api/ctrader/*`); setup, limits and deployment in its README. It works only on zafaterminal.com; other addresses link there.
- The cTrader app for this is separate from the owner's personal "ZAFA Terminal" app, which the bridge uses for trading on his own accounts. Do not change the permissions of that one.
- Checks: `scripts/ctrader-web-tests.mjs` (in the build) and `scripts/ctrader-web-qa.mjs` (real page and Worker with a fake cTrader; needs miniflare, not in CI).
- Rithmic for visitors: the page says it is not open yet. Missing: Rithmic's commercial conformance, a way to ship the bridge without the kit's .proto files, and an installer.

### SL/TP of waiting orders on real accounts (2026-12-24)
- The bridge adds `sl`/`tp` to a waiting entry (`withExits` in `zafa-bridge.mjs`, `orderOf` in `ctrader.mjs`), and the chart draws them like Paper does. They are display only: no drag, no ✕ (`fixed` rows in `zafa-trade.js`). To change one, cancel the order and send it again, or move it after the fill.
- Moving a waiting entry moves its SL/TP by the same distance. Before, on Rithmic the legs went back to the old prices after the fill; on cTrader the amend was sent without SL/TP.
- Rithmic: the prices live in the bridge's memory. After a bridge restart, or for orders placed in another program, the entry shows without SL/TP (the Rithmic bracket itself still works, at tick distances from the fill).
- The automatic price scale includes the open position and orders near the candles (`ZafaTrade.levels`).
- Tested only on the fake Rithmic and cTrader gateways.

### Functional sweep (2026-12-24)
Every control was tried in a browser on simulated Binance data and on the demo bridge. Fixed:
- Price scale: the visible candles always fit until the user moves the price axis or pans; Fit, Alt+R or a double-click turns it back on (`autoY`, `autoScale` in `terminal.js`).
- Reverse: closes, waits until flat (6 s at most), then opens the other way with new SL/TP (`ui.reverse`). Before, Paper kept the old SL/TP and a real account with a required SL refused it. `SimBroker.fill` cancels the old side's SL/TP on a flip.
- Binance depth: waits 2 s for the matching update and retries a gap after 3 s, not 15 s.
- Replay "Start from date" with no date asks for one (it used to open the year 2000).
- White theme: modal windows (journal, connections, quick command) are light too; the top layer ignores the filter on `html`.
- Esc closes floating windows; the cursor shows when an order, SL or TP line can be dragged.

Not checkable from the cloud: real Rithmic data (MNQ/NQ), cTrader, Alpaca QQQ, the real Binance feed.

### The ticket belongs to the market on the chart (2026-12-24)
- Seen by the owner: after ES -> MNQ with the bridge down, the ticket kept ESH7 and its prices. Worse, with a live account an order sent before the new contract arrived would have gone to ES. Now `connect()` clears the contract, `rtFeed()` in `zafa-trade.js` is the only source of Rithmic prices for the ticket, and `notReady()` blocks orders until contract, connection and (Paper) a price exist. An open confirmation is dropped when market, contract or account changes (`orderKey()`).
- Bridge: an unexpected message from Rithmic could end the whole process (Node crashes when an onmessage handler throws; shown with an oversized quote size). Such messages are now skipped and logged. A real crash prints its reason and saves it to `~/.zafa-bridge/crash.log`. Whether this is what stopped the owner's bridge is not known.
- `scripts/bridge-qa.mjs`: browser check of the ticket on the demo bridge, also run by the Browser QA workflow.

### Empty Rithmic chart says why (2026-12-24)
- `#chartNote` over the chart (`rtNoteText()` in `terminal.js`): bridge off, not logged in, Rithmic error, or logged in but no data. The bridge window also prints "no candles from Rithmic".
- Seen on the owner's laptop (kit 0.91.0.0, Rithmic Test): ESH7 has candles, MNQH7 has none. The kit and the connection work; MNQ needs a login with live data.
- At start the bridge warns if the kit renamed a field the chart needs (`missingFields`).

### Claude link, private trial (2026-12-24)
- The owner wants people to use their own Claude to write and test robots. A chat inside the terminal on a person's Claude subscription is not possible: Anthropic does not let other products offer the claude.ai login (code.claude.com/docs/en/legal-and-compliance). It would need each person's own API key, billed apart. The owner chose the Claude app only, for now.
- Hidden: it appears only in a browser that opened `/terminal#ai` once. **Before showing it to everybody**: add to the Privacy page (EN and RO) that robots written by Claude and their results pass through our server; update Terms, FAQ and "How it works"; replace the shared key with OAuth if the connector goes into Claude's directory.
- Claude app -> Worker `zafa-mcp` (`server/mcp/`) -> WebSocket -> the open page (`ai-link.js`). The work and the candles stay in the page; the server keeps nothing.
- Claude can read BTC candles, test a robot, draw the test on the chart. It has no tool that starts a robot or places an order, and it never gets the person's own robot file. "Put in Robot" and Start are pressed by the person. Keep it so.
- `robot-test.js` tests any robot file with the rules of the Paper robot. The test assumes 0.045% per side and 1 tick of slippage; Paper charges what the person set.
- Checks: `scripts/ai-link-tests.mjs` (in the build), `scripts/ai-link-qa.mjs` (real page, Worker and MCP client; not in CI).

### Robots on Paper (2026-12-24)
- Dock button "Robot" (phone: More) opens the Strategy Builder at "Robot · Paper only". It runs the menu rules, or a robot file the user picks. Bar over the chart with P&L and Stop.
- `robot.js` holds only the Paper `SimBroker`; there is no path from a robot to Rithmic or cTrader. Keep it so until the owner approves automated orders on real accounts and Rithmic confirms them.
- Always: a stop loss on every entry, a loss limit since start, one position at a time, one robot per browser. Stop, another market or timeframe, Replay, the kill switch, a Paper lock or an error in the file close its position. A manual trade on the same market makes the robot let go and leaves the position to the user. Nothing restarts by itself after a reload.
- File robots are always closed one minute before their market closes, and open nothing in that minute. Short US sessions (13:00 or 13:15 New York, Good Friday 9:15) come from `closeMinute()` in `robot.js`, written from the usual exchange rules; CME's own page was not reachable when it was written. A close it does not know is caught another way: 5 minutes without prices on a Rithmic market closes the position at the last price and stops the robot. Menu rules close at the session end only when that box is ticked.
- Files are untrusted: they run in a worker inside `robot-box.html` (sandboxed frame, own empty origin, no network or storage). Every request is checked in `Robot.request`. The file, its settings and its data stay in localStorage (`zafa-robot-file-v1`).
- Users' robots are private: never commit one, nor its rules, to this public repo.
- Rithmic history: `align()` compares history candles with single trades to tell if they are stamped with the start or the end of the minute. The chart itself (`loadRithmicBars`) still assumes the start; the open-source async_rithmic library treats the stamp as the END. Check on the owner's PC: if so, history candles on `rt:` charts sit one bar too far right.
- Live `rt:` trades now also go into the candle map, so candles no longer vanish after 40,000 trades.
- Bridge fix: a refused WebSocket client that reset its connection ended the whole bridge process. The owner's bridge needs the new code and a restart.
- Tested on simulated data only (demo bridge), never on a live Rithmic feed.

### Replay from any candle (2026-12-24)
- Start: Replay window (choose on the chart, or a date in Romania time), or right-click a candle. Works on every source; `crFetch()` in `terminal.js` asks each one for candles by time range.
- No look-ahead: `candle-replay.js` shows a candle only once it has closed at the replay time; the open one is built from smaller closed candles (`FINER`). Keep that rule and its tests.
- One step = the next candle close. Speed = candles per second. Changing the timeframe keeps the replay time.
- Replay account: each candle is played open, low/high, close (low first when it rose) through the smaller candles; waiting orders fill at their own price. Which side was hit first inside the smallest candle is an estimate.
- Multi-chart: `multi.js` owns the clock and moves to the nearest close on any chart, after every chart has answered. No orders there.
- Candles only: no footprint, delta by price, heatmap or session volume profile. The older recorded-session replay (last 4 hours) still has them.
- Limits: Hyperliquid keeps only its last 5,000 candles per timeframe (about 3.5 days at 1m).
- Tested with made-up Binance and Hyperliquid candles and the demo Rithmic bridge. Still to confirm on real Binance, Rithmic, cTrader and Alpaca data.
- Also fixed: Multi-chart opened all charts at 1m for someone who had never saved a layout.

### Rithmic commercial conformance (2026-12-24)
- Rithmic answered: the `anza:ZAFA Terminal` approval covers the owner only. A public product needs commercial conformance (3-4 weeks or more): 15 answers, attribution, then a check of screenshots by rapi@rithmic.com. No fee for the developer; commercial app names have no `anza:` prefix. Keep the current `--app-name` until they confirm the new one.
- Attribution: `rithmic-brand.js` shows both logos and a short copyright line under the chart while the bridge is logged in to Rithmic or an `rt:` chart holds bars (multi-chart panes too), and the full notices in the connection window, in "Legal notices" and in `terms.html`. The White theme uses the dark logos. Never hide or cover the bar.
- Before approval the login lists Rithmic Paper Trading, Rithmic 01 and Rithmic 04 Colo as disabled placeholders; with `--approved` only the gateway's own list is shown.
- Open: the API kit may not be shared publicly, so how a public version ships the message definitions is a question to Rithmic.

### Monte Carlo on strategies (2026-12-24)
- Strategy Builder, button "Chance to pass an evaluation": stores the backtest's closed trades in `zafa-strategy-mc-v1` (this browser only) and opens `evaluation.html#strategy`. Needs 10 closed trades.
- `monte-carlo.js`: 10+ full days = whole days are drawn (quiet days included); fewer = single trades at the test's pace, with a warning. The loss limit is also checked at each trade's worst point (`mae`, new in `strategy.js`). The likely range comes from drawing the history itself again (middle 80%).
- Simple entry (after the owner said it was too complicated): dock button "Evaluation" (phone: More), quick command, or `terminal.html#pass`. It ranks saved strategies and the presets on the loaded candles, each at its best size, under example rules; a tap opens the details. Preset stops are set to 1.5 average candles (`fitExit`).
- Backtest volume fix: `stBars()` now takes volume and buy volume from the exchange candles (`stVol`). Before, history candles had zero volume, so every volume, delta, CVD and VWAP rule was wrong outside the live trades. Feeds without a buy/sell split (QQQ, HIP-3, Rithmic history) count half and half, so delta rules stay quiet there.
- Not included: margin, daily loss limit, consistency rule, open profit in a limit that moves after each trade.

### Real QQQ ETF through Alpaca (2026-12-22)
- `us:QQQ` = Invesco QQQ from Alpaca's free plan (`alpaca.js`): IEX trades and best bid/offer only, a few percent of US volume, no depth, so no heatmap. Buy/sell is estimated from the quote, then from the price change.
- The owner's own Paper key (PK...; live AK keys are refused) stays in sessionStorage, or localStorage if "Remember" is ticked; never in the repo or the privacy export. Never ask for it or read it.
- Free plan = one live connection: a second tab or multi-chart pane shows candles refreshed every minute.
- Time charts of `us:*` skip closed hours: bars are placed by index (`barIndexed()`, `usT2i`, `usI2t`), no filler bars.
- Tested with a mocked Alpaca; the real host answers the browser (connect + CORS), and the owner's real key connected on 2026-12-22 (screenshot: LIVE · ALPACA · IEX).
- Candle gaps (2026-12-22): IEX misses many minutes, so candles older than 16 minutes now come from the full-market (SIP) history the free plan allows; only the newest minutes are IEX, marked by a dotted line on charts up to 15m. Candles are refreshed every minute, so IEX minutes are replaced as they age. If SIP is refused (HTTP 400/403/422) everything falls back to IEX. Footprint, CVD and trades stay IEX only. SIP with the owner's key is still to be confirmed.

### QQQ (2026-12-22)
- New instrument `QQQUSDT` (Binance USD-M perpetual that tracks the QQQ ETF): it is the perp's own order flow, not Nasdaq's tape for the ETF.
- `terminal.js`: `BN_BASE` lists the Binance symbols; `isBN()` picks the data source, `isBTC()` guards the old BTC-only paper widget, BTC storage keys and 5 USDT depth bins. Trades are cached in one IndexedDB per symbol; QQQ depth uses 0.10 bins and the shared `zafa-hip-depth-v1` archive.
- Tested with a mocked Binance feed only: Binance refuses the cloud container's location (HTTP 451). Still to confirm on a live connection.

### UI audit fixes, batch 3 and footprint (2026-12-21, PR #5, #6)
- Footprint Profile / Profile + numbers: bars only, no cell boxes (cell frame only in Numbers mode).
- Flow-chart time axis with seconds, no repeats; last-price tag with instrument decimals.
- Empty chart card while the feed is down (`#zenEmpty` in zen.js; `ZafaTerminal.reconnect()`, `barCount`, `retries`).
- Multi-chart buttons >= 28 px; Layouts diagnostics under "Technical details"; 11 px text floor in the Zen/trade CSS; shared motion tokens.
- Owner wants the ZAFA chart watermark kept as is. Still open: colour/font token pass (audit 1.6), axis text at native DPR (4.3).

### Logo (2026-12-24)
- The owner chose the "Z cut in two": teal top half (buyers), coral bottom half (sellers). Master file: `brand/zafa-logo.svg`. The two colours are fixed and do not follow the platform theme.
- The same two paths are drawn in `site.js`, `zen.js`, `zen.css` (loader), `multi.html`, `terminal.html`, `terminal.js` (chart watermark, one colour), `card.js`, `home-fx.js` (particles and liquid metal) and in the tab icon of every page. Change them together.

### PRO features (2026-12-22)
- `evaluation.html`: 3,000 simulated accounts with the visitor's win rate, reward, risk and trades per day; editable example rules (never named after a firm); risk sweep; settings travel in the link (`#w=50&k=300`). `#journal` fills them from the journal (10+ finished trades, live first, then Paper).
- `play.js` (home): 20-second game (random price; best score in `zafa-game-best-v1`) and the colour workshop. The workshop writes `zafa-zen-theme-v1` only when "Open the platform with this theme" is pressed, and removes `zafa-zen-init-v1` so `zen.js` also applies the theme to the chart once.
- `dial.js` (Calendar): sessions on a 24-hour clock in the reader's time zone, made-up candles.
- `card.js` (Community): trader card from the last 90 days of the journal, in % and R, never dollars; marked EXAMPLE under 5 trades. Saved as PNG in the browser.
- `palette.js`: Ctrl+K. Commands only move around, change the chart or open windows; never add one that places, changes or closes an order. Site links open the platform with `terminal.html#go=<market>,<minutes>`.
- Journal, theme and card are per origin: the local platform (127.0.0.1:8770) and the public site do not share them. Open `community.html` and `evaluation.html` from the journal window of the local platform to use the live journal.
- Academy lessons are still unpublished ("To be continued"), so Ctrl+K does not list them.

### Site effects (2026-12-22)
- Owner's rule: no scroll-driven animation anywhere on the site. Effects answer to hover and click only; at rest they do not draw. Scroll reveals (`site.js`, `home.js`) and the scroll light (`holo.js`) were removed.
- `fx.js`: stage runner (lazy start, stops at rest, lowers resolution on slow graphics cards, reduced motion) and WebGL helpers. Used by `home-fx.js` and `globe.js`.
- `home-fx.js`: page background that follows Buy/Sell, glass candle, terminal in layers, bull/bear/candles/mark particles, liquid metal mark. Without WebGL the 2D candle chart stays and the 3D sections hide.
- `story.js`: "What's inside a candle?" is stepped by clicks; hovering the footprint shows a row's delta.
- `globe.js` (Calendar): exchange sessions. Usual hours; Christmas and New Year are marked by hand in `CITY`, other holidays are not covered.

### UI audit fixes, batch 2 (2026-12-21)
- Trade panel: Sell/Buy hide the dashes while there is no valid quote (`.zt-noq`), short contract names (full label as tooltip), no holo rim on "Account, orders and risk".
- Header price pill: neutral background, 250 ms flash only on a direction change, at most every 1.5 s.
- Windows: one input style with accent focus, disabled state, styled file picker (`zen.css`, end of file).
- Site nav: page-coloured band around the scrolled bar (`holo.css`).
- Hero (`home.js`): stops off screen, 30 fps while the pointer is idle, edge glow without shadowBlur; headless CPU 99% -> 60% desktop, 54% -> 23% phone.

### UI audit fixes (2026-12-21, branch `claude/project-thread-ly8axn`)
- Header fits from 1100 px: connection badge is a coloured dot below 1600 px (text in tooltip), EN/RO moved into the Theme panel, zoom/fit/live/clean fold into a `⋯` menu below 1366 px.
- Phone: two-row header, instrument names without venue, dock = Home, Indicators, Trade, Journal, More (sheet with the rest).
- Panels: drawer on the right (Trade), centred windows below the header (Indicators, Journal, Alerts, Replay, Layouts), bottom sheets on phones. Motion tokens `--t-fast/--t-panel/--t-modal` in `zen.css`.
- `holospin` runs only on hover/focus (paused otherwise). Ghost buttons in the header have a shared hover.

### Open items, in the owner's order of interest
1. SL/TP of waiting orders on real accounts are drawn but cannot be dragged yet; not seen on a real account.
2. Not verified by eye: the +SL/+TP chips' new distance; the NY lunch shading; the + button for alerts.
3. Indicator icons sit left of the names; the owner once said "in the right"; offer to move them.
4. FIN Dashboard: optional secrets the owner may add later (BarentsWatch for Norway ships, `SEC_USER_AGENT` for SEC data).

## Where things live
- Chart, indicators, footprint, heatmap, replay: `terminal.html`, `terminal.js`
- CVD pane: `cvd.js` (series, scale, painter; tests in `scripts/cvd-tests.mjs`), fed by `cvdPoints()` / `drawCvdPane()` in `terminal.js`. Drawn inside the main chart canvas; history uses exchange taker-buy volume, unknown bars are gaps
- Profiles math: `profiles.js`
- Trade panel, accounts, journal, broker login: `zafa-trade.js`, `zafa-trade.css`, `exec-core.js`, `prop-rules.js`
- Theme, toolbar, indicator catalog: `zen.js`, `zen.css`, `holo.js`, `holo.css`
- Bridge: `bridge/zafa-bridge.mjs`, `bridge/rithmic.mjs`, `bridge/proto.mjs`, `bridge/vault.mjs`
- Tests and tools: `scripts/*-tests.mjs`, `scripts/build.mjs`, `scripts/fake-rithmic.mjs`, `scripts/bridge-demo.mjs`
- Subagents and saved workflows: `.claude/agents/`, `.claude/workflows/`
