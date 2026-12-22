// ZAFA UI/UX audit probe.
// Opens every public page in Chromium at desktop, laptop and phone sizes and collects evidence for the
// ui-ux-auditor agent (.claude/agents/ui-ux-auditor.md): screenshots, a motion filmstrip, button and link
// inventory (size, label, hover and focus feedback, covered by other elements), text contrast, layout
// overflow, fonts and colours in use, CSS animations and transitions, reduced-motion support, canvas
// sharpness and frame timing.
//
// Usage:
//   node scripts/build.mjs && node scripts/ui-audit.mjs              # offline: dist/, market feeds blocked
//   ZAFA_TEST_LIVE=1 node scripts/ui-audit.mjs                       # deployed site with real feeds
//   node scripts/ui-audit.mjs --pages=terminal.html,index.html --out=ui-audit-results
//   node scripts/ui-audit.mjs --synthetic=0                         # offline with an empty, disconnected chart
// Offline runs feed the terminal synthetic BTCUSDT data (scripts/ui-audit-market.mjs) so the chart,
// footprint, DOM and heatmap have something to draw. Live runs use the real feeds.
// Output: <out>/audit.json, <out>/summary.md and <out>/shots/*.png (or .jpg for filmstrip frames).
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {installSyntheticBinance} from './ui-audit-market.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const live = process.env.ZAFA_TEST_LIVE === '1' || args.live === '1';
const out = resolve(args.out || 'ui-audit-results');
const shots = resolve(out, 'shots');
const PAGES = (args.pages || 'index.html,terminal.html,multi.html,academy.html,evaluation.html,community.html,calendar.html,privacy.html,terms.html').split(',');
const VIEWPORTS = [
  {name: 'desktop', width: 1440, height: 900},
  {name: 'laptop', width: 1280, height: 720},
  {name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3},
];
const SETTLE = Number(args.settle || 2500);
const synthetic = !live && args.synthetic !== '0';
await mkdir(shots, {recursive: true});

const mime = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml'};
let server, base;
if (live) base = 'https://zafa77.github.io/ZAFA-ORDERFLOW-TERMINAL/';
else {
  const root = resolve('dist');
  server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const path = resolve(root, '.' + (u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)));
      if (!path.startsWith(root + sep)) { res.writeHead(403); res.end(); return; }
      const data = await readFile(path);
      res.writeHead(200, {'Content-Type': mime[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  base = 'http://127.0.0.1:' + server.address().port + '/';
}

// Runs in the page before its own scripts: records which canvases get which context and counts rAF callbacks.
function instrument() {
  const ctxs = new WeakMap(); window.__auditCanvases = [];
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const c = orig.call(this, type, ...rest);
    if (c && !ctxs.has(this)) { ctxs.set(this, type); window.__auditCanvases.push({el: this, type}); }
    return c;
  };
  window.__auditRaf = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { window.__auditRaf++; cb(t); });
  window.__auditCls = 0; window.__auditLongTasks = [];
  try {
    new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__auditCls += e.value; })).observe({type: 'layout-shift', buffered: true});
    new PerformanceObserver(l => l.getEntries().forEach(e => window.__auditLongTasks.push(Math.round(e.duration)))).observe({type: 'longtask', buffered: true});
  } catch {}
}

