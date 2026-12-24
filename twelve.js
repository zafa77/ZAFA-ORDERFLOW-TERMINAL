/* ZAFA · forex, gold and US shares from Twelve Data, with each user's own key (a free one works).
 * Twelve Data allowed this in writing on 24 Dec 2026 on one condition: the data goes straight from Twelve Data to the user's browser
 * and never passes through or is kept on a ZAFA server. So there is no proxy, no shared cache and no upload here: keep it that way.
 * The key stays in this browser (this tab, or this device if asked) and is sent only to Twelve Data.
 * Quotes only: no trade prints, no depth, and no volume on forex, so footprint and CVD stay empty on these markets. */
(function(root){
'use strict';
const KEY='zafa-twelve-key-v1',USE='zafa-twelve-use-v1',REST='https://api.twelvedata.com/',WSS='wss://ws.twelvedata.com/v1/quotes/price?apikey=';
const available=!root.ZafaSources||root.ZafaSources.on('twelve');
const PER_MINUTE=8,PER_DAY=800,MIN=60000;
const tr=(en,ro)=>root.ZafaI18n?root.ZafaI18n.tr(en,ro):en,pos=x=>Number.isFinite(x)&&x>0;
// digits: decimals of the price. stock: trades only in the US session
const MARKETS={'EUR/USD':{digits:5},'GBP/USD':{digits:5},'AUD/USD':{digits:5},'USD/JPY':{digits:3},'USD/CAD':{digits:5},'USD/CHF':{digits:5},'XAU/USD':{digits:2},
  QQQ:{digits:2,stock:true},SPY:{digits:2,stock:true},AAPL:{digits:2,stock:true},NVDA:{digits:2,stock:true},TSLA:{digits:2,stock:true}};
const digits=name=>MARKETS[name]?.digits??2;

// ---------------------------------------------------------------- the key
function checkKey(key){key=String(key||'').trim();return /^[A-Za-z0-9]{20,64}$/.test(key)?{key}:{error:'key'}}
const stores=()=>['sessionStorage','localStorage'].map(k=>{try{return root[k]}catch{return null}}).filter(Boolean);
function loadKey(){if(!available)return null;for(const s of stores())try{const k=checkKey(JSON.parse(s.getItem(KEY)||'null')?.key);if(!k.error)return k}catch{}return null}
function clearKey(){cache.clear();for(const s of stores())try{s.removeItem(KEY)}catch{}}
function saveKey(k,remember){clearKey();refused=false;try{root[remember?'localStorage':'sessionStorage'].setItem(KEY,JSON.stringify({key:k.key}));return true}catch{return false}}

// ---------------------------------------------------------------- requests, inside the free plan's 8 a minute
// the count is shared by all ZAFA tabs and charts of this browser; the day is the UTC day, as at Twelve Data
let own={at:[],day:'',n:0};
const today=now=>new Date(now).toISOString().slice(0,10);
function usage(now=Date.now()){let u=own;try{const v=JSON.parse(root.localStorage.getItem(USE)||'null');if(v&&Array.isArray(v.at))u=v}catch{}return {at:u.at.filter(t=>t>now-MIN&&t<=now),day:today(now),n:u.day===today(now)?Number(u.n)||0:0}}
// 0 when a request may go now, else how many ms to wait
function slot(now=Date.now()){const u=usage(now);if(u.at.length>=PER_MINUTE)return Math.max(50,u.at[u.at.length-PER_MINUTE]+MIN-now+50);u.at.push(now);u.n++;own=u;try{root.localStorage.setItem(USE,JSON.stringify(u))}catch{}return 0}
function explain(code,message){const m=String(message||''),plan=code!==401&&code!==429&&/plan|upgrade|grow|pro\b/i.test(m),e=Error(code===401?tr('Twelve Data refused the key','Twelve Data a refuzat cheia'):code===429?(/day|daily/i.test(m)?tr('Daily Twelve Data limit reached','Limita zilnică Twelve Data e atinsă'):tr('Twelve Data limit reached, wait a minute','Limita Twelve Data e atinsă, așteaptă un minut')):
  plan?tr('Your Twelve Data plan does not include this market','Planul tău Twelve Data nu include piața asta'):code===404?tr('Twelve Data does not have this market','Twelve Data nu are piața asta'):'Twelve Data '+(code||'error'));e.status=plan?402:code;if(code===401)refused=true;return e}
// refused: the saved key was not accepted; the terminal opens the key window on 401 and 403, not when only the plan is too small (402)
let refused=false;const cache=new Map();
async function rest(path,params,key=loadKey()){if(!available)throw Error(tr('Not available on this site','Indisponibil pe acest site'));if(!key)throw Error(tr('No key','Fără cheie'));
  const query=new URLSearchParams(params).toString(),hit=cache.get(path+query);if(hit&&Date.now()-hit.t<20000)return hit.d;
  for(let wait;(wait=slot())>0;)await new Promise(r=>setTimeout(r,wait));
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
  // the key goes in the address: that is a plain request the browser may send to another site without a permission round trip
  try{const r=await fetch(REST+path+'?'+query+'&apikey='+encodeURIComponent(key.key),{signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});let d=null;try{d=await r.json()}catch{}
    if(!r.ok||!d||d.status==='error'){const code=Number(d?.code)||r.status;if(code===400&&/no data/i.test(d?.message||''))return {values:[]};throw explain(code,d?.message)}
    if(cache.size>30)cache.clear();cache.set(path+query,{t:Date.now(),d});return d}finally{clearTimeout(timer)}}
// one small request that says whether the key works
const test=key=>rest('time_series',{symbol:'EUR/USD',interval:'1day',outputsize:'1',timezone:'UTC'},key);

// ---------------------------------------------------------------- candles
// 1h and 4h are joined from 30m bars, so shares (whose hours start at 9:30) fall in the chart's own UTC buckets
const FRAME={1:['1min',1],5:['5min',1],15:['15min',1],30:['30min',1],60:['30min',2],240:['30min',8],1440:['1day',1]};
const ms=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?$/.exec(String(s));return m?Date.UTC(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0)):NaN};
const stamp=t=>new Date(t).toISOString().slice(0,19).replace('T',' ');
function join(rows,minutes){const step=minutes*MIN,m=new Map(),list=(Array.isArray(rows)?rows:[]).map(r=>({at:ms(r.datetime),o:+r.open,h:+r.high,l:+r.low,c:+r.close,v:+r.volume||0})).filter(r=>pos(r.at)&&[r.o,r.h,r.l,r.c].every(pos)).sort((a,b)=>a.at-b.at);
  for(const r of list){const t=Math.floor(r.at/step)*step,b=m.get(t);if(!b)m.set(t,{t,o:r.o,h:r.h,l:r.l,c:r.c,v:r.v,n:0});else{b.h=Math.max(b.h,r.h);b.l=Math.min(b.l,r.l);b.c=r.c;b.v+=r.v}}return [...m.values()]}
