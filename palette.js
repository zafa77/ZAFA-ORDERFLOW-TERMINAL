// ZAFA quick command: Ctrl+K (Cmd+K on Mac) opens a bar that understands English and Romanian, on the site and in the platform.
// It moves around, changes the chart and opens windows. It never places, changes or closes an order.
(()=>{'use strict';
const $=id=>document.getElementById(id),RO=!!window.ZafaI18n&&ZafaI18n.lang==='ro',tr=(en,ro)=>RO?ro:en;
const term=!!$('marketSelect')&&!!$('chart'),framed=window.parent!==window,page=(location.pathname.split('/').pop()||'index').toLowerCase().replace(/(\.html)?$/,'.html');
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
// ---- instruments and timeframes, for words such as "nq 5 minute" or "aur 1h"
const SRC=window.ZafaSources,SYM=[['rt:NQ','NQ','nq nasdaq'],['rt:MNQ','MNQ','mnq micro nasdaq'],['rt:ES','ES','es sp500 s&p'],['rt:MES','MES','mes micro sp500'],['rt:YM','YM','ym dow'],['rt:MYM','MYM','mym micro dow'],['rt:RTY','RTY','rty russell'],['rt:M2K','M2K','m2k micro russell'],['rt:GC','GC','gc gold aur'],['rt:MGC','MGC','mgc micro gold aur'],['rt:CL','CL','cl oil crude petrol titei'],['rt:MCL','MCL','mcl micro oil petrol'],['us:QQQ','QQQ','qqq etf'],['QQQUSDT','QQQUSDT','qqqusdt qqq etf'],['BTCUSDT','BTCUSDT','btc btcusdt bitcoin'],['BTC','BTC','btc bitcoin'],['xyz:XYZ100','XYZ100','xyz100 nasdaq index hyperliquid'],['xyz:SP500','SP500','sp500 s&p index hyperliquid'],['xyz:GOLD','GOLD','gold aur hyperliquid'],['ETH','ETH','eth ethereum'],['SOL','SOL','sol solana']].filter(s=>SRC.open(s[0]));
const TF=[[1,'1m',tr('1 minute','1 minut')],[5,'5m',tr('5 minutes','5 minute')],[15,'15m',tr('15 minutes','15 minute')],[30,'30m',tr('30 minutes','30 de minute')],[60,'1h',tr('1 hour','1 oră')],[240,'4h',tr('4 hours','4 ore')],[1440,'1D',tr('1 day','1 zi')]],tfName=v=>TF.find(t=>t[0]===v)?.[2]||'';
function chart(sym,tf){if(!term){location.href='./terminal.html#go='+[sym||'',tf||''].join(',');return}
  if(sym&&window.ZafaTerminal&&ZafaTerminal.symbol!==sym)ZafaTerminal.switchMarket(sym);if(tf)document.querySelector(`#tfGroup [data-tf="${tf}"]`)?.click()}
function parse(q){let tf=0,rest=q.replace(/(^|\s)(\d+)\s*(minutes|minute|minut|min|m|hours|hour|ore|ora|h|days|day|zile|zi|d)?(?=\s|$)/,(a,b,n,u)=>{const v=Number(n)*(!u||u[0]==='m'?1:/^(h|o)/.test(u)?60:1440);if(!TF.some(t=>t[0]===v))return a;tf=v;return ' '}).trim();
  const w=rest.split(' ').filter(x=>x&&!/^(pe|la|de|on|the|chart|grafic|graficul|deschide|open|show|arata)$/.test(x));if(!w.length)return tf&&/\d\s*[a-z]/.test(q)?[{tf}]:[];
  return SYM.filter(s=>{const k=s[2].split(' ');return w.every(x=>k.some(y=>y===x||x.length>2&&y.startsWith(x)))}).slice(0,3).map(s=>({s,tf}))}
// ---- the list
const go=u=>()=>{if(!u.startsWith('./'+page)||!u.includes('#')){location.href=u;return}const h=u.split('#')[1];if(location.hash==='#'+h)location.hash='';location.hash=h};
const press=id=>()=>$(id)?.click();
function commands(){const L=[],add=(kind,en,ro,words,run,hot)=>L.push({kind,t:tr(en,ro),k:plain(en+' '+ro+' '+words+' '+kind),run,hot});
  const cChart=tr('Chart','Grafic'),cOpen=tr('Open','Deschide'),cPage=tr('Page','Pagină'),cInd=tr('Indicator','Indicator');
  if(term){const T=window.ZafaTerminal,Z=window.ZafaTrade;
    add(cOpen,'Price alerts','Alerte de preț','alert alerta alarm alarma notification',press('alertOpen'),1);add(cOpen,'Indicators','Indicatori','study list',press('indicatorOpen'),1);
    add(cOpen,'Journal','Jurnal','trades tranzactii history istoric',()=>Z?.journal(),1);add(cOpen,'Trade panel','Panoul Trade','order ordin buy sell cumpara vinde',()=>Z?.open(true),1);add(cOpen,'Watchlist','Watchlist','instruments lista preturi',()=>Z?.watchlist());
    add(cOpen,'Chance to pass an evaluation','Șansa să trec evaluarea','monte carlo strategy strategie prop firm evaluare backtest',()=>window.ZafaTerminal?.odds?.(),1);add(cOpen,'Robot (Paper)','Robot (Paper)','strategy strategie automat auto trade ninjatrader bot builder',()=>window.ZafaTerminal?.strategy?.(),1);add(cOpen,'Replay','Replay','practice exersare history',press('replayOpen'),1);add(cOpen,'Layouts','Spații de lucru','workspace layout save salveaza',press('workspaceOpen'));add(cOpen,'Chart settings','Setările graficului','appearance colors culori grid grila',press('appearanceOpen'));
    add(cChart,'Fit the chart','Încadrează graficul','zoom reset fit',press('fit'));add(cChart,'Back to the live price','Înapoi la prețul live','now acum follow',press('goLive'));add(cChart,'Clean chart on or off','Grafic curat, pornit sau oprit','hide grid ascunde grila',()=>T?.setClean(!T.clean));
    for(const [id,en,ro,w] of [['zenDockTheme','Theme and colors','Temă și culori','accent background fundal'],['zenDockDraw','Drawing tools','Unelte de desen','line linie trend fibonacci']])if($(id))add(cOpen,en,ro,w,()=>setTimeout(()=>$(id).click()));
    for(const r of document.querySelectorAll('#indicatorList .indicator-row[data-indicator]')){const k=r.dataset.indicator,n=r.querySelector('strong')?.textContent,b=$('indAdd-'+k),x=$('indRemove-'+k);if(!n||!b)continue;const on=r.dataset.active==='true';add(cInd,(on?'Remove ':'Add ')+n,(on?'Scoate ':'Adaugă ')+n,'indicator '+(r.querySelector('small')?.textContent||''),()=>(on&&x&&!x.disabled?x:b).click())}
    if(window.ZafaCtWeb)add(cChart,'Connect cTrader','Conectează cTrader','forex indices indici gold aur broker data',()=>window.ZafaCtWeb.open());for(const o of $('marketSelect').options){if(o.value==='connect:ctrader')continue;const s=SYM.find(s=>s[0]===o.value);add(cChart,s?s[1]:o.value,s?s[1]:o.value,(s?s[2]:'')+' '+o.textContent,()=>chart(o.value,0))}
  }else for(const s of SYM)add(cChart,s[1],s[1],s[2],()=>chart(s[0],0));
  for(const [v,,n] of TF)add(cChart,n,n,'timeframe interval',()=>chart('',v));
  if(!framed){
    for(const [u,en,ro,w,hot] of [['./index.html','Home','Acasă','start'],['./terminal.html','Platform','Platformă','terminal chart grafic trading alert alerta alerte journal jurnal indicators indicatori replay',1],['./evaluation.html','Will you pass the evaluation?','Trec evaluarea sau nu?','prop firm simulator challenge risk risc',1],['./index.html#game','Beat the market in 20 seconds','Bate piața în 20 de secunde','game joc play',1],['./index.html#shop','Color workshop','Atelierul de culori','theme tema colors',1],['./calendar.html','Economic calendar','Calendar economic','news stiri fed cpi nfp fomc',1],['./calendar.html#day','The day dial','Roata zilei','sessions sesiuni asia london new york ore',1],['./community.html#card','Your trader card','Cardul tău de trader','stats statistici',1],['./academy.html','Academy','Academie','lessons lectii learn invata',1],['./academy.html#daily','Today\'s exercise','Exercițiul zilei','daily lab question intrebare quiz lectie'],['./index.html#inside','What\'s inside a candle?','Ce e într-o lumânare?','footprint absorption absorbtie learn invata lectie'],['./community.html','Community','Comunitate','feedback bug idea idee'],['./multi.html','Multi-chart','Multi-grafic','several charts mai multe grafice'],['./privacy.html','Privacy','Confidențialitate','data date delete sterge'],['./terms.html','Terms','Termeni','legal']])if(!(term&&u==='./terminal.html'))add(cPage,en,ro,w,go(u),hot&&!term)}
  add(tr('Language','Limbă'),RO?'Switch to English':'Switch to Romanian',RO?'Schimbă în engleză':'Schimbă în română','language limba english engleza romanian romana',()=>window.ZafaI18n&&ZafaI18n.set(RO?'en':'ro'));
  return L}
function find(q,L){q=plain(q);if(!q)return L.filter(c=>c.hot).slice(0,9);
  const made=parse(q).map(m=>({kind:tr('Chart','Grafic'),t:[m.s&&m.s[1],m.tf&&tfName(m.tf)].filter(Boolean).join(' · '),run:()=>chart(m.s?m.s[0]:'',m.tf)})),seen=new Set(made.map(m=>m.t)),w=q.split(' ');
  const score=c=>{const t=plain(c.t);return t===q?0:t.startsWith(q)?1:w.every(x=>(' '+t).includes(' '+x))?2:w.every(x=>t.includes(x))?3:4};
  return [...made,...L.filter(c=>w.every(x=>(' '+c.k).includes(' '+x))&&!seen.has(c.t)).map((c,i)=>({c,s:score(c),i})).sort((a,b)=>a.s-b.s||a.i-b.i).map(x=>x.c)].slice(0,9)}
// ---- the window
let d=null,inp,box,all=[],hits=[],sel=0;
function build(){d=document.createElement('dialog');d.id='zafaPalette';d.setAttribute('aria-label',tr('Quick command','Comandă rapidă'));
  d.innerHTML=`<div class="zp-in"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="text" role="combobox" aria-expanded="true" aria-controls="zpList" aria-autocomplete="list" autocomplete="off" spellcheck="false" maxlength="60"><button type="button" class="zp-x">Esc</button></div><div id="zpList" role="listbox"></div>`;
  document.body.append(d);inp=d.querySelector('input');box=$('zpList');inp.placeholder=tr('Try “NQ 5 minutes” or “news”','Încearcă „NQ 5 minute” sau „știri”');inp.setAttribute('aria-label',tr('What do you want to do?','Ce vrei să faci?'));box.setAttribute('aria-label',tr('Commands','Comenzi'));d.querySelector('.zp-x').setAttribute('aria-label',tr('Close','Închide'));
  inp.addEventListener('input',()=>{sel=0;list()});
  // the platform has its own keyboard shortcuts: keys typed here must not reach them
  d.addEventListener('keydown',e=>{e.stopPropagation();const n=hits.length;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();d.close()}else if(e.key==='Escape'){e.preventDefault();d.close()}else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&n){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:n-1))%n;mark(true)}else if(e.key==='Enter'&&e.target===inp){e.preventDefault();run(sel)}});
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('.zp-x')){d.close();return}const b=e.target.closest('[data-i]');if(b)run(Number(b.dataset.i))});
  box.addEventListener('pointermove',e=>{const b=e.target.closest('[data-i]');if(b&&Number(b.dataset.i)!==sel){sel=Number(b.dataset.i);mark()}})}
