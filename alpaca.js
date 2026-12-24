/* ZAFA · real US ETF data (QQQ) from Alpaca's free plan. Candles: all US exchanges (SIP) once 15 minutes old, IEX for the newest ones.
 * Trades and best bid/offer: IEX only, a few percent of US volume, no depth.
 * The user's own Paper key stays in this browser (this tab, or this device if asked) and is sent only to Alpaca. Market data only: no order endpoint is used.
 * sources.js decides where this feed may run: for now only on the page served by ZAFA Bridge.
 * IEX does not publish who was the aggressor, so buy/sell is estimated from the last quote, then from the last price change. */
(function(root){
'use strict';
const KEY='zafa-alpaca-key-v1',REST='https://data.alpaca.markets/v2/stocks/',WSS='wss://stream.data.alpaca.markets/v2/iex';
const available=!root.ZafaSources||root.ZafaSources.on('alpaca');
const pos=x=>Number.isFinite(x)&&x>0,tr=(en,ro)=>root.ZafaI18n?root.ZafaI18n.tr(en,ro):en;
// Paper keys start with PK. Live keys (AK) can move money, so they are refused here.
function checkKey(id,secret){id=String(id||'').trim();secret=String(secret||'').trim();
  if(/^AK/i.test(id))return {error:'live'};if(!/^PK[A-Z0-9]{10,40}$/.test(id))return {error:'id'};if(!/^[A-Za-z0-9+/=_-]{20,120}$/.test(secret))return {error:'secret'};return {id,secret}}
const stores=()=>['sessionStorage','localStorage'].map(k=>{try{return root[k]}catch{return null}}).filter(Boolean);
function loadKey(){for(const s of stores())try{const v=JSON.parse(s.getItem(KEY)||'null'),k=v&&checkKey(v.id,v.secret);if(k&&!k.error)return k}catch{}return null}
function clearKey(){for(const s of stores())try{s.removeItem(KEY)}catch{}}
function saveKey(k,remember){clearKey();try{root[remember?'localStorage':'sessionStorage'].setItem(KEY,JSON.stringify({id:k.id,secret:k.secret}));return true}catch{return false}}
// "2026-12-22T14:30:00.123456789Z" -> ms; some browsers do not parse nanoseconds
const ms=s=>Date.parse(String(s).replace(/(\.\d{3})\d+/,'$1'));
function sideOf(p,quote,prev){if(quote&&pos(quote.bid)&&pos(quote.ask)&&quote.ask>=quote.bid){if(p>=quote.ask&&p>quote.bid)return 'buy';if(p<=quote.bid&&p<quote.ask)return 'sell';const mid=(quote.bid+quote.ask)/2;if(p>mid+1e-9)return 'buy';if(p<mid-1e-9)return 'sell'}
  if(prev&&p>prev.p)return 'buy';if(prev&&p<prev.p)return 'sell';return prev?.side||'buy'}
// joins Alpaca bars into the chart's own UTC buckets (4H and 1D bars from Alpaca follow New York time)
function bucketBars(rows,minutes){const step=minutes*60000,m=new Map();for(const r of [...rows].sort((a,b)=>ms(a.t)-ms(b.t))){const at=ms(r.t),k={o:+r.o,h:+r.h,l:+r.l,c:+r.c,v:+r.v,n:+r.n||0};if(!pos(at)||![k.o,k.h,k.l,k.c].every(pos)||!(k.v>=0))continue;const t=Math.floor(at/step)*step,b=m.get(t);
  if(!b)m.set(t,{t,...k});else{b.h=Math.max(b.h,k.h);b.l=Math.min(b.l,k.l);b.c=k.c;b.v+=k.v;b.n+=k.n}}return [...m.values()]}
const frame=p=>p>=1440?['1Day',1]:p===240?['1Hour',4]:p===60?['1Hour',1]:[p+'Min',1];
async function rest(path,params,key){if(!available)throw Error(tr('Not available on the public site','Indisponibil pe site-ul public'));const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(REST+path+'?'+new URLSearchParams({feed:'iex',...params}),{headers:{'APCA-API-KEY-ID':key.id,'APCA-API-SECRET-KEY':key.secret},signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok){const e=Error(r.status===401||r.status===403?tr('Alpaca refused the key','Alpaca a refuzat cheia'):r.status===429?tr('Alpaca limit reached, wait a minute','Limita Alpaca atinsă, așteaptă un minut'):'HTTP '+r.status);e.status=r.status;throw e}return await r.json()}finally{clearTimeout(timer)}}
// The free plan also serves full-market (SIP) history once it is 15 minutes old. So candles come from all US exchanges up to
// `sipEnd`, and only the newest minutes from IEX. Whole bars are asked for only where they are complete; the rest is joined from 1m bars.
const MIN=60000,SIP_DELAY=16*MIN;
function plan(period,count,end,now=Date.now()){const [timeframe,mult]=frame(period),base=period>=1440?1440*MIN:period===240?60*MIN:period*MIN,sipEnd=Math.min(end+1,Math.floor((now-SIP_DELAY)/MIN)*MIN),whole=Math.floor(sipEnd/base)*base;
  // at least 390 trading minutes a day; the margin covers weekends and holidays
  const days=period>=1440?count*1.6+10:count*period/390*1.6+6,out=[{feed:'sip',timeframe,start:whole-days*864e5,end:whole-1,limit:Math.min(10000,count*mult)}];
  // a US day starts at 04:00 New York: the first hours of a UTC day still belong to the evening before
  const from=period>=1440?whole+8*60*MIN:whole;if(from<sipEnd)out.push({feed:'sip',timeframe:'1Min',start:from,end:sipEnd-1,limit:2000});
  if(end>=sipEnd)out.push({feed:'iex',timeframe:'1Min',start:sipEnd,end,limit:200});return {parts:out,sipEnd}}
async function bars(sym,period,count,end=Date.now()){const key=loadKey();if(!key)throw Error(tr('No key','Fără cheie'));const get=async p=>{const d=await rest(sym+'/bars',{feed:p.feed,timeframe:p.timeframe,start:new Date(p.start).toISOString(),end:new Date(p.end).toISOString(),limit:String(p.limit),sort:'desc',adjustment:'split'},key);return Array.isArray(d?.bars)?d.bars:[]};
  const {parts,sipEnd}=plan(period,count,end);
  try{return {rows:bucketBars((await Promise.all(parts.map(get))).flat(),period),sipEnd}}
  catch(e){if(![400,403,422].includes(e.status))throw e;
    // no full-market history on this account: IEX for everything, as a visible fallback
    return {rows:bucketBars(await get({...parts[0],feed:'iex',end}),period),sipEnd:0}}}
async function trades(sym,hours=8,limit=10000){const key=loadKey();if(!key)return [];const now=Date.now(),d=await rest(sym+'/trades',{start:new Date(now-hours*36e5).toISOString(),end:new Date(now).toISOString(),limit:String(limit),sort:'desc'},key);let prev=null;
  return (Array.isArray(d?.trades)?d.trades:[]).map(x=>({t:ms(x.t),p:+x.p,q:+x.s})).filter(x=>pos(x.t)&&pos(x.p)&&pos(x.q)).sort((a,b)=>a.t-b.t).map(x=>{x.side=sideOf(x.p,null,prev);return prev=x})}
// one live stream; returns the socket so the terminal can close it like its other feeds
function stream(sym,cb){if(!available){cb.error('off');return null}const key=loadKey();if(!key){cb.error('nokey');return null}const ws=new WebSocket(WSS);let quote=null,prev=null;
  ws.onmessage=e=>{let list;try{list=JSON.parse(e.data)}catch{return}for(const m of Array.isArray(list)?list:[list]){
    if(m.T==='success'&&m.msg==='connected')ws.send(JSON.stringify({action:'auth',key:key.id,secret:key.secret}));
    else if(m.T==='success'&&m.msg==='authenticated'){ws.send(JSON.stringify({action:'subscribe',trades:[sym],quotes:[sym]}));cb.ready()}
    else if(m.T==='error'){const c=Number(m.code);cb.error(c===406?'limit':c===401||c===402?'key':'feed',String(m.msg||'').slice(0,60))}
    else if(m.S!==sym)continue;
    else if(m.T==='q'){const q={bid:+m.bp,bidSize:+m.bs,ask:+m.ap,askSize:+m.as,t:ms(m.t)};if(pos(q.bid)&&pos(q.ask)&&q.ask>=q.bid){quote=q;cb.quote(q)}}
    else if(m.T==='t'){const x={p:+m.p,q:+m.s,t:ms(m.t)};if(!pos(x.p)||!pos(x.q)||!pos(x.t))continue;x.side=sideOf(x.p,quote,prev);prev=x;cb.trade(x)}}};
  ws.onerror=()=>cb.state('CONNECTION ERROR');ws.onclose=()=>cb.closed();return ws}
// US regular session (holidays not known here): only used for the "market closed" note
const ny=typeof Intl==='undefined'?null:new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function isOpen(t=Date.now()){const o=Object.fromEntries(ny.formatToParts(t).map(x=>[x.type,x.value])),m=+o.hour*60+ +o.minute;return !['Sat','Sun'].includes(o.weekday)&&m>=570&&m<960}

let dlg=null;
function openDialog(onChange){if(!dlg){dlg=document.createElement('dialog');dlg.id='alpacaDialog';dlg.className='indicator-window';dlg.setAttribute('aria-label',tr('Alpaca key','Cheie Alpaca'));
  dlg.innerHTML='<div class="window-head"><strong>'+tr('Real QQQ · Alpaca key','QQQ real · cheia Alpaca')+'</strong><button type="button" data-x aria-label="'+tr('Close','Închide')+'">×</button></div><div class="window-body"><p class="note">'
   +tr('Free: create an Alpaca account, open Paper Trading and generate an API key. Only Paper keys (PK…) work here.','Gratuit: fă un cont Alpaca, intră la Paper Trading și generează o cheie API. Aici merg doar cheile Paper (PK…).')+' <a href="https://app.alpaca.markets/signup" target="_blank" rel="noopener noreferrer">alpaca.markets</a></p>'
   +'<label>Key ID<input data-id style="width:min(270px,58vw);max-width:none" type="text" autocomplete="off" spellcheck="false" placeholder="PK…"></label><label>Secret<input data-secret style="width:min(270px,58vw);max-width:none" type="password" autocomplete="off" spellcheck="false"></label>'
   +'<label>'+tr('Remember on this device','Ține minte pe acest dispozitiv')+'<input data-remember type="checkbox"></label><p class="note" data-msg role="status"></p><div style="display:flex;gap:8px"><button type="button" data-save>'+tr('Connect','Conectează')+'</button><button type="button" data-del>'+tr('Delete key','Șterge cheia')+'</button></div><p class="note">'
   +tr('The key stays in this browser and goes only to Alpaca. Candles older than 15 minutes cover all US exchanges. The newest minutes, footprint and CVD come from IEX only: a small part of the volume, buy/sell estimated.','Cheia rămâne în acest browser și ajunge doar la Alpaca. Lumânările mai vechi de 15 minute includ toate bursele din SUA. Ultimele minute, footprint și CVD sunt doar de pe IEX: o mică parte din volum, cu buy/sell estimat.')+'</p></div>';
  document.body.append(dlg);const q=s=>dlg.querySelector(s),msg=s=>{q('[data-msg]').textContent=s};
  q('[data-x]').onclick=()=>dlg.close();dlg.addEventListener('close',()=>{q('[data-secret]').value=''});
  q('[data-save]').onclick=()=>{const k=checkKey(q('[data-id]').value,q('[data-secret]').value);if(k.error){msg(k.error==='live'?tr('This is a live-money key. Use a Paper key (PK…).','Asta e o cheie de cont real. Folosește una Paper (PK…).'):k.error==='id'?tr('The Key ID must start with PK.','Key ID trebuie să înceapă cu PK.'):tr('The Secret looks incomplete.','Secretul pare incomplet.'));return}
    if(!saveKey(k,q('[data-remember]').checked)){msg(tr('The browser blocked storage.','Browserul a blocat stocarea.'));return}q('[data-id]').value='';dlg.close();dlg._cb?.()};
  q('[data-del]').onclick=()=>{clearKey();msg(tr('Key deleted.','Cheie ștearsă.'));dlg._cb?.()}}
 dlg._cb=onChange;if(!dlg.open)dlg.querySelector('[data-msg]').textContent=loadKey()?tr('A key is saved in this browser.','O cheie este salvată în acest browser.'):'';
 if(!dlg.open)dlg.show();const r=dlg.getBoundingClientRect();dlg.style.left=Math.max(4,(innerWidth-r.width)/2)+'px';dlg.style.top=Math.max(72,(innerHeight-r.height)/3)+'px';dlg.style.zIndex='400'}
const api={KEY,checkKey,loadKey,saveKey,clearKey,ms,sideOf,bucketBars,frame,plan,bars,trades,stream,isOpen,openDialog};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ZafaAlpaca=api;
})(typeof window!=='undefined'?window:globalThis);
