// ZAFA Zen shell: rearranges the existing terminal (chart, tools, Trade panel) into a full-screen layout.
// It only moves and proxies existing controls, so every chart feature (pan, zoom, alerts, drawings) keeps working.
(()=>{'use strict';
const tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,$=id=>document.getElementById(id),T=()=>window.ZafaTerminal,Z=()=>window.ZafaTrade;
const KEY='zafa-zen-theme-v1',INIT='zafa-zen-init-v1';
const svg=(d,s=20)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I={clean:'<path d="M4 20h16"/><path d="M6 16l4-5 3 3 5-7"/><path d="M15.5 4.5l1 1M19 4l.5.5" stroke-linecap="round"/>',grid:'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',ind:'<path d="M3 17l5-6 4 4 8-9"/><path d="M3 21h18"/>',trade:'<path d="M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3"/>',draw:'<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',replay:'<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/><path d="M10 9l5 3-5 3z"/>',space:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 10v10"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',acad:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',watch:'<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="1.5"/>',book:'<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M4 17a3 3 0 0 1 3-3h11M8 8h6"/>',theme:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
 pointer:'<path d="M5 3l14 8-6 2-2 6z"/>',trend:'<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="4" r="1.6"/>',horizontal:'<path d="M3 12h18"/>',ray:'<path d="M5 19L21 3"/><circle cx="5" cy="19" r="1.6"/>',fib:'<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/>',rectangle:'<rect x="4" y="6" width="16" height="12" rx="1"/>',longplan:'<path d="M4 19h16M4 12h16"/><path d="M12 12V4M9 7l3-3 3 3"/>',shortplan:'<path d="M4 5h16M4 12h16"/><path d="M12 12v8M9 17l3 3 3-3"/>',ruler:'<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',textnote:'<path d="M5 6h14M12 6v13"/>',avwap:'<path d="M3 18c4-1 5-9 9-9s5 6 9 4"/><circle cx="3" cy="18" r="1.6"/>',rangevp:'<path d="M4 4v16M4 7h9M4 11h14M4 15h7M4 19h4"/>',undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',live:'<path d="M5 12h12M13 7l5 5-5 5"/>',plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>'};
const TOOLS=[['pointer',tr('Cursor / pan','Cursor / mutare')],['trend',tr('Trend line','Linie de trend')],['horizontal',tr('Horizontal line','Linie orizontală')],['ray',tr('Ray','Rază')],['fib','Fibonacci'],['rectangle',tr('Rectangle','Dreptunghi')],['longplan',tr('Long plan','Plan Long')],['shortplan',tr('Short plan','Plan Short')],['ruler',tr('Measure','Măsoară')],['avwap',tr('Anchored VWAP','VWAP ancorat')],['rangevp',tr('Volume profile','Profil de volum')],['textnote',tr('Note','Notă')]];
const ACCENTS=['#FF6B5A','#4FD1C5','#F6C343','#8B7CFF','#5AA9FF','#FF7AC6','#B6F36A'];
const BGS=[['#0E1220','Zen'],['#000000',tr('Black','Negru')],['#FFFFFF',tr('White','Alb')],['#06080F',tr('Night','Noapte')],['#101418',tr('Graphite','Grafit')],['#0B1A1A',tr('Forest','Pădure')],['#151022',tr('Amethyst','Ametist')]];
const PAIRS=[['#4FD1C5','#FF6B5A','Teal / Coral'],['#22C55E','#EF4444',tr('Classic','Clasic')],['#5AA9FF','#F6C343',tr('Blue / Gold','Albastru / Auriu')],['#E8ECF4','#6B7491',tr('Mono','Monocrom')]];
const DEF={accent:'#FF6B5A',bg:'#0E1220',up:'#4FD1C5',down:'#FF6B5A'};
let theme={...DEF};try{Object.assign(theme,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}

function el(tag,attrs={},html=''){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(html)e.innerHTML=html;return e}
function lum(hex){const n=parseInt(hex.slice(1),16);return (0.299*(n>>16)+0.587*(n>>8&255)+0.114*(n&255))/255}
function mix(hex,amt){const n=parseInt(hex.slice(1),16),c=[n>>16,n>>8&255,n&255].map(v=>Math.round(v+(255-v)*amt));return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')}
function setChart(k,v){const i=$('theme_'+k);if(!i)return;i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}
// White: the page's dark styles are turned light with one colour inversion (zen.css, html.zen-light); the chart canvas is
// excluded from it and gets real white colours below, so candles and accents keep their true colours.
function applyTheme(chart){const r=document.documentElement.style,light=theme.bg==='#FFFFFF';document.documentElement.classList.toggle('zen-light',light);r.setProperty('--z-accent',theme.accent);r.setProperty('--z-on-accent',lum(theme.accent)>.55?'#0E1220':'#FFFFFF');r.setProperty('--z-bg',light?'#000000':theme.bg);r.setProperty('--z-up',theme.up);r.setProperty('--z-down',theme.down);
  const meta=document.querySelector('meta[name=theme-color]');if(meta)meta.content=theme.bg;
  if(chart&&light){setChart('bg','#FFFFFF');setChart('axis','#FFFFFF');setChart('hgrid','#E9ECF1');setChart('vgrid','#F1F3F6');setChart('text','#4B5568');setChart('watermark','#ECEFF3');setChart('price',theme.accent);setChart('priceText',lum(theme.accent)>.55?'#0E1220':'#FFFFFF');for(const k of ['up','upWick','upBorder'])setChart(k,theme.up);for(const k of ['down','downWick','downBorder'])setChart(k,theme.down)}
  else if(chart){setChart('bg',theme.bg);setChart('axis',theme.bg);setChart('hgrid',mix(theme.bg,.07));setChart('vgrid',mix(theme.bg,.045));setChart('text','#A9B1C7');setChart('watermark',mix(theme.bg,.06));setChart('price',theme.accent);setChart('priceText',lum(theme.accent)>.55?'#0E1220':'#FFFFFF');for(const k of ['up','upWick','upBorder'])setChart(k,theme.up);for(const k of ['down','downWick','downBorder'])setChart(k,theme.down)}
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
  // clean chart: hides the grid, row shading, watermark and the idle +SL/+TP guides (they come back when the pointer nears the price)
  const cleanT=tr('Clean chart: hide grid and +SL/+TP guides','Grafic curat: ascunde grila și ghidajele +SL/+TP');const cb=zb('zc','clean',cleanT,()=>window.ZafaTerminal?.setClean(!window.ZafaTerminal.clean));cb.id='zenClean';
  const cleanUI=on=>{cb.setAttribute('aria-pressed',String(!!on));cb.style.color=on?'var(--z-accent,#ff6a4d)':'var(--z-muted)';cb.style.background=on?'rgba(255,106,77,.12)':'none'};cleanUI(window.ZafaTerminal?.clean);window.addEventListener('zafa-clean-chart',e=>cleanUI(e.detail));
  const trade=el('button',{id:'zenTrade',type:'button','aria-pressed':'false'},'Trade');trade.onclick=()=>Z()?.open(!Z().isOpen);
  $('zenRight').append($('connection'),window.ZafaI18n?ZafaI18n.switcher():'',trade);
  // dock
  const dock=el('nav',{id:'zenDock',class:'zen-glass','aria-label':'ZAFA'});
  const item=(icon,label,act)=>{const b=typeof act==='string'?el('a',{href:act}):el('button',{type:'button'});b.innerHTML=svg(I[icon])+'<span>'+label+'</span>';b.title=label;if(typeof act==='function')b.onclick=act;dock.append(b);return b};
  item('home',tr('Home','Acasă'),'./index.html');
  item('ind',tr('Indicators','Indicatori'),()=>$('indicatorOpen')?.click());
  const dTrade=item('trade','Trade',()=>Z()?.open(!Z().isOpen));dTrade.id='zenDockTrade';
  const dWatch=item('watch','Watchlist',()=>Z()?.watchlist());dWatch.id='zenDockWatch';addEventListener('zafa-watch',e=>dWatch.setAttribute('aria-pressed',String(!!e.detail)));
  item('book',tr('Journal','Jurnal'),()=>Z()?.journal());
  const dDraw=item('draw',tr('Draw','Desen'),()=>toggleTools());dDraw.id='zenDockDraw';
  item('bell',tr('Alerts','Alerte'),()=>$('alertOpen')?.click());
  item('replay','Replay',()=>$('replayOpen')?.click());
  item('space',tr('Layouts','Spații'),()=>$('workspaceOpen')?.click());
  item('grid',tr('Multi-chart','Multi-grafic'),'./multi.html');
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
  if(!T()?.hasBridge){const off=el('div',{id:'zenOffline',class:'zen-glass',role:'note'});off.innerHTML=tr(`<h2>The platform runs locally</h2><p>Live data and execution come from your Rithmic account through <b>ZAFA Bridge</b>, on your computer. Your password never goes to a server.</p><ol class="zen-steps"><li>Start the bridge on your computer:<code>node bridge/zafa-bridge.mjs --kit "&lt;R|Protocol kit&gt;/proto"</code></li><li>Open the local platform and log in to Rithmic there.</li></ol><a class="zen-local" href="http://127.0.0.1:8770/terminal.html">Open local platform →</a><p class="zen-note">This public page can't show your account's data: Rithmic data stays on your computer. Crypto markets (BTC, ETH, SOL) work right here, from the instrument list.</p>`,`<h2>Platforma rulează local</h2><p>Datele live și execuția vin din contul tău Rithmic prin <b>ZAFA Bridge</b>, pe calculatorul tău. Parola nu pleacă niciodată spre un server.</p><ol class="zen-steps"><li>Pornește bridge-ul pe calculatorul tău:<code>node bridge/zafa-bridge.mjs --kit "&lt;kit R|Protocol&gt;/proto"</code></li><li>Deschide platforma locală și loghează-te la Rithmic acolo.</li></ol><a class="zen-local" href="http://127.0.0.1:8770/terminal.html">Deschide platforma locală →</a><p class="zen-note">Pagina publică nu poate afișa datele contului tău: datele Rithmic rămân pe calculatorul tău. Piețele crypto (BTC, ETH, SOL) merg chiar aici, din lista de instrumente.</p>`);document.body.append(off)}
  // state sync
  const wr=$('widgetrail'),syncRail=()=>{const on=!!wr&&!wr.hidden;document.body.classList.toggle('zen-rail',on);const open=!!Z()?.isOpen;trade.setAttribute('aria-pressed',String(open));dTrade.setAttribute('aria-pressed',String(open));requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))};
  if(wr)new MutationObserver(syncRail).observe(wr,{attributes:true,attributeFilter:['hidden']});syncRail();
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!th.hidden)toggleTheme(false)});
  document.addEventListener('pointerdown',e=>{if(!th.hidden&&!th.contains(e.target)&&!dTheme.contains(e.target))toggleTheme(false)});
  if(!localStorage.getItem(INIT)){applyTheme(true);try{localStorage.setItem(INIT,'1')}catch{}}else applyTheme(false);
  chips();
  tick();
}
// indicator chips under the price: one per active indicator, with hide/show, settings and remove.
// They drive the catalog's own buttons, so the indicator logic stays in one place. Hidden = removed from the chart but kept as a chip.
const HID='zafa-zen-hidden-ind';
function chips(){const box=el('div',{id:'zenChips',role:'toolbar','aria-label':tr('Active indicators','Indicatori activi')});document.body.append(box);
  const rows=()=>[...document.querySelectorAll('#indicatorList .indicator-row[data-indicator]')].filter(r=>r.dataset.indicator!=='heat');
  let hidden=new Set();try{hidden=new Set(JSON.parse(localStorage.getItem(HID)||'[]'))}catch{}
  const save=()=>{try{localStorage.setItem(HID,JSON.stringify([...hidden]))}catch{}};
  const eye=on=>svg('<path d="'+(on?'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6':'M3 3l18 18 M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.1 3.9 M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4')+'"/>',14);
  const gear=svg('<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.2 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.8H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',14);
  const render=()=>{const list=rows().filter(r=>r.dataset.active==='true'||hidden.has(r.dataset.indicator));
    for(const r of rows())if(r.dataset.active==='true')hidden.delete(r.dataset.indicator);
    box.hidden=!list.length;box.innerHTML='';
    for(const r of list){const k=r.dataset.indicator,name=r.querySelector('strong')?.textContent||k,off=r.dataset.active!=='true';
      const c=el('div',{class:'zen-chip'+(off?' off':''),'data-ind':k});c.innerHTML=`<span class="zc-name"></span><button type="button" data-a="eye" title="${off?tr('Show','Arată'):tr('Hide','Ascunde')}" aria-label="${off?tr('Show','Arată'):tr('Hide','Ascunde')} ${name}">${eye(!off)}</button>${$('indSettings-'+k)?`<button type="button" data-a="cfg" title="${tr('Settings','Setări')}" aria-label="${tr('Settings','Setări')} ${name}">${gear}</button>`:''}<button type="button" data-a="del" title="${tr('Remove','Elimină')}" aria-label="${tr('Remove','Elimină')} ${name}">×</button>`;
      c.querySelector('.zc-name').textContent=name;box.append(c)}};
  box.addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const k=b.closest('[data-ind]').dataset.ind,row=document.querySelector(`#indicatorList [data-indicator="${k}"]`),on=row?.dataset.active==='true';
    if(b.dataset.a==='cfg'){$('indSettings-'+k)?.click();return}
    if(b.dataset.a==='eye'){if(on){hidden.add(k);save();$('indRemove-'+k)?.click()}else{hidden.delete(k);save();$('indAdd-'+k)?.click()}}
    else{hidden.delete(k);save();if(on)$('indRemove-'+k)?.click()}
    setTimeout(render,0)});
  const mo=new MutationObserver(()=>{clearTimeout(mo.t);mo.t=setTimeout(render,30)});
  for(const r of rows())mo.observe(r,{attributes:true,attributeFilter:['data-active']});
  // gallery look for the catalog: category tabs built from what the catalog already lists
  const cat=$('indicatorCatalog');if(cat){cat.classList.add('zen-gallery');const G=[['all',tr('All','Toate')],['flow',tr('Order flow','Order flow'),['foot','dom','cvd','big','deltabar','stacked','absorption','exhaustion','auctions','divergence','velocity']],['vwap','VWAP / Profile',['daily','avwap','rangevp','envelope','dpoc']],['liq',tr('Liquidity','Lichiditate'),['zones','intelligence','sweep','fvg']],['time',tr('Sessions','Sesiuni'),['sessions']]];
    const list=$('indicatorList'),tabs=el('div',{class:'zen-gtabs',role:'tablist'});let cur='all';
    const apply=()=>{const g=G.find(x=>x[0]===cur);for(const r of rows())r.hidden=!!g[2]&&!g[2].includes(r.dataset.indicator);tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.g===cur)))};
    for(const [k,label] of G){const b=el('button',{type:'button',role:'tab','data-g':k});b.textContent=label;b.onclick=()=>{cur=k;apply()};tabs.append(b)}
    list?.before(tabs);apply()}
  render()}