// Runs in the page: static evidence about the current view.
function collect() {
  const vw = innerWidth, vh = innerHeight;
  const rgba = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return {r: p[0], g: p[1], b: p[2], a: p[3] ?? 1}; };
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const visible = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw; };
  const sel = el => { if (el.id) return '#' + el.id; let s = el.tagName.toLowerCase(); if (el.classList.length) s += '.' + [...el.classList].slice(0, 3).join('.'); const p = el.parentElement; if (p && p !== document.body) { const pid = p.id ? '#' + p.id : p.tagName.toLowerCase() + (p.classList[0] ? '.' + p.classList[0] : ''); s = pid + ' > ' + s; } return s; };
  const name = el => (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.value || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== 'none') return null; /* image or gradient: contrast needs a human look */ const c = rgba(cs.backgroundColor); if (c && c.a > .85) return c; } return {r: 0, g: 0, b: 0, a: 1}; };

  // Interactive elements
  const controls = [...document.querySelectorAll('button,a[href],[role=button],[role=tab],[role=menuitem],input:not([type=hidden]),select,textarea,summary,[onclick],[tabindex]:not([tabindex="-1"])')]
    .filter(visible).map(el => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      const covered = hit && hit !== el && !el.contains(hit) && !hit.contains(el) ? sel(hit) : null;
      return {sel: sel(el), tag: el.tagName.toLowerCase(), name: name(el), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top),
        cursor: cs.cursor, disabled: !!el.disabled, covered, fontSize: parseFloat(cs.fontSize), radius: cs.borderRadius};
    });

  // Text contrast and sizes
  const textEls = [...document.querySelectorAll('body *')].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && visible(el));
  const lowContrast = [], tinyText = [], fonts = {}, sizes = {}, colors = {};
  for (const el of textEls.slice(0, 2500)) {
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize), fg = rgba(cs.color);
    fonts[cs.fontFamily.split(',')[0].trim()] = (fonts[cs.fontFamily.split(',')[0].trim()] || 0) + 1;
    sizes[Math.round(fs)] = (sizes[Math.round(fs)] || 0) + 1;
    colors[cs.color] = (colors[cs.color] || 0) + 1;
    if (fs < 11) tinyText.push({sel: sel(el), fontSize: fs, text: el.innerText.trim().slice(0, 40)});
    const bg = bgOf(el);
    if (fg && bg && fg.a > .3) {
      const mix = {r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a)};
      const cr = ratio(mix, bg), large = fs >= 24 || (fs >= 18.66 && +cs.fontWeight >= 700);
      if (cr < (large ? 3 : 4.5)) lowContrast.push({sel: sel(el), ratio: +cr.toFixed(2), fontSize: fs, color: cs.color, text: el.innerText.trim().slice(0, 40)});
    }
  }

  // Layout overflow
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth > vw + 1;
  const offscreen = [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > vw + 2 && getComputedStyle(el).position !== 'fixed'; })
    .filter(el => !el.closest('[style*="overflow"],.scroll,[class*="scroll"]')).slice(0, 15).map(el => ({sel: sel(el), right: Math.round(el.getBoundingClientRect().right)}));
  const clipped = [...document.querySelectorAll('button,a,label,span,th,td,h1,h2,h3,.zen-chip')].filter(visible).filter(el => { const cs = getComputedStyle(el); return (cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 2; })
    .slice(0, 20).map(el => ({sel: sel(el), text: el.innerText.trim().slice(0, 40)}));

  // Motion: CSS animations and transitions running now
  const anims = document.getAnimations().map(a => {
    const t = a.effect?.getTiming?.() || {}, kf = a.effect?.getKeyframes?.() || [], target = a.effect?.target;
    const props = [...new Set(kf.flatMap(k => Object.keys(k).filter(p => !['offset', 'easing', 'composite', 'computedOffset'].includes(p))))];
    return {type: a.constructor.name, name: a.animationName || a.transitionProperty || '', target: target ? sel(target) : '', duration: t.duration, iterations: t.iterations, easing: t.easing, state: a.playState, props,
      nonComposited: props.filter(p => !/^(transform|opacity|translate|scale|rotate|filter|--)/.test(p))};
  });
  // Transitions declared on controls (feedback speed)
  const transitions = {};
  for (const c of document.querySelectorAll('button,a,[role=button]')) { const d = getComputedStyle(c).transitionDuration; transitions[d] = (transitions[d] || 0) + 1; }

  // Canvases
  const dpr = devicePixelRatio;
  const canvases = (window.__auditCanvases || []).filter(c => c.el.isConnected).map(({el, type}) => {
    const r = el.getBoundingClientRect();
    return {sel: sel(el), type, cssW: Math.round(r.width), cssH: Math.round(r.height), w: el.width, h: el.height, dpr,
      blurry: r.width > 0 && el.width < r.width * Math.min(dpr, 2) * 0.9, belowNativeDpr: r.width > 0 && el.width < r.width * dpr * 0.9, visible: visible(el)};
  });

  const focusable = controls.length;
  return {url: location.pathname, title: document.title, vw, vh, scrollH: doc.scrollHeight, overflowX, offscreen, clipped, controls, focusable,
    smallTargets: controls.filter(c => c.w < 24 || c.h < 24),
    unlabeled: controls.filter(c => !c.name && !['input', 'select', 'textarea'].includes(c.tag)),
    coveredControls: controls.filter(c => c.covered),
    noPointer: controls.filter(c => ['button', 'a', 'summary'].includes(c.tag) && !c.disabled && c.cursor !== 'pointer'),
    lowContrast: lowContrast.sort((a, b) => a.ratio - b.ratio).slice(0, 40), lowContrastCount: lowContrast.length,
    tinyText: tinyText.slice(0, 30), tinyTextCount: tinyText.length,
    fonts, fontSizes: sizes, distinctTextColors: Object.keys(colors).length,
    anims, infiniteAnims: anims.filter(a => a.iterations === Infinity).length, transitions, canvases,
    rafCount: window.__auditRaf, cls: +window.__auditCls.toFixed(3), longTasks: window.__auditLongTasks};
}

