// ZAFA multi-chart view: 2 to 4 ZAFA charts side by side. Each chart is the regular terminal page in chart-only mode
// (terminal.html?pane=N), with its own market, timeframe and indicators. Charts in the same link group (A or B) follow a
// market change made in any of them; the crosshair time is shared by all charts. Nothing here talks to the network.
// Replay: a candle chosen on any chart takes all of them back to its close; this page owns the one clock they follow.
(()=>{'use strict';
const $=id=>document.getElementById(id),tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const KEY='zafa-multi-v1',G=['A','B','-'];
const LAYOUTS=[['2h',2,'<rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/>',tr('2 side by side','2 alăturate')],
  ['2v',2,'<rect x="3" y="3" width="18" height="8" rx="1"/><rect x="3" y="13" width="18" height="8" rx="1"/>',tr('2 stacked','2 suprapuse')],
  ['3',3,'<rect x="3" y="3" width="10" height="18" rx="1"/><rect x="15" y="3" width="6" height="8" rx="1"/><rect x="15" y="13" width="6" height="8" rx="1"/>',tr('1 large + 2','1 mare + 2')],
  ['4',4,'<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',tr('2 × 2','2 × 2')]];
const svg=d=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'+d+'</svg>';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??f}catch{return f}};
let st=read(KEY,{});if(!LAYOUTS.some(l=>l[0]===st.layout))st.layout='4';if(!Array.isArray(st.groups))st.groups=[];for(let i=0;i<4;i++)if(!G.includes(st.groups[i]))st.groups[i]='A';
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}};
// first time: every chart starts on the market last used in the main terminal, at 1m, 5m, 15m and 1h
const main=read('zafa-workspace-v1',{}),startMarket=typeof main?.market==='string'?main.market:'',TFS=[1,5,15,60];
const panes=[];// {cell,frame,label,link,symbol}
try{const t=read('zafa-zen-theme-v1',{}),r=document.documentElement.style;if(/^#[0-9a-f]{6}$/i.test(t.bg||''))r.setProperty('--bg',t.bg);if(/^#[0-9a-f]{6}$/i.test(t.accent||''))r.setProperty('--accent',t.accent)}catch{}
$('mcBack').textContent='← '+tr('Terminal','Terminal');
const NOTE=$('mcNote').textContent=tr('Charts with the same letter switch market together; the crosshair time is shared. Double-click a chart bar to enlarge it. Orders are placed from the main terminal.','Graficele cu aceeași literă schimbă piața împreună; ora crucii e comună. Dublu click pe bara unui grafic îl mărește. Ordinele se trimit din terminalul principal.');
function linkTitle(g){return g==='-'?tr('Not linked: this chart keeps its own market','Nelegat: graficul își păstrează piața'):tr('Link group ','Grup de legătură ')+g+tr(': follows market changes of the other '+g+' charts',': urmează schimbarea pieței din celelalte grafice '+g)}
function makePane(i){const cell=document.createElement('section');cell.className='mc-cell';
  cell.innerHTML='<div class="mc-bar"><span class="mc-n">'+(i+1)+'</span><b class="mc-label">…</b><span class="sp"></span><button type="button" class="mc-link"></button><button type="button" class="mc-max" title="'+tr('Enlarge / restore','Mărește / revino')+'">⤢</button></div>';
  const frame=document.createElement('iframe');frame.title=tr('Chart ','Graficul ')+(i+1);
  frame.src='./terminal.html?pane='+i+(startMarket?'&m='+encodeURIComponent(startMarket):'')+'&tf='+TFS[i];cell.append(frame);
  const p={cell,frame,label:cell.querySelector('.mc-label'),link:cell.querySelector('.mc-link'),symbol:null};
  const paint=()=>{const g=st.groups[i];p.link.dataset.g=g;p.link.textContent=g==='-'?'—':g;p.link.title=linkTitle(g)};paint();
  p.link.onclick=()=>{st.groups[i]=G[(G.indexOf(st.groups[i])+1)%G.length];save();paint()};
  const max=()=>{const on=!cell.classList.contains('max');for(const q of panes)q.cell.classList.remove('max');cell.classList.toggle('max',on);$('mcGrid').classList.toggle('has-max',on)};
  cell.querySelector('.mc-max').onclick=max;cell.querySelector('.mc-bar').ondblclick=e=>{if(e.target.closest('button'))return;max()};
  return p}
function layout(id){const L=LAYOUTS.find(l=>l[0]===id)||LAYOUTS[3];st.layout=L[0];save();const grid=$('mcGrid');grid.className='l-'+L[0];
  while(panes.length<L[1]){const p=makePane(panes.length);panes.push(p);grid.append(p.cell)}
  while(panes.length>L[1]){const p=panes.pop();p.frame.src='about:blank';p.cell.remove()}
  if(rp.on)replayTick()
  for(const b of $('mcLayouts').children)b.setAttribute('aria-pressed',String(b.dataset.l===L[0]));owners()}
for(const [id,,icon,name] of LAYOUTS){const b=document.createElement('button');b.type='button';b.dataset.l=id;b.title=name;b.setAttribute('aria-label',name);b.innerHTML=svg(icon);b.onclick=()=>layout(id);$('mcLayouts').append(b)}
// ---- replay of all charts on one clock
const R=window.ZafaCandleReplay,rp={on:false,pick:false,clock:0,playing:false,timer:0};
const send=(p,m)=>{try{p.frame.contentWindow?.postMessage(m,location.origin)}catch{}},all=m=>panes.forEach(p=>send(p,m));
const stamp=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Bucharest',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t).replace(',','')+' RO';
$('mcReplay').textContent='▶ Replay';$('mcReplay').title=tr('Go back to a candle and play all charts together','Întoarce-te la o lumânare și rulează toate graficele împreună');
$('mcStep').textContent='+1';$('mcStep').title=tr('Next candle close on any chart','Următoarea închidere de lumânare de pe oricare grafic');$('mcPick').textContent=tr('Other candle','Altă lumânare');$('mcExit').textContent=tr('Back to live','Înapoi la live');$('mcSpeed').title=tr('Candles per second, on the smallest timeframe','Lumânări pe secundă, pe cel mai mic timeframe');$('mcSpeed').setAttribute('aria-label',tr('Replay speed','Viteza replay-ului'));
function replayUI(text){$('mcReplay').hidden=rp.on;$('mcReplay').setAttribute('aria-pressed',String(rp.pick));$('mcRun').hidden=!rp.on;$('mcNote').hidden=rp.on&&!rp.pick;$('mcNote').textContent=rp.pick?tr('Click the candle to start from, on any chart. Esc cancels.','Apasă pe orice grafic lumânarea de la care începi. Esc anulează.'):NOTE;document.body.classList.toggle('mc-replaying',rp.on);
  $('mcPlay').textContent=rp.playing?'❚❚':'▶';$('mcPlay').setAttribute('aria-label',rp.playing?tr('Pause','Pauză'):tr('Play','Pornește'));$('mcTime').textContent=stamp(rp.clock)+(text?' · '+text:'')}
function replayPick(on){rp.pick=on;if(on)rp.playing=false;all({zafa:'replayPick',on});replayUI()}
function replayStart(clock){rp.on=true;rp.playing=false;rp.clock=clock;for(const p of panes)p.replay=null;replayPick(false);all({zafa:'replayStart',clock});replayUI(tr('loading','se încarcă'))}
function replayStop(){rp.on=rp.playing=rp.pick=false;for(const p of panes)p.replay=null;all({zafa:'replayStop'});replayUI()}
const replayNext=()=>R.nextClock(panes.map(p=>p.replay),rp.clock);
function replayTick(){const n=replayNext();if(n.end)rp.playing=false;replayUI(n.wait?tr('loading','se încarcă'):n.end?tr('end','sfârșit'):'');return n}
function replayStep(){if(!rp.on)return;const n=replayNext();if(n.wait)return;if(n.end){replayTick();return}rp.clock=n.clock;all({zafa:'replaySet',clock:n.clock});replayUI()}
function replayRun(){clearTimeout(rp.timer);if(!rp.playing)return;replayStep();rp.timer=setTimeout(replayRun,1000/(Number($('mcSpeed').value)||1))}
function replayMessage(p,d){if(d.zafa==='replayPicked'&&Number.isFinite(d.clock))replayStart(d.clock);else if(d.zafa==='replayPickOff')replayPick(false);else if(d.zafa==='replayState'&&rp.on){p.replay={clock:Number(d.clock),next:d.next===null?null:Number(d.next),state:String(d.state)};
  // a chart that was still loading when the clock moved is brought to the current time
  if(p.replay.state!=='error'&&p.replay.clock<rp.clock&&p.replay.clock>0)send(p,{zafa:'replaySet',clock:rp.clock});if(!rp.playing||replayNext().end)replayTick()}}
$('mcReplay').onclick=()=>replayPick(!rp.pick);$('mcPick').onclick=()=>replayPick(!rp.pick);$('mcExit').onclick=replayStop;$('mcStep').onclick=()=>{rp.playing=false;replayStep()};$('mcPlay').onclick=()=>{rp.playing=!rp.playing&&!replayNext().end;replayUI();replayRun()};
// alerts: only the first chart showing a market checks that market's alerts, so one alert sounds once
function owners(){const seen=new Set();for(const p of panes){const on=!!p.symbol&&!seen.has(p.symbol);if(p.symbol)seen.add(p.symbol);try{p.frame.contentWindow?.postMessage({zafa:'alerts',on},location.origin)}catch{}}}
addEventListener('message',e=>{if(e.origin!==location.origin)return;const d=e.data||{},i=panes.findIndex(p=>p.frame.contentWindow===e.source);if(i<0)return;if(String(d.zafa).startsWith('replay')){replayMessage(panes[i],d);return}if(d.zafa!=='pane')return;const p=panes[i],prev=p.symbol;
  if(!prev){if(rp.on)send(p,{zafa:'replayStart',clock:rp.clock});else if(rp.pick)send(p,{zafa:'replayPick',on:true})}
  p.symbol=typeof d.symbol==='string'?d.symbol:null;p.label.textContent=String(d.label||'').slice(0,40);
  // a market change made in this chart (not its first report after loading) moves the other charts of its group
  const g=st.groups[i];if(prev&&p.symbol&&prev!==p.symbol&&g!=='-')panes.forEach((q,j)=>{if(j!==i&&st.groups[j]===g&&q.symbol&&q.symbol!==p.symbol)try{q.frame.contentWindow.postMessage({zafa:'setMarket',symbol:p.symbol},location.origin)}catch{}});
  owners()});
if(window.ZafaI18n?.switcher){const s=ZafaI18n.switcher();s.style.marginLeft='8px';$('mcTop').append(s)}
layout(st.layout);replayUI();
})();
