// ZAFA Zen shell: rearranges the existing terminal (chart, tools, Trade panel) into a full-screen layout.
// It only moves and proxies existing controls, so every chart feature (pan, zoom, alerts, drawings) keeps working.
(()=>{'use strict';
const tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,$=id=>document.getElementById(id),T=()=>window.ZafaTerminal,Z=()=>window.ZafaTrade;
const KEY='zafa-zen-theme-v1',INIT='zafa-zen-init-v1';
const svg=(d,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I={home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',ind:'<path d="M3 17l5-6 4 4 8-9"/><path d="M3 21h18"/>',trade:'<path d="M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"/>',draw:'<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',replay:'<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/><path d="M10 9l5 3-5 3z"/>',space:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 10v10"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',acad:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',theme:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
 pointer:'<path d="M5 3l14 8-6 2-2 6z"/>',trend:'<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="4" r="1.6"/>',horizontal:'<path d="M3 12h18"/>',ray:'<path d="M5 19L21 3"/><circle cx="5" cy="19" r="1.6"/>',fib:'<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/>',rectangle:'<rect x="4" y="6" width="16" height="12" rx="1"/>',longplan:'<path d="M4 19h16M4 12h16"/><path d="M12 12V4M9 7l3-3 3 3"/>',shortplan:'<path d="M4 5h16M4 12h16"/><path d="M12 12v8M9 17l3 3 3-3"/>',ruler:'<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',textnote:'<path d="M5 6h14M12 6v13"/>',avwap:'<path d="M3 18c4-1 5-9 9-9s5 6 9 4"/><circle cx="3" cy="18" r="1.6"/>',rangevp:'<path d="M4 4v16M4 7h9M4 11h14M4 15h7M4 19h4"/>',undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',live:'<path d="M5 12h12M13 7l5 5-5 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>'};
const TOOLS=[['pointer',tr('Cursor / pan','Cursor / mutare')],['trend',tr('Trend line','Linie de trend')],['horizontal',tr('Horizontal line','Linie orizontală')],['ray',tr('Ray','Rază')],['fib','Fibonacci'],['rectangle',tr('Rectangle','Dreptunghi')],['longplan',tr('Long plan','Plan Long')],['shortplan',tr('Short plan','Plan Short')],['ruler',tr('Measure','Măsoară')],['avwap',tr('Anchored VWAP','VWAP ancorat')],['rangevp',tr('Volume profile','Profil de volum')],['textnote',tr('Note','Notă')]];
const ACCENTS=['#FF6B5A','#4FD1C5','#F6C343','#8B7CFF','#5AA9FF','#FF7AC6','#B6F36A'];
const BGS=[['#0E1220','Zen'],['#06080F',tr('Night','Noapte')],['#101418',tr('Graphite','Grafit')],['#0B1A1A',tr('Forest','Pădure')],['#151022',tr('Amethyst','Ametist')]];
const PAIRS=[['#4FD1C5','#FF6B5A','Teal / Coral'],['#22C55E','#EF4444',tr('Classic','Clasic')],['#5AA9FF','#F6C343',tr('Blue / Gold','Albastru / Auriu')],['#E8ECF4','#6B7491',tr('Mono','Monocrom')]];
const DEF={accent:'#FF6B5A',bg:'#0E1220',up:'#4FD1C5',down:'#FF6B5A'};
let theme={...DEF};try{Object.assign(theme,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}

function el(tag,attrs={},html=''){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(html)e.innerHTML=html;return e}
function lum(hex){const n=parseInt(hex.slice(1),16);return (0.299*(n>>16)+0.587*(n>>8&255)+0.114*(n&255))/255}
function mix(hex,amt){const n=parseInt(hex.slice(1),16),c=[n>>16,n>>8&255,n&255].map(v=>Math.round(v+(255-v)*amt));return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')}
function setChart(k,v){const i=$('theme_'+k);if(!i)return;i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}
function applyTheme(chart){const r=document.documentElement.style;r.setProperty('--z-accent',theme.accent);r.setProperty('--z-on-accent',lum(theme.accent)>.55?'#0E1220':'#FFFFFF');r.setProperty('--z-bg',theme.bg);r.setProperty('--z-up',theme.up);r.setProperty('--z-down',theme.down);
  const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=theme.bg;
  if(chart){setChart('bg',theme.bg);setChart('axis',theme.bg);setChart('hgrid',mix(theme.bg,.07));setChart('vgrid',mix(theme.bg,.045));setChart('text','#A9B1C7');setChart('watermark',mix(theme.bg,.06));setChart('price',theme.accent);setChart('priceText',lum(theme.accent)>.55?'#0E1220':'#FFFFFF');for(const k of ['up','upWick','upBorder'])setChart(k,theme.up);for(const k of ['down','downWick','downBorder'])setChart(k,theme.down)}
  try{localStorage.setItem(KEY,JSON.stringify(theme))}catch{}syncThemePanel()}
function syncThemePanel(){document.querySelectorAll('#zenTheme [data-accent]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.accent===theme.accent)));document.querySelectorAll('#zenTheme [data-bg]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bg===theme.bg)));document.querySelectorAll('#zenTheme [data-pair]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pair===theme.up+theme.down)))}

function build(){
  if(!$('chart')||!$('marketSelect'))return;
  document.body.classList.add('zen');document.title=tr('ZAFA · Platform','ZAFA · Platformă');
  // header
  const top=el('div',{id:'zenTop'});
  top.innerHTML=`<a class="zen-brand" href="./index.html" title="ZAFA · ${tr('Home','Acasă')}">${svg('<path d="M12 2l3 3-3 3-3-3zM12 16l3 3-3 3-3-3zM12 8.5l3.5 3.5-3.5 3.5L8.5 12z"/>',22)}<span>ZAFA</span></a><div class="zen-sym"><b id="zenSym">MNQ</b><span class="zen-px" id="zenPx">—</span><span class="zen-chg" id="zenChg"></span></div><div class="zen-pill zen-glass" id="zenPill"></div><div class="zen-right" id="zenRight"></div>`;
  document.body.prepend(top);
  const pill=$('zenPill');pill.append($('marketSelect'),el('span',{class:'zen-sep'}),$('tfGroup'),el('span',{class:'zen-sep'}));
  const zb=(id,icon,title,fn)=>{const b=el('button',{type:'button',title,'aria-label':title,class:'zen-zoom'},svg(I[icon],16));b.style.cssText='background:none;border:0;color:var(--z-muted);padding:6px 7px;border-radius:9px;cursor:pointer;display:grid;place-items:center';b.onclick=fn;pill.append(b);return b};
  zb('zo','minus','Zoom out',()=>$('zoomout')?.click());zb('zi','plus','Zoom in',()=>$('zoomin')?.click());zb('zf','fit',tr('Fit chart','Potrivește graficul'),()=>$('fit')?.click());zb('zl','live',tr('Back to live price','Înapoi la prețul live'),()=>$('goLive')?.click());
  const trade=el('button',{id:'zenTrade',type:'button','aria-pressed':'false'},'Trade');trade.onclick=()=>Z()?.open(!Z().isOpen);
  $('zenRight').append($('connection'),window.ZafaI18n?ZafaI18n.switcher():'',trade);
  // dock
  const dock=el('nav',{id:'zenDock',class:'zen-glass','aria-label':'ZAFA'});
  const item=(icon,label,act)=>{const b=typeof act==='string'?el('a',{href:act}):el('button',{type:'button'});b.innerHTML=svg(I[icon])+'<span>'+label+'</span>';b.title=label;if(typeof act==='function')b.onclick=act;dock.append(b);return b};
  item('home',tr('Home','Acasă'),'./index.html');
  item('ind',tr('Indicators','Indicatori'),()=>$('indicatorOpen')?.click());
  const dTrade=item('trade','Trade',()=>Z()?.open(!Z().isOpen));dTrade.id='zenDockTrade';
  const dDraw=item('draw',tr('Draw','Desen'),()=>toggleTools());dDraw.id='zenDockDraw';
  item('bell',tr('Alerts','Alerte'),()=>$('alertOpen')?.click());
  item('replay','Replay',()=>$('replayOpen')?.click());
  item('space',tr('Layouts','Spații'),()=>$('workspaceOpen')?.click());
  dock.append(el('span',{class:'zen-dsep'}));
  item('cal','Calendar','./calendar.html');item('acad',tr('Academy','Academie'),'./academy.html');
  const dTheme=item('theme',tr('Theme','Temă'),()=>toggleTheme());dTheme.id='zenDockTheme';
  document.body.append(dock);
  // drawing rail: proxies the terminal's own tool buttons
  const rail=el('div',{id:'zenTools',class:'zen-glass',role:'toolbar','aria-label':tr('Drawing tools','Instrumente de desen')});
  for(const [t,label] of TOOLS){const src=document.querySelector(`#toolsDrawer [data-tool="${t}"]`);if(!src)continue;const b=el('button',{type:'button','data-zen-tool':t,title:label,'aria-label':label,'aria-pressed':src.getAttribute('aria-pressed')||'false'},svg(I[t]||I.pointer,19));b.onclick=()=>src.click();rail.append(b);new MutationObserver(()=>b.setAttribute('aria-pressed',src.getAttribute('aria-pressed'))).observe(src,{attributes:true,attributeFilter:['aria-pressed']})}
  rail.append(el('hr'));
  for(const [id,icon,label] of [['undoDrawing','undo',tr('Undo last drawing','Anulează ultimul desen')],['deleteDrawing','trash',tr('Delete selected drawing','Șterge desenul selectat')]]){const b=el('button',{type:'button',title:label,'aria-label':label},svg(I[icon],19));b.onclick=()=>$(id)?.click();rail.append(b)}
  rail.hidden=localStorage.getItem('zafa-zen-tools')!=='1';document.body.classList.toggle('zen-tools',!rail.hidden);dDraw.setAttribute('aria-pressed',String(!rail.hidden));
  document.body.append(rail);
  // theme panel
  const th=el('div',{id:'zenTheme',class:'zen-glass',role:'dialog','aria-label':tr('Theme','Temă'),hidden:''});
  th.innerHTML=`<h2>${tr('Theme','Temă')}</h2><div><small>Accent</small><div class="zen-row">${ACCENTS.map(c=>`<button class="zen-sw" type="button" data-accent="${c}" style="background:${c}" title="${c}"></button>`).join('')}<label class="zen-sw" title="${tr('Custom color','Culoare proprie')}" style="background:conic-gradient(#FF6B5A,#F6C343,#4FD1C5,#5AA9FF,#8B7CFF,#FF6B5A);position:relative"><input id="zenAccentCustom" type="color" style="opacity:0;position:absolute;inset:0;cursor:pointer"></label></div></div><div><small>${tr('Background','Fundal')}</small><div class="zen-row">${BGS.map(([c,n])=>`<button class="zen-bgsw" type="button" data-bg="${c}" style="background:${c}" title="${n}"></button>`).join('')}</div></div><div><small>${tr('Candles (up / down)','Lumânări (creștere / scădere)')}</small><div class="zen-row">${PAIRS.map(([u,d,n])=>`<button class="zen-bgsw" type="button" data-pair="${u+d}" data-up="${u}" data-down="${d}" title="${n}" style="background:linear-gradient(90deg,${u} 50%,${d} 50%)"></button>`).join('')}</div></div><button class="zen-btn" type="button" id="zenAdvanced">${tr('All chart settings…','Toate setările graficului…')}</button><button class="zen-btn" type="button" id="zenReset">${tr('Back to the Zen theme','Revino la tema Zen')}</button>`;
  document.body.append(th);
  th.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.accent){theme.accent=b.dataset.accent;applyTheme(true)}else if(b.dataset.bg){theme.bg=b.dataset.bg;applyTheme(true)}else if(b.dataset.pair){theme.up=b.dataset.up;theme.down=b.dataset.down;applyTheme(true)}else if(b.id==='zenAdvanced'){toggleTheme(false);$('appearanceOpen')?.click()}else if(b.id==='zenReset'){theme={...DEF};applyTheme(true)}});
  $('zenAccentCustom').addEventListener('input',e=>{theme.accent=e.target.value.toUpperCase();applyTheme(true)});
  // offline: the platform's data comes from the local ZAFA Bridge
  if(!T()?.hasBridge){const off=el('div',{id:'zenOffline',class:'zen-glass',role:'note'});off.innerHTML=tr(`<h2>The platform runs locally</h2><p>Live data and execution come from your Rithmic account through <b>ZAFA Bridge</b>, on your computer. Your password never goes to a server.</p><code>cd bridge &amp;&amp; node zafa-bridge.mjs</code><p style="margin-top:14px">Then open the address the connector prints (127.0.0.1). Details in the <a href="./academy.html">Academy</a>.</p>`,`<h2>Platforma rulează local</h2><p>Datele live și execuția vin din contul tău Rithmic prin <b>ZAFA Bridge</b>, pe calculatorul tău. Parola nu pleacă niciodată spre un server.</p><code>cd bridge &amp;&amp; node zafa-bridge.mjs</code><p style="margin-top:14px">Apoi deschide adresa afișată de conector (127.0.0.1). Detalii în <a href="./academy.html">Academie</a>.</p>`);document.body.append(off)}
  // state sync
  const wr=$('widgetrail'),syncRail=()=>{const on=!!wr&&!wr.hidden;document.body.classList.toggle('zen-rail',on);const open=!!Z()?.isOpen;trade.setAttribute('aria-pressed',String(open));dTrade.setAttribute('aria-pressed',String(open));requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))};
  if(wr)new MutationObserver(syncRail).observe(wr,{attributes:true,attributeFilter:['hidden']});syncRail();
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!th.hidden)toggleTheme(false)});
  document.addEventListener('pointerdown',e=>{if(!th.hidden&&!th.contains(e.target)&&!dTheme.contains(e.target))toggleTheme(false)});
  if(!localStorage.getItem(INIT)){applyTheme(true);try{localStorage.setItem(INIT,'1')}catch{}}else applyTheme(false);
  tick();
}
function toggleTools(on){const r=$('zenTools');if(!r)return;on=on??r.hidden;r.hidden=!on;document.body.classList.toggle('zen-tools',on);$('zenDockDraw')?.setAttribute('aria-pressed',String(on));try{localStorage.setItem('zafa-zen-tools',on?'1':'')}catch{}window.dispatchEvent(new Event('resize'))}
function toggleTheme(on){const t=$('zenTheme');if(!t)return;on=on??t.hidden;t.hidden=!on;$('zenDockTheme')?.setAttribute('aria-pressed',String(on))}
// live symbol + price in the header, with a short flash on each change
let lastPx=null,lastSym='';
function tick(){const t=T();if(t){const s=String(t.symbol||'').replace(/^rt:/,'');if(s!==lastSym){lastSym=s;$('zenSym').textContent=s;lastPx=null}const c=t.rtContract;$('zenChg').textContent=c?c.symbol||'':'';const l=t.last();if(l&&l.p>0&&l.p!==lastPx){const px=$('zenPx'),sym=px.parentElement;if(lastPx!=null){const up=l.p>lastPx;px.className='zen-px '+(up?'up':'down');sym.classList.remove('flash-up','flash-down');void sym.offsetWidth;sym.classList.add(up?'flash-up':'flash-down')}px.textContent=l.p.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});lastPx=l.p}}setTimeout(tick,250)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