// same answer as alpaca.js: rows, and sipEnd (only Alpaca has such a border, so 0)
async function bars(name,period,count,end=Date.now()){const f=FRAME[period];if(!f||!MARKETS[name])throw Error(tr('Not available','Indisponibil'));const params={symbol:name,interval:f[0],outputsize:String(Math.min(5000,Math.max(1,count*f[1]))),timezone:'UTC'};
  if(end<Date.now()-MIN)params.end_date=stamp(end);const d=await rest('time_series',params);return {rows:join(d.values,period),sipEnd:0}}

// ---------------------------------------------------------------- live prices, where the plan streams this market
function stream(name,cb){const key=loadKey();if(!key)return null;const ws=new WebSocket(WSS+encodeURIComponent(key.key));let beat=null;
  ws.onopen=()=>{ws.send(JSON.stringify({action:'subscribe',params:{symbols:name}}));beat=setInterval(()=>{if(ws.readyState===1)ws.send('{"action":"heartbeat"}');else clearInterval(beat)},10000)};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.event==='price'&&m.symbol===name){if(pos(+m.price))cb.price(+m.price)}
    else if(m.event==='subscribe-status'){if((m.success||[]).some(x=>x.symbol===name))cb.ready();else cb.refused()}};
  ws.onclose=()=>{clearInterval(beat);cb.closed()};return ws}