function toggleTools(on){const r=$('zenTools');if(!r)return;on=on??r.hidden;r.hidden=!on;document.body.classList.toggle('zen-tools',on);$('zenDockDraw')?.setAttribute('aria-pressed',String(on));try{localStorage.setItem('zafa-zen-tools',on?'1':'')}catch{}window.dispatchEvent(new Event('resize'))}
function toggleTheme(on){const t=$('zenTheme');if(!t)return;on=on??t.hidden;t.hidden=!on;$('zenDockTheme')?.setAttribute('aria-pressed',String(on))}
// live symbol + price in the header, with a short flash on each change
let lastPx=null,lastSym='';
function tick(){const t=T();if(t){const off=$('zenOffline');if(off)off.hidden=!String(t.symbol||'').startsWith('rt:');const ms=$('marketSelect');if(ms&&t.symbol&&ms.value!==t.symbol&&document.activeElement!==ms)ms.value=t.symbol;const s=String(t.symbol||'').replace(/^(rt|ct):/,'');if(s!==lastSym){lastSym=s;$('zenSym').textContent=s;lastPx=null;$('zenPx').textContent='—'}const c=t.rtContract;$('zenChg').textContent=c?c.symbol||'':'';const l=t.last();if(l&&l.p>0&&l.p!==lastPx){const px=$('zenPx'),sym=px.parentElement;if(lastPx!=null){const up=l.p>lastPx;px.className='zen-px '+(up?'up':'down');sym.classList.remove('flash-up','flash-down');void sym.offsetWidth;sym.classList.add(up?'flash-up':'flash-down')}{const d=t.ctContract?.digits??2;px.textContent=l.p.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})}lastPx=l.p}}setTimeout(tick,250)}
// the page starts veiled (body.zen without .zen-ready) so the old layout never flashes; unveil once the shell is built
const start=()=>{try{build()}finally{requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('zen-ready')))}};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
