// Synthetic Binance BTCUSDT futures feed for the UI audit (scripts/ui-audit.mjs --synthetic).
// The audit machine often cannot reach Binance, and an empty chart hides most of the terminal's visuals.
// This answers the REST calls (klines, aggTrades, depth) and the two WebSockets the terminal opens with
// deterministic, self-consistent data: trade ids are consecutive, 1m kline volumes equal the sum of their
// trades (so footprint checks pass), and depth diffs follow Binance's U/u/pu sequencing.
// It is a test fixture only: prices are invented and nothing here ships to dist/.

const STEP = 250; // one aggregate trade every 250 ms; trade id = floor(time / STEP)
const hash = n => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const price = t => 96000 + 900 * Math.sin(t / 7.2e6) + 320 * Math.sin(t / 1.1e6 + 1) + 110 * Math.sin(t / 1.7e5 + 2) + 28 * Math.sin(t / 2.3e4 + 3) + (hash(Math.floor(t / STEP)) - .5) * 12;
const tick = p => Math.round(p * 10) / 10;

export function tradeById(id) {
  const t = id * STEP + 37, h = hash(id * 7 + 1), big = hash(id * 13 + 5) > .992;
  const q = ((0.002 + h * 0.35) * (big ? 40 : 1)).toFixed(3);
  const p = tick(price(t)), trend = price(t) - price(t - 60000);
  const sell = hash(id * 3 + 2) < (trend > 0 ? .42 : .58);
  return {a: id, p: p.toFixed(1), q, f: id * 3, l: id * 3 + 2, T: t, m: sell};
}

function minuteKline(t0) {
  let o, h = -Infinity, l = Infinity, c, v = 0, buy = 0, n = 0;
  for (let id = Math.ceil(t0 / STEP); id * STEP + 37 < t0 + 60000; id++) {
    const x = tradeById(id), p = +x.p, q = +x.q;
    if (x.T > Date.now()) break;
    o ??= p; c = p; h = Math.max(h, p); l = Math.min(l, p); v += q; if (!x.m) buy += q; n++;
  }
  if (o === undefined) { const p = tick(price(t0)); o = h = l = c = p; }
  return {o, h, l, c, v, buy, n};
}

function bigKline(t0, ms) {
  const pts = 48, now = Date.now(); let o, h = -Infinity, l = Infinity, c;
  for (let i = 0; i <= pts; i++) { const t = t0 + ms * i / pts; if (t > now) break; const p = tick(price(t)); o ??= p; c = p; h = Math.max(h, p); l = Math.min(l, p); }
  const minutes = Math.max(1, Math.min(ms, now - t0) / 60000), v = +(minutes * 240 * 0.25).toFixed(3);
  return {o, h, l, c, v, buy: +(v * .5).toFixed(3), n: Math.round(minutes * 240)};
}

