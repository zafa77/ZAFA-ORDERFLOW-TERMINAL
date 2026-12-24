// cTrader on the public site, without ZAFA Bridge: sign in at cTrader, then quotes and candles come through zafaterminal.com/api/ctrader.
// View only: this page never holds the cTrader token (it is in an encrypted cookie that scripts cannot read) and cannot send orders to cTrader.
// Trading on these markets is Paper. On the local platform (served by the bridge) this file does nothing.
(()=>{'use strict';
const local=!!document.querySelector('meta[name="zafa-bridge"]'),PANE=/[?&]pane=([0-3])(&|$)/.exec(location.search)&&window.parent!==window?RegExp.$1:null;
if(local){window.ZafaCtWeb=null;return}
const SITE='https://zafaterminal.com',HERE=location.hostname==='zafaterminal.com',API='/api/ctrader',SCALE=100000;
const L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,T=()=>window.ZafaTerminal||null,$=id=>document.getElementById(id);
const get=k=>{try{return localStorage.getItem(k)}catch{return null}},put=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
const ON='zafa-ct-web',ACCOUNT='zafa-ct-web-account',PICKS='zafa-ct-web-picks',LAST='zafa-ct-web-last'+(PANE?'-'+PANE:'');
// the broker's own symbol names differ, so each market lists the names it is known by
const POPULAR=[['EURUSD'],['GBPUSD'],['USDJPY'],['AUDUSD'],['USDCAD'],['USDCHF'],['NZDUSD'],['EURGBP'],['EURJPY'],['GBPJPY'],['US500','SPX500','US500.cash','USA500'],['NAS100','USTEC','US100','US100.cash','USA100'],['US30','DJ30','US30.cash','USA30'],['US2000','RUSS2000'],['GER40','DE40','GER40.cash','DAX40'],['UK100','FTSE100'],['FRA40','F40'],['EU50','EUSTX50','STOXX50'],['JP225','JPN225'],['XAUUSD','GOLD'],['XAGUSD','SILVER'],['XTIUSD','USOIL','WTI','SpotCrude'],['XBRUSD','UKOIL','BRENT','SpotBrent'],['XNGUSD','NATGAS']];
const round=(v,d)=>Number(Number(v).toFixed(Math.max(0,Math.min(10,d))));
const WHY={auth:()=>L('The cTrader sign-in has ended. Connect again.','Conectarea la cTrader a expirat. Conectează-te din nou.'),config:()=>L('cTrader does not accept ZAFA right now. Try again later.','cTrader nu acceptă ZAFA acum. Încearcă mai târziu.'),no_accounts:()=>L('No trading account was shared. Connect again and tick at least one account.','Nu ai permis niciun cont. Conectează-te din nou și bifează cel puțin un cont.'),
  busy:()=>L('Too many people are connected right now. Trying again…','Sunt prea mulți oameni conectați acum. Reîncerc…'),too_many_tabs:()=>L('ZAFA is open in too many tabs. Close one.','ZAFA e deschis în prea multe file. Închide una.'),too_many_markets:()=>L('Too many cTrader markets open at once.','Prea multe piețe cTrader deschise deodată.'),timeout:()=>L('cTrader did not answer in time.','cTrader nu a răspuns la timp.')};
const why=c=>(WHY[c]||(()=>L('No connection to cTrader. Trying again…','Fără legătură cu cTrader. Reîncerc…')))();
const RESULT={cancelled:()=>L('cTrader was not connected: the permission was not given.','cTrader nu s-a conectat: permisiunea nu a fost dată.'),expired:()=>L('The sign-in took too long or was started elsewhere. Try again.','Conectarea a durat prea mult sau a început din altă parte. Încearcă din nou.'),refused:()=>L('cTrader refused the sign-in. Try again.','cTrader a refuzat conectarea. Încearcă din nou.'),config:()=>L('The cTrader connection is not open yet.','Conectarea cTrader nu e deschisă încă.')};

let host=null,ws=null,seq=0,state='off',configured=null,info=null,tries=0,timer=null,first=false,note='';
const pending=new Map(),byId=new Map(),byName=new Map(),details=new Map(),spots=new Map();
const setState=(s,n='')=>{state=s;note=n;paint()};

// ---------------------------------------------------------------- the relay
async function status(){const r=await fetch(API+'/status',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error('status '+r.status);const s=await r.json();configured=!!s.configured;return s}
function call(op,p={}){return new Promise((res,rej)=>{if(ws?.readyState!==1){rej(Error(why('lost')));return}const id=++seq,t=setTimeout(()=>{pending.delete(id);rej(Error(why('timeout')))},20000);pending.set(id,{res,rej,t});ws.send(JSON.stringify({...p,op,id}))})}
function dropPending(){for(const p of pending.values()){clearTimeout(p.t);p.rej(Error(why('lost')))}pending.clear()}
function later(){clearTimeout(timer);timer=setTimeout(start,Math.min(30000,1500*2**Math.min(5,tries++)))}
async function start(){clearTimeout(timer);if(!HERE||!host||ws)return;setState('connecting',note);
  let s;try{s=await status()}catch{setState('connecting',why('lost'));later();return}
  if(!s.connected){over(get(ON)?why('auth'):'');return}
  const account=get(ACCOUNT)||'',sock=new WebSocket('wss://'+location.host+API+'/ws'+(/^\d+$/.test(account)?'?account='+account:''));ws=sock;let bye='';
  sock.onmessage=e=>{if(ws!==sock)return;let m;try{m=JSON.parse(e.data)}catch{return}
    if(m.id!=null){const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.t);m.ok?p.res(m.result):p.rej(Error(why(m.error)))}return}
    if(m.ev==='spot')spot(m);else if(m.ev==='ready'){info=m;ready(sock)}else if(m.ev==='bye')bye=m.code};
  sock.onclose=()=>{if(ws!==sock)return;ws=null;dropPending();if(bye==='auth'||bye==='no_accounts'||bye==='config'){over(why(bye));return}
    setState('connecting',why(bye||'lost'));host.bridge.ct.logged=false;host.bridge.ct.cur?.h.error?.(L('reconnecting…','reconectare…'));later()}}
// signed out: the cTrader markets leave the list and the chart goes back to a public market
function over(text){const was=!!info;put(ON,null);info=null;byId.clear();byName.clear();details.clear();spots.clear();const s=ws;ws=null;s?.close();dropPending();
  if(host.bridge.ct.logged||was){host.bridge.ct.logged=true;host.bridge.event('ct.status',{state:'logged-out'})}setState('out',text)}
async function ready(sock){try{const list=await call('symbols');if(ws!==sock)return;byId.clear();byName.clear();details.clear();spots.clear();for(const [id,name,description] of list){const x={id,name,description};byId.set(id,x);byName.set(name.toUpperCase(),x)}
    tries=0;put(ON,'1');setState('on');const seen=new Set(),popular=[],add=n=>{const x=byName.get(String(n).toUpperCase());if(x&&!seen.has(x.id)){seen.add(x.id);popular.push({name:x.name,description:x.description});return true}return false};
    for(const names of POPULAR)names.some(add);const last=get(LAST)||'';for(const n of picks())add(n);if(last.startsWith('ct:'))add(last.slice(3));
    host.bridge.ctAdopt({env:info.env,accounts:[],popular});if(host.bridge.ct.cur)host.bridge.ctStart();
    const go=first?'ct:'+(popular[0]?.name||''):last;if(first)host.toast(L('cTrader connected. Forex, indices and metals are in the market list.','cTrader e conectat. Forex, indici și metale sunt în lista de piețe.'));first=false;
    if(go.startsWith('ct:')&&go.length>3)when(()=>T()?.addCTMarkets&&$('marketSelect').querySelector('optgroup[data-ct]'),()=>{if(!String(T().symbol).startsWith('ct:'))T().switchMarket(go)})}
  catch(e){if(ws===sock)sock.close()}}
const when=(ok,fn,n=0)=>{if(ok())fn();else if(n<100)setTimeout(()=>when(ok,fn,n+1),150)};
const picks=()=>{try{const v=JSON.parse(get(PICKS)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,40):[]}catch{return []}};
function spot(m){const x=byId.get(m.s),d=details.get(m.s);if(!x||!d)return;const px=v=>v==null?null:round(v/SCALE,d.digits),prev=spots.get(m.s),bid=px(m.b),ask=px(m.a),symbol='ct:'+x.name;spots.set(m.s,bid);
  host.bridge.event('bbo',{symbol,exchange:'cTrader',bid,ask,t:m.t});
  // CFDs have no public trade prints: each bid change is one tick, as on the local platform
  if(m.bid&&bid>0)host.bridge.event('trade',{symbol,exchange:'cTrader',p:bid,q:1,side:prev!=null&&bid<prev?'sell':'buy',t:m.t,tick:true})}
const symbolOf=name=>{const x=byName.get(String(name).toUpperCase());if(!x)throw Error(L('This market is not offered by your broker: ','Brokerul tău nu oferă piața: ')+name);return x};
async function detail(x){if(!details.has(x.id)){const r=await call('detail',{s:x.id}),lot=r.lotSize;details.set(x.id,{digits:r.digits,tick:round(10**-r.digits,r.digits),units:lot/100,min:(r.min??lot)/lot,step:(r.step??lot)/lot,max:r.max!=null?r.max/lot:null})}return details.get(x.id)}
// the same requests the trade panel sends to ZAFA Bridge; anything that would trade does not exist here
const ops={
  async ctSubscribe({name}){const x=symbolOf(name),d=await detail(x);spots.delete(x.id);await call('sub',{s:x.id});return {symbol:'ct:'+x.name,name:x.name,description:x.description,exchange:'cTrader',tick:d.tick,digits:d.digits,pv:d.units,lotUnits:d.units,minLots:d.min,stepLots:d.step,maxLots:d.max}},
  async ctUnsubscribe({name}){await call('unsub',{s:symbolOf(name).id});return true},
  async ctBars({name,minutes,from,to}){const x=symbolOf(name),d=await detail(x),px=v=>round(v/SCALE,d.digits);const rows=await call('bars',{s:x.id,minutes,from:Math.floor(from*1000),to:Math.floor(to*1000)});return rows.map(([t,o,h,l,c,v])=>({t:t*60000,o:px(o),h:px(h),l:px(l),c:px(c),v,n:v})).filter(b=>b.l>0).sort((a,b)=>a.t-b.t)},
  async ctSearch({q}){q=String(q||'').toUpperCase().replace(/[\s/]/g,'');const out=[];if(q)for(const x of byName.values())if(x.name.toUpperCase().includes(q)||x.description.toUpperCase().replace(/[\s/]/g,'').includes(q)){out.push(x);if(out.length>=30)break}return out}
};

// ---------------------------------------------------------------- the Connections window
let dlg=null;
function build(){if(dlg||PANE)return;dlg=document.createElement('dialog');dlg.id='cwDialog';dlg.className='cw';dlg.setAttribute('aria-labelledby','cwTitle');
  dlg.innerHTML=`<div class="cw-head"><b id="cwTitle">${L('Connect your data','Conectează-ți datele')}</b><button type="button" id="cwClose" aria-label="${L('Close','Închide')}">✕</button></div>
<section class="cw-card" aria-labelledby="cwCt"><div class="cw-row"><div><b id="cwCt">cTrader</b><small>${L('Forex, indices, gold, oil','Forex, indici, aur, petrol')}</small></div><em id="cwBadge"></em></div>
<div id="cwOut"><p>${L('Sign in at cTrader with your own account. A free demo account from any cTrader broker works too.','Te loghezi la cTrader cu contul tău. Merge și un cont demo gratuit, de la orice broker cu cTrader.')}</p><a class="cw-go" id="cwGo" href="${HERE?API+'/login':SITE+'/terminal?ct=open'}">${L('Connect cTrader','Conectează cTrader')}</a>
<p class="cw-fine">${L('By continuing you allow ZAFA to read quotes and candles through your account. View only: ZAFA cannot place orders and does not see your password.','Continuând, permiți ca ZAFA să citească prețuri și lumânări prin contul tău. Doar vizualizare: ZAFA nu poate plasa ordine și nu îți vede parola.')} <a href="./privacy.html">${L('Privacy','Confidențialitate')}</a></p></div>
<div id="cwIn" hidden><label id="cwAccRow">${L('Account','Cont')} <select id="cwAcc"></select></label><label>${L('Find a market','Caută o piață')} <input id="cwFind" type="search" autocomplete="off" spellcheck="false" placeholder="EURCHF, DAX, Apple…"></label><div id="cwList" class="cw-list"></div>
<p class="cw-fine">${L('Prices come from your broker and are for you only. Orders on these markets are Paper.','Prețurile vin de la brokerul tău și sunt doar pentru tine. Ordinele pe aceste piețe sunt Paper.')}</p><button type="button" id="cwLeave">${L('Disconnect','Deconectează')}</button></div>
<p id="cwNote" class="cw-note" role="status" hidden></p></section>
<section id="cwTd"></section>
<section class="cw-card" aria-labelledby="cwRt"><div class="cw-row"><div><b id="cwRt">Rithmic</b><small>${L('CME futures: NQ, ES, GC, CL','Futures CME: NQ, ES, GC, CL')}</small></div><em class="soon">${L('Not open yet','Nu e deschis încă')}</em></div>
<p>${L('Futures through your own Rithmic account are not available to visitors yet. They will use a small program on your computer, so your Rithmic password never reaches this site.','Futures prin contul tău Rithmic nu sunt disponibile încă pentru vizitatori. Vor merge printr-un program mic de pe calculatorul tău, așa că parola Rithmic nu ajunge pe acest site.')}</p></section>`;
  document.body.append(dlg);if(window.ZafaTwelve?.card)ZafaTwelve.card($('cwTd'));else $('cwTd').remove();$('cwClose').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  $('cwGo').addEventListener('click',e=>{if(HERE&&!configured)e.preventDefault()});
  $('cwLeave').onclick=async()=>{try{await fetch(API+'/logout',{method:'POST',credentials:'same-origin'})}catch{setNote(L('No connection. Try again.','Fără conexiune. Încearcă din nou.'));return}put(ACCOUNT,null);over(L('Disconnected. To withdraw the permission completely, remove ZAFA Terminal in your cTrader ID settings.','Deconectat. Ca să retragi complet permisiunea, scoate ZAFA Terminal din setările contului cTrader ID.'))};
  $('cwAcc').onchange=()=>{put(ACCOUNT,$('cwAcc').value);const s=ws;ws=null;s?.close();dropPending();host.bridge.ct.logged=false;tries=0;start()};
  let wait;$('cwFind').oninput=()=>{clearTimeout(wait);wait=setTimeout(async()=>{const q=$('cwFind').value.trim(),box=$('cwList');box.textContent='';if(!q)return;const list=await ops.ctSearch({q});if(!list.length){box.textContent=L('Nothing found at your broker.','Nu am găsit nimic la brokerul tău.');return}
    for(const x of list){const b=document.createElement('button');b.type='button';const n=document.createElement('b'),d=document.createElement('span');n.textContent=x.name;d.textContent=x.description;b.append(n,d);b.onclick=()=>choose(x);box.append(b)}},120)}}
function choose(x){const p=picks().filter(n=>n!==x.name);p.push(x.name);put(PICKS,JSON.stringify(p.slice(-40)));T()?.addCTMarkets([{name:x.name,description:x.description}]);if(T()?.symbol==='ct:'+x.name||T()?.switchMarket('ct:'+x.name))dlg.close()}
const setNote=t=>{note=t;paint()};
function paint(){if(dlg){const on=state==='on',soon=HERE&&configured===false;$('cwOut').hidden=on;$('cwIn').hidden=!on;$('cwBadge').textContent=on?L('Connected','Conectat'):state==='connecting'?L('Connecting…','Se conectează…'):soon?L('Available soon','Disponibil în curând'):'';$('cwBadge').className=on?'on':soon?'soon':'';
    $('cwGo').setAttribute('aria-disabled',String(HERE&&!configured));$('cwNote').textContent=note;$('cwNote').hidden=!note;
    if(on&&info){const sel=$('cwAcc');sel.textContent='';for(const a of info.accounts){const o=document.createElement('option');o.value=a.id;o.textContent=a.broker+' · '+a.login+' · '+(a.live?'Live':'Demo');sel.append(o)}sel.value=info.account;$('cwAccRow').hidden=info.accounts.length<2}}
  const b=$('cwOpen');if(b){b.classList.toggle('on',state==='on');b.textContent=state==='on'?'cTrader':L('Connect data','Conectează date');b.title=L('Connect cTrader or Twelve Data for forex, gold, indices and shares','Conectează cTrader sau Twelve Data pentru forex, aur, indici și acțiuni')}
  const o=document.querySelector('#marketSelect optgroup[data-cw]');if(o){const h=state==='on';o.hidden=h;o.disabled=h}}
function open(){build();if(!dlg)return;window.ZafaTwelve?.sync?.();paint();if(!dlg.open)dlg.showModal();if(HERE&&state!=='on'&&state!=='connecting'){status().then(paint,()=>{configured=null;setNote(L('The cTrader service does not answer. Try again in a minute.','Serviciul cTrader nu răspunde. Încearcă peste un minut.'))})}}
// forex and indices are offered where people look for them: in the market list
function entry(){const sel=$('marketSelect');if(!sel||PANE||sel.querySelector('optgroup[data-cw]'))return;const g=document.createElement('optgroup');g.label=L('Forex · indices · gold','Forex · indici · aur');g.dataset.cw='1';const o=document.createElement('option');o.value='connect:ctrader';o.textContent=L('Connect cTrader…','Conectează cTrader…');g.append(o);sel.append(g);
  sel.addEventListener('change',e=>{if(sel.value!=='connect:ctrader')return;e.stopImmediatePropagation();sel.value=T()?.symbol||'';open()},true)}

window.ZafaCtWeb={req:(op,d)=>ops[op]?ops[op](d||{}):Promise.reject(Error(L('Orders on cTrader are not available on the site.','Ordinele pe cTrader nu sunt disponibile pe site.'))),open,get state(){return state},
  // called once by the trade panel
  attach(h){host=h;entry();const q=new URLSearchParams(location.search),r=q.get('ct');
    if(r!=null&&!PANE){q.delete('ct');history.replaceState(null,'',location.pathname+(q.size?'?'+q:'')+location.hash);if(r==='connected'){first=true;put(ON,'1')}else{build();if(RESULT[r])note=RESULT[r]();open()}}
    addEventListener('pagehide',()=>{const s=T()?.symbol;if(s&&(state==='on'||state==='connecting'))put(LAST,s)});
    if(HERE&&get(ON))start();else paint()}};
})();