// ---------------------------------------------------------------- market hours (holidays not known here)
const ny=typeof Intl==='undefined'?null:new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function isOpen(name,t=Date.now()){const o=Object.fromEntries(ny.formatToParts(t).map(x=>[x.type,x.value])),m=+o.hour*60+ +o.minute,d=o.weekday;
  if(MARKETS[name]?.stock)return d!=='Sat'&&d!=='Sun'&&m>=570&&m<960;return !(d==='Sat'||d==='Fri'&&m>=1020||d==='Sun'&&m<1020)}

const api={KEY,MARKETS,digits,checkKey,loadKey,saveKey,clearKey,usage,slot,explain,ms,join,bars,stream,isOpen,openDialog:()=>{}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ZafaTwelve=api;

// ---------------------------------------------------------------- page: the card in the Connections window, the market list, the attribution line
if(typeof document==='undefined'||!document.getElementById('marketSelect'))return;
const $=id=>document.getElementById(id),T=()=>root.ZafaTerminal,PANE=/[?&]pane=[0-3](&|$)/.test(location.search)&&root.parent!==root;
const el=(tag,attrs={},...kids)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))k==='text'?e.textContent=v:e.setAttribute(k,v);e.append(...kids);return e};
let box=null,own2=null,after=null,busy=false;
const link=(href,text)=>el('a',{href,target:'_blank',rel:'noopener noreferrer',text});
function card(host){if(!available){host.remove();return}box=host;host.className='cw-card';host.setAttribute('aria-labelledby','cwTdName');
  const input=el('input',{id:'cwTdKey',type:'password',autocomplete:'off',spellcheck:'false',maxlength:'80'}),keep=el('input',{id:'cwTdKeep',type:'checkbox'});
  const go=el('button',{type:'button',class:'cw-go',id:'cwTdGo',text:tr('Connect Twelve Data','Conectează Twelve Data')}),out=el('button',{type:'button',id:'cwTdLeave',text:tr('Delete key','Șterge cheia')});
  const outside=el('div',{id:'cwTdOut'},el('p',{},tr('With your own key, also from a free account: ','Cu cheia ta, merge și cu un cont gratuit: '),link('https://twelvedata.com/register','twelvedata.com'),tr('. Copy the API key from its dashboard.','. Copiază cheia API din panoul lor.')),
    el('label',{},tr('API key','Cheie API'),input),el('label',{class:'cw-check'},keep,tr('Remember on this device','Ține minte pe acest dispozitiv')),go,
    el('p',{class:'cw-fine'},tr('The key stays in this browser and goes only to Twelve Data. ZAFA does not receive the key or the prices.','Cheia rămâne în acest browser și ajunge doar la Twelve Data. ZAFA nu primește nici cheia, nici prețurile.')));
  const inside=el('div',{id:'cwTdIn'},el('p',{},tr('Forex, gold and shares are in the market list. ','Forex, aur și acțiuni sunt în lista de piețe. '),el('span',{id:'cwTdUse'})),
    el('p',{class:'cw-fine'},tr('Prices are for you only. There is no footprint, CVD or order book here. Without a live stream on your plan, the chart updates every minute while the page is visible.','Prețurile sunt doar pentru tine. Aici nu există footprint, CVD sau registru de ordine. Dacă planul tău nu are flux live, graficul se actualizează la fiecare minut, cât pagina e vizibilă.')),out);
  host.replaceChildren(el('div',{class:'cw-row'},el('div',{},el('b',{id:'cwTdName',text:'Twelve Data'}),el('small',{text:tr('Forex, gold, US shares and ETFs','Forex, aur, acțiuni și ETF-uri din SUA')})),el('em',{id:'cwTdBadge'})),outside,inside,el('p',{id:'cwTdNote',class:'cw-note',role:'status',hidden:''}));
  go.onclick=connect;input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();connect()}});
  out.onclick=()=>{clearKey();sync();note(tr('Key deleted from this browser.','Cheia a fost ștearsă din acest browser.'));if(String(T()?.symbol).startsWith('td:'))T().switchMarket(root.ZafaSources.home())};sync()}