const MS = {'1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '4h': 144e5, '1d': 864e5};
function kline(t0, iv) {
  const ms = MS[iv], k = iv === '1m' ? minuteKline(t0) : bigKline(t0, ms);
  return {t0, t1: t0 + ms - 1, ...k, closed: t0 + ms <= Date.now()};
}
const klineRow = k => [k.t0, String(k.o), String(k.h), String(k.l), String(k.c), String(k.v), k.t1, String(+(k.v * k.c).toFixed(2)), k.n, String(k.buy), String(+(k.buy * k.c).toFixed(2)), '0'];

function klines(q) {
  const iv = q.get('interval'), ms = MS[iv]; if (!ms) return [];
  const limit = Math.min(1500, +q.get('limit') || 500), end = +q.get('endTime') || Date.now(), start = q.get('startTime');
  let last = Math.floor(Math.min(end, Date.now()) / ms) * ms;
  if (iv === '1d') last = Math.floor(last / 864e5) * 864e5;
  const rows = [];
  for (let t = last; rows.length < limit && t >= (start ? +start : -Infinity); t -= ms) rows.push(klineRow(kline(t, iv)));
  return rows.reverse();
}

function aggTrades(q) {
  const limit = Math.min(1000, +q.get('limit') || 500), now = Date.now(), lastId = Math.floor((now - 37) / STEP);
  let from, to = lastId;
  if (q.has('fromId')) from = +q.get('fromId');
  else if (q.has('startTime')) { from = Math.ceil((+q.get('startTime') - 37) / STEP); to = Math.min(lastId, Math.floor((+q.get('endTime') - 37) / STEP)); }
  else from = lastId - limit + 1;
  const rows = []; for (let id = from; id <= to && rows.length < limit; id++) rows.push(tradeById(id));
  return rows;
}

// Order book: a resting ladder around the price, refreshed by diffs that keep Binance's sequencing.
let seq = 1000;
function level(p, side, salt) { const h = hash(Math.round(p * 10) * 31 + salt + (side === 'bid' ? 0 : 99)); return (h * h * 6 + (h > .97 ? 25 : 0) + 0.01).toFixed(3); }
function ladder(mid, n, salt) {
  const b = [], a = [], m = tick(mid);
  for (let i = 1; i <= n; i++) { const bp = tick(m - i * 0.1 - 0.05 + 0.05), ap = tick(m + i * 0.1); b.push([bp.toFixed(1), level(bp, 'bid', salt)]); a.push([ap.toFixed(1), level(ap, 'ask', salt)]); }
  return {b, a};
}
function depth() { const {b, a} = ladder(price(Date.now()), 1000, 0); return {lastUpdateId: seq, E: Date.now(), T: Date.now(), bids: b, asks: a}; }

export async function installSyntheticBinance(context) {
  // the public pages keep Binance off until it approves them (sources.js); the audit needs its chart, so it is switched on for this run
  await context.route(u => u.pathname.endsWith('/sources.js'), async route => { const r = await route.fetch(); await route.fulfill({response: r, body: (await r.text()).replace('binance:false', 'binance:true')}); });
  await context.route(u => /^https:\/\/fapi\.binance\.com\//.test(u.href), route => {
    const u = new URL(route.request().url()), q = u.searchParams;
    let body;
    if (u.pathname === '/fapi/v1/klines') body = klines(q);
    else if (u.pathname === '/fapi/v1/aggTrades') body = aggTrades(q);
    else if (u.pathname === '/fapi/v1/depth') body = depth();
    else return route.fulfill({status: 404, body: '{}'});
    route.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(body)});
  });
  await context.routeWebSocket(u => /^wss:\/\/fstream\.binance\.com\//.test(u.href), ws => {
    const url = ws.url(), timers = [];
    if (/depth/.test(url)) {
      let pu = seq, prev = price(Date.now() - 2000);
      timers.push(setInterval(() => {
        const U = seq + 1; seq += 3; const mid = price(Date.now()), {b, a} = ladder(mid, 25, seq);
        // levels the price has moved through are taken out of the book, so it never crosses
        for (let p = tick(mid); p <= tick(prev); p = tick(p + .1)) b.unshift([p.toFixed(1), '0']);
        for (let p = tick(prev); p <= tick(mid); p = tick(p + .1)) a.unshift([p.toFixed(1), '0']);
        prev = mid;
        ws.send(JSON.stringify({e: 'depthUpdate', E: Date.now(), T: Date.now(), s: 'BTCUSDT', U, u: seq, pu, b, a})); pu = seq;
      }, 100));
    } else {
      let next = Math.floor((Date.now() - 37) / STEP) + 1;
      timers.push(setInterval(() => {
        for (; next * STEP + 37 <= Date.now(); next++) { const x = tradeById(next); ws.send(JSON.stringify({stream: 'btcusdt@aggTrade', data: {e: 'aggTrade', E: x.T, s: 'BTCUSDT', ...x}})); }
      }, 100));
      timers.push(setInterval(() => {
        const now = Date.now();
        for (const [iv, ms] of Object.entries(MS)) { const k = kline(Math.floor(now / ms) * ms, iv); ws.send(JSON.stringify({stream: 'btcusdt@kline_' + iv, data: {e: 'kline', E: now, s: 'BTCUSDT', k: {t: k.t0, T: k.t1, s: 'BTCUSDT', i: iv, o: String(k.o), c: String(k.c), h: String(k.h), l: String(k.l), v: String(k.v), n: k.n, x: k.closed, q: String(+(k.v * k.c).toFixed(2)), V: String(k.buy), Q: '0'}}})); }
        ws.send(JSON.stringify({stream: 'btcusdt@markPrice@1s', data: {e: 'markPriceUpdate', E: now, s: 'BTCUSDT', p: tick(price(now)).toFixed(2), r: '0.00010000', T: Math.ceil(now / 288e5) * 288e5}}));
      }, 1000));
    }
    ws.onClose(() => timers.forEach(clearInterval));
  });
}