// Runs in the page: frame timing over `ms`.
function frames(ms) {
  return new Promise(done => {
    const d = []; let last = performance.now(); const end = last + ms;
    const step = t => { d.push(t - last); last = t; if (t < end) requestAnimationFrame(step); else {
      d.sort((a, b) => a - b); const avg = d.reduce((s, x) => s + x, 0) / d.length;
      done({frames: d.length, fps: +(1000 / avg).toFixed(1), p95ms: +d[Math.floor(d.length * .95)].toFixed(1), over50ms: d.filter(x => x > 50).length});
    } };
    requestAnimationFrame(step);
  });
}

// Hover and keyboard focus feedback for a sample of controls.
async function feedback(page, max = 30) {
  const handles = await page.$$('button:visible, a[href]:visible, [role=button]:visible, summary:visible');
  const res = {checked: 0, noHover: [], noFocus: []};
  const snap = h => h.evaluate(el => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.color, cs.borderColor, cs.boxShadow, cs.outlineStyle + cs.outlineWidth + cs.outlineColor, cs.transform, cs.opacity, cs.textDecorationLine, cs.filter].join('|'); });
  const label = h => h.evaluate(el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '')) + ' "' + (el.getAttribute('aria-label') || el.innerText || '').trim().slice(0, 30) + '"');
  for (const h of handles.slice(0, max)) {
    try {
      const box = await h.boundingBox(); if (!box || box.width < 2) continue;
      await page.mouse.move(0, 0); await page.waitForTimeout(30);
      const before = await snap(h);
      await h.hover({timeout: 800, force: true}); await page.waitForTimeout(260);
      const hov = await snap(h);
      await page.mouse.move(0, 0);
      await h.evaluate(el => el.blur()); await page.keyboard.press('Shift'); // keyboard modality for :focus-visible
      await h.focus(); await page.waitForTimeout(220);
      const foc = await snap(h);
      await h.evaluate(el => el.blur());
      res.checked++;
      if (hov === before) res.noHover.push(await label(h));
      if (foc === before) res.noFocus.push(await label(h));
    } catch {}
  }
  return res;
}