function list(){hits=find(inp.value,all);box.textContent='';hits.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.tabIndex=-1;b.id='zp-'+i;b.dataset.i=i;b.setAttribute('role','option');const t=document.createElement('span'),k=document.createElement('small');t.textContent=c.t;k.textContent=c.kind;b.append(t,k);box.append(b)});
  if(!hits.length){const p=document.createElement('p');p.textContent=tr('Nothing found. Try “alert”, “gold 15m” or “calendar”.','Nu am găsit nimic. Încearcă „alertă”, „aur 15m” sau „calendar”.');box.append(p)}mark()}
function mark(keys){[...box.querySelectorAll('[data-i]')].forEach((b,i)=>{b.setAttribute('aria-selected',String(i===sel));if(i===sel&&keys)b.scrollIntoView({block:'nearest'})});if(hits.length)inp.setAttribute('aria-activedescendant','zp-'+sel);else inp.removeAttribute('aria-activedescendant')}
function run(i){const c=hits[i];if(!c)return;d.close();c.run()}
function open(){if(!d)build();if(d.open)return;all=commands();inp.value='';sel=0;list();d.showModal();inp.focus()}
window.ZafaPalette={open,find:q=>find(q,commands()).map(c=>c.t)};
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopPropagation();open()}},true);
document.addEventListener('click',e=>{if(e.target.closest('[data-palette]')){e.preventDefault();open()}});
// ---- old address: say where the site went; saved data stays reachable there, so there is no automatic redirect
function moved(){if(location.hostname!=='zafa77.github.io'||framed)return;try{if(sessionStorage.getItem('zafa-moved-seen'))return}catch{}
  const n=document.createElement('aside');n.className='zafa-moved';n.setAttribute('aria-label',tr('New address','Adresă nouă'));
  n.innerHTML='<b>'+tr('We moved to','Ne-am mutat pe')+' <a href="https://zafaterminal.com/">zafaterminal.com</a></b><span>'+(page==='privacy.html'?tr('Export your data below, then import it on the','Exportă datele de mai jos, apoi importă-le pe')+' <a href="https://zafaterminal.com/privacy">'+tr('same page there','aceeași pagină de acolo')+'</a>.':tr('Your settings and journal are saved at this address.','Setările și jurnalul sunt salvate pe adresa aceasta.')+' <a href="./privacy.html#export">'+tr('Move them','Mută-le')+'</a>')+'</span><button type="button" aria-label="'+tr('Close','Închide')+'">✕</button>';
  n.querySelector('button').onclick=()=>{try{sessionStorage.setItem('zafa-moved-seen','1')}catch{}n.remove()};document.body.append(n)}
if(document.body)moved();else addEventListener('DOMContentLoaded',moved);
// ---- links that arrive with something to do
function arrive(){let m=location.hash.match(/^#go=([A-Za-z0-9:]*),(\d*)$/);if(m&&term){window.history.replaceState(null,'',location.pathname+location.search);const s=SYM.find(x=>x[0]===m[1]),tf=Number(m[2]);chart(s?s[0]:SRC.open(m[1])?'':m[1],TF.some(t=>t[0]===tf)?tf:0);return}}
addEventListener('hashchange',arrive);if(document.readyState==='complete')arrive();else addEventListener('load',arrive);
})();