function note(text){const n=$('cwTdNote');if(n){n.textContent=text;n.hidden=!text}}
async function connect(){if(busy)return;const input=$('cwTdKey'),k=checkKey(input.value);if(k.error){note(tr('The key looks incomplete. Copy all of it.','Cheia pare incompletă. Copiaz-o toată.'));return}
  busy=true;$('cwTdGo').disabled=true;note(tr('Checking the key…','Verific cheia…'));
  try{await test(k)}catch(e){note(e.status?e.message:tr('Twelve Data did not answer. Try again.','Twelve Data nu a răspuns. Încearcă din nou.'));return}finally{busy=false;$('cwTdGo').disabled=false}
  if(!saveKey(k,$('cwTdKeep').checked)){note(tr('The browser blocked storage.','Browserul a blocat stocarea.'));return}
  input.value='';note('');sync();box.closest('dialog')?.close();const t=T(),f=after;after=null;if(String(t?.symbol).startsWith('td:'))(f||t.reconnect)();else t?.switchMarket('td:EUR/USD')}
// the markets can be picked only with a key; without one the list offers to connect
function sync(){const on=!!loadKey(),g=document.querySelector('#marketSelect optgroup[data-td]'),c=document.querySelector('#marketSelect optgroup[data-td-connect]');if(g&&g.disabled===on){g.disabled=g.hidden=!on}if(c&&c.disabled!==on){c.disabled=c.hidden=on}
  if(!box)return;$('cwTdOut').hidden=on;$('cwTdIn').hidden=!on;$('cwTdBadge').textContent=on?tr('Key saved','Cheie salvată'):'';$('cwTdBadge').className=on?'on':'';const n=usage().n;$('cwTdUse').textContent=tr('Requests from this browser today: ','Cereri azi din acest browser: ')+n+tr(' (the free plan has ',' (planul gratuit are ')+PER_DAY+').'}
api.card=card;api.sync=sync;
api.openDialog=f=>{if(PANE||!available)return;after=f||null;if(root.ZafaCtWeb)root.ZafaCtWeb.open();else{if(!own2){own2=el('dialog',{class:'cw','aria-label':tr('Connect your data','Conectează-ți datele')});const x=el('button',{type:'button','aria-label':tr('Close','Închide'),text:'✕'}),s=el('section');own2.append(el('div',{class:'cw-head'},el('b',{text:tr('Connect your data','Conectează-ți datele')}),x),s);x.onclick=()=>own2.close();document.body.append(own2);card(s)}if(!own2.open)own2.showModal()}
  sync();note(loadKey()?refused?tr('Twelve Data refused the saved key. Delete it and add another one.','Twelve Data a refuzat cheia salvată. Șterge-o și pune alta.'):'':tr('Add your Twelve Data key to see this market.','Adaugă cheia ta Twelve Data ca să vezi piața.'));box?.scrollIntoView({block:'nearest'});if(!loadKey())$('cwTdKey')?.focus()};
function start(){const sel=$('marketSelect');sync();
  sel.addEventListener('change',e=>{if(sel.value!=='connect:twelve')return;e.stopImmediatePropagation();sel.value=T()?.symbol||'';api.openDialog()},true);
  addEventListener('storage',e=>{if(e.key===KEY)sync()});
  // Twelve Data asks for this line wherever its data is shown
  const stack=document.querySelector('.chartstack');if(!stack)return;const bar=el('div',{id:'twelveBar',hidden:''},el('span',{},'Data provided by ',link('https://twelvedata.com','Twelve Data')));
  if(!PANE){const b=el('button',{type:'button',text:tr('Key','Cheie')});b.onclick=()=>api.openDialog();bar.append(b)}stack.append(bar);
  const show=()=>{const on=String(T()?.symbol||'').startsWith('td:');if(bar.hidden!==on)return;bar.hidden=!on;root.dispatchEvent(new Event('resize'))};show();setInterval(show,500)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})(typeof window!=='undefined'?window:globalThis);