// Terminal: open every dock panel and every chart type, one screenshot each, so panels and dialogs get reviewed too.
async function terminalTour(page, tag) {
  const done = [];
  const reset = () => page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); document.activeElement?.blur?.(); });
  const dock = await page.$$('#zenDock button');
  for (const [i, b] of dock.entries()) {
    const label = ((await b.getAttribute('title')) || 'dock' + i).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    try {
      await b.click({timeout: 2000}); await page.waitForTimeout(700);
      await page.screenshot({path: resolve(shots, `${tag}-panel-${label}.png`)});
      done.push('panel ' + label);
      await page.keyboard.press('Escape'); await reset();
      if ((await b.getAttribute('aria-pressed')) === 'true') { await b.click({timeout: 2000}); }
      await page.waitForTimeout(300);
    } catch (e) { done.push('panel ' + label + ' FAILED ' + e.message.split('\n')[0]); }
  }
  const kinds = await page.$$eval('#chartKind option', o => o.map(x => x.value)).catch(() => []);
  for (const k of kinds) {
    try { await page.selectOption('#chartKind', k); await page.waitForTimeout(1500); await page.screenshot({path: resolve(shots, `${tag}-chart-${k}.png`)}); done.push('chart ' + k); } catch (e) { done.push('chart ' + k + ' FAILED'); }
  }
  if (kinds.length) await page.selectOption('#chartKind', kinds[0]).catch(() => {});
  for (const tf of ['5', '60', '1440']) {
    try { await page.click(`[data-tf="${tf}"]`, {timeout: 2000}); await page.waitForTimeout(1500); await page.screenshot({path: resolve(shots, `${tag}-tf-${tf}.png`)}); done.push('timeframe ' + tf); } catch { done.push('timeframe ' + tf + ' FAILED'); }
  }
  return done;
}

const report = {when: new Date().toISOString(), base, live, synthetic, pages: []};
const browser = await chromium.launch({headless: true});
try {
  for (const vp of VIEWPORTS) {
    for (const reduced of [false, true]) {
      if (reduced && vp.name !== 'desktop') continue; // reduced-motion only checked once
      const context = await browser.newContext({viewport: {width: vp.width, height: vp.height}, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1, reducedMotion: reduced ? 'reduce' : 'no-preference', colorScheme: 'dark'});
      if (!live) { await context.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort()); await context.routeWebSocket('**/*', ws => ws.close({code: 1000, reason: 'offline audit'})); if (synthetic) await installSyntheticBinance(context); }
      await context.addInitScript(instrument);
      for (const name of PAGES) {
        const page = await context.newPage(); const errors = [];
        page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
        const tag = name.replace('.html', '') + '-' + vp.name + (reduced ? '-reduced' : '');
        const t0 = Date.now();
        try {
          const resp = await page.goto(base + name, {waitUntil: 'domcontentloaded', timeout: 30000});
          await page.waitForTimeout(SETTLE);
          const entry = {page: name, viewport: vp.name, reducedMotion: reduced, status: resp?.status(), loadMs: Date.now() - t0, errors};
          if (reduced) {
            const d = await page.evaluate(collect);
            entry.anims = d.anims.filter(a => a.state === 'running'); entry.infiniteAnims = d.infiniteAnims; entry.rafCount = d.rafCount;
            const raf1 = await page.evaluate(() => window.__auditRaf); await page.waitForTimeout(1000); entry.rafPerSecond = await page.evaluate(() => window.__auditRaf) - raf1;
            await page.screenshot({path: resolve(shots, tag + '.png')});
          } else {
            await page.screenshot({path: resolve(shots, tag + '.png')});
            if (vp.name !== 'laptop') await page.screenshot({path: resolve(shots, tag + '-full.png'), fullPage: true});
            Object.assign(entry, await page.evaluate(collect));
            entry.frameTiming = await page.evaluate(frames, 3000);
            const raf1 = await page.evaluate(() => window.__auditRaf); await page.waitForTimeout(1000); entry.rafPerSecond = await page.evaluate(() => window.__auditRaf) - raf1;
            if (vp.name === 'desktop') {
              // filmstrip: 6 frames 200 ms apart, to judge motion
              for (let i = 0; i < 6; i++) { await page.screenshot({path: resolve(shots, `${tag}-motion-${i}.jpg`), type: 'jpeg', quality: 70}); await page.waitForTimeout(200); }
              entry.feedback = await feedback(page);
              // scroll-driven motion on long pages
              if (entry.scrollH > vp.height * 1.5) for (const f of [.33, .66]) { await page.evaluate(f => scrollTo(0, document.documentElement.scrollHeight * f), f); await page.waitForTimeout(700); await page.screenshot({path: resolve(shots, `${tag}-scroll-${Math.round(f * 100)}.png`)}); }
            }
            if (vp.name !== 'laptop' && name === 'terminal.html') entry.tour = await terminalTour(page, tag);
            delete entry.controls; // keep the JSON readable; problem lists stay
          }
          report.pages.push(entry);
          console.log('audited', tag);
        } catch (e) { report.pages.push({page: name, viewport: vp.name, reducedMotion: reduced, fatal: e.message, errors}); console.log('FAILED', tag, e.message); }
        await page.close();
      }
      await context.close();
    }
  }
} finally { await browser.close(); server?.close(); }

// Human summary: the agent starts from this, then opens the screenshots and the code.
const L = [];
L.push(`# ZAFA UI audit probe, ${report.when}`, '', `Base: ${base} (${live ? 'live feeds' : synthetic ? 'offline, synthetic BTCUSDT feed' : 'offline, market feeds blocked'})`, '');
for (const p of report.pages.filter(p => !p.reducedMotion)) {
  if (p.fatal) { L.push(`## ${p.page} @ ${p.viewport}: FAILED ${p.fatal}`, ''); continue; }
  L.push(`## ${p.page} @ ${p.viewport} (${p.vw}x${p.vh})`);
  L.push(`- errors: ${p.errors.length}${p.errors.length ? ' (' + p.errors.slice(0, 3).join(' | ') + ')' : ''}`);
  L.push(`- frames: ${p.frameTiming.fps} fps, p95 ${p.frameTiming.p95ms} ms, ${p.frameTiming.over50ms} frames >50 ms; rAF callbacks/s: ${p.rafPerSecond}; long tasks: ${p.longTasks.length}; CLS ${p.cls}`);
  L.push(`- horizontal overflow: ${p.overflowX}${p.offscreen.length ? ' (' + p.offscreen.slice(0, 4).map(o => o.sel).join(', ') + ')' : ''}; clipped text: ${p.clipped.length}`);
  L.push(`- controls: ${p.focusable}; small (<24px): ${p.smallTargets.length}; unlabeled: ${p.unlabeled.length}; covered by another element: ${p.coveredControls.length}; no pointer cursor: ${p.noPointer.length}`);
  if (p.feedback) L.push(`- hover/focus sample of ${p.feedback.checked}: no hover change ${p.feedback.noHover.length}, no visible focus ${p.feedback.noFocus.length}`);
  L.push(`- text: low contrast ${p.lowContrastCount}; under 11px ${p.tinyTextCount}; fonts ${Object.keys(p.fonts).join(', ')}; ${Object.keys(p.fontSizes).length} font sizes; ${p.distinctTextColors} text colours`);
  L.push(`- motion: ${p.anims.length} animations/transitions running, ${p.infiniteAnims} infinite, non-composited props: ${[...new Set(p.anims.flatMap(a => a.nonComposited))].join(', ') || 'none'}`);
  if (p.tour) L.push(`- terminal tour: ${p.tour.join('; ')}`);
  L.push(`- canvases: ${p.canvases.map(c => `${c.sel} ${c.type} ${c.cssW}x${c.cssH}${c.blurry ? ' BLURRY' : c.belowNativeDpr ? ' (below native DPR ' + c.dpr + ')' : ''}`).join('; ') || 'none'}`);
  const r = report.pages.find(q => q.page === p.page && q.reducedMotion);
  if (r && p.viewport === 'desktop') L.push(`- prefers-reduced-motion: ${r.anims?.length ?? '?'} still running, ${r.infiniteAnims ?? '?'} infinite, rAF/s ${r.rafPerSecond ?? '?'} (normal: ${p.rafPerSecond})`);
  L.push('');
}
await writeFile(resolve(out, 'audit.json'), JSON.stringify(report, null, 1));
await writeFile(resolve(out, 'summary.md'), L.join('\n'));
console.log('Wrote', resolve(out, 'summary.md'));
