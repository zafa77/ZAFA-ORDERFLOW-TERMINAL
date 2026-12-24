/* ZAFA Trade — execution inside the ZAFA terminal, on the existing chart and DOM.
 * Paper: simulated broker (exec-core.js) on the terminal's live public prices, or on Rithmic prices when the bridge runs.
 * Live: real orders through the local ZAFA Bridge (bridge/zafa-bridge.mjs) — only when this page is served by the bridge
 * on 127.0.0.1. The public website never holds credentials and cannot reach a broker.
 */
(function(){
'use strict';
// The ticket shows no Exits (TP/SL) or auto-management section: orders go out plain, and the Buy/Sell button stays in view.
const EXITS_UI=false;
// one chart of the multi-chart grid (multi.html): data and chart lines only, no order entry
const PANE=/[?&]pane=[0-3](&|$)/.test(location.search)&&window.parent!==window,PANE_OPS=new Set(['hello','systems','subscribe','unsubscribe','mbo','bars','ticks','ctSubscribe','ctUnsubscribe','ctBars','ctSearch','ctDeals']);
const X=window.ZafaExec;if(!X)return;
const T=()=>window.ZafaTerminal||null;
const $=id=>document.getElementById(id);
const L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// messages from the simulator, the risk guard and the bridge are written in Romanian; shown in English unless RO is chosen
const MSG=[[/Cotația pare greșită \(bid\/ask departe de ultimul preț\); ordinul nu a fost trimis\./g,'Quote looks wrong (bid/ask far from the last price); order not sent.'],[/poziția era deja închisă/g,'position was already closed'],[/poziție închisă/g,'position closed'],[/Piață necunoscută\./g,'Unknown market.'],[/Contract necunoscut pentru garda de risc\./g,'Unknown contract for the risk guard.'],[/Contract necunoscut\./g,'Unknown contract.'],
 [/Tranzacționare blocată/g,'Trading locked'],[/Direcție invalidă\./g,'Invalid side.'],[/Tip de ordin invalid\./g,'Invalid order type.'],[/Cantitatea trebuie să fie un număr întreg de contracte \(minim 1\)\./g,'Quantity must be a whole number of contracts (at least 1).'],
 [/Fluxul de prețuri nu e proaspăt; ordinul nu a fost trimis\./g,'The price feed is stale; the order was not sent.'],[/Prețul live nu e proaspăt; ordinul nu a fost trimis\./g,'The live price is stale; the order was not sent.'],
 [/Limita de pierdere zilnică a fost atinsă\./g,'The daily loss limit was hit.'],[/Limita de pierdere zilnică \(([^)]*) \$\) (?:a fost )?atinsă · reia la 18:00 New York/g,'Daily loss limit ($1 $) hit · resumes at 18:00 New York'],
 [/Pragul de drawdown \(([^)]*) \$\) a fost atins/g,'Drawdown floor ($1 $) reached'],[/Contul este la pragul de drawdown\./g,'The account is at the drawdown floor.'],[/Drawdown maxim atins \(prag ([^)]*) \$\)\. Contul simulat trebuie resetat\./g,'Max drawdown reached (floor $1 $). The simulated account must be reset.'],
 [/ · până la următoarea zi de tranzacționare \(18:00 New York\)/g,' · until the next trading day (18:00 New York)'],[/Buton de oprire/g,'Kill switch'],[/STOP TOTAL/g,'KILL SWITCH'],
 [/Prețul ordinului lipsește\./g,'The order price is missing.'],[/Stop-ul este deja atins de preț; folosește market sau limit\./g,'Price has already reached the stop; use market or limit.'],[/Stop-ul este deja atins de preț\./g,'Price has already reached the stop.'],
 [/Poziția deschisă folosește alt contract \(([^)]*)\)\./g,'The open position uses another contract ($1).'],[/(?:Depășește|Ar depăși) maximul de (\d+) contracte \(inclusiv ordinele în așteptare\)\./g,'Exceeds the maximum of $1 contracts (including pending orders).'],[/Ar depăși maximul de (\d+) contracte \(poziție \+ ordine în lucru\)\./g,'Would exceed the maximum of $1 contracts (position + working orders).'],
 [/(SL|TP) trebuie să fie sub prețul de intrare\./g,'$1 must be below the entry price.'],[/(SL|TP) trebuie să fie peste prețul de intrare\./g,'$1 must be above the entry price.'],[/Regula ta cere SL la fiecare intrare\./g,'Your rules require an SL on every entry.'],
 [/Risc de ([\d.]+) \$ peste limita de ([\d.]+) \$ pe tranzacție\./g,'Risk of $1 $ is above the limit of $2 $ per trade.'],[/Preț invalid pentru tick-ul contractului\./g,'Price is not on a valid tick for the contract.'],[/Preț prea departe de piață\./g,'Price is too far from the market.'],[/Preț invalid\./g,'Invalid price.'],
 [/Prețul (\w+) nu este pe un tick valid \(([^)]*)\)\./g,'The $1 price is not on a valid tick ($2).'],[/Prețul e la peste ([\d.]+)% de ultimul preț \(protecție fat-finger\)\./g,'Price is more than $1% from the last price (fat-finger protection).'],
 [/Limita ar fi executată imediat; folosește market\./g,'The limit would fill immediately; use market.'],[/Ordinul nu mai e activ\./g,'The order is no longer working.'],[/Contul nu are încă date P&L de la Rithmic\./g,'The account has no P&L data from Rithmic yet.'],
 [/Nu ești conectat la Rithmic\./g,'You are not connected to Rithmic.'],[/Ești deja conectat\./g,'You are already connected.'],[/Regulile nu pot fi schimbate cât timp contul e blocat\./g,'Rules cannot change while the account is locked.'],
 [/Blocajul rămâne până la următoarea zi de tranzacționare \(18:00 New York\), iar cel de drawdown nu se ridică\./g,'The lock stays until the next trading day (18:00 New York); a drawdown lock is not lifted.']];
const msg=t=>{t=String(t??'');if(window.ZafaI18n?.lang==='ro')return t;for(const [re,en] of MSG)t=t.replace(re,en);return t};
const fin=Number.isFinite,pos=v=>fin(v)&&v>0;
const money=v=>v==null||!fin(v)?'—':(v<0?'−':v>0?'+':'')+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' $';
const plain=v=>v==null||!fin(v)?'—':v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' $';
const FUT={NQ:[.25,20],MNQ:[.25,2],ES:[.25,50],MES:[.25,5],YM:[1,5],MYM:[1,.5],RTY:[.1,50],M2K:[.1,5],GC:[.1,100],MGC:[.1,10],CL:[.01,1000],MCL:[.01,100]};
for(const [root,[tick,pv]] of Object.entries(FUT))X.addMarket('rt:'+root,{name:root+' (front month)',venue:'CME via Rithmic',tick,specs:{[root]:{label:root+' · '+pv+L(' $/point',' $/punct'),pointValue:pv}}});

// ------------------------------------------------------------------ local bridge client
const meta=document.querySelector('meta[name="zafa-bridge"]');
const WEB=meta?null:window.ZafaCtWeb||null;
const bridge={ws:null,seq:0,pending:new Map(),state:meta?'connecting':'absent',info:null,logged:false,accounts:[],orders:new Map(),positions:new Map(),pnl:new Map(),guards:new Map(),fills:[],cur:null,book:{bids:new Map(),asks:new Map(),snap:false},ct:{logged:false,accounts:[],env:'demo',cur:null,popular:[]},
  available(kind){return this.state==='open'||kind==='ct'&&!!WEB},
  open(){
    if(!meta)return;const ws=new WebSocket('ws://127.0.0.1:'+meta.dataset.port+'/bridge',['zafa.v1','tok.'+meta.content]);this.ws=ws;
    ws.onopen=async()=>{this.state='open';try{this.info=await this.req('hello');this.ct.remembered=!!this.info.ctrader?.remembered;this.ct.rememberOk=this.info.ctrader?.rememberSupported!==false;if(this.info.snapshot){this.adopt(this.info.snapshot);ui.fillAccounts();if(this.cur)this.startFeed();watchSubscribe()}if(this.info.ctrader?.snapshot){this.ctAdopt(this.info.ctrader.snapshot);ui.fillAccounts();if(this.ct.cur)this.ctStart()}}catch{}ui.render(true)};
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.id!=null){const p=this.pending.get(m.id);if(p){this.pending.delete(m.id);clearTimeout(p.timer);m.ok?p.res(m.result):p.rej(Error(m.error||L('error','eroare')))}return}if(m.ev)this.event(m.ev,m.data)};
    ws.onclose=()=>{this.state='closed';this.logged=false;this.ct.logged=false;for(const p of this.pending.values()){clearTimeout(p.timer);p.rej(Error(L('The local connector stopped.','Conectorul local s-a oprit.')))}this.pending.clear();ui.liveLost(L('The local ZAFA Bridge stopped responding.','Conectorul local ZAFA Bridge nu mai răspunde.'));setTimeout(()=>this.open(),3000);
      // the bridge answers again but refuses this page: it was restarted with a new key, so only a reload reconnects
      if(!this.stale)fetch(location.pathname,{method:'HEAD',cache:'no-store'}).then(r=>{if(r.ok&&this.state!=='open'&&!this.stale){this.stale=true;ui.toast(L('ZAFA Bridge was restarted. Reload the page (F5) to reconnect.','ZAFA Bridge a fost repornit. Reîncarcă pagina (F5) ca să te reconectezi.'),true);ui.render(true)}}).catch(()=>{})};
  },
  req(op,data={}){if(PANE&&!PANE_OPS.has(op))return Promise.reject(Error(L('Charts in the multi-chart view only read market data.','Graficele din vederea multi-grafic doar citesc date de piață.')));if(WEB&&op.startsWith('ct'))return WEB.req(op,data);return new Promise((res,rej)=>{if(this.ws?.readyState!==1){rej(Error(L('The local ZAFA Bridge is not running.','Conectorul local ZAFA Bridge nu rulează.')));return}const id=++this.seq,timer=setTimeout(()=>{this.pending.delete(id);rej(Error(L('No response from the connector (','Fără răspuns de la conector (')+op+').'))},op==='login'||op==='ctLogin'?45000:20000);this.pending.set(id,{res,rej,timer});this.ws.send(JSON.stringify({...data,op,id}))})},
  adopt(s){this.logged=true;this.system=s.system||this.system;this.accounts=s.accounts||[];for(const o of s.orders||[])this.orders.set(o.basket,o);for(const p of s.positions||[])this.positions.set(p.account+'|'+p.symbol,p);for(const p of s.pnl||[])this.pnl.set(p.account,p);for(const g of s.guards||[])this.guards.set(g.account,g);if(s.copier)this.copier=s.copier},
  // cTrader (CFDs): accounts, positions and orders share the maps above, keyed by ct:<id> accounts and ct:<NAME> symbols
  ctAdopt(s){const c=this.ct;c.logged=true;c.env=s.env;c.accounts=s.accounts||[];c.popular=s.popular||[];for(const o of s.orders||[])this.orders.set(o.basket,o);for(const p of s.positions||[])this.positions.set(p.account+'|'+p.symbol,p);for(const p of s.pnl||[])this.pnl.set(p.account,p);
    // the terminal may still be starting when the bridge answers (already signed in): add the CFD markets as soon as it is ready
    const add=(n=0)=>{if(T()?.addCTMarkets){T().addCTMarkets(c.popular);ui.render(true)}else if(n<100)setTimeout(()=>add(n+1),150)};add()},
  ctFeed(name,h){const prev=this.ct.cur;this.ct.cur={name,h,info:null,last:null,bbo:{}};
    if(prev?.info&&prev.name!==name)this.req('ctUnsubscribe',{name:prev.name}).catch(()=>{});
    if(!this.ct.logged){h.error?.(WEB?L('connect cTrader','conectează cTrader'):L('connect cTrader from the Trade panel','conectează cTrader din panoul Trade'));return}this.ctStart()},
  async ctStart(){const f=this.ct.cur;if(!f||!this.ct.logged)return;try{const info=await this.req('ctSubscribe',{name:f.name});if(this.ct.cur!==f)return;f.info=info;
      X.addMarket(info.symbol,{name:info.name+' (cTrader CFD)',venue:'cTrader',tick:info.tick,specs:{[info.name]:{label:info.name+' · 1 lot = '+info.lotUnits+L(' units',' unități'),pointValue:info.pv}}});f.h.ready?.(info);ui.render(true)}catch(e){f.h.error?.(e.message)}},
  ctBars(name,minutes,from,to){return this.req('ctBars',{name,minutes,from,to})},
  ctEvent(ev,d){const f=this.ct.cur;if(!f?.info||d.symbol!==f.info.symbol)return;
    if(ev==='trade'){f.last=d.p;f.h.trade?.(d);return}
    const q={...f.bbo};if(pos(d.bid))q.bid=d.bid;if(pos(d.ask))q.ask=d.ask;q.t=d.t;f.bbo=q;if(pos(q.bid)&&pos(q.ask)&&q.ask>=q.bid)sim.quote(f.info.symbol,{bid:q.bid,ask:q.ask,last:q.bid,t:Date.now()});const n=Date.now();if(n-ticket.lastQuote>250){ticket.lastQuote=n;ui.quote()}},
  event(ev,d){
    if((ev==='trade'||ev==='bbo')&&String(d?.symbol||'').startsWith('ct:')){this.ctEvent(ev,d);return}
    if(ev==='ct.status'){if(d.state==='logged-in'&&!this.ct.logged){this.req('hello').then(h=>{this.ct.remembered=!!h.ctrader?.remembered;if(h.ctrader?.snapshot&&!this.ct.logged){this.ctAdopt(h.ctrader.snapshot);ui.fillAccounts();if(this.ct.cur)this.ctStart();ui.render(true)}}).catch(()=>{});return}if(['logged-out','lost'].includes(d.state)){const was=this.ct.logged;this.ct.logged=false;this.ct.accounts=[];T()?.dropCTMarkets();if(was)ui.ctLost(d.state==='lost'?L('Connection to cTrader lost','Conexiunea cu cTrader s-a pierdut')+(d.reason?' ('+d.reason+').':'.'):L('Disconnected from cTrader.','Deconectat de la cTrader.'))}return}
    switch(ev){
      case 'trade':watchTick(d.symbol,d.p);if(this.cur?.info&&d.symbol===this.cur.info.symbol)this.cur.h.trade?.(d);break;
      case 'bbo':watchQuote(d);if(this.cur?.info&&d.symbol===this.cur.info.symbol){const q={...this.cur.bbo};for(const k of ['bid','ask','bidSize','askSize','t'])if(d[k]!=null)q[k]=d[k];if(pos(q.bid)&&pos(q.ask)&&q.ask<q.bid){if(d.bid!=null)q.ask=null;else q.bid=null}this.cur.bbo=q;d=q;const key='rt:'+this.cur.info.root,lp=this.cur.last,w=tickOf()*50;if(pos(d.bid)&&pos(d.ask)&&!(pos(lp)&&(Math.abs(d.ask-lp)>w||Math.abs(d.bid-lp)>w)))sim.quote(key,{bid:d.bid,ask:d.ask,last:this.cur.last||(d.bid+d.ask)/2,t:Date.now()});const n=Date.now();if(n-ticket.lastQuote>250){ticket.lastQuote=n;ui.quote()}}break;
      case 'book':if(this.cur?.info&&d.symbol===this.cur.info.symbol)this.applyBook(d);break;
      case 'iceberg':this.icebergs=this.icebergs||[];this.icebergs.push(d);try{T()?.iceberg?.(d)}catch{}if(this.icebergs.length>300)this.icebergs.splice(0,this.icebergs.length-300);T()?.redraw?.();break;
      case 'order':this.orders.set(d.basket,d);ui.soon();break;
      case 'fill':journalLive(d);this.fills.unshift(d);this.fills.length=Math.min(this.fills.length,200);{const nm=String(d.symbol).replace(/^(ct|rt):/,''),base=(d.side==='buy'?L('Bought ','Cumpărat '):L('Sold ','Vândut '))+d.qty+' '+nm+' @ '+d.price;if(d.closed)for(const k in ticket.hist)delete ticket.hist[k];ui.toast(d.closed?L('Position closed · ','Poziție închisă · ')+base+' · P&L '+(d.pnl>=0?'+':'−')+Math.abs(d.pnl).toFixed(2)+' $':base,d.closed&&d.pnl<0)}ui.soon();break;
      case 'reject':ui.toast(L('Rejected by broker: ','Respins de broker: ')+d.text,true);break;
      case 'position':this.positions.set(d.account+'|'+d.symbol,d);ui.soon();break;
      case 'pnl':this.pnl.set(d.account,d);ui.soon();break;
      case 'lock':{const g=this.guards.get(d.account)||{account:d.account};g.lock=d.lock;this.guards.set(d.account,g);ui.toast(L('Risk lock: ','Blocare risc: ')+d.lock.reason,true);ui.render(true);break}
      case 'accounts':this.adopt(d);ui.render(true);break;
      case 'copier':this.copier=d;ui.copierForm(true);ui.render(true);break;
      case 'status':if(d.state==='reconnecting'){ui.toast(L('Connection to Rithmic lost · reconnecting (attempt ','Conexiunea cu Rithmic a căzut · reconectare (încercarea ')+d.attempt+')…',true);const b=$('ztBridge');if(b)b.textContent=L('Reconnecting to Rithmic…','Reconectare la Rithmic…');break}if(d.state==='reconnected'){ui.toast(L('Reconnected to Rithmic. Orders and positions were reloaded.','Reconectat la Rithmic. Ordinele și pozițiile au fost reîncărcate.'));ui.render(true);break}if(['logged-out','lost','forced-logout'].includes(d.state)){this.logged=false;ui.liveLost(d.state==='forced-logout'?L('Rithmic closed the session (forced logout).','Rithmic a închis sesiunea (forced logout).'):d.state==='lost'?L('Connection to Rithmic lost (','Conexiunea cu Rithmic s-a pierdut (')+(d.plant||'')+').':L('Disconnected from Rithmic.','Deconectat de la Rithmic.'))}break;
    }
  },
  applyBook(d){const b=this.book;if(d.type==='CLEAR_ORDER_BOOK'||d.type==='NO_BOOK'){b.bids.clear();b.asks.clear()}
    if(d.type==='SNAPSHOT_IMAGE'&&!b.snap){b.bids.clear();b.asks.clear()}b.snap=d.type==='SNAPSHOT_IMAGE';
    for(const [p,q] of d.bids)q>0?b.bids.set(p,q):b.bids.delete(p);for(const [p,q] of d.asks)q>0?b.asks.set(p,q):b.asks.delete(p);
    const bids=[...b.bids].sort((x,y)=>y[0]-x[0]).slice(0,20),asks=[...b.asks].sort((x,y)=>x[0]-y[0]).slice(0,20);this.cur?.h.book?.({bids,asks})},
  // called by terminal.js when the chart market is a Rithmic contract
  feed(root,h){const prev=this.cur;this.cur={root,h,info:null,last:null};this.book={bids:new Map(),asks:new Map(),snap:false};
    if(prev?.info&&prev.info.root!==root&&!watch.roots.includes(prev.info.root))this.req('unsubscribe',{symbol:prev.info.symbol,exchange:prev.info.exchange}).catch(()=>{});
    if(!this.logged){h.error?.(L('log in from the Trade panel','conectează-te din panoul Trade'));setTimeout(()=>{if(!this.logged&&!ui.open)ui.toggle(true);$('ztUser')?.focus()},0);return}this.startFeed()},
  async startFeed(){const f=this.cur;if(!f||!this.logged)return;try{const info=await this.req('subscribe',{root:f.root});if(this.cur!==f||!this.logged)return;f.info=info;this.req('mbo',{symbol:info.symbol,exchange:info.exchange}).then(r=>{f.mbo=r;this.mbo=r}).catch(e=>{f.mbo={on:false,error:e.message};this.mbo=f.mbo});const trade=f.trade||=f.h.trade;f.h.trade=x=>{f.last=x.p;trade?.(x)};f.h.ready?.(info);ui.render(true)}catch(e){f.h.error?.(e.message)}},
  bars(info,minutes,from,to){return this.req('bars',{symbol:info.symbol,exchange:info.exchange,minutes,from,to})},
  ticks(info,from,to){return this.req('ticks',{symbol:info.symbol,exchange:info.exchange,from,to})}
};

// ------------------------------------------------------------------ accounts (one interface for paper and live)
const STATE_KEY='zafa-exec-sim-v1';
const load=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const sim=new X.SimBroker({state:load(STATE_KEY)});
let saveTimer=null;sim.on((type,d)=>{clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem(STATE_KEY,JSON.stringify(sim.toJSON()))}catch{}},300);if(type==='fill')ui.toast('Paper: '+(d.side==='buy'?L('bought ','cumpărat '):L('sold ','vândut '))+d.qty+' @ '+d.price);if(type==='reject')ui.toast(d.error,true);if(type==='lock'&&d)ui.toast(d.reason,true);ui.soon()});
const okRes=r=>r&&r.ok!==false?{ok:true}:{ok:false,error:r?.error||L('Operation refused.','Operație refuzată.')};
const simAcc=(S,kind,id,label)=>({kind,id,label,sim:S,
  usable(sym){return !!X.MARKETS[sym]},why(){return ''},
  tick(sym){return X.MARKETS[sym]?.tick||null},pv(sym){return S.specOf(sym)?.pointValue||null},
  async place(o){return okRes(S.place(o))},async cancel(id){return S.cancel(id)?{ok:true}:{ok:false,error:L('The order is no longer working.','Ordinul nu mai e activ.')}},async modify(id,p){return okRes(S.modify(id,p))},
  async attach(k,price){return okRes(S.attach(sym(),k,price))},
  async cancelAll(sym){S.cancelAll(sym);return {ok:true}},async flatten(sym){S.flatten(sym);return {ok:true}},async kill(){S.kill('STOP TOTAL');return {ok:true}},
  orders(sym){return S.working(sym).map(o=>({id:o.id,side:o.side,type:o.type,qty:o.qty,price:o.price,tag:o.reason||'',...(o.reduce?{}:{sl:o.sl,tp:o.tp,entry:true})}))},
  async setExit(id,k,price){return okRes(S.setExit(id,k,price))},
  position(sym){const p=S.position(sym);return {qty:p.qty||0,avg:p.avg||0,open:p.qty?S.unrealized(sym):0}},
  metrics(){return {balance:S.s.balance,day:S.dayPnL(),open:S.openPnL(),threshold:S.threshold(),lock:S.s.lock}},
  fills(){return S.s.fills.slice(-60).reverse().map(f=>({t:f.t,sym:f.sym,side:f.side,qty:f.qty,price:f.price,pnl:f.pnl}))},
  rules(){return S.rules},async setRules(r){S.setRules(r);return {ok:true}}});
const paperAcc=simAcc(sim,'paper','paper',L('Paper · ZAFA simulator','Paper · Simulator ZAFA'));
// Replay account: its own simulator on the replay clock (orders fill on the recorded trades, never on live data or a broker).
// While a replay runs it is the only usable account; it starts at the Paper balance each session and is closed when the replay ends.
const RKEY='zafa-journal-replay-v1';
const rsim=new X.SimBroker({now:()=>T()?.replayClock??Date.now(),rules:{...sim.rules,lockAtStart:false,staleMs:3600000}});
const replayAcc=simAcc(rsim,'replay','replay',L('Replay · Paper (recorded session)','Replay · Paper (sesiune înregistrată)'));
const replay={on:false,prev:'paper',bt:0,b:null,id:'replay'};
// each replay session is its own journal account (replay:<start>), so replaying the same hours twice never mixes trades; MAE/MFE are fed directly
rsim.on((type,d)=>{if(type==='fill'){const f={t:d.t,acct:replay.id,sym:d.sym,side:d.side,qty:Number(d.qty)||0,price:Number(d.price)};try{const a=load(RKEY)||[];a.push(f);localStorage.setItem(RKEY,JSON.stringify(a.slice(-3000)))}catch{}try{excGet().fill(f);excDirty=true}catch{}ui.toast('Replay: '+(d.side==='buy'?L('bought ','cumpărat '):L('sold ','vândut '))+d.qty+' @ '+d.price)}if(type==='reject')ui.toast(d.error,true);ui.soon()});
function replayClose(){const s=sym();try{rsim.cancelAll(s);if(rsim.position(s).qty)rsim.flatten(s)}catch{}}
function replaySwitch(e){const d=e.detail||{},sel=$('ztAccount');if(!sel)return;
  if(d.on&&!replay.on){replay.on=true;replay.id='replay:'+Date.now();try{const x=excGet();for(const k in x.open)if(k.startsWith('replay'))delete x.open[k]}catch{}replay.prev=sel.value==='replay'?'paper':sel.value;rsim.reset({...sim.rules,lockAtStart:false,staleMs:3600000});{const k=sim.specOf(sym())?.key;if(k)rsim.setSpec(sym(),k)}
    if(!sel.querySelector('option[value=replay]')){const o=document.createElement('option');o.value='replay';o.textContent=replayAcc.label;sel.prepend(o)}sel.value='replay';sel.disabled=true;acc=replayAcc;ui.toast(L('Replay: orders go to the Replay account only (recorded trades, no broker).','Replay: ordinele merg doar în contul Replay (tranzacții înregistrate, fără broker).'))}
  else if(d.on&&d.reset)replayClose();
  else if(!d.on&&replay.on){replayClose();replay.on=false;sel.querySelector('option[value=replay]')?.remove();sel.disabled=false;ui.selectAccount(replay.prev);if(acc.kind==='replay'){sel.value='paper';acc=paperAcc}}
  ui.render(true);T()?.redraw()}
window.addEventListener('zafa-replay',replaySwitch);
window.addEventListener('zafa-market',()=>ui.render(true));// the ticket never keeps the previous market's contract or prices

function liveAcc(a){
  const c=()=>T()?.rtContract;const res=p=>p.then(()=>({ok:true}),e=>({ok:false,error:e.message}));
  return {kind:'live',id:a.id,label:'LIVE · '+(a.name||a.id),
    usable(sym){return String(sym).startsWith('rt:')&&!!c()},
    why(sym){return !String(sym).startsWith('rt:')?L('For Live, pick a Rithmic contract (NQ, MNQ, ES…) from the Market list.','Pentru Live alege un contract Rithmic (NQ, MNQ, ES…) din lista Market.'):!c()?L('Waiting for Rithmic data for the contract…','Aștept datele Rithmic pentru contract…'):''},
    tick(){return c()?.tick||null},pv(){return c()?.pv||null},
    place(o){const k=c();if(!k)return Promise.resolve({ok:false,error:this.why(T()?.symbol)});return res(bridge.req('order',{account:a.id,symbol:k.symbol,exchange:k.exchange,side:o.side,type:o.type,qty:o.qty,price:o.price,sl:o.sl,tp:o.tp}))},
    cancel(id){return res(bridge.req('cancel',{account:a.id,basket:id}))},modify(id,p){return res(bridge.req('modify',{account:a.id,basket:id,price:p}))},
    attach(kind,price){const k=c();if(!k)return Promise.resolve({ok:false,error:this.why(T()?.symbol)});return res(bridge.req('attach',{account:a.id,symbol:k.symbol,exchange:k.exchange,kind,price}))},
    cancelAll(){return res(bridge.req('cancelAll',{account:a.id}))},
    flatten(){const k=c();return res(k?bridge.req('flatten',{account:a.id,symbol:k.symbol,exchange:k.exchange}):bridge.req('flatten',{account:a.id}))},
    kill(){return res(bridge.req('kill',{account:a.id}).then(g=>{bridge.guards.set(a.id,g)}))},
    orders(){const k=c();if(!k)return [];return [...bridge.orders.values()].filter(o=>o.working&&o.account===a.id&&o.symbol===k.symbol).map(o=>({id:o.basket,side:o.side,type:o.type,qty:Math.max(0,(o.qty||0)-(o.filled||0)),price:o.price,tag:o.bracket?'bracket':'',...pendExits(o)}))},
    position(){const k=c(),p=k&&bridge.positions.get(a.id+'|'+k.symbol);return {qty:p?.qty||0,avg:p?.avg||0,open:p?.openPnL??0}},
    metrics(){const p=bridge.pnl.get(a.id),g=bridge.guards.get(a.id);return {balance:p?.balance,day:p?.dayPnL,open:p?.openPnL,threshold:g?.threshold,lock:g?.lock}},
    fills(){return bridge.fills.filter(f=>f.account===a.id).slice(0,60).map(f=>({t:f.t,sym:f.symbol,side:f.side,qty:f.qty,price:f.price,pnl:null}))},
    rules(){return bridge.guards.get(a.id)?.rules||{}},
    setRules(r){return bridge.req('rules',{account:a.id,rules:r}).then(g=>{bridge.guards.set(a.id,g);return {ok:true}},e=>({ok:false,error:e.message}))}};
}
// cTrader account: CFDs in lots (decimal volume, broker's min/step), position SL/TP shown and dragged as orders
function ctAcc(a){
  const c=()=>T()?.ctContract;const res=p=>p.then(()=>({ok:true}),e=>({ok:false,error:e.message}));
  return {history:()=>bridge.req('ctDeals',{account:a.id,days:7}),kind:'live',broker:'ct',id:a.id,label:'LIVE · cTrader · '+(a.name||a.id),
    usable(sym){return String(sym).startsWith('ct:')&&!!c()},
    why(sym){return !String(sym).startsWith('ct:')?L('For cTrader, pick a CFD from Market (group "CFD · cTrader").','Pentru cTrader alege un CFD din Market (grupul „CFD · cTrader”).'):!c()?L('Waiting for cTrader prices…','Aștept prețurile cTrader…'):''},
    tick(){return c()?.tick||null},pv(){return c()?.pv||null},step(){return c()?.stepLots||.01},min(){return c()?.minLots||.01},
    place(o){const k=c();if(!k)return Promise.resolve({ok:false,error:this.why(T()?.symbol)});return res(bridge.req('order',{account:a.id,symbol:k.symbol,side:o.side,type:o.type,qty:o.qty,price:o.price,sl:o.sl,tp:o.tp}))},
    cancel(id){return res(bridge.req('cancel',{account:a.id,basket:id}))},modify(id,p){return res(bridge.req('modify',{account:a.id,basket:id,price:p}))},
    attach(kind,price){const k=c();if(!k)return Promise.resolve({ok:false,error:this.why(T()?.symbol)});return res(bridge.req('attach',{account:a.id,symbol:k.symbol,kind,price}))},
    cancelAll(){return res(bridge.req('cancelAll',{account:a.id}))},
    flatten(){const k=c();return res(bridge.req('flatten',{account:a.id,symbol:k?.symbol}))},
    kill(){return res(bridge.req('kill',{account:a.id}).then(g=>{bridge.guards.set(a.id,g)}))},
    orders(){const k=c();if(!k)return [];return [...bridge.orders.values()].filter(o=>o.working&&o.account===a.id&&o.symbol===k.symbol&&o.price!=null).map(o=>({id:o.basket,side:o.side,type:o.type,qty:o.qty,price:o.price,tag:o.bracket?'bracket':'',...pendExits(o)}))},
    position(){const k=c(),p=k&&bridge.positions.get(a.id+'|'+k.symbol);return {qty:p?.qty||0,avg:p?.avg||0,open:p?.openPnL??0}},
    metrics(){const p=bridge.pnl.get(a.id),g=bridge.guards.get(a.id);return {balance:p?.balance,day:p?.dayPnL,open:p?.openPnL,threshold:null,lock:g?.lock}},
    fills(){return bridge.fills.filter(f=>f.account===a.id).slice(0,60).map(f=>({t:f.t,sym:f.symbol,side:f.side,qty:f.qty,price:f.price,pnl:null}))},
    rules(){return {}},setRules(){return Promise.resolve({ok:false,error:L('The cTrader guard is fixed in the bridge: max 5 lots per order, fat-finger distance, fresh quote.','Protecția cTrader e fixă în conector: max 5 loturi pe ordin, distanță fat-finger, preț proaspăt.')})}};
}
const allLive=()=>[...bridge.accounts,...bridge.ct.accounts];
const accFor=a=>String(a.id).startsWith('ct:')?ctAcc(a):liveAcc(a);
let acc=paperAcc;

// ------------------------------------------------------------------ trade management settings (saved in this browser)
const PROP_KEY='zafa-prop-v1',P=window.ZafaProp;
const propAll=(()=>{const v=load(PROP_KEY);return v&&typeof v==='object'?v:{}})();
const propId=()=>String($('ztAccount')?.value||'paper');
const propGet=()=>{const id=propId();propAll[id]=propAll[id]||{rules:P.clean({}),st:null};propAll[id].rules=P.clean(propAll[id].rules);return propAll[id]};
const propSave=()=>{try{localStorage.setItem(PROP_KEY,JSON.stringify(propAll))}catch{}};
const nyDay18=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t+6*3600000));
function propTick(){if(!P)return null;const e=propGet(),m=acc.metrics();if(!fin(m.balance))return null;e.st=P.update(e.st,e.rules,{balance:m.balance,open:m.open||0,day:nyDay18(Date.now())});propSave();return P.status(e.st,e.rules,{balance:m.balance,open:m.open||0})}
function propBlock(full,entry){if(!P)return null;const e=propGet();if(!e.rules.on)return null;propTick();const m=acc.metrics(),risk=pos(entry)&&pos(full.sl)?Math.abs(entry-full.sl)/tickOf()*tickVal()*Number(full.qty||0):null;
  const b=P.block(e.st,e.rules,{balance:m.balance,open:m.open||0},{riskUsd:risk,qty:Math.abs(acc.position(sym()).qty||0)+Number(full.qty||0)});if(!b)return null;
  return {drawdown:L('Prop rules: drawdown reached (room ','Reguli prop: drawdown atins (spațiu ')+money(b.room)+L('). New orders are blocked.','). Ordinele noi sunt blocate.'),
   daily:L('Prop rules: daily loss limit reached. New orders are blocked until 18:00 New York.','Reguli prop: limita zilnică atinsă. Ordinele noi sunt blocate până la 18:00 New York.'),
   contracts:L('Prop rules: max ','Reguli prop: maxim ')+b.max+L(' contracts.',' contracte.'),
   'risk-dd':L('Prop rules: this SL risks ','Reguli prop: SL-ul ăsta riscă ')+money(b.risk)+L(', more than the drawdown room left (',', mai mult decât spațiul rămas până la drawdown (')+money(b.room)+').',
   'risk-daily':L('Prop rules: this SL risks ','Reguli prop: SL-ul ăsta riscă ')+money(b.risk)+L(', more than the daily limit left (',', mai mult decât a rămas din limita zilnică (')+money(b.left)+').'}[b.code]}
const MG_KEY='zafa-trade-mgmt-v1';
const mg={confirm:false,risk:{on:false,usd:100},be:{on:false,trigger:20,offset:2},trail:{on:false,dist:20,step:4},hotkeys:false,templates:[{name:'Scalp',tp:8,sl:6},{name:'Standard',tp:40,sl:20},{name:'Swing',tp:80,sl:40}]};
{const v=load(MG_KEY);if(v&&typeof v==='object'){mg.confirm=v.confirm===true;if(v.risk&&typeof v.risk==='object'){mg.risk.on=!!v.risk.on;if(Number(v.risk.usd)>0)mg.risk.usd=Number(v.risk.usd)}if(v.be)Object.assign(mg.be,v.be);if(v.trail)Object.assign(mg.trail,v.trail);mg.hotkeys=!!v.hotkeys;if(Array.isArray(v.templates))mg.templates=v.templates.filter(x=>x&&typeof x.name==='string').slice(0,8)}}
const saveMg=()=>{try{localStorage.setItem(MG_KEY,JSON.stringify(mg))}catch{}};
const posInt=(v,min=0)=>Math.max(min,Math.floor(Number(v)||0));

// ------------------------------------------------------------------ ticket state and helpers
const ticket={hist:{},histLoading:false,type:'market',side:'buy',drag:null,hits:[],menuPrice:null,tab:'orders',lastQuote:0,anchor:{sl:null,tp:null},anchorSym:null};
const sym=()=>T()?.symbol||'BTC';
const tickOf=()=>acc.tick(sym())||X.MARKETS[sym()]?.tick||.01;
const dec=t=>X.decimals(t);
const rt=p=>X.roundTick(p,tickOf());
const fmtP=p=>pos(p)?Number(p).toFixed(dec(tickOf())):'—';
const qty=()=>{if(mg.risk.on){const r=riskNow();if(r.ok)return r.qty}if(acc.broker==='ct'){const st=acc.step(),v=Number($('ztQty')?.value)||acc.min();return Number(Math.max(acc.min(),Math.round(v/st)*st).toFixed(4))}return Math.max(1,Math.floor(Number($('ztQty')?.value)||1))};
// the Rithmic feed of the market on the chart, or null while its contract is still loading, the bridge is down or the login is gone
const rtFeed=()=>{const f=bridge.cur;return f?.info&&bridge.logged&&bridge.state==='open'&&sym()==='rt:'+f.root&&T()?.rtContract?.symbol===f.info.symbol?f:null};
// why an order for this market cannot be sent right now ('' = it can)
const notReady=()=>{const s=sym();if(acc.kind==='replay'||!s.startsWith('rt:'))return '';const r=s.slice(3);
  if(!bridge.logged||bridge.state!=='open')return L('No connection to Rithmic: orders on ','Fără conexiune la Rithmic: ordinele pe ')+r+L(' are off.',' sunt oprite.');
  if(!rtFeed())return L('Waiting for the ','Aștept contractul ')+r+L(' contract from Rithmic: orders are off until it arrives.',' de la Rithmic: ordinele sunt oprite până atunci.');
  if(acc.kind==='paper'&&!pos(lastPrice()))return L('Rithmic has sent no price for ','Rithmic nu a trimis niciun preț pentru ')+r+L(': orders are off.',': ordinele sunt oprite.');return ''};
// account, market and contract an order was prepared for: if any of them changed while a confirmation was open, the order is dropped
const orderKey=()=>[acc.id,sym(),T()?.rtContract?.symbol||T()?.ctContract?.symbol||''].join('|');
const sameOrder=k=>{if(k===orderKey())return true;ui.toast(L('The market or account changed. Nothing was sent.','Piața sau contul s-a schimbat. Nu s-a trimis nimic.'),true);return false};
const lastPrice=()=>rtFeed()?bridge.cur.last??T()?.last()?.p:bridge.ct.cur?.info&&T()?.ctContract?bridge.ct.cur.last??T()?.last()?.p:T()?.last()?.p;
// SL/TP are exact prices: once set (dragged, clicked or typed) they stay where they are while the market moves; the tick fields only give the default distance
const exitOn=k=>!!$(k==='tp'?'ztTpOn':'ztSlOn')?.checked;
const exitTicks=k=>{const n=Math.floor(Number($(k==='tp'?'ztTp':'ztSl')?.value)||0);return n>0?n:(k==='tp'?40:20)};
// a dragged SL/TP price belongs to one market: switching markets forgets it (else ETH's SL would sit on the BTC ticket)
function syncAnchors(){const s=sym();if(ticket.anchorSym!==s){ticket.anchorSym=s;ticket.anchor.sl=null;ticket.anchor.tp=null}}
// a remembered SL/TP more than 25% away from the entry is from another market (a stale price right after switching): it is recomputed
function exitPx(k,side,entry){syncAnchors();if(!exitOn(k))return null;let a=ticket.anchor[k];if(pos(a)&&pos(entry)&&Math.abs(a-entry)>entry*.25){ticket.anchor[k]=null;a=null}if(pos(a))return a;if(!pos(entry))return null;const p=rt(entry+(k==='tp'?1:-1)*(side==='buy'?1:-1)*exitTicks(k)*tickOf());ticket.anchor[k]=p;return p}
function setExit(k,price){ticket.anchor[k]=price==null?null:rt(price)}
function bracketFor(side,entry){const tp=exitPx('tp',side,entry),sl=exitPx('sl',side,entry);return {...(pos(tp)?{tp}:{}),...(pos(sl)?{sl}:{})}}
// the price the ticket would enter at: limit/stop price, or the touch for market orders
// a quote is used only when it is sane: bid <= ask and both near the last trade (test servers sometimes send stale or crossed quotes); otherwise the last price stands in
function quoteNow(){const s=sym(),fb=acc.kind==='replay'?replay.b||{}:s.startsWith('ct:')?bridge.ct.cur?.bbo:s.startsWith('rt:')?rtFeed()?.bbo||{}:null,b=fb||(bboCache.s===s?bboCache.v:{}),l=lastPrice();
  const w=s.startsWith('ct:')?Math.max(tickOf()*50,(l||0)*.005):tickOf()*50,ok=pos(b.bid)&&pos(b.ask)&&b.ask>=b.bid&&(!pos(l)||Math.abs(b.bid-l)<=w&&Math.abs(b.ask-l)<=w);
  return ok?{bid:b.bid,ask:b.ask,last:l,ok:true}:{bid:l,ask:l,last:l,ok:false}}
function entryRef(side=ticket.side){if(ticket.type!=='market'){const p=Number($('ztPrice')?.value);return pos(p)?rt(p):null}const q=quoteNow();return side==='buy'?q.ask:q.bid}
// size by risk: contracts (or lots) so that a fill at the SL loses at most the risk set; capped by the account's max contracts
function riskFor(entry,sl){const ct=acc.broker==='ct',mx=Number(acc.rules?.()?.maxContracts);return X.riskSize({risk:mg.risk.usd,entry,sl,tick:tickOf(),pv:acc.pv(sym()),min:ct?acc.min():1,step:ct?acc.step():1,max:mx>0?mx:Infinity})}
function riskNow(){if(!exitOn('sl'))return {ok:false,why:'nosl'};const e=entryRef();return riskFor(e,exitPx('sl',ticket.side,e))}
function riskWhy(r){const u=acc.broker==='ct'?L('lot','lot'):L('contract','contract');return r.why==='nosl'?L('Turn on the stop loss: the size comes from the distance to it.','Activează stop loss-ul: mărimea se calculează din distanța până la el.'):r.why==='wide'?L('SL too wide for this risk: the minimum (1 ','SL prea larg pentru riscul ăsta: minimul (1 ')+u+') '+L('already risks ','riscă deja ')+r.minRisk.toFixed(2)+' $.':r.why==='risk'?L('Enter the risk in $.','Completează riscul în $.'):r.why==='sl'?L('The SL is at the entry.','SL-ul e la prețul de intrare.'):L('Waiting for a price.','Aștept un preț.')}
// cTrader demo accounts go through the bridge like live ones, but no real money is involved
// cTrader demo accounts and the Rithmic Test system trade no real money
const demoAcc=()=>acc.kind==='live'&&(acc.broker==='ct'?bridge.ct.env!=='live':/test/i.test(bridge.system||''));
const orderTag=()=>acc.kind==='live'?(demoAcc()?'DEMO · ':L('REAL ORDER · ','ORDIN REAL · ')):'Paper · ';
// spread in the trader's units: pips on cTrader FX (5 or 3 decimals), price + ticks elsewhere
function spreadText(q){if(!q.ok||!pos(q.bid)||!pos(q.ask)||q.ask<q.bid)return null;const sp=q.ask-q.bid,t=tickOf(),s=sym();if(s.startsWith('ct:')&&[3,5].includes(dec(t)))return (sp/(t*10)).toFixed(1)+' pip';return Number(sp.toFixed(dec(t)))+' ('+Math.round(sp/t)+' tick)'}
// a closing stop/limit triggers on the other side of the book: buy orders on the ask, sell orders on the bid (the chart shows the bid on cTrader)
function triggersNow(side,type,price){const q=quoteNow();if(!q.ok||!pos(price))return null;const ref=side==='buy'?q.ask:q.bid;if(!pos(ref))return null;
  const hit=type==='stop'?(side==='buy'?price<=ref:price>=ref):(side==='buy'?price>=ref:price<=ref);return hit?{ref,label:side==='buy'?'Ask':'Bid'}:null}
const tickVal=()=>{const pv=acc.pv(sym()),t=tickOf();return pos(pv)?pv*t:null};
// limit below / stop above for buys (mirror for sells), like TradingView's chart trading
function kindAt(side,price){const l=lastPrice();if(!pos(l))return 'limit';return side==='buy'?(price<=l?'limit':'stop'):(price>=l?'limit':'stop')}

async function send(o,why){
  if(PANE){ui.toast(L('Charts in the multi-chart view do not place orders: use the main terminal.','Graficele din vederea multi-grafic nu trimit ordine: folosește terminalul principal.'),true);return}
  if(T()?.replay&&acc.kind!=='replay'){ui.toast(L('Replay is on: only the Replay account can trade.','Replay activ: doar contul Replay poate tranzacționa.'),true);return}
  if(acc.kind==='replay'&&!T()?.replay){ui.toast(L('The replay has ended.','Replay-ul s-a încheiat.'),true);return}
  if(!acc.usable(sym())){ui.toast(acc.why(sym())||L('This market is not available for this account.','Piața nu e disponibilă pentru acest cont.'),true);return}
  {const nr=notReady();if(nr){ui.toast(nr,true);return}}const key=orderKey();
  const fromTicket=!!o.ticket,asked=!!o.asked;delete o.ticket;delete o.asked;const full={sym:sym(),qty:qty(),...o};const entry=full.type==='market'?entryRef(full.side):full.price;const opening=!acc.position(sym()).qty||(acc.position(sym()).qty>0)===(full.side==='buy');
  // the ticket's own order uses the SL/TP lines exactly; orders from the menu, DOM or hotkeys at another price keep the same distances from their own entry
  if(opening)Object.assign(full,fromTicket?bracketFor(full.side,entry):(()=>{const o2={},sg=full.side==='buy'?1:-1;if(pos(entry))for(const k of ['sl','tp'])if(exitOn(k))o2[k]=rt(entry+(k==='tp'?1:-1)*sg*exitTicks(k)*tickOf());return o2})());if(o.tp||o.sl)Object.assign(full,{tp:o.tp,sl:o.sl});
  if(opening){const why=propBlock(full,entry);if(why){ui.toast(why,true);return}}
  if(mg.risk.on&&opening){const r=riskFor(entry,full.sl);if(!pos(full.sl)){ui.toast(riskWhy({why:'nosl'}),true);return}if(!r.ok){ui.toast(riskWhy(r),true);return}full.qty=r.qty}
  {const sg=full.side==='buy'?1:-1;if(pos(entry)&&pos(full.sl)&&sg*(full.sl-entry)>=0){ui.toast(L('The price is already past your SL (','Prețul a trecut deja de SL-ul tău (')+fmtP(full.sl)+L('). Move the SL on the chart, then send again.','). Mută SL-ul pe grafic, apoi trimite din nou.'),true);return}
   if(pos(entry)&&pos(full.tp)&&sg*(full.tp-entry)<=0){ui.toast(L('The price is already past your TP (','Prețul a trecut deja de TP-ul tău (')+fmtP(full.tp)+L('). Move the TP on the chart, then send again.','). Mută TP-ul pe grafic, apoi trimite din nou.'),true);return}}
  const label=(full.side==='buy'?'BUY ':'SELL ')+full.qty+' '+(acc.kind==='live'?(T()?.rtContract?.symbol||''):sym())+' '+full.type.toUpperCase()+(full.price?' @ '+fmtP(full.price):'')+(full.sl?' · SL '+fmtP(full.sl):'')+(full.tp?' · TP '+fmtP(full.tp):'');
  if($('ztConfirm').checked&&!asked){if(!await ui.ask(orderTag()+label)||!sameOrder(key))return}
  const r=await acc.place(full);if(!r.ok)ui.toast(r.error,true);else{if(acc.kind==='live')ui.toast(L('Sent: ','Trimis: ')+label);
    // next trade starts from the same distances, measured afresh from its own entry
    const t=tickOf();if(pos(entry))for(const k of ['sl','tp'])if(pos(full[k]))$(k==='tp'?'ztTp':'ztSl').value=String(Math.max(1,Math.round(Math.abs(full[k]-entry)/t)));setExit('sl',null);setExit('tp',null);
    // the SL/TP now live on the position (drag them there); once it closes the chart shows the idle +SL/+TP chips again, next to the price
    if(opening){$('ztSlOn').checked=false;$('ztTpOn').checked=false}
    // a sent limit/stop is now a real order on the chart: drop the ticket's preview so the two never sit on top of each other
    if(fromTicket&&full.type!=='market')$('ztPrice').value=''}
  ui.render(true);T()?.redraw();
}

// ------------------------------------------------------------------ chart overlay (called from terminal.js draw)
const COL={buy:'#3d8bfd',sell:'#ff5267',pos:'#e5bc77',tp:'#2fbf8f',sl:'#ff5267',pv:'#8fa3bf'};
// gap left free at the right edge of the plot: the terminal's "+ alert" button lives there
const EDGE=64;
// an idle +SL/+TP chip waits a fixed distance on screen from its reference price, so it is always next to the price whatever the market or zoom
const NEAR_PX=34;
function nearPx(g,base,dir,fallbackTicks){const t=tickOf(),fb=rt(base+dir*fallbackTicks*t);if(!g||typeof g.Y!=='function'||!T()?.priceAtY)return fb;const y0=g.Y(base);if(!Number.isFinite(y0))return fb;
  const y=Math.max(g.top+12,Math.min(g.bottom-12,y0-dir*NEAR_PX)),pr=T().priceAtY(y);if(!pos(pr))return fb;let p=rt(pr);if(dir*(p-base)<t)p=rt(base+dir*t);return p}
// clean chart: idle +SL/+TP chips wait hidden until the pointer comes within 140 px of the price they hang from
function quiet(g,ref){const t=T();if(!t?.clean)return false;const py=t.pointerY;if(py==null||!g||typeof g.Y!=='function')return true;const y=g.Y(ref);return !(Number.isFinite(y)&&Math.abs(py-y)<=140)}
function previewRows(s,g){
  syncAnchors();if(!acc.usable(s)||(T()?.replay&&acc.kind!=='replay'))return [];const side=ticket.side,e=entryRef(side);if(!pos(e))return [];const rows=[],sg=side==='buy'?1:-1,tv=tickVal(),q=qty(),t=tickOf();
  const d=ticket.drag;const at=(k,p)=>d&&d.id===k?d.price:p;
  if(ticket.type!=='market')rows.push({kind:'pv',id:'pv-entry',price:at('pv-entry',e),color:side==='buy'?COL.buy:COL.sell,pill:String(q),text:(side==='buy'?'Buy ':'Sell ')+(ticket.type==='stop'?'Stop':'Limit')+L(' · preview, not sent',' · previzualizare, netrimis'),ghost:true,x:true});
  const ent=at('pv-entry',e);
  // TP and SL live on the chart, like TradingView: an inactive "+SL"/"+TP" chip waits near the entry; drag or click it to arm it, ✕ removes it
  // with a position open its TP/SL are real orders on the chart (drag them, ✕ cancels); the ticket's own TP/SL come back once flat
  const pp=acc.position(s);
  const pend=acc.orders(s).some(o=>o.entry);
  if(!pp.qty){const shift=d&&d.id==='pv-entry'?ent-e:0;// dragging a limit/stop entry carries its SL/TP along
    for(const k of ['sl','tp']){const on=exitOn(k),id='pv-'+k,dragging=d&&d.id===id;
    const p=dragging?d.price:on?exitPx(k,side,e)+shift:nearPx(g,ent,(k==='tp'?1:-1)*sg,exitTicks(k)),kk=Math.round(Math.abs(p-ent)/t),wrong=k==='sl'?sg*(p-ent)>=0:sg*(p-ent)<=0,usd=tv?' · '+(k==='tp'?'+':'−')+(kk*tv*q).toFixed(2)+' $':'';
    if(on||dragging)rows.push({kind:'pv',id,price:p,color:k==='tp'?COL.tp:COL.sl,pill:k.toUpperCase(),text:wrong?L('past the entry · move it','trecut de intrare · mută-l'):(side==='buy'?'Buy':'Sell')+' · '+kk+' ticks'+usd,ghost:true,x:on,moving:dragging,warn:wrong});
    else if(!pend&&!quiet(g,ent))rows.push({kind:'pv',id,price:p,color:k==='tp'?COL.tp:COL.sl,pill:'+'+k.toUpperCase(),text:L('drag to set','trage ca să setezi'),ghost:true,off:true})}}
  else if(pos(pp.avg)){// in a trade without SL or TP: "+SL"/"+TP" chips, drag or click to add one for the whole position
    const ps=pp.qty>0?1:-1,close=ps>0?'sell':'buy',os=acc.orders(s),mark=lastPrice()||pp.avg,pv=acc.pv(s),n=Math.abs(pp.qty);
    for(const k of ['sl','tp']){const type=k==='sl'?'stop':'limit';if(os.some(o=>o.side===close&&o.type===type))continue;const id='at-'+k,dragging=d&&d.id===id;
      const base=k==='sl'?(ps>0?Math.min(pp.avg,mark):Math.max(pp.avg,mark)):(ps>0?Math.max(pp.avg,mark):Math.min(pp.avg,mark)),p=dragging?d.price:nearPx(g,base,(k==='tp'?1:-1)*ps,exitTicks(k));
      const res=pos(pv)?(p-pp.avg)*ps*n*pv:null,kk=Math.round(Math.abs(p-pp.avg)/t);
      rows.push(dragging?{kind:'pv',id,price:p,color:k==='tp'?COL.tp:COL.sl,pill:k.toUpperCase(),text:(res!=null?(res>=0?'+':'−')+Math.abs(res).toFixed(2)+' $ · ':'')+kk+' ticks',ghost:true,moving:true}
        :{kind:'pv',id,price:p,color:k==='tp'?COL.tp:COL.sl,pill:'+'+k.toUpperCase(),text:L('drag to add','trage ca să adaugi'),ghost:true,off:true})}}
  return rows;
}
// SL/TP the bridge reports on a waiting entry of a real account
function pendExits(o){return pos(o.sl)||pos(o.tp)?{sl:o.sl,tp:o.tp,entry:true}:{}}
function pill(ctx,g,r,y){
  // [ qty | text ] [ ✕ ]  — like TradingView's chart-trading labels
  ctx.font='700 11px system-ui,Arial,sans-serif';const pw=Math.max(18,ctx.measureText(r.pill).width+12);ctx.font='600 11px system-ui,Arial,sans-serif';const tw=ctx.measureText(r.text).width+14,xw=r.kind==='order'||r.kind==='pos'||r.x?20:0;
  const x1=r.right||g.right-EDGE,x0=Math.max(4,x1-(pw+tw+xw+(xw?3:0))),h=18,top=Math.round(y)-9;
  ctx.globalAlpha=r.off?.55:r.ghost?.85:1;ctx.fillStyle=r.color;ctx.fillRect(x0,top,pw,h);ctx.fillStyle='#0b1522';ctx.fillRect(x0+pw,top,tw,h);ctx.strokeStyle=r.color;ctx.lineWidth=1;ctx.strokeRect(x0+.5,top+.5,pw+tw-1,h-1);
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='700 11px system-ui,Arial,sans-serif';ctx.fillText(r.pill,x0+pw/2,y);ctx.font='600 11px system-ui,Arial,sans-serif';ctx.fillStyle=r.color==='#ff5267'?'#ff9aa8':r.color;ctx.textAlign='left';ctx.fillText(r.text,x0+pw+7,y);
  const hit={id:r.id,kind:r.kind,y,x0,x1:x0+pw+tw,price:r.price,color:r.color,off:!!r.off};
  if(xw){const cx0=x0+pw+tw+3;ctx.fillStyle='#0b1522';ctx.fillRect(cx0,top,xw,h);ctx.strokeStyle=r.color;ctx.strokeRect(cx0+.5,top+.5,xw-1,h-1);ctx.fillStyle='#ff9aa8';ctx.textAlign='center';ctx.fillText('✕',cx0+xw/2,y+.5);hit.cx=cx0+xw/2;hit.x1=cx0+xw}
  ctx.globalAlpha=1;return hit;
}
function draw(ctx,g){
  /* positions and working orders stay on the chart with the panel closed (on a phone the panel covers the chart); order previews only while it is open */
  const closed=!ui.open;const s=sym();if(!acc.usable(s)&&acc.kind==='live')return;
  if(g.phase==='plot'){
    ticket.hits=[];const p=acc.position(s);ctx.save();ctx.textBaseline='middle';
    const rows=[];if(p.qty&&pos(p.avg))rows.push({kind:'pos',price:p.avg,color:COL.pos,pill:String(Math.abs(p.qty)),text:(p.qty>0?'Long':'Short')+' · '+money(p.open)+(mg.be.on||mg.trail.on?' · '+[mg.be.on?'BE':'',mg.trail.on?'TRAIL':''].filter(Boolean).join('+'):''),id:'pos'});
    for(const o of acc.orders(s)){const moving=ticket.drag?.id===o.id;const price=moving?ticket.drag.price:o.price;if(!pos(price))continue;const tag=o.tag==='bracket'?'':o.tag;const closing=p.qty&&pos(p.avg)&&(o.side==='buy')===(p.qty<0),pvv=acc.pv(s),q2=Math.min(o.qty,Math.abs(p.qty)),res=closing&&pos(pvv)?(price-p.avg)*Math.sign(p.qty)*q2*pvv:null,tk=closing?Math.round(Math.abs(price-p.avg)/tickOf()):0;rows.push({kind:'order',id:o.id,price,color:COL[o.side],pill:String(o.qty),text:(o.side==='buy'?'Buy ':'Sell ')+(o.type==='stop'?'Stop':o.type==='limit'?'Limit':'Market')+(tag?' · '+tag:'')+(res!==null?' · '+(res>=0?'+':'−')+Math.abs(res).toFixed(2)+' $ · '+tk+' ticks':''),moving});
      /* SL/TP waiting on a pending entry: drawn now so they can be moved before the fill; they follow the entry when it moves */
      if(o.entry){const pvv2=acc.pv(s);for(const k of ['sl','tp']){const xid=o.id+':'+k,mv=ticket.drag?.id===xid;let xp=mv?ticket.drag.price:o[k];if(!mv&&moving&&pos(xp))xp=xp+price-o.price;if(!pos(xp))continue;const n2=Math.round(Math.abs(xp-price)/tickOf()),usd=pos(pvv2)?' · '+(k==='tp'?'+':'−')+(Math.abs(xp-price)*o.qty*pvv2).toFixed(2)+' $':'';rows.push({kind:'att',id:xid,price:xp,color:k==='tp'?COL.tp:COL.sl,pill:k.toUpperCase(),text:(o.side==='buy'?'Buy ':'Sell ')+(o.type==='stop'?'Stop':'Limit')+' · '+n2+' ticks'+usd,moving:mv,x:!!acc.setExit,fixed:!acc.setExit})}}}
    if(!closed)rows.push(...previewRows(s,g));
    ticket.ask=null;if(s.startsWith('ct:')){const q=quoteNow();if(q.ok&&pos(q.ask)&&q.ask>q.bid){const y=g.Y(q.ask);if(y>=g.top&&y<=g.bottom){ticket.ask={y,price:q.ask};ctx.strokeStyle='#ff8a9a';ctx.globalAlpha=.55;ctx.lineWidth=1;ctx.setLineDash([1,3]);ctx.beginPath();ctx.moveTo(0,Math.round(y)+.5);ctx.lineTo(g.right,Math.round(y)+.5);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1}}}
    // labels at (nearly) the same price go side by side, leftwards, instead of covering each other
    const placed=[],put=(r,y)=>{let right=g.right-EDGE;for(const q of placed)if(Math.abs(q.y-y)<18&&right>q.x0-6)right=q.x0-6;r.right=right;const h=pill(ctx,g,r,y);placed.push({y,x0:h.x0});return h};
    for(const r of rows){const y=g.Y(r.price);if(!(y>=g.top&&y<=g.bottom))continue;if(r.off){ctx.strokeStyle=r.color;ctx.globalAlpha=.35;ctx.lineWidth=1;ctx.setLineDash([2,4]);ctx.beginPath();ctx.moveTo(0,Math.round(y)+.5);ctx.lineTo(g.right,Math.round(y)+.5);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;ticket.hits.push(put(r,y));continue}ctx.strokeStyle=r.color;ctx.globalAlpha=r.ghost?.7:1;ctx.lineWidth=r.moving?2:1;ctx.setLineDash(r.kind==='pos'?[]:r.ghost?[2,3]:[6,4]);ctx.beginPath();ctx.moveTo(0,Math.round(y)+.5);ctx.lineTo(g.right,Math.round(y)+.5);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      ticket.hits.push({...put(r,y),fixed:!!r.fixed})}
    ctx.restore();
  }else{
    ctx.save();ctx.font='700 10px system-ui,Arial,sans-serif';ctx.textBaseline='middle';ctx.textAlign='right';
    if(ticket.ask){const a=ticket.ask;ctx.fillStyle='#3a1f2a';ctx.fillRect(g.axisX+2,a.y-8,g.axis-3,16);ctx.strokeStyle='#ff8a9a';ctx.strokeRect(g.axisX+2.5,a.y-7.5,g.axis-4,15);ctx.fillStyle='#ffb3bf';ctx.fillText(fmtP(a.price),g.w-5,a.y)}
    for(const h of ticket.hits){if(h.off||!(h.y>=g.top&&h.y<=g.bottom))continue;ctx.fillStyle=h.color;ctx.fillRect(g.axisX+2,h.y-8,g.axis-3,16);ctx.fillStyle='#08111c';ctx.fillText(fmtP(h.price),g.w-5,h.y)}
    ctx.restore();
  }
}
function hitAt(x,y){for(const h of ticket.hits){if(h.fixed)continue;if(h.kind==='pos'){if(h.cx&&Math.abs(x-h.cx)<=10&&Math.abs(y-h.y)<=9)return {...h,part:'x'};continue}if(h.cx&&Math.abs(x-h.cx)<=10&&Math.abs(y-h.y)<=9)return {...h,part:'x'};if(!h.off&&Math.abs(y-h.y)<=4||x>=h.x0&&x<=h.x1&&Math.abs(y-h.y)<=9)return {...h,part:'line'}}return null}
// dragging a preview line edits the ticket (no order is sent)
function applyPreview(id,price){const t=tickOf(),sg=ticket.side==='buy'?1:-1;
  if(id==='pv-entry'){const old=entryRef();$('ztPrice').value=fmtP(price);ticket.type=kindAt(ticket.side,price);if(pos(old))for(const k of ['sl','tp'])if(pos(ticket.anchor[k]))setExit(k,ticket.anchor[k]+price-old)}
  else{const e=entryRef(),k=id==='pv-tp'?'tp':'sl';if(!pos(e))return;const n=Math.round(sg*(price-e)/t)*(k==='tp'?1:-1);if(n<1){ui.toast(k==='tp'?L('TP must be in profit from the entry.','TP trebuie să fie în profit față de intrare.'):L('SL must be at a loss from the entry.','SL trebuie să fie în pierdere față de intrare.'),true);return}setExit(k,price);$(k==='tp'?'ztTp':'ztSl').value=String(n);$(k==='tp'?'ztTpOn':'ztSlOn').checked=true}
  ui.render(true)}
// add a SL/TP to the open position (one order for the whole position; cancelled automatically when the position is flat)
async function attachExit(k,price){const p=acc.position(sym());if(!p.qty||!pos(price))return;price=rt(price);const sg=p.qty>0?1:-1,l=lastPrice();
  {const close=sg>0?'sell':'buy',tr=triggersNow(close,k==='sl'?'stop':'limit',price);if(tr){ui.toast((k==='sl'?'SL':'TP')+L(' not added: at ',' neadăugat: la ')+fmtP(price)+L(' it would close at once, the ',' s-ar închide imediat, ')+tr.label+L(' is ',' e ')+fmtP(tr.ref)+'.',true);return}if(!tr&&!quoteNow().ok&&pos(l)&&(k==='sl'?sg*(price-l)>=0:sg*(price-l)<=0)){ui.toast((k==='sl'?'SL':'TP')+L(' must be on the other side of the market (now ',' trebuie să fie de cealaltă parte a pieței (acum ')+fmtP(l)+').',true);return}}
  const pv=acc.pv(sym()),res=pos(pv)?(price-p.avg)*sg*Math.abs(p.qty)*pv:null,txt=(k==='sl'?'SL':'TP')+' @ '+fmtP(price)+(res!=null?' ('+(res>=0?'+':'−')+Math.abs(res).toFixed(2)+' $)':'')+L(' for ',' pentru ')+(p.qty>0?'Long ':'Short ')+Math.abs(p.qty);
  const key=orderKey();if($('ztConfirm').checked&&(!await ui.ask(orderTag()+L('Add ','Adaugă ')+txt)||!sameOrder(key)))return;
  const r=await acc.attach(k,price);if(!r.ok)ui.toast(r.error,true);else ui.toast(L('Added ','Adăugat ')+txt);ui.render(true);T()?.redraw()}
function setupChart(){
  const canvas=$('chart');if(!canvas)return;const local=e=>{const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;const {x,y}=local(e),h=hitAt(x,y);if(!h)return;e.stopImmediatePropagation();e.preventDefault();if(!ui.open&&h.part==='x'&&!PANE)ui.toggle(true);
    if(h.part==='x'&&h.kind==='pos'){ui.closePos();return}if(h.part==='x'&&(h.id==='pv-tp'||h.id==='pv-sl')){$(h.id==='pv-tp'?'ztTpOn':'ztSlOn').checked=false;setExit(h.id==='pv-tp'?'tp':'sl',null);ui.render(true);T()?.redraw();return}if(h.part==='x'&&h.id==='pv-entry'){const b=document.querySelector('[data-zt-type="market"]');if(b)b.click();else{ticket.type='market';ui.render(true)}T()?.redraw();return}if(h.part==='x'&&h.kind==='att'){const [oid,k]=String(h.id).split(':');acc.setExit(Number(oid),k,null).then(r=>{if(!r.ok)ui.toast(r.error,true);ui.render(true);T()?.redraw()});return}if(h.part==='x'){acc.cancel(h.id).then(r=>{if(!r.ok)ui.toast(r.error,true);ui.render(true);T()?.redraw()});return}
    ticket.drag={id:h.id,price:h.price,start:h.price,pointer:e.pointerId,off:h.off};try{canvas.setPointerCapture(e.pointerId)}catch{}},true);
  canvas.addEventListener('pointermove',e=>{const {x,y}=local(e);if(ticket.drag){e.stopImmediatePropagation();const p=T()?.priceAtY(y);if(pos(p)){ticket.drag.price=rt(p);T()?.redraw()}return}if(!e.buttons){const h=hitAt(x,y);if(h){canvas.style.cursor=h.part==='x'?'pointer':'ns-resize';canvas.dataset.zt='1'}else if(canvas.dataset.zt){canvas.style.cursor='';delete canvas.dataset.zt}}},true);
  const end=e=>{const d=ticket.drag;if(!d)return;e.stopImmediatePropagation();ticket.drag=null;try{canvas.releasePointerCapture(d.pointer)}catch{}if(/^\d+:(sl|tp)$/.test(String(d.id))){const [oid,k]=String(d.id).split(':');if(d.price!==d.start)acc.setExit(Number(oid),k,d.price).then(r=>{if(!r.ok)ui.toast(r.error,true);ui.render(true);T()?.redraw()});else T()?.redraw();return}if(String(d.id).startsWith('at-')){attachExit(d.id.slice(3),d.price);T()?.redraw()}else if(String(d.id).startsWith('pv-')){if(d.price!==d.start)applyPreview(d.id,d.price);else if(d.off&&(d.id==='pv-tp'||d.id==='pv-sl')){$(d.id==='pv-tp'?'ztTpOn':'ztSlOn').checked=true;setExit(d.id==='pv-tp'?'tp':'sl',d.price);ui.render(true)}T()?.redraw()}else if(d.price!==d.start&&(()=>{const o=acc.orders(sym()).find(x=>x.id===d.id),p=acc.position(sym());if(!o||!p.qty||(o.side==='buy')!==(p.qty<0)||!['stop','limit'].includes(o.type))return true;const tr=triggersNow(o.side,o.type,d.price);if(!tr)return true;
      ui.toast((o.type==='stop'?'SL':'TP')+L(' not moved: at ',' nemutat: la ')+fmtP(d.price)+L(' it would close at once, the ',' s-ar închide imediat, ')+tr.label+L(' is ',' e ')+fmtP(tr.ref)+(spreadText(quoteNow())?' (spread '+spreadText(quoteNow())+')':'')+'.',true);T()?.redraw();return false})())acc.modify(d.id,d.price).then(r=>{if(!r.ok)ui.toast(r.error,true);ui.render(true);T()?.redraw()});else T()?.redraw()};
  canvas.addEventListener('pointerup',end,true);canvas.addEventListener('pointercancel',end,true);
  // right-click: remember the price, then add trading items to the terminal's own menu
  canvas.addEventListener('contextmenu',e=>{const {y}=local(e);ticket.menuPrice=T()?.priceAtY(y);setTimeout(addMenuItems,0)},true);
}
function addMenuItems(){
  const m=$('chartContextMenu');if(!m||m.hidden||!ui.open||!pos(ticket.menuPrice)||!acc.usable(sym()))return;m.querySelectorAll('.zt-menu').forEach(n=>n.remove());
  const p=rt(ticket.menuPrice),sep=document.createElement('div'),first=m.firstChild;sep.className='ctx-separator zt-menu';m.insertBefore(sep,first);
  for(const side of ['buy','sell']){const type=kindAt(side,p),b=document.createElement('button');b.type='button';b.className='zt-menu';b.setAttribute('role','menuitem');b.innerHTML='<span style="color:'+(side==='buy'?COL.buy:COL.sell)+'">●</span> '+(side==='buy'?'Buy ':'Sell ')+(type==='limit'?'Limit':'Stop')+' '+qty()+' @ '+esc(fmtP(p))+(acc.kind==='live'?' · LIVE':'');b.onclick=()=>{m.hidden=true;send({side,type,price:p})};m.insertBefore(b,sep)}
  const r=m.getBoundingClientRect();if(r.bottom>innerHeight-8)m.style.top=Math.max(8,innerHeight-r.height-8)+'px'
}
// DOM ladder: click bid size to buy, ask size to sell, at that price (limit or stop chosen from the last price)
function setupDOM(){
  const dom=$('dom');if(!dom)return;
  dom.addEventListener('click',e=>{if(!ui.open||!$('ztDom').checked)return;const cell=e.target.closest('.depth'),row=e.target.closest('.dom-row');if(!cell||!row||row.classList.contains('dom-header'))return;const p=Number(row.children[1]?.textContent.replace(/,/g,''));if(!pos(p))return;const side=cell.classList.contains('bid')?'buy':'sell',price=rt(p);send({side,type:kindAt(side,price),price})});
  new MutationObserver(()=>markDOM()).observe(dom,{childList:true});
}
function markDOM(){const dom=$('dom');if(!dom||!ui.open)return;const os=acc.orders(sym());if(!os.length)return;const byP=new Map();for(const o of os){const k=fmtP(o.price);byP.set(k,(byP.get(k)||'')+(o.side==='buy'?'B':'S')+o.qty+' ')}for(const row of dom.querySelectorAll('.dom-row')){const c=row.children[1];if(!c)continue;const t=byP.get(Number(c.textContent.replace(/,/g,'')).toFixed(dec(tickOf())));if(t){row.classList.add('zt-has-order');row.dataset.zt=t.trim()}}}

// ------------------------------------------------------------------ live price feed into paper broker (called from terminal.js)
let bboCache={t:0,v:{bid:null,ask:null}};
function onTrade(s,p,t,side,q,isReplay){
  if(!pos(p)||!X.MARKETS[s])return;const now=Date.now();
  if(isReplay){if(!replay.on)return;if(now-replay.bt>100){replay.bt=now;replay.b=T()?.bbo()||{}}const b=replay.b||{},ok=pos(b.bid)&&pos(b.ask)&&b.ask>=b.bid&&Math.abs(b.bid-p)<=tickOf()*50;rsim.quote(s,{bid:ok?b.bid:p,ask:ok?b.ask:p,last:p,t});rsim.trade(s,{p,t});try{if(excGet().price(s,p,replay.id))excDirty=true}catch{}if(now-ticket.lastQuote>250){ticket.lastQuote=now;ui.quote();excSync(now)}return}if(now-bboCache.t>250||bboCache.s!==s){bboCache={t:now,s,v:T()?.bbo()||{bid:null,ask:null}}}const b=bboCache.v;
  const ct=s.startsWith('ct:'),fb=ct?bridge.ct.cur?.bbo:bridge.cur?.bbo,br=s.startsWith('rt:')||ct;const bid=br&&fb?.bid?fb.bid:b.bid,ask=br&&fb?.ask?fb.ask:b.ask;
  const w50=ct?Infinity:tickOf()*50,okQ=pos(bid)&&pos(ask)&&ask>=bid&&Math.abs(bid-p)<=w50&&Math.abs(ask-p)<=w50;sim.quote(s,{bid:okQ?bid:p,ask:okQ?ask:p,last:p,t:fin(t)&&Math.abs(now-t)<60000?t:now});sim.trade(s,{p,t:now});window.ZafaRobot?.poke();try{if(excGet().price(s,p,'!replay'))excDirty=true}catch{}
  if(now-ticket.lastQuote>250){ticket.lastQuote=now;ui.quote();excSync(now)}
}

// ------------------------------------------------------------------ panel
const ui={open:false,timer:null,askResolve:null,
  build(){
    const rail=$('widgetrail');if(!rail)return false;
    const sec=document.createElement('section');sec.className='panel widget zt';sec.id='widget-trade';sec.hidden=true;
    sec.innerHTML=`<div class="head"><h2>TRADE</h2><span class="zt-mode" id="ztMode">PAPER</span><button class="closewidget" id="ztClose" aria-label="${L('Close the Trade panel','Închide panoul Trade')}">×</button></div>
<div class="zt-body">
 <label class="zt-row">${L('Account','Cont')} <select id="ztAccount"><option value="paper">${L('Paper · ZAFA simulator','Paper · Simulator ZAFA')}</option></select></label>
 <div class="zt-bal" id="ztBal"></div>
 <label class="zt-sw zt-confirm"><span>${L('Confirm orders','Confirmă ordinele')}</span><input type="checkbox" id="ztConfirm" role="switch"></label>
 <div class="zt-live" id="ztLiveBox" hidden><button type="button" class="zt-connbtn" id="ztConnSum" aria-haspopup="dialog"></button><dialog class="zt-conn" id="ztConn" aria-labelledby="ztConnTitle"><div class="zt-conn-head"><b id="ztConnTitle">${L('Connect a broker','Conectează un broker')}</b><button type="button" id="ztConnClose" aria-label="${L('Close','Închide')}">✕</button></div><div class="zt-conn-body">
  <div class="zt-bridge" id="ztBridge"></div>
  <details class="zt-ct zt-rt" id="ztRtBox"><summary><span class="zt-ct-t"><b>Rithmic</b><small>${L('Futures: CME via Rithmic','Futures: CME prin Rithmic')}</small></span><em class="zt-ct-go" id="ztRtGo">${L('Connect','Conectează')}</em></summary>
  <form id="ztLogin" class="zt-login" autocomplete="on"><label>${L('System','Sistem')} <select id="ztSystem"><option>Rithmic Test</option></select></label><label>${L('User','Utilizator')} <input id="ztUser" autocomplete="username" spellcheck="false" required></label><label>${L('Password','Parolă')} <input id="ztPass" type="password" autocomplete="current-password" required></label><label class="zt-check" title="${L('If the connection drops, the bridge logs in again by itself. Your password stays only in the bridge memory on this computer until you log out.','Dacă legătura cade, conectorul se loghează singur din nou. Parola rămâne doar în memoria conectorului de pe acest calculator, până la logout.')}"><input type="checkbox" id="ztKeep"> ${L('Reconnect automatically','Reconectare automată')}</label><button type="submit" id="ztLoginBtn">${L('Connect to Rithmic','Conectare Rithmic')}</button><small>${L('Your details go only to the connector on this computer, then to Rithmic. They are not saved.','Datele se trimit doar conectorului de pe acest calculator, apoi la Rithmic. Nu sunt salvate.')}</small></form>
  <div class="zt-session" id="ztSession" hidden><span id="ztSessionText"></span><button type="button" id="ztLogout">${L('Log out','Deconectare')}</button></div>
  </details>
  <details class="zt-ct" id="ztCtBox"><summary><span class="zt-ct-t"><b>cTrader</b><small>${L('CFDs: forex, indices, gold · Demo','CFD-uri: forex, indici, aur · Demo')}</small></span><em class="zt-ct-go" id="ztCtGo">${L('Connect','Conectează')}</em></summary>
   <form id="ztCtLogin" class="zt-login" autocomplete="off"><label>${L('Environment','Mediu')} <select id="ztCtEnv"><option value="demo">Demo</option><option value="live">Live</option></select></label><label>Client ID <input id="ztCtId" spellcheck="false" autocomplete="off" required></label><label>Client Secret <input id="ztCtSecret" type="password" autocomplete="off" required></label><label class="zt-wide">Access token <input id="ztCtToken" type="password" autocomplete="off" required></label><label class="zt-chk zt-wide"><input type="checkbox" id="ztCtRemember" checked> ${L('Keep me signed in on this computer','Ține-mă conectat pe acest calculator')}</label><button type="submit" id="ztCtBtn">${L('Connect to cTrader','Conectare cTrader')}</button><small>${L('From your app at openapi.ctrader.com (Playground → access token). Sent only to the connector on this computer, then to cTrader. With “Keep me signed in” they are saved on this computer, encrypted for your Windows user, and the connector signs in by itself when it starts.','Din aplicația ta de pe openapi.ctrader.com (Playground → access token). Se trimit doar conectorului de pe acest calculator, apoi la cTrader. Cu „Ține-mă conectat” se salvează pe acest calculator, criptat pentru utilizatorul tău Windows, iar conectorul se loghează singur la pornire.')}</small></form>
   <div class="zt-session" id="ztCtSession" hidden><span id="ztCtText"></span><button type="button" id="ztCtLogout">${L('Log out','Deconectare')}</button><button type="button" id="ztCtForget" class="zt-link" hidden>${L('Forget saved login','Șterge login-ul salvat')}</button></div>
  </details>
  <div class="zt-conn-msg" id="ztConnMsg" role="status" hidden></div>
 </div></dialog></div>
 <div class="zt-lock" id="ztLock" hidden></div>
 <div class="zt-why" id="ztWhy" hidden></div>
 <div class="zt-instr"><b id="ztSym">—</b><select id="ztSpec" aria-label="Contract"></select><span id="ztQuote" class="zt-quote">—</span></div>
 <div class="zt-quotes" role="group" aria-label="${L('Side','Direcție')}"><button type="button" id="ztSell" class="zt-q sell" aria-pressed="false"><span>Sell</span><b id="ztBid">—</b></button><span class="zt-spread" id="ztSpread" title="Spread">—</span><button type="button" id="ztBuy" class="zt-q buy" aria-pressed="true"><span>Buy</span><b id="ztAsk">—</b></button></div>
 <div class="zt-types" role="tablist" aria-label="${L('Order type','Tip ordin')}"><button type="button" role="tab" data-zt-type="market">Market</button><button type="button" role="tab" data-zt-type="limit">Limit</button><button type="button" role="tab" data-zt-type="stop">Stop</button></div>
 <label id="ztPriceRow">${L('Price','Preț')}<span class="zt-pair"><input id="ztPrice" type="number" step="any" inputmode="decimal"><em id="ztPriceTicks" class="zt-unit"></em></span></label>
 <label><span id="ztQtyLbl">${L('Contracts','Contracte')}</span><input id="ztQty" type="number" min="1" step="1" value="1" inputmode="numeric"></label>
 <div class="zt-risk"><label class="zt-sw"><span>${L('Size by risk','Mărime după risc')}</span><input type="checkbox" id="ztRiskOn" role="switch"></label><span class="zt-pair"><input id="ztRisk" type="number" min="1" step="any" inputmode="decimal" aria-label="${L('Risk per trade in $','Risc pe tranzacție în $')}"><em class="zt-unit">$</em></span><small id="ztRiskNote" class="zt-usd"></small></div>
 <div class="zt-info"><span>${L('Tick value','Valoare tick')}</span><b id="ztTickVal">—</b></div>
 <div class="zt-exits" hidden><div class="zt-exit-h">${L('Exits','Ieșiri')}</div><div class="zt-tpl" id="ztTpl" role="group" aria-label="${L('Bracket templates','Template-uri bracket')}"></div>
  <div class="zt-exit"><label class="zt-sw"><span>Take profit</span><input type="checkbox" id="ztTpOn" role="switch"></label><span class="zt-pair"><input id="ztTpPrice" type="number" step="any" aria-label="${L('Take profit price','Preț take profit')}"><input id="ztTp" type="number" min="1" step="1" value="40" aria-label="${L('Take profit in ticks','Take profit în ticks')}"><em class="zt-unit">ticks</em></span><small id="ztTpUsd" class="zt-usd"></small></div>
  <div class="zt-exit"><label class="zt-sw"><span>Stop loss</span><input type="checkbox" id="ztSlOn" role="switch"></label><span class="zt-pair"><input id="ztSlPrice" type="number" step="any" aria-label="${L('Stop loss price','Preț stop loss')}"><input id="ztSl" type="number" min="1" step="1" value="20" aria-label="${L('Stop loss in ticks','Stop loss în ticks')}"><em class="zt-unit">ticks</em></span><small id="ztSlUsd" class="zt-usd"></small></div>
 </div>
 <div class="zt-exits zt-mgmt" hidden><div class="zt-exit-h">${L('Auto management','Management automat')}</div>
  <div class="zt-exit"><label class="zt-sw"><span>Break-even</span><input type="checkbox" id="ztBeOn" role="switch"></label><span class="zt-pair zt-pair2"><input id="ztBeTrig" type="number" min="1" step="1" aria-label="${L('Trigger in ticks of profit','Declanșare la ticks profit')}"><em class="zt-unit">${L('ticks profit','ticks profit')}</em><input id="ztBeOff" type="number" min="0" step="1" aria-label="${L('Ticks beyond entry','Ticks peste intrare')}"><em class="zt-unit">+${L('ticks','ticks')}</em></span></div>
  <div class="zt-exit"><label class="zt-sw"><span>Trailing stop</span><input type="checkbox" id="ztTrOn" role="switch"></label><span class="zt-pair zt-pair2"><input id="ztTrDist" type="number" min="1" step="1" aria-label="${L('Trail distance in ticks','Distanța în ticks')}"><em class="zt-unit">${L('ticks away','ticks distanță')}</em><input id="ztTrStep" type="number" min="1" step="1" aria-label="${L('Step in ticks','Pas în ticks')}"><em class="zt-unit">${L('step','pas')}</em></span></div>
  <small class="zt-usd" id="ztMgNote">${L('Moves the stop of the open position while this page is open. Needs a stop loss.','Mută stop-ul poziției deschise cât timp pagina e deschisă. Are nevoie de stop loss.')}</small>
 </div>
 <button type="button" id="ztSubmit" class="zt-submit buy">Buy</button>
 <div class="zt-ask" id="ztAsk2" hidden><span id="ztAskText"></span><button type="button" id="ztAskYes">${L('Send','Trimite')}</button><button type="button" id="ztAskNo">${L('Cancel','Anulează')}</button></div>
 <div class="zt-pos" id="ztPos" hidden></div>
 <div class="zt-copy-note" id="ztCopyNote" hidden></div>
 <details class="zt-prop" id="ztProp"><summary id="ztPropSum"></summary><div class="zt-prop-body">
  <div class="zt-prop-meters" id="ztPropMeters"></div>
  <label class="zt-sw"><span>${L('Track and enforce these rules on this account','Urmărește și aplică regulile pe acest cont')}</span><input type="checkbox" id="ztPropOn" role="switch"></label>
  <div class="zt-prop-grid">
   <label>${L('Starting balance','Sold inițial')}<input id="ztPropStart" type="number" min="0" step="100"></label>
   <label>${L('Max loss (drawdown)','Pierdere maximă (drawdown)')}<input id="ztPropMax" type="number" min="0" step="50"></label>
   <label>${L('Drawdown type','Tip drawdown')}<select id="ztPropType"><option value="eod">${L('End of day trailing','Trailing la final de zi')}</option><option value="intraday">${L('Intraday trailing','Trailing intraday')}</option><option value="static">${L('Static','Fix')}</option></select></label>
   <label>${L('Trailing stops at','Trailing se oprește la')}<input id="ztPropLock" type="number" min="0" step="100" placeholder="${L('= starting balance','= sold inițial')}"></label>
   <label>${L('Daily loss limit','Limită pierdere zilnică')}<input id="ztPropDaily" type="number" min="0" step="50" placeholder="0 = ${L('none','fără')}"></label>
   <label>${L('Profit target','Țintă profit')}<input id="ztPropTarget" type="number" min="0" step="100" placeholder="0 = ${L('none','fără')}"></label>
   <label>${L('Consistency (best day max %)','Consistență (zi maximă %)')}<input id="ztPropCons" type="number" min="0" max="100" step="5" placeholder="0 = ${L('none','fără')}"></label>
   <label>${L('Max contracts','Contracte maxime')}<input id="ztPropQty" type="number" min="0" step="1" placeholder="0 = ${L('none','fără')}"></label>
  </div>
  <small>${L('Copy the numbers from your prop firm dashboard: firms change their rules, ZAFA does not guess them. With tracking on, new orders that would break the drawdown, the daily limit or the contract cap are refused. Trading day starts 18:00 New York.','Copiază cifrele din dashboard-ul firmei prop: firmele își schimbă regulile, ZAFA nu le ghicește. Cu urmărirea pornită, ordinele noi care ar încălca drawdown-ul, limita zilnică sau numărul de contracte sunt refuzate. Ziua de tranzacționare începe la 18:00 New York.')}</small>
  <button type="button" class="zt-link" id="ztPropReset">${L('Reset tracking (new account)','Resetează urmărirea (cont nou)')}</button>
 </div></details>
 <details class="zt-prop zt-copy" id="ztCopy" hidden><summary id="ztCopySum"></summary><div class="zt-prop-body">
  <div class="zt-accts" id="ztAccts"></div>
  <label class="zt-sw"><span>${L('Copy my orders from the leader to the follower accounts','Copiază ordinele mele de pe contul lider pe conturile urmăritoare')}</span><input type="checkbox" id="ztCopyOn"></label>
  <label class="zt-copy-lead">${L('Leader account','Cont lider')}<select id="ztCopyLeader"></select></label>
  <div class="zt-copy-rows" id="ztCopyRows"></div>
  <button type="button" class="zt-btn-sm" id="ztCopySave">${L('Save copier','Salvează copier-ul')}</button>
  <small>${L('Orders you place in ZAFA on the leader (entry, SL/TP, moves, cancel, Flatten, Cancel all, STOP) are repeated on each active follower. Each copy is checked against that account\'s own risk rules: a locked or over-limit account is skipped and you get a message. Orders placed outside ZAFA are not copied. Ask your prop firm whether copying between accounts is allowed.','Ordinele pe care le pui din ZAFA pe contul lider (intrare, SL/TP, mutări, anulări, Flatten, Cancel all, STOP) se repetă pe fiecare cont urmăritor activ. Fiecare copie trece prin regulile de risc ale contului ei: un cont blocat sau peste limită e sărit și primești un mesaj. Ordinele puse în afara ZAFA nu se copiază. Întreabă firma de prop dacă au voie copierea între conturi.')}</small>
 </div></details>
 <details class="zt-more" id="ztMore"><summary>${L('Account, orders and risk','Cont, ordine și risc')}</summary><div class="zt-more-body">
 <div class="zt-metrics" id="ztMetrics"></div>
 <div class="zt-actions"><button type="button" id="ztFlat">Flatten</button><button type="button" id="ztRev">Reverse</button><button type="button" id="ztCxl">Cancel all</button></div>
 <button type="button" id="ztKill" class="zt-kill">${L('KILL SWITCH','STOP TOTAL')}</button>
 <div class="zt-opts"><label class="zt-check"><input type="checkbox" id="ztDom" checked> ${L('Click to trade on DOM','Click pe DOM')}</label><label class="zt-check"><input type="checkbox" id="ztHot"> ${L('Hotkeys','Taste rapide')}</label><button type="button" id="ztHotHelp" class="zt-help-btn" aria-expanded="false" title="${L('Hotkeys','Taste rapide')}">?</button></div>
 <div class="zt-help" id="ztHelp" hidden><b>${L('Hotkeys (when not typing in a field)','Taste rapide (când nu scrii într-un câmp)')}</b><span><kbd>B</kbd> / <kbd>S</kbd> ${L('pick Buy / Sell','alege Buy / Sell')}</span><span><kbd>M</kbd> <kbd>L</kbd> <kbd>T</kbd> Market / Limit / Stop</span><span><kbd>+</kbd> / <kbd>−</kbd> ${L('contracts','contracte')}</span><span><kbd>1</kbd>–<kbd>8</kbd> ${L('bracket template','template bracket')}</span><span><kbd>Enter</kbd> ${L('send the ticket','trimite ordinul')}</span><span><kbd>Shift</kbd>+<kbd>F</kbd> Flatten · <kbd>Shift</kbd>+<kbd>C</kbd> Cancel all · <kbd>Shift</kbd>+<kbd>R</kbd> Reverse</span><span><kbd>Esc</kbd> ${L('cancel the confirmation','anulează confirmarea')}</span><small>${L('Orders still ask for confirmation when “Confirm orders” is on.','Ordinele cer în continuare confirmare când „Confirmă ordinele” e activ.')}</small></div>
 <div class="zt-tabs" role="tablist"><button type="button" data-zt-tab="orders">${L('Orders','Ordine')}</button><button type="button" data-zt-tab="fills">${L('Fills','Execuții')}</button><button type="button" data-zt-tab="history">${L('History','Istoric')}</button><button type="button" data-zt-tab="rules">${L('Rules','Reguli')}</button></div>
 <div class="zt-table" id="ztTable"></div>
 <p class="zt-note" id="ztNote"></p>
 </div></details>
 <div class="zt-toast" id="ztToast" role="status" aria-live="polite"></div>
</div>`;
    rail.appendChild(sec);
    const paperBtn=document.querySelector('[data-widget="paper"]'),btn=document.createElement('button');btn.className='widget-button';btn.id='ztToggle';btn.type='button';btn.setAttribute('aria-pressed','false');btn.textContent='+ Trade (Paper / Live)';
    if(paperBtn)paperBtn.after(btn);else document.body.appendChild(btn);
    btn.onclick=()=>this.toggle(!this.open);$('ztClose').onclick=()=>this.toggle(false);
    $('ztAccount').onchange=()=>this.selectAccount($('ztAccount').value);
    document.querySelectorAll('[data-zt-type]').forEach(b=>b.onclick=()=>{ticket.type=b.dataset.ztType;if(ticket.type!=='market'&&!pos(Number($('ztPrice').value))){const l=lastPrice();if(pos(l))$('ztPrice').value=fmtP(rt(l))}this.render(true);T()?.redraw()});
    document.querySelectorAll('[data-zt-tab]').forEach(b=>b.onclick=()=>{ticket.tab=b.dataset.ztTab;this.render(true)});
    const pick=s=>()=>{if(ticket.side!==s){setExit('sl',null);setExit('tp',null)}ticket.side=s;this.render(true);T()?.redraw()};$('ztBuy').onclick=pick('buy');$('ztSell').onclick=pick('sell');
    $('ztSubmit').onclick=()=>{const price=Number($('ztPrice').value);if(ticket.type!=='market'&&!pos(price)){this.toast(L('Enter a price.','Completează prețul.'),true);return}if(ticket.type==='stop'){const q=quoteNow();if(ticket.side==='buy'&&pos(q.ask)&&price<=q.ask){this.toast(L('A Buy Stop must be above the ask (','Buy Stop trebuie să fie peste ask (')+fmtP(q.ask)+L('). Below the market, use Limit.','). Sub piață folosește Limit.'),true);return}if(ticket.side==='sell'&&pos(q.bid)&&price>=q.bid){this.toast(L('A Sell Stop must be below the bid (','Sell Stop trebuie să fie sub bid (')+fmtP(q.bid)+L('). Above the market, use Limit.','). Peste piață folosește Limit.'),true);return}}send({side:ticket.side,type:ticket.type,price:ticket.type==='market'?undefined:rt(price),ticket:true})};
    // TP/SL: price and ticks stay in sync, like TradingView's Exits
    const exitPrice=k=>()=>{const e=entryRef(),p=Number($(k==='tp'?'ztTpPrice':'ztSlPrice').value);if(!pos(e)||!pos(p))return;const sg=ticket.side==='buy'?1:-1,n=Math.round(sg*(p-e)/tickOf())*(k==='tp'?1:-1);if(n>=1){$(k==='tp'?'ztTp':'ztSl').value=String(n);$(k==='tp'?'ztTpOn':'ztSlOn').checked=true;setExit(k,p)}this.exits(true);T()?.redraw()};
    $('ztTpPrice').onchange=exitPrice('tp');$('ztSlPrice').onchange=exitPrice('sl');
    for(const id of ['ztTp','ztSl'])$(id).addEventListener('input',()=>setExit(id==='ztTp'?'tp':'sl',null));
    for(const id of ['ztTp','ztSl','ztQty','ztPrice'])$(id).addEventListener('input',()=>{this.exits();this.submitLabel();this.tpl();T()?.redraw()});
    $('ztConfirm').checked=mg.confirm;$('ztConfirm').addEventListener('change',()=>{mg.confirm=$('ztConfirm').checked;saveMg()});this.propUI();this.copierUI();
    $('ztRiskOn').checked=mg.risk.on;$('ztRisk').value=String(mg.risk.usd);
    $('ztRiskOn').onchange=()=>{mg.risk.on=$('ztRiskOn').checked;if(mg.risk.on&&!exitOn('sl')){$('ztSlOn').checked=true;setExit('sl',null)}saveMg();this.exits();this.submitLabel();T()?.redraw()};
    $('ztRisk').addEventListener('input',()=>{const v=Number($('ztRisk').value);if(v>0){mg.risk.usd=v;saveMg()}this.exits();this.submitLabel();T()?.redraw()});
    for(const id of ['ztTpOn','ztSlOn'])$(id).onchange=()=>{setExit(id==='ztTpOn'?'tp':'sl',null);this.exits();this.tpl();T()?.redraw()};
    $('ztFlat').onclick=async()=>{const r=await acc.flatten(sym());if(!r.ok)this.toast(r.error,true);this.render(true)};
    $('ztCxl').onclick=async()=>{const r=await acc.cancelAll(sym());if(!r.ok)this.toast(r.error,true);this.render(true)};
    $('ztRev').onclick=async()=>{const p=acc.position(sym());if(!p.qty){this.toast(L('No position to reverse.','Nu ai poziție de inversat.'),true);return}{const nr=notReady();if(nr){this.toast(nr,true);return}}const key=orderKey();if($('ztConfirm').checked&&(!await this.ask(L('Reverse ','Inversează ')+(p.qty>0?'LONG':'SHORT')+' '+Math.abs(p.qty)+' → '+(p.qty>0?'SHORT':'LONG')+' '+Math.abs(p.qty))||!sameOrder(key)))return;await this.reverse(p,key)};
    $('ztKill').onclick=async()=>{if(!await this.ask(L('KILL SWITCH: close positions, cancel orders and lock the account until 18:00 New York.','STOP TOTAL: închide pozițiile, anulează ordinele și blochează contul până la 18:00 New York.')))return;const r=await acc.kill();if(!r.ok)this.toast(r.error,true);this.render(true);T()?.redraw()};
    $('ztSpec').onchange=()=>{if(acc.sim&&!acc.sim.setSpec(sym(),$('ztSpec').value))this.toast(L('The contract cannot be changed with an open position.','Contractul nu poate fi schimbat cu poziție deschisă.'),true);this.render(true)};
    $('ztAskYes').onclick=()=>this.answer(true);$('ztAskNo').onclick=()=>this.answer(false);
    {const dlg=$('ztConn');$('ztConnSum').onclick=()=>{this.connMsg('');if(!dlg.open)dlg.showModal()};$('ztConnClose').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()})}
    $('ztLogin').onsubmit=e=>{e.preventDefault();this.login()};$('ztCtLogin').onsubmit=e=>{e.preventDefault();this.ctLogin()};$('ztCtForget').onclick=async()=>{if(!await this.ask(L('Forget the cTrader login saved on this computer? You stay connected until you log out or the connector stops.','Ștergi login-ul cTrader salvat pe acest calculator? Rămâi conectat până la deconectare sau oprirea conectorului.')))return;bridge.req('ctForget').then(()=>{bridge.ct.remembered=false;this.toast(L('Saved login removed.','Login-ul salvat a fost șters.'));this.render(true)},e=>this.toast(e.message,true))};
    $('ztCtLogout').onclick=()=>bridge.req('ctLogout').catch(()=>{}).finally(()=>{bridge.ct.logged=false;bridge.ct.accounts=[];T()?.dropCTMarkets();this.ctLost(L('Disconnected from cTrader.','Deconectat de la cTrader.'))});$('ztLogout').onclick=()=>bridge.req('logout').catch(()=>{}).finally(()=>this.liveLost(L('Disconnected from Rithmic.','Deconectat de la Rithmic.')));
    $('ztTable').addEventListener('click',e=>{const b=e.target.closest('[data-zt-cancel],[data-zt-rules],[data-zt-reset],[data-zt-csv],[data-zt-unlock],[data-zt-hrefresh]');if(!b)return;if(b.dataset.ztHrefresh!==undefined){delete ticket.hist[acc.id];this.table();return}
      if(b.dataset.ztCancel)acc.cancel(isNaN(+b.dataset.ztCancel)?b.dataset.ztCancel:+b.dataset.ztCancel).then(r=>{if(!r.ok)this.toast(r.error,true);this.render(true);T()?.redraw()});
      if(b.dataset.ztRules!==undefined)this.saveRules();
      if(b.dataset.ztUnlock!==undefined){if(acc.sim){if(!acc.sim.unlock())this.toast(L('A drawdown lock needs a reset.','Blocajul de drawdown cere reset.'),true)}else bridge.req('unlock',{account:acc.id}).then(g=>bridge.guards.set(acc.id,g),e=>this.toast(e.message,true));this.render(true)}
      if(b.dataset.ztReset!==undefined)this.ask(L('Reset the Paper account (balance, history, locks)?','Resetezi contul Paper (sold, istoric, blocaje)?')).then(y=>{if(y){sim.reset();this.render(true)}});
      if(b.dataset.ztCsv!==undefined){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([sim.csv()],{type:'text/csv'}));a.download='zafa-paper-fills.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}});
    
    // bracket templates
    $('ztTpl').addEventListener('click',e=>{const del=e.target.closest('[data-tpl-del]');if(del){e.stopPropagation();const i=+del.dataset.tplDel;mg.templates.splice(i,1);saveMg();this.tpl();return}
      if(e.target.closest('[data-tpl-add]')){this.saveTemplate();return}const b=e.target.closest('[data-tpl]');if(b)this.applyTemplate(+b.dataset.tpl)});
    // auto management
    const mgIn=[['ztBeOn','be','on'],['ztBeTrig','be','trigger'],['ztBeOff','be','offset'],['ztTrOn','trail','on'],['ztTrDist','trail','dist'],['ztTrStep','trail','step']];
    for(const [id,g,k] of mgIn){const el=$(id);if(el.type==='checkbox')el.checked=!!mg[g][k];else el.value=String(mg[g][k]);el.addEventListener(el.type==='checkbox'?'change':'input',()=>{mg[g][k]=el.type==='checkbox'?el.checked:posInt(el.value,k==='offset'?0:1);saveMg();if(el.type==='checkbox'&&el.checked)this.toast(L('Auto management on: the stop follows your rules while this page is open.','Management automat pornit: stop-ul îți urmează regulile cât timp pagina e deschisă.'));T()?.redraw()})}
    // hotkeys
    $('ztHot').checked=mg.hotkeys;$('ztHot').onchange=()=>{mg.hotkeys=$('ztHot').checked;saveMg();if(mg.hotkeys){$('ztHelp').hidden=false;$('ztHotHelp').setAttribute('aria-expanded','true')}};
    $('ztHotHelp').onclick=()=>{const h=$('ztHelp');h.hidden=!h.hidden;$('ztHotHelp').setAttribute('aria-expanded',String(!h.hidden))};
    if(!PANE)document.addEventListener('keydown',e=>this.hotkey(e));
    this.tpl();
    setInterval(()=>{if(this.open)this.render()},1000);
    return true;
  },
  tpl(){const el=$('ztTpl');if(!el)return;const tp=posInt($('ztTp').value),sl=posInt($('ztSl').value),tpOn=$('ztTpOn').checked,slOn=$('ztSlOn').checked;
    el.innerHTML=mg.templates.map((x,i)=>{const on=(x.tp>0)===tpOn&&(x.sl>0)===slOn&&(!x.tp||x.tp===tp)&&(!x.sl||x.sl===sl);return '<button type="button" class="zt-chip" data-tpl="'+i+'" aria-pressed="'+on+'" title="TP '+(x.tp||'—')+' · SL '+(x.sl||'—')+' ticks'+(x.qty?' · '+x.qty+' ct':'')+'">'+esc(x.name)+' <small>'+(x.tp||'—')+'/'+(x.sl||'—')+'</small><i data-tpl-del="'+i+'" role="button" aria-label="'+esc(L('Delete','Șterge'))+' '+esc(x.name)+'">×</i></button>'}).join('')+(mg.templates.length<8?'<button type="button" class="zt-chip add" data-tpl-add>+ '+esc(L('Save','Salvează'))+'</button>':'')},
  applyTemplate(i){const x=mg.templates[i];if(!x)return;setExit('sl',null);setExit('tp',null);if(EXITS_UI){$('ztTpOn').checked=x.tp>0;$('ztSlOn').checked=x.sl>0}if(x.tp>0)$('ztTp').value=String(x.tp);if(x.sl>0)$('ztSl').value=String(x.sl);if(x.qty>0)$('ztQty').value=String(x.qty);this.exits(true);this.submitLabel();this.tpl();T()?.redraw();this.toast(L('Template: ','Template: ')+x.name)},
  saveTemplate(){const name=(prompt(L('Name for this bracket (TP/SL/contracts):','Nume pentru acest bracket (TP/SL/contracte):'),'')||'').trim().slice(0,16);if(!name)return;mg.templates.push({name,tp:$('ztTpOn').checked?posInt($('ztTp').value):0,sl:$('ztSlOn').checked?posInt($('ztSl').value):0,qty:qty()});mg.templates=mg.templates.slice(0,8);saveMg();this.tpl()},
  hotkey(e){if(!mg.hotkeys||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;const tg=e.target;if(tg&&(tg.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)||tg.tagName==='BUTTON'&&(e.key==='Enter'||e.key===' ')))return;if(document.querySelector('dialog[open]'))return;
    const k=e.key,lk=k.toLowerCase();let hit=true;
    if(k==='Escape'){if(this.askResolve)this.answer(false);else hit=false}
    else if(!this.open){if(['b','s','m','l','t','Enter'].includes(k==='Enter'?k:lk)){this.toggle(true)}else hit=false}
    else if(e.shiftKey&&lk==='f')$('ztFlat').click();else if(e.shiftKey&&lk==='c')$('ztCxl').click();else if(e.shiftKey&&lk==='r')$('ztRev').click();
    else if(e.shiftKey)hit=false;
    else if(lk==='b')$('ztBuy').click();else if(lk==='s')$('ztSell').click();
    else if(lk==='m'||lk==='l'||lk==='t')document.querySelector('[data-zt-type="'+({m:'market',l:'limit',t:'stop'})[lk]+'"]')?.click();
    else if((k==='+'||k==='='||k==='-'||k==='_')&&mg.risk.on){this.toast(L('Size by risk is on: change the risk or the SL.','Mărimea după risc e activă: schimbă riscul sau SL-ul.'))}
    else if(k==='+'||k==='='){$('ztQty').value=String(acc.broker==='ct'?Number((qty()+acc.step()).toFixed(4)):qty()+1);this.exits();this.submitLabel();T()?.redraw()}
    else if(k==='-'||k==='_'){$('ztQty').value=String(acc.broker==='ct'?Number(Math.max(acc.min(),qty()-acc.step()).toFixed(4)):Math.max(1,qty()-1));this.exits();this.submitLabel();T()?.redraw()}
    else if(/^[1-8]$/.test(k)&&mg.templates[+k-1])this.applyTemplate(+k-1);
    else if(k==='Enter'){if(this.askResolve)this.answer(true);else if(!$('ztSubmit').disabled)$('ztSubmit').click()}
    else hit=false;
    if(hit){e.preventDefault();e.stopPropagation()}},
  toggle(on){if(PANE)on=false;this.open=!!on;try{sessionStorage.setItem('zafa-trade-open',this.open?'1':'')}catch{}const btn=$('ztToggle');btn.setAttribute('aria-pressed',String(this.open));btn.textContent=(this.open?'✓ ':'+ ')+'Trade (Paper / Live)';$('widget-trade').hidden=!this.open;
    const rail=$('widgetrail'),paperOpen=!$('widget-paper').hidden,mobile=!!T()?.mobile();rail.hidden=!(this.open||paperOpen);$('workspace')?.classList.toggle('has-rail',!rail.hidden&&!mobile);if(mobile&&(this.open||!paperOpen))T()?.panel(this.open);
    if(this.open){this.render(true);if(mobile)$('widget-trade').scrollIntoView({block:'nearest'})}window.dispatchEvent(new Event('resize'));T()?.redraw()},
  selectAccount(v){if(replay.on&&v!=='replay'){$('ztAccount').value='replay';acc=replayAcc;return}if(v==='replay'){acc=replay.on?replayAcc:paperAcc;if(!replay.on)$('ztAccount').value='paper';this.render(true);return}try{sessionStorage.setItem('zafa-trade-acct',v)}catch{}if(v==='paper')acc=paperAcc;else{const a=allLive().find(x=>'live:'+x.id===v);if(!a){$('ztAccount').value='paper';acc=paperAcc}else{acc=accFor(a);if(acc.broker==='ct'){if(!String(sym()).startsWith('ct:'))this.toast(L('cTrader: pick a CFD from Market (group "CFD · cTrader").','cTrader: alege un CFD din Market (grupul „CFD · cTrader”).'),true)}else if(!String(sym()).startsWith('rt:'))this.toast(L('Live: pick a Rithmic contract from Market (e.g. MNQ).','Live: alege un contract Rithmic din Market (ex. MNQ).'),true)}}$('ztConfirm').checked=mg.confirm;this.render(true);T()?.redraw()},
  async login(){const user=$('ztUser').value.trim(),pass=$('ztPass'),system=$('ztSystem').value;const password=pass.value;pass.value='';if(!user||!password){this.toast(L('Enter user and password.','Completează utilizatorul și parola.'),true);return}
    $('ztLoginBtn').disabled=true;this.connMsg('');$('ztBridge').textContent=L('Connecting to Rithmic…','Conectare la Rithmic…');
    try{const snap=await bridge.req('login',{user,password,system,keep:!!$('ztKeep')?.checked});bridge.system=system;bridge.adopt(snap);this.fillAccounts();this.toast(L('Connected to ','Conectat la ')+system+' · '+bridge.accounts.length+L(' account(s).',' cont(uri).'));bridge.startFeed();watchSubscribe();$('ztConn').close()}
    catch(e){this.toast(e.message,true)}finally{$('ztLoginBtn').disabled=false;this.render(true)}},
  async ctLogin(){const env=$('ztCtEnv').value,clientId=$('ztCtId').value.trim(),sec=$('ztCtSecret'),tok=$('ztCtToken'),clientSecret=sec.value,accessToken=tok.value;sec.value='';tok.value='';
    if(!clientId||!clientSecret||!accessToken){this.toast(L('Enter the Client ID, the Client Secret and the access token.','Completează Client ID, Client Secret și access token.'),true);return}
    if(env==='live'){const dlg=$('ztConn');dlg.close();if(!await this.ask(L('cTrader LIVE: orders placed here use real money on your broker account. Continue?','cTrader LIVE: ordinele de aici folosesc bani reali din contul tău de la broker. Continui?'))){dlg.showModal();return}}
    $('ztCtBtn').disabled=true;try{const remember=!!$('ztCtRemember')?.checked,snap=await bridge.req('ctLogin',{env,clientId,clientSecret,accessToken,remember});bridge.ctAdopt(snap);bridge.ct.remembered=!!snap.remembered;if(remember&&snap.rememberError)this.toast(L('Connected, but the login could not be saved: ','Conectat, dar login-ul nu s-a putut salva: ')+snap.rememberError,true);this.fillAccounts();this.toast(L('Connected to cTrader ','Conectat la cTrader ')+env.toUpperCase()+' · '+bridge.ct.accounts.length+L(' account(s). CFDs are in Market → "CFD · cTrader".',' cont(uri). CFD-urile sunt în Market → „CFD · cTrader”.'));if(bridge.ct.cur)bridge.ctStart()}
    catch(e){this.toast(e.message,true)}finally{$('ztCtBtn').disabled=false;this.render(true)}},
  ctLost(msg){if(acc.broker==='ct'){acc=paperAcc;this.toast(msg+L(' The active account is back on Paper.',' Contul activ a revenit pe Paper.'),true)}else this.toast(msg,true);this.fillAccounts();this.render(true)},
  fillAccounts(){const sel=$('ztAccount'),cur=sel.value;sel.querySelectorAll('option[data-live]').forEach(o=>o.remove());for(const a of allLive()){const o=document.createElement('option');o.value='live:'+a.id;o.dataset.live='1';o.textContent='LIVE · '+(String(a.id).startsWith('ct:')?'cTrader '+(a.live?'LIVE':'DEMO')+' · ':'')+(a.name||a.id);sel.appendChild(o)}let want=cur;try{const v=sessionStorage.getItem('zafa-trade-acct');if(cur==='paper'&&v)want=v}catch{}sel.value=[...sel.options].some(o=>o.value===want)?want:'paper';if(sel.value==='paper')acc=paperAcc;else if(acc.id!==sel.value.slice(5)){const a=allLive().find(x=>'live:'+x.id===sel.value);if(a)acc=accFor(a)}if(replay.on){sel.value='replay';acc=replayAcc}},
  liveLost(msg){if(acc.kind==='live'&&acc.broker!=='ct'){acc=paperAcc;this.toast(msg+L(' The active account is back on Paper.',' Contul activ a revenit pe Paper.'),true)}bridge.logged=false;bridge.accounts=[];{const f=bridge.cur;if(f){f.info=null;f.last=null;f.bbo=null;if(sym()==='rt:'+f.root&&!T()?.replay)f.h.error?.(msg)}}this.fillAccounts();this.render(true)},
  ask(text){return new Promise(res=>{if(this.askResolve)this.askResolve(false);this.askResolve=res;$('ztAskText').textContent=text;$('ztAsk2').hidden=false;$('ztAsk2').classList.toggle('live',acc.kind==='live');$('ztAskYes').focus()})},
  answer(y){$('ztAsk2').hidden=true;const r=this.askResolve;this.askResolve=null;r?.(y)},
  connMsg(text,bad){const m=$('ztConnMsg');if(!m)return;m.textContent=text||'';m.hidden=!text;m.classList.toggle('bad',!!bad)},
  toast(text,bad){if($('ztConn')?.open)this.connMsg(msg(text),bad);const t=$('ztToast');if(!t)return;t.textContent=msg(text);t.className='zt-toast show'+(bad?' bad':'');clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>t.className='zt-toast',bad?6000:3500)},
  soon(){if(!this.open)return;clearTimeout(this.timer);this.timer=setTimeout(()=>{this.render(true);T()?.redraw()},120)},
  quote(){if(!this.open)return;if((this.nr||'')!==notReady()){this.render(true);return}const s=sym(),q=quoteNow();$('ztSell').parentElement.classList.toggle('zt-noq',!q.ok);$('ztBid').textContent=q.ok?fmtP(q.bid):'—';$('ztAsk').textContent=q.ok?fmtP(q.ask):'—';{const tip=q.ok?'':L('The broker quote looks wrong (crossed or far from the last trade); market orders use the last price for SL/TP.','Cotația brokerului pare greșită (inversată sau departe de ultimul preț); ordinele market folosesc ultimul preț pentru SL/TP.');$('ztBid').title=tip;$('ztAsk').title=tip}{const sp=pos(q.bid)&&pos(q.ask)&&q.ask>=q.bid?q.ask-q.bid:null,t=tickOf(),fx=s.startsWith('ct:')&&[3,5].includes(dec(t)),el=$('ztSpread');el.textContent=sp==null||!q.ok?'—':fx?(sp/(t*10)).toFixed(1)+' pip':Math.round(sp/t)+' tick';el.title=L('Spread (ask − bid)','Spread (ask − bid)')+(sp!=null?': '+Number(sp.toFixed(dec(t))):'')}{const st=spreadText(q);$('ztQuote').innerHTML=(pos(q.last)?'Last '+esc(fmtP(q.last)):'—')+(st?' · <b class="zt-spr">Spread '+esc(st)+'</b>':'')}this.exits();const p=acc.position(s);if(p.qty)this.metrics()},
  exits(force){const e=entryRef(),t=tickOf(),sg=ticket.side==='buy'?1:-1,tv=tickVal(),q=qty();
    for(const k of ['tp','sl']){const on=$(k==='tp'?'ztTpOn':'ztSlOn').checked,px=exitPx(k,ticket.side,e),n=pos(px)&&pos(e)?Math.round(Math.abs(px-e)/t):Math.floor(Number($(k==='tp'?'ztTp':'ztSl').value)||0),pi=$(k==='tp'?'ztTpPrice':'ztSlPrice');pi.step=String(t);pi.disabled=!on;$(k==='tp'?'ztTp':'ztSl').disabled=!on;
      if((force||document.activeElement!==pi)&&pos(px))pi.value=fmtP(px);$(k==='tp'?'ztTpUsd':'ztSlUsd').textContent=on&&tv&&n>0?(k==='tp'?'+':'−')+(n*tv*q).toFixed(2)+' $':''}
    {const on=mg.risk.on,qi=$('ztQty'),note=$('ztRiskNote');$('ztRisk').disabled=!on;qi.readOnly=on;qi.classList.toggle('zt-auto',on);if(!on)note.textContent='';else{const r=riskNow();note.classList.toggle('bad',!r.ok);if(r.ok){qi.value=String(r.qty);note.textContent=r.qty+' × '+r.ticks+' ticks × '+(r.per/r.ticks).toFixed(2)+' $ = '+r.risk.toFixed(2)+' $ '+L('at the SL','la SL')+(r.capped?L(' · capped at the account max',' · limitat la maximul contului'):'')}else note.textContent=riskWhy(r);this.submitLabel()}}
    const l=lastPrice(),p=Number($('ztPrice').value);$('ztPriceTicks').textContent=ticket.type!=='market'&&pos(l)&&pos(p)?(p>=l?'+':'−')+Math.round(Math.abs(p-l)/t)+' ticks':''},
  submitLabel(){const b=$('ztSubmit'),k=T()?.rtContract,name=sym().startsWith('rt:')?(k?.symbol||sym().slice(3)):(X.MARKETS[sym()]?.name||sym());b.className='zt-submit '+ticket.side;b.innerHTML='<b>'+(ticket.side==='buy'?'Buy':'Sell')+'</b><small>'+qty()+' '+esc(name)+' '+ticket.type.toUpperCase()+(ticket.type!=='market'&&pos(Number($('ztPrice').value))?' @ '+esc(fmtP(Number($('ztPrice').value))):'')+(()=>{const br=bracketFor(ticket.side,entryRef());return (br.sl?' · SL '+esc(fmtP(br.sl)):'')+(br.tp?' · TP '+esc(fmtP(br.tp)):'')})()+(acc.kind==='live'?(demoAcc()?' · DEMO':' · REAL'):'')+'</small>'},
  posRow(){const p=acc.position(sym()),el=$('ztPos');el.hidden=!p.qty;if(!p.qty)return;el.innerHTML='<span class="'+(p.qty>0?'b':'s')+'">'+(p.qty>0?'Long ':'Short ')+Math.abs(p.qty)+'</span> @ '+esc(fmtP(p.avg))+' <strong class="'+(p.open<0?'neg':p.open>0?'posv':'')+'">'+esc(money(p.open))+'</strong><button type="button" id="ztPosClose">'+L('Close','Închide')+'</button>';$('ztPosClose').onclick=()=>this.closePos()},
  // Reverse = close the position with its SL/TP, wait until the account is flat, then open the same size the other way with fresh SL/TP.
  // One double-size order would leave the old SL/TP working on the new position, and accounts that require an SL refuse it.
  async reverse(p,key){if(this.reversing)return;this.reversing=true;try{const side=p.qty>0?'sell':'buy',s=sym(),had=k=>acc.orders(s).some(o=>o.side===side&&!o.entry&&o.type===(k==='sl'?'stop':'limit')),sl=exitOn('sl')||had('sl')||!!acc.rules?.()?.requireSL,tp=exitOn('tp')||had('tp');
    const r=await acc.flatten(s);if(!r.ok){this.toast(r.error,true);return}
    for(let i=0;i<60&&acc.position(s).qty;i++){await new Promise(res=>setTimeout(res,100));if(orderKey()!==key)break}
    if(!sameOrder(key))return;if(acc.position(s).qty){this.toast(L('The position did not close in time. Nothing was opened the other way.','Poziția nu s-a închis la timp. Nu s-a deschis nimic în sens opus.'),true);return}
    setExit('sl',null);setExit('tp',null);$('ztSlOn').checked=sl;$('ztTpOn').checked=tp;await send({side,type:'market',qty:Math.abs(p.qty),asked:true})}finally{this.reversing=false;this.render(true)}},
  async closePos(){const p=acc.position(sym());if(!p.qty)return;const key=orderKey();if($('ztConfirm').checked&&(!await this.ask(orderTag()+L('Close ','Închide ')+(p.qty>0?'Long ':'Short ')+Math.abs(p.qty)+L(' and cancel orders on ',' și anulează ordinele de pe ')+(T()?.rtContract?.symbol||sym()))||!sameOrder(key)))return;const r=await acc.flatten(sym());if(!r.ok)this.toast(r.error,true);this.render(true);T()?.redraw()},
  prop(){if(!P||!$('ztProp'))return;const e=propGet(),s=propTick(),bar=(lbl,pct,val,bad)=>'<div class="zt-pm'+(bad?' bad':pct>=.8?' warn':'')+'"><span>'+lbl+'<b>'+val+'</b></span><i style="width:'+Math.round(Math.min(1,Math.max(0,pct))*100)+'%"></i></div>';
    if(!e.rules.on||!s){$('ztPropSum').innerHTML='<b>'+L('Prop rules','Reguli prop')+'</b><small>'+L('off · set your firm\'s limits','oprite · setează limitele firmei')+'</small>';$('ztPropMeters').innerHTML='';return}
    $('ztPropSum').innerHTML='<span class="'+(s.breach?'bad':s.warn?'warn':'ok')+'">●</span> <b>'+L('Prop rules','Reguli prop')+'</b><small>'+(s.breach?L('BLOCKED','BLOCAT'):L('room ','spațiu ')+money(s.room))+(s.dailyLeft!=null?' · '+L('day ','zi ')+money(s.dailyLeft):'')+'</small>';
    $('ztPropMeters').innerHTML=bar(L('Drawdown used','Drawdown folosit'),s.dd,L(' floor ',' prag ')+plain(s.floor)+(s.trailingLocked?' 🔒':''),s.breach==='drawdown')
     +(s.dailyUsed!=null?bar(L('Daily limit used','Limită zilnică folosită'),s.dailyUsed,' '+money(s.today),s.breach==='daily'):'')
     +(s.targetPct!=null?'<div class="zt-pm good"><span>'+L('Profit target','Țintă profit')+'<b> '+money(s.profit)+' / '+plain(s.target)+'</b></span><i style="width:'+Math.round(Math.min(1,s.targetPct)*100)+'%"></i></div>':'')
     +(e.rules.consistency&&s.ratio!=null?'<div class="zt-pc'+(s.consOk?'':' bad')+'">'+L('Best day ','Cea mai bună zi ')+Math.round(s.ratio*100)+'% '+L('of profit (max ','din profit (max ')+e.rules.consistency+'%)</div>':'')},
  propUI(){if(!P||!$('ztProp'))return;const f={ztPropOn:'on',ztPropStart:'start',ztPropMax:'maxLoss',ztPropType:'type',ztPropLock:'lockAt',ztPropDaily:'daily',ztPropTarget:'target',ztPropCons:'consistency',ztPropQty:'maxContracts'};
    const fill=()=>{const r=propGet().rules;for(const [id,k] of Object.entries(f)){const el=$(id);if(el.type==='checkbox')el.checked=!!r[k];else el.value=r[k]==null||(r[k]===0&&id!=='ztPropStart'&&id!=='ztPropMax')?'':r[k]}};
    for(const [id,k] of Object.entries(f))$(id).addEventListener('change',()=>{const e=propGet(),el=$(id),before=JSON.stringify([e.rules.start,e.rules.maxLoss,e.rules.type]);e.rules[k]=el.type==='checkbox'?el.checked:el.tagName==='SELECT'?el.value:el.value===''?(k==='lockAt'?null:0):Number(el.value);e.rules=P.clean(e.rules);
      if(JSON.stringify([e.rules.start,e.rules.maxLoss,e.rules.type])!==before)e.st=null;propSave();this.prop()});
    $('ztPropReset').addEventListener('click',()=>{propGet().st=null;propSave();this.prop()});$('ztAccount').addEventListener('change',()=>{fill();this.prop()});fill();this.prop()},
  copier(){const box=$('ztCopy');if(!box)return;const accts=bridge.logged?bridge.accounts:[],c=bridge.copier||{on:false,leader:null,followers:[]};box.hidden=accts.length<2;
    const note=$('ztCopyNote'),fol=c.on?c.followers.filter(f=>f.on):[],isLead=acc.kind==='live'&&c.on&&acc.id===c.leader;note.hidden=!isLead&&!(acc.kind==='live'&&c.on&&fol.some(f=>f.account===acc.id));
    const nm=id=>{const a=accts.find(x=>x.id===id);return a?(a.name||a.id):id};
    if(!note.hidden)note.innerHTML=isLead?'⧉ '+L('Copier on · each order also goes to ','Copier pornit · fiecare ordin merge și pe ')+fol.map(f=>esc(nm(f.account))+' '+(f.mode==='fixed'?f.value+' ct':'×'+f.value)).join(', '):'⧉ '+L('This account follows ','Acest cont urmează ')+esc(nm(c.leader))+L(' · orders placed here are not copied',' · ordinele puse aici nu se copiază');
    if(box.hidden)return;
    $('ztCopySum').innerHTML='<span class="'+(c.on?'ok':'')+'">●</span> <b>'+L('Accounts & copier','Conturi și copier')+'</b><small>'+accts.length+L(' accounts',' conturi')+' · '+(c.on?L('copier on · ','copier pornit · ')+esc(nm(c.leader))+' → '+fol.length:L('copier off','copier oprit'))+'</small>';
    const posOf=id=>{let n=0;for(const p of bridge.positions.values())if(p.account===id)n+=p.qty||0;return n};
    $('ztAccts').innerHTML='<table><tr><th>'+L('Account','Cont')+'</th><th>'+L('Balance','Sold')+'</th><th>'+L('Day','Zi')+'</th><th>'+L('Pos.','Poz.')+'</th><th></th></tr>'+accts.map(a=>{const m=bridge.pnl.get(a.id)||{},q=posOf(a.id),g=bridge.guards.get(a.id),role=c.on&&a.id===c.leader?'L':fol.some(f=>f.account===a.id)?'F':'';
      return '<tr data-a="'+esc(a.id)+'" class="'+(acc.kind==='live'&&acc.id===a.id?'cur':'')+'"><td>'+(role?'<i class="r'+role+'">'+role+'</i> ':'')+esc(a.name||a.id)+'</td><td>'+plain(m.balance)+'</td><td class="'+(m.dayPnL<0?'neg':m.dayPnL>0?'posv':'')+'">'+money(m.dayPnL)+'</td><td>'+(q?(q>0?'+':'')+q:'—')+'</td><td>'+(g?.lock?'🔒':'')+'</td></tr>'}).join('')+'</table>';
    this.copierForm()},
  copierForm(force){const box=$('ztCopy');if(!box||(this.copyDirty&&!force))return;this.copyDirty=false;const accts=bridge.accounts,c=bridge.copier||{on:false,leader:null,followers:[]},ls=$('ztCopyLeader'),lead=c.leader&&accts.some(a=>a.id===c.leader)?c.leader:accts[0]?.id;
    ls.innerHTML=accts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name||a.id)+'</option>').join('');ls.value=lead||'';$('ztCopyOn').checked=!!c.on;this.copierRows(c)},
  copierRows(c){const lead=$('ztCopyLeader').value,by=new Map((c?.followers||[]).map(f=>[f.account,f]));
    $('ztCopyRows').innerHTML=bridge.accounts.filter(a=>a.id!==lead).map(a=>{const f=by.get(a.id)||{on:false,mode:'ratio',value:1,max:5};
      return '<div class="zt-copy-row" data-a="'+esc(a.id)+'"><label><input type="checkbox" class="cOn"'+(f.on?' checked':'')+'> '+esc(a.name||a.id)+'</label><select class="cMode"><option value="ratio"'+(f.mode==='ratio'?' selected':'')+'>× '+L('multiplier','multiplicator')+'</option><option value="fixed"'+(f.mode==='fixed'?' selected':'')+'>'+L('fixed contracts','contracte fixe')+'</option></select><input class="cVal" type="number" min="0.1" max="100" step="0.5" value="'+f.value+'" title="'+L('multiplier or contracts','multiplicator sau contracte')+'"><label class="cMax">max <input class="cMaxV" type="number" min="1" max="100" step="1" value="'+f.max+'"></label></div>'}).join('')||'<small>'+L('No other account.','Niciun alt cont.')+'</small>'},
  copierUI(){if(!$('ztCopy'))return;const dirty=()=>{this.copyDirty=true};$('ztCopyRows').addEventListener('input',dirty);$('ztCopyRows').addEventListener('change',dirty);$('ztCopyOn').addEventListener('change',dirty);
    $('ztCopyLeader').addEventListener('change',()=>{dirty();const cur=this.copyRead();this.copierRows({followers:cur.followers})});
    $('ztAccts').addEventListener('click',e=>{const tr=e.target.closest('tr[data-a]');if(!tr)return;const sel=$('ztAccount'),v='live:'+tr.dataset.a;if([...sel.options].some(o=>o.value===v)&&!replay.on){sel.value=v;sel.dispatchEvent(new Event('change'))}});
    $('ztCopySave').addEventListener('click',async()=>{const set=this.copyRead();try{bridge.copier=await bridge.req('copier',{set});this.copyDirty=false;this.copierForm(true);this.toast(bridge.copier.on?L('Copier on.','Copier pornit.'):L('Copier off.','Copier oprit.'));this.render(true)}catch(e){this.toast(e.message,true)}})},
  copyRead(){const rows=[...$('ztCopyRows').querySelectorAll('.zt-copy-row')].map(r=>({account:r.dataset.a,on:r.querySelector('.cOn').checked,mode:r.querySelector('.cMode').value,value:Number(r.querySelector('.cVal').value),max:Number(r.querySelector('.cMaxV').value)}));
    const kept=(bridge.copier?.followers||[]).filter(f=>!rows.some(r=>r.account===f.account)&&f.account!==$('ztCopyLeader').value);return {on:$('ztCopyOn').checked,leader:$('ztCopyLeader').value||null,followers:[...rows,...kept]}},
  metrics(){this.posRow();this.copier();const m=acc.metrics(),p=acc.position(sym());{const el=$('ztBal');const v=(k,x,c)=>'<span><small>'+k+'</small><b class="'+(c&&fin(x)?(x<0?'neg':x>0?'posv':''):'')+'">'+(fin(x)?esc(c?money(x):plain(x)):'—')+'</b></span>';el.innerHTML=v(L('Balance','Sold'),m.balance)+v(L('Day','Zi'),m.day,1)+v(L('Open','Deschis'),m.open,1)};this.prop();$('ztMetrics').innerHTML=[[L('Balance','Sold'),plain(m.balance)],[L('Day P&L','P&L zi'),money(m.day)],[L('Open P&L','P&L deschis'),money(m.open)],[L('Position','Poziție'),p.qty?(p.qty>0?'LONG ':'SHORT ')+Math.abs(p.qty)+' @ '+fmtP(p.avg):'—'],[L('Drawdown floor','Prag drawdown'),m.threshold!=null&&fin(m.threshold)?plain(m.threshold):'—']].map(([k,v])=>'<div><small>'+k+'</small><strong class="'+(String(v).startsWith('−')?'neg':String(v).startsWith('+')?'posv':'')+'">'+esc(v)+'</strong></div>').join('');
    const lk=m.lock;$('ztLock').hidden=!lk;if(lk)$('ztLock').innerHTML='⛔ '+esc(msg(lk.reason))+(lk.kind!=='drawdown'?' <button type="button" data-zt-unlock>'+L('Unlock','Deblochează')+'</button>':'');},
  render(force){
    if(!this.open||!$('widget-trade'))return;const s=sym(),live=acc.kind==='live';syncAnchors();
    $('ztMode').textContent=live?(demoAcc()?(acc.broker==='ct'?'DEMO':'TEST'):'LIVE · REAL'):acc.kind==='replay'?'REPLAY':'PAPER';$('ztMode').classList.toggle('live',live);$('widget-trade').classList.toggle('is-live',live);
    // live box
    const lb=$('ztLiveBox');lb.hidden=!meta;if(meta){const st=bridge.state;$('ztBridge').innerHTML=st==='open'?'<span class="ok">●</span> ZAFA Bridge local · '+esc(bridge.info?.gateway||'')+(bridge.info?.app?' · '+esc(bridge.info.app):''):'<span class="bad">●</span> '+(bridge.stale?L('ZAFA Bridge was restarted. Reload the page (F5).','ZAFA Bridge a fost repornit. Reîncarcă pagina (F5).'):L('ZAFA Bridge is not responding','ZAFA Bridge nu răspunde'));$('ztLogin').hidden=bridge.logged||st!=='open';$('ztSession').hidden=!bridge.logged;$('ztBridge').hidden=bridge.logged&&st==='open';if(bridge.logged)$('ztSessionText').textContent=L('Rithmic connected · ','Rithmic conectat · ')+bridge.accounts.length+L(' account(s)',' cont(uri)');const ctOn=bridge.ct.logged,ctBox=$('ztCtBox');ctBox.hidden=st!=='open';if(ctOn&&!ctBox.dataset.auto){ctBox.open=true;ctBox.dataset.auto='1'}if(!ctOn)delete ctBox.dataset.auto;ctBox.classList.toggle('on',ctOn);$('ztCtForget').hidden=!bridge.ct.remembered;$('ztCtRemember').closest('label').hidden=bridge.ct.rememberOk===false;$('ztCtGo').textContent=ctOn?L('Connected','Conectat'):L('Connect','Conectează');
      {const rtOn=!!bridge.logged,rb=$('ztRtBox');rb.classList.toggle('on',rtOn);$('ztRtGo').textContent=rtOn?L('Connected','Conectat'):L('Connect','Conectează');
       $('ztConnSum').innerHTML='<span class="'+(st==='open'?'ok':'bad')+'">●</span> <b>'+L('Connections','Conexiuni')+'</b><small>'+(st!=='open'?(bridge.stale?L('bridge restarted · reload the page (F5)','conectorul a fost repornit · reîncarcă pagina (F5)'):L('bridge not responding','conectorul nu răspunde')):'Rithmic '+(rtOn?'<i class="on">●</i>':'<i>off</i>')+' · cTrader '+(ctOn?'<i class="on">● '+esc(String(bridge.ct.env||'').toUpperCase())+'</i>':'<i>off</i>'))+'</small>';
       $('ztConnSum').insertAdjacentHTML('beforeend','<em>'+(st==='open'&&(rtOn||ctOn)?L('Manage','Gestionează'):L('Connect','Conectează'))+'</em>')}$('ztCtLogin').hidden=ctOn;$('ztCtSession').hidden=!ctOn;if(ctOn){$('ztCtText').textContent='cTrader '+bridge.ct.env.toUpperCase()+L(' connected · ',' conectat · ')+bridge.ct.accounts.length+L(' account(s)',' cont(uri)');ctBox.open=true}if(bridge.info&&bridge.info.ctrader&&!bridge.info.ctrader.live)$('ztCtEnv').querySelector('[value=live]').disabled=true;if(bridge.info&&bridge.info.rithmic===false){$('ztLogin').hidden=true;$('ztBridge').hidden=false;$('ztBridge').innerHTML='<span class="ok">●</span> ZAFA Bridge local · '+L('cTrader only (started without the Rithmic kit)','doar cTrader (pornit fără kitul Rithmic)')}}
    if(force&&meta&&bridge.state==='open'&&!bridge.logged&&!this.systemsLoaded){this.systemsLoaded=true;bridge.req('systems').then(list=>{const sel=$('ztSystem');const more=bridge.info?.approved?[]:['Rithmic Paper Trading','Rithmic 01','Rithmic 04 Colo'].filter(x=>!list.includes(x));sel.innerHTML=list.map(x=>'<option>'+esc(x)+'</option>').join('')+more.map(x=>'<option disabled>'+esc(x)+L(' (after approval)',' (după aprobare)')+'</option>').join('')},()=>{this.systemsLoaded=false})}
    // instrument + spec
    const k=T()?.rtContract,ck=T()?.ctContract;{const qi=$('ztQty'),ql=$('ztQtyLbl');if(ql)ql.textContent=acc.broker==='ct'||s.startsWith('ct:')?L('Lots','Loturi'):L('Contracts','Contracte');if(acc.broker==='ct'){qi.step=String(acc.step());qi.min=String(acc.min());qi.inputMode='decimal';if(force&&Number(qi.value)>=1&&Number.isInteger(Number(qi.value))&&!qi.dataset.ct){qi.value=String(acc.min());qi.dataset.ct='1'}}else{qi.step='1';qi.min='1';qi.inputMode='numeric';if(qi.dataset.ct){qi.value='1';delete qi.dataset.ct}}}$('ztSym').textContent=s.startsWith('ct:')?(ck?ck.name+' · cTrader · '+L('1 lot = ','1 lot = ')+ck.lotUnits+L(' units',' unități'):s.slice(3)+L(' · waiting for cTrader',' · aștept cTrader')):s.startsWith('rt:')?(k?k.symbol+' · '+k.exchange:s.slice(3)+L(' · waiting for Rithmic',' · aștept Rithmic')):(X.MARKETS[s]?.name||s);
    const specSel=$('ztSpec');const m=X.MARKETS[s];if(force){if(!live&&m){const cur=(acc.sim||sim).specOf(s)?.key;specSel.innerHTML=Object.entries(m.specs).map(([key,v])=>'<option value="'+esc(key)+'" title="'+esc(v.label)+'"'+(key===cur?' selected':'')+'>'+esc(v.label.replace('-style','').replace(' / contract',''))+'</option>').join('');specSel.hidden=false}else specSel.hidden=true}
    const nr=this.nr=notReady(),why=nr||(acc.usable(s)?'':acc.why(s));$('ztWhy').hidden=!why;$('ztWhy').textContent=msg(why);
    for(const b of document.querySelectorAll('[data-zt-type]'))b.setAttribute('aria-pressed',String(b.dataset.ztType===ticket.type));
    $('ztPriceRow').hidden=ticket.type==='market';if(ticket.type!=='market'&&!$('ztPrice').value&&document.activeElement!==$('ztPrice')){const q=quoteNow(),p=ticket.side==='buy'?q.bid:q.ask;if(pos(p))$('ztPrice').value=fmtP(rt(p))}const tk=tickOf();$('ztPrice').step=String(tk);
    $('ztBuy').setAttribute('aria-pressed',String(ticket.side==='buy'));$('ztSell').setAttribute('aria-pressed',String(ticket.side==='sell'));const tv=tickVal();$('ztTickVal').textContent=tv?tv.toFixed(2)+' $':'—';this.submitLabel();
    const locked=!!acc.metrics().lock;for(const id of ['ztSubmit','ztFlat','ztRev','ztCxl','ztKill'])$(id).disabled=!acc.usable(s)||locked&&['ztSubmit','ztRev','ztKill'].includes(id)||!!nr&&['ztSubmit','ztRev'].includes(id);
    this.metrics();this.quote();
    if(force){for(const b of document.querySelectorAll('[data-zt-tab]'))b.setAttribute('aria-pressed',String(b.dataset.ztTab===ticket.tab));this.table()}
    else if(ticket.tab!=='rules')this.table();
    $('ztNote').textContent=live?L('LIVE orders are real. They pass the local risk guard, then the broker\'s risk checks. Check your firm\'s rules.','Ordinele LIVE sunt reale și trec prin garda de risc locală, apoi prin riscul brokerului. Verifică regulile firmei tale.'):L('Paper: simulated fills on the live prices shown on the chart','Paper: execuții simulate pe prețurile live afișate pe grafic')+(s.startsWith('rt:')?L(' (CME via Rithmic).',' (CME prin Rithmic).'):L(' (public sources; not CME prices).',' (surse publice; nu sunt prețuri CME).'));
  },
  table(){
    const el=$('ztTable'),s=sym();
    if(ticket.tab==='orders'){const os=acc.orders(s);el.innerHTML=os.length?'<table><tr><th>'+L('Side','Direcție')+'</th><th>'+L('Type','Tip')+'</th><th>'+L('Qty','Cant.')+'</th><th>'+L('Price','Preț')+'</th><th></th></tr>'+os.map(o=>'<tr><td class="'+(o.side==='buy'?'b':'s')+'">'+(o.side==='buy'?'BUY':'SELL')+'</td><td>'+esc(o.type.toUpperCase())+(o.tag?' · '+esc(o.tag):'')+'</td><td>'+o.qty+'</td><td>'+fmtP(o.price)+'</td><td><button type="button" data-zt-cancel="'+esc(o.id)+'" aria-label="'+L('Cancel','Anulează')+'">✕</button></td></tr>').join('')+'</table>':'<p class="muted">'+L('No working orders on ','Niciun ordin activ pe ')+esc(s.startsWith('rt:')?s.slice(3):s)+L('. Right-click the chart or click the DOM to place orders at a price.','. Click dreapta pe grafic sau click pe DOM pentru ordine la preț.')+'</p>'}
    else if(ticket.tab==='history'){if(!acc.history){el.innerHTML='<p class="muted">'+(acc.sim?L('Paper history is in Fills and in the Journal.','Istoricul Paper e în Execuții și în Jurnal.'):L('Broker history is available for cTrader accounts. For Rithmic, see Fills.','Istoricul de la broker e disponibil pentru conturile cTrader. Pentru Rithmic vezi Execuții.'))+'</p>';return}
      const h=ticket.hist[acc.id];if(!h||Date.now()-h.t>15000){if(!ticket.histLoading){ticket.histLoading=true;acc.history().then(rows=>{ticket.hist[acc.id]={t:Date.now(),rows}},e=>{ticket.hist[acc.id]={t:Date.now(),rows:[],error:e.message}}).finally(()=>{ticket.histLoading=false;if(ticket.tab==='history')this.table()})}if(!h){el.innerHTML='<p class="muted">'+L('Loading the broker history…','Se încarcă istoricul de la broker…')+'</p>';return}}
      const rows=h.rows,closed=rows.filter(r=>r.closing),tot=closed.reduce((a,r)=>a+(r.pnl||0),0),wins=closed.filter(r=>r.pnl>0).length,last=rows.find(r=>r.balance!=null);
      el.innerHTML=(h.error?'<p class="neg">'+esc(h.error)+'</p>':'')+'<div class="zt-hsum"><span><small>'+L('Closed trades · 7 days','Tranzacții închise · 7 zile')+'</small><b>'+closed.length+(closed.length?' · '+wins+L(' won',' câștigate'):'')+'</b></span><span><small>P&L</small><b class="'+(tot<0?'neg':tot>0?'posv':'')+'">'+money(tot)+'</b></span><span><small>'+L('Balance after last close','Sold după ultima închidere')+'</small><b>'+(last?plain(last.balance):'—')+'</b></span></div>'
        +(rows.length?'<table class="zt-hist"><tr><th>'+L('Time','Ora')+'</th><th>'+L('Market','Piață')+'</th><th>'+L('Side','Dir.')+'</th><th>'+L('Lots','Loturi')+'</th><th>'+L('Price','Preț')+'</th><th>P&L</th></tr>'+rows.map(r=>{const d=new Date(r.t);return '<tr title="'+esc((r.closing?L('Close','Închidere'):L('Open','Deschidere'))+' · position '+r.positionId+(r.commission!=null?' · '+L('commission ','comision ')+r.commission+' $':'')+(r.balance!=null?' · '+L('balance ','sold ')+r.balance+' $':''))+'"><td>'+d.toLocaleDateString(L('en-GB','ro-RO'),{day:'2-digit',month:'2-digit'})+' '+d.toLocaleTimeString(L('en-GB','ro-RO'),{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'</td><td>'+esc(r.symbol)+'</td><td class="'+(r.side==='buy'?'b':'s')+'">'+(r.side==='buy'?'BUY':'SELL')+(r.closing?' <small>'+L('close','închid.')+'</small>':'')+'</td><td>'+r.qty+'</td><td>'+esc(r.price)+'</td><td class="'+(r.pnl<0?'neg':r.pnl>0?'posv':'')+'">'+(r.closing?money(r.pnl):'')+'</td></tr>'}).join('')+'</table>':'<p class="muted">'+L('No executions in the last 7 days.','Nicio execuție în ultimele 7 zile.')+'</p>')
        +'<div class="zt-row2"><button type="button" data-zt-hrefresh>'+L('Refresh','Reîmprospătează')+'</button></div><p class="zt-note">'+L('From the broker (cTrader deal list). P&L includes commission and swap.','De la broker (lista de execuții cTrader). P&L-ul include comisionul și swap-ul.')+'</p>'}
    else if(ticket.tab==='fills'){const fs=acc.fills();el.innerHTML=(fs.length?'<table><tr><th>'+L('Time','Ora')+'</th><th>'+L('Market','Piață')+'</th><th>'+L('Side','Dir.')+'</th><th>'+L('Qty','Cant.')+'</th><th>'+L('Price','Preț')+'</th><th>P&L</th></tr>'+fs.map(f=>'<tr><td>'+new Date(f.t).toLocaleTimeString(L('en-GB','ro-RO'))+'</td><td>'+esc(String(f.sym).replace('xyz:','').replace('rt:',''))+'</td><td class="'+(f.side==='buy'?'b':'s')+'">'+(f.side==='buy'?'BUY':'SELL')+'</td><td>'+f.qty+'</td><td>'+esc(f.price)+'</td><td>'+(f.pnl==null||!f.pnl?'':money(f.pnl))+'</td></tr>').join('')+'</table>':'<p class="muted">'+L('No fills yet.','Nicio execuție încă.')+'</p>')+(acc.kind==='paper'?'<div class="zt-row2"><button type="button" data-zt-csv>Export CSV</button><button type="button" data-zt-reset>'+L('Reset Paper account','Reset cont Paper')+'</button></div>':'')}
    else{const r=acc.rules();el.innerHTML='<div class="zt-rules">'+[['dailyLossLimit',L('Max daily loss ($)','Pierdere zilnică max. ($)')],['maxDrawdown',L('Max drawdown ($)','Drawdown max. ($)')],['maxContracts',L('Max contracts','Contracte max.')],['maxRiskPerTrade',L('Max risk / trade ($, 0 = off)','Risc max. / tranzacție ($, 0 = oprit)')],['staleMs',L('Price stale after (ms)','Preț expirat după (ms)')]].map(([k,l])=>'<label>'+l+'<input type="number" min="0" step="any" data-zt-rule="'+k+'" value="'+esc(r[k]??'')+'"></label>').join('')+'<label>Trailing<select data-zt-rule="trailing">'+[['eod',L('EOD (at the daily close)','EOD (la închiderea zilei)')],['intraday','Intraday'],['none','Static']].map(([v,l])=>'<option value="'+v+'"'+(r.trailing===v?' selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="zt-check"><input type="checkbox" data-zt-rule="requireSL"'+(r.requireSL?' checked':'')+'> '+L('SL required on entry','SL obligatoriu la intrare')+'</label><label class="zt-check"><input type="checkbox" data-zt-rule="lockAtStart"'+(r.lockAtStart?' checked':'')+'> '+L('Trailing stops at the starting balance','Trailing se oprește la soldul inițial')+'</label><button type="button" data-zt-rules>'+L('Save rules','Salvează regulile')+'</button><small>'+(acc.kind==='live'?L('Rules run in the connector, before every real order. They cannot change while the account is locked.','Regulile se aplică în conector, înaintea fiecărui ordin real. Nu pot fi schimbate cât timp contul e blocat.'):L('Defaults are examples; enter your account rules.','Valorile implicite sunt exemple; pune regulile contului tău.'))+'</small></div>'}
  },
  async saveRules(){const r={};for(const i of $('ztTable').querySelectorAll('[data-zt-rule]')){const k=i.dataset.ztRule;r[k]=i.type==='checkbox'?i.checked:i.tagName==='SELECT'?i.value:Number(i.value)}const res=await acc.setRules(r);this.toast(res.ok?L('Rules saved.','Reguli salvate.'):res.error,!res.ok);this.render(true)}
};


// ------------------------------------------------------------------ automatic journal: round trips built from fills
const JKEY='zafa-journal-live-v1',NKEY='zafa-journal-notes-v1';
function journalLive(d){try{const a=load(JKEY)||[];a.push({t:d.t||Date.now(),acct:'live:'+d.account,sym:d.symbol,side:d.side,qty:Number(d.qty)||0,price:Number(d.price)});localStorage.setItem(JKEY,JSON.stringify(a.slice(-3000)))}catch{}}
const rootOfSym=sy=>String(sy).startsWith('rt:')?String(sy).slice(3):String(sy).replace(/[FGHJKMNQUVXZ]\d{1,2}$/,'');
const pvOfSym=sy=>FUT[rootOfSym(sy)]?.[1]||null,tickOfSym=sy=>FUT[rootOfSym(sy)]?.[0]||null;
function journalFills(){const paper=(sim.s.fills||[]).map(f=>({t:f.t,acct:'paper',sym:f.sym,side:f.side,qty:Number(f.qty)||0,price:Number(f.price)}));return [...paper,...(load(JKEY)||[]),...(load(RKEY)||[])].filter(f=>f.qty>0&&pos(f.price)).sort((a,b)=>a.t-b.t)}
const roundTrips=fills=>X.roundTrips(fills,sy=>{const t=tickOfSym(sy),v=pvOfSym(sy);return t||v?{tick:t,pointValue:v}:null});

// MAE/MFE: highest and lowest price of the market on the chart while a position is open (saved on this computer)
const XKEY='zafa-journal-exc-v1',TKEY='zafa-journal-tags-v1';let exc=null,excSaved=0,excDirty=false;
function excGet(){if(exc)return exc;const st=load(XKEY);exc=new X.Excursions(st);if(!st){try{exc.sync(journalFills().filter(f=>!String(f.acct).startsWith('replay')))}catch{}exc.done={};for(const k in exc.open)exc.open[k].partial=true;excDirty=true}return exc}
function excSync(now=Date.now()){const x=excGet(),before=x.lastT+'|'+x.seen.length;try{x.sync(journalFills().filter(f=>!String(f.acct).startsWith('replay')))}catch{}if(before!==x.lastT+'|'+x.seen.length)excDirty=true;if(excDirty&&now-excSaved>2000){excSaved=now;excDirty=false;try{localStorage.setItem(XKEY,JSON.stringify(x))}catch{}}}
const tagsOf=(t,map=load(TKEY)||{})=>Array.isArray(map[t.id])?map[t.id]:[];
const cleanTags=v=>[...new Set(String(v||'').split(/[,#;]/).map(x=>x.trim().replace(/\s+/g,' ').slice(0,24)).filter(Boolean))].slice(0,3);
const journal={el:null,acct:'all',
  open(){if(!this.el)this.build();if(!this.el.open)this.el.showModal?.()||this.el.setAttribute('open','');this.render()},
  build(){const d=document.createElement('dialog');d.id='ztJournal';d.className='indicator-window zt-journal';d.setAttribute('aria-label',L('Trading journal','Jurnal de tranzacționare'));
    d.innerHTML='<div class="window-head"><strong>'+esc(L('Journal','Jurnal'))+'</strong><select id="ztjAcct" aria-label="'+esc(L('Account','Cont'))+'"></select><a class="ztj-link" href="./community.html#card" target="_blank" rel="noopener">'+esc(L('My card','Cardul meu'))+'</a><a class="ztj-link" href="./evaluation.html#journal" target="_blank" rel="noopener">'+esc(L('Evaluation','Evaluare'))+'</a><button type="button" id="ztjCsv">CSV</button><button type="button" class="zt-x" id="ztjClose" aria-label="'+esc(L('Close','Închide'))+'">×</button></div><div class="window-body"><div class="ztj-stats" id="ztjStats"></div><canvas id="ztjCurve" height="120" aria-label="'+esc(L('Equity curve','Curba de capital'))+'"></canvas><div class="ztj-tabs" role="group" aria-label="'+esc(L('Journal view','Vizualizare jurnal'))+'"><button type="button" data-tab="list">'+esc(L('Trades','Tranzacții'))+'</button><button type="button" data-tab="cal">'+esc(L('Calendar','Calendar'))+'</button><button type="button" data-tab="by">'+esc(L('Setups & hours','Setup-uri și ore'))+'</button><span id="ztjFilter"></span></div><div id="ztjList"></div><div id="ztjCal" hidden></div><div id="ztjBy" hidden></div><datalist id="ztjTagList"></datalist><small class="ztj-note">'+esc(L('Built automatically from your fills (Paper and Live on this computer). P&L is gross, before commissions and fees. MAE / MFE: the worst move against the trade and the best move for it, from the prices of the market on the chart while the position was open; ≈ = position opened before tracking started. Setup tags: up to 3 per trade, separated by commas.','Construit automat din execuțiile tale (Paper și Live pe acest calculator). P&L-ul este brut, fără comisioane și taxe. MAE / MFE: cea mai mare mișcare împotriva tranzacției și cea mai mare în favoarea ei, din prețurile pieței de pe grafic cât timp poziția a fost deschisă; ≈ = poziție deschisă înainte de începerea urmăririi. Tag-uri de setup: până la 3 pe tranzacție, separate prin virgulă.'))+'</small></div>';
    document.body.append(d);this.el=d;$('ztjClose').onclick=()=>d.close?.();d.addEventListener('click',e=>{if(e.target===d)d.close?.()});$('ztjAcct').onchange=()=>{this.acct=$('ztjAcct').value;this.render()};
    $('ztjCsv').onclick=()=>{const rows=[['open','close','account','symbol','side','qty','entry','exit','ticks','pnl_usd','mae_pts','mfe_pts','setup','note'].join(',')];const notes=load(NKEY)||{},tg=load(TKEY)||{};excSync();for(const t of this.trades()){const e=X.excursion(t,excGet().of(t));rows.push([new Date(t.t0).toISOString(),new Date(t.t1).toISOString(),t.acct,t.sym,t.side,t.qty,t.entry,t.exit,t.ticks??'',t.pnl==null?'':t.pnl.toFixed(2),e?+e.mae.toFixed(6):'',e?+e.mfe.toFixed(6):'',JSON.stringify(tagsOf(t,tg).join(', ')),JSON.stringify(notes[t.id]||'')].join(','))}const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download='zafa-journal.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
    $('ztjList').addEventListener('change',e=>{const g=e.target.closest('[data-tag]');if(g){const m=load(TKEY)||{},v=cleanTags(g.value);if(v.length)m[g.dataset.tag]=v;else delete m[g.dataset.tag];try{localStorage.setItem(TKEY,JSON.stringify(m))}catch{}g.value=v.join(', ');this.renderTagList();return}const i=e.target.closest('[data-note]');if(!i)return;const n=load(NKEY)||{};const v=i.value.trim().slice(0,500);if(v)n[i.dataset.note]=v;else delete n[i.dataset.note];try{localStorage.setItem(NKEY,JSON.stringify(n))}catch{}});
    d.querySelector('.ztj-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){this.tab=b.dataset.tab;this.render();return}if(e.target.closest('[data-unday]')){this.day=null;this.render()}});
    $('ztjCal').addEventListener('click',e=>{const n=e.target.closest('[data-mon]');if(n){this.month=n.dataset.mon;this.render();return}const c=e.target.closest('[data-day]');if(c){this.day=c.dataset.day;this.tab='list';this.render()}})},
  tab:'list',month:null,day:null,
  renderTagList(){const m=load(TKEY)||{},all=new Set();for(const k in m)for(const t of m[k]||[])all.add(t);$('ztjTagList').innerHTML=[...all].sort().map(t=>'<option value="'+esc(t)+'"></option>').join('')},
  trades(){const all=roundTrips(journalFills()),a=this.acct==='all'?all:all.filter(t=>t.acct===this.acct||this.acct==='replay'&&String(t.acct).startsWith('replay'));return this.day?a.filter(t=>X.tradingDay(t.t0)===this.day):a},
  render(){excSync(0);const all=roundTrips(journalFills()),accts=[...new Set(all.map(t=>String(t.acct).startsWith('replay')?'replay':t.acct))],sel=$('ztjAcct');sel.innerHTML='<option value="all">'+esc(L('All accounts','Toate conturile'))+'</option>'+accts.map(a=>'<option value="'+esc(a)+'">'+esc(a==='paper'?'Paper':a==='replay'?'Replay':'LIVE · '+a.slice(5))+'</option>').join('');if(!accts.includes(this.acct))this.acct='all';sel.value=this.acct;
    const ts=this.trades(),withP=ts.filter(t=>t.pnl!=null),wins=withP.filter(t=>t.pnl>0),losses=withP.filter(t=>t.pnl<0),sum=a=>a.reduce((x,t)=>x+t.pnl,0),net=sum(withP),gw=sum(wins),gl=-sum(losses);
    const st=[[L('Trades','Tranzacții'),String(ts.length)],[L('Win rate','Rată câștig'),withP.length?Math.round(wins.length/withP.length*100)+'%':'—'],[L('Net P&L','P&L net'),withP.length?money(net):'—'],[L('Avg win','Câștig mediu'),wins.length?money(gw/wins.length):'—'],[L('Avg loss','Pierdere medie'),losses.length?money(-gl/losses.length):'—'],[L('Profit factor','Profit factor'),gl>0?(gw/gl).toFixed(2):wins.length?'∞':'—']];
    $('ztjStats').innerHTML=st.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong class="'+(String(v).startsWith('−')?'neg':String(v).startsWith('+')?'posv':'')+'">'+esc(v)+'</strong></div>').join('');
    // equity curve, oldest to newest
    const cv=$('ztjCurve'),w=cv.clientWidth||600,h=120,r=Math.min(2,devicePixelRatio||1);cv.width=w*r;cv.height=h*r;const c=cv.getContext('2d');c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h);const pts=[0];for(const t of [...withP].reverse())pts.push(pts.at(-1)+t.pnl);
    if(pts.length>1){const mx=Math.max(...pts),mn=Math.min(...pts),Y=v=>8+(mx-v)/((mx-mn)||1)*(h-16),X=i=>i/(pts.length-1)*(w-8)+4,up=pts.at(-1)>=0;c.strokeStyle='rgba(169,177,199,.25)';c.setLineDash([3,4]);c.beginPath();c.moveTo(0,Y(0));c.lineTo(w,Y(0));c.stroke();c.setLineDash([]);c.lineWidth=2;c.strokeStyle=up?'#4FD1C5':'#FF6B5A';c.beginPath();pts.forEach((v,i)=>i?c.lineTo(X(i),Y(v)):c.moveTo(X(i),Y(v)));c.stroke()}
    else{c.fillStyle='#A9B1C7';c.font='13px Manrope,Segoe UI,sans-serif';const rows=[''];for(const x of L('Your equity curve appears after the first closed trade.','Curba de capital apare după prima tranzacție închisă.').split(' ')){const s=(rows.at(-1)+' '+x).trim();if(rows.at(-1)&&c.measureText(s).width>w-24)rows.push(x);else rows[rows.length-1]=s}rows.forEach((s,i)=>c.fillText(s,12,64+(i-(rows.length-1)/2)*18))}
    const tg=load(TKEY)||{},xs=excGet();
    const notes=load(NKEY)||{},day=t=>new Date(t).toLocaleDateString(L('en-GB','ro-RO'),{weekday:'short',day:'numeric',month:'short'}),tm=t=>new Date(t).toLocaleTimeString(L('en-GB','ro-RO'),{hour:'2-digit',minute:'2-digit'}),dur=ms=>ms<60000?Math.round(ms/1000)+'s':ms<3600000?Math.round(ms/60000)+'m':(ms/3600000).toFixed(1)+'h';
    let html='',cur='';for(const t of ts){const d=day(t.t0);if(d!==cur){cur=d;const dp=ts.filter(x=>day(x.t0)===d&&x.pnl!=null).reduce((a,x)=>a+x.pnl,0);html+='<div class="ztj-day"><b>'+esc(d)+'</b><span class="'+(dp<0?'neg':dp>0?'posv':'')+'">'+esc(money(dp))+'</span></div>'}
      const dec2=X.decimals(tickOfSym(t.sym)||.01);html+='<div class="ztj-row"><span>'+esc(tm(t.t0))+'</span><b>'+esc(rootOfSym(t.sym))+'</b><span class="'+(t.side==='long'?'b':'s')+'">'+(t.side==='long'?'LONG':'SHORT')+' '+t.qty+'</span><span>'+t.entry.toFixed(dec2)+' → '+t.exit.toFixed(dec2)+'</span><span>'+(t.ticks==null?'':(t.ticks>0?'+':'')+t.ticks+' t')+'</span><strong class="'+(t.pnl<0?'neg':t.pnl>0?'posv':'')+'">'+esc(t.pnl==null?'—':money(t.pnl))+'</strong><span>'+esc(dur(t.t1-t.t0))+'</span>'+this.excCell(t,xs)+'<input data-tag="'+esc(t.id)+'" list="ztjTagList" maxlength="80" placeholder="'+esc(L('Setup…','Setup…'))+'" value="'+esc(tagsOf(t,tg).join(', '))+'"><input data-note="'+esc(t.id)+'" maxlength="500" placeholder="'+esc(L('Note…','Notă…'))+'" value="'+esc(notes[t.id]||'')+'"></div>'}
    $('ztjList').innerHTML=html||'<p class="muted">'+esc(L('No closed trades yet. Trades appear here automatically when a position goes back to flat.','Nicio tranzacție închisă încă. Apar aici automat când poziția revine la zero.'))+'</p>';
    this.renderTagList();for(const b of this.el.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===this.tab));$('ztjList').hidden=this.tab!=='list';$('ztjCal').hidden=this.tab!=='cal';$('ztjBy').hidden=this.tab!=='by';
    $('ztjFilter').innerHTML=this.day?'<button type="button" data-unday>'+esc(L('Day ','Ziua ')+this.day)+' ×</button>':'';
    const day0=this.day;this.day=null;const every=this.trades();this.day=day0;const stats=X.journalStats(every,t=>tagsOf(t,tg));
    if(this.tab==='cal')this.renderCal(stats.day);if(this.tab==='by')this.renderBy(stats,every,xs)},
  excCell(t,xs){const e=X.excursion(t,xs.of(t)),tk=tickOfSym(t.sym);if(!e)return '<span class="ztj-x muted" title="'+esc(L('Not tracked: the position was not open while this page was','Neurmărit: poziția nu era deschisă cât timp pagina era deschisă'))+'">—</span>';const f=v=>tk?Math.round(v/tk):+v.toFixed(X.decimals(tickOfSym(t.sym)||.0001)),u=tk?' t':'',pv=pvOfSym(t.sym),usd=v=>pv?' ('+money(v*pv*t.qty).replace('+','')+')':'',ap=xs.of(t)?.partial?'≈':'';return '<span class="ztj-x" title="'+esc('MAE '+f(e.mae)+u+usd(-e.mae)+' · MFE '+f(e.mfe)+u+usd(e.mfe))+'"><i class="neg">'+ap+(f(e.mae)?'−':'')+f(e.mae)+'</i> / <i class="posv">+'+f(e.mfe)+u+'</i></span>'},
  renderCal(days){const by=new Map(days.map(d=>[d.key,d])),last=days.at(-1)?.key||X.tradingDay(Date.now()),mon=this.month||last.slice(0,7),[y,m]=mon.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)),n=new Date(Date.UTC(y,m,0)).getUTCDate(),lead=(first.getUTCDay()+6)%7,shift=k=>{const d=new Date(Date.UTC(y,m-1+k,1));return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')};
    const wd=[0,1,2,3,4,5,6].map(i=>new Date(Date.UTC(2024,0,1+i)).toLocaleDateString(L('en-GB','ro-RO'),{weekday:'short',timeZone:'UTC'}));let tot=0,cnt=0,cells='';for(let i=0;i<lead;i++)cells+='<div class="ztj-cd empty"></div>';
    for(let d=1;d<=n;d++){const k=mon+'-'+String(d).padStart(2,'0'),g=by.get(k);if(g){tot+=g.net;cnt+=g.n}cells+=g?'<button type="button" class="ztj-cd '+(g.net>0?'up':g.net<0?'dn':'')+'" data-day="'+k+'" title="'+esc(g.n+' '+L('trades','tranzacții')+' · '+Math.round(g.winRate*100)+'%')+'"><small>'+d+'</small><b>'+esc(money(g.net))+'</b><span>'+g.n+' · '+Math.round(g.winRate*100)+'%</span></button>':'<div class="ztj-cd"><small>'+d+'</small></div>'}
    const title=first.toLocaleDateString(L('en-GB','ro-RO'),{month:'long',year:'numeric',timeZone:'UTC'});
    $('ztjCal').innerHTML='<div class="ztj-calh"><button type="button" data-mon="'+shift(-1)+'" aria-label="'+esc(L('Previous month','Luna anterioară'))+'">‹</button><b>'+esc(title)+'</b><button type="button" data-mon="'+shift(1)+'" aria-label="'+esc(L('Next month','Luna următoare'))+'">›</button><span class="'+(tot<0?'neg':tot>0?'posv':'')+'">'+esc(cnt?money(tot)+' · '+cnt+' '+L('trades','tranzacții'):L('No trades this month','Nicio tranzacție luna aceasta'))+'</span></div><div class="ztj-cal">'+wd.map(w=>'<div class="ztj-wd">'+esc(w)+'</div>').join('')+cells+'</div><small class="ztj-note">'+esc(L('Days are CME trading days (a new day starts at 18:00 New York). Click a day to see its trades.','Zilele sunt zile de tranzacționare CME (ziua nouă începe la 18:00 New York). Click pe o zi ca să-i vezi tranzacțiile.'))+'</small>'},
  renderBy(stats,trips,xs){const pf=v=>v==null?'—':v===Infinity?'∞':v.toFixed(2),cls=v=>v<0?'neg':v>0?'posv':'';
    const exAvg=list=>{let a=0,b=0,k=0;for(const t of list){const tk=tickOfSym(t.sym),e=X.excursion(t,xs.of(t));if(!e||!tk)continue;a+=e.mae/tk;b+=e.mfe/tk;k++}return k?'−'+Math.round(a/k)+' / +'+Math.round(b/k)+' t':'—'};
    const tg=load(TKEY)||{},bySetup=k=>trips.filter(t=>t.pnl!=null&&(k==='—'?!tagsOf(t,tg).length:tagsOf(t,tg).includes(k)));
    const table=(head,rows)=>'<table class="ztj-tab"><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    const H=[L('Trades','Tranzacții'),L('Win %','Câștig %'),L('Net P&L','P&L net'),L('Avg','Medie'),'PF'],row=(name,g,extra='')=>'<tr><td>'+esc(name)+'</td><td>'+g.n+'</td><td>'+Math.round(g.winRate*100)+'%</td><td class="'+cls(g.net)+'">'+esc(money(g.net))+'</td><td class="'+cls(g.avg)+'">'+esc(money(g.avg))+'</td><td>'+pf(g.pf)+'</td>'+extra+'</tr>';
    const max=Math.max(1,...stats.hour.map(h=>Math.abs(h.net)));
    $('ztjBy').innerHTML=stats.setup.length?'<h4>'+esc(L('By setup','Pe setup'))+'</h4>'+table([L('Setup','Setup'),...H,'MAE / MFE'],stats.setup.map(g=>row(g.key==='—'?L('No tag','Fără tag'):g.key,g,'<td>'+esc(exAvg(bySetup(g.key)))+'</td>')))+'<h4>'+esc(L('By hour of entry (your time)','Pe ora intrării (ora ta)'))+'</h4>'+table([L('Hour','Ora'),...H,''],stats.hour.map(g=>row(String(g.key).padStart(2,'0')+':00',g,'<td class="ztj-barc"><i class="'+(g.net<0?'dn':'up')+'" style="width:'+Math.round(Math.abs(g.net)/max*100)+'%"></i></td>'))):'<p class="muted">'+esc(L('Statistics appear after the first closed trade with a known contract.','Statisticile apar după prima tranzacție închisă pe un contract cunoscut.'))+'</p>'}};

// ------------------------------------------------------------------ watchlist: live last price for chosen contracts (needs Rithmic login)
const WKEY='zafa-watch-v1';
const watch={roots:(()=>{const v=load(WKEY);return Array.isArray(v)?v.filter(r=>FUT[r]):['NQ','MNQ','ES','MES','GC','CL']})(),bySym:new Map(),data:new Map(),el:null,timer:null,editing:false};
function watchTick(symbol,p){const r=watch.bySym.get(symbol);if(!r||!pos(p))return;const d=watch.data.get(r)||{};d.prev=d.last;d.last=p;d.t=Date.now();if(d.first==null)d.first=p;watch.data.set(r,d);watchSoon()}
function watchQuote(b){const r=watch.bySym.get(b.symbol);if(!r)return;const d=watch.data.get(r)||{};if(pos(b.bid))d.bid=b.bid;if(pos(b.ask))d.ask=b.ask;if(d.last==null&&pos(d.bid)&&pos(d.ask))d.last=(d.bid+d.ask)/2;watch.data.set(r,d);watchSoon()}
async function watchSubscribe(){if(!bridge.logged||PANE)return;for(const r of watch.roots){if([...watch.bySym.values()].includes(r))continue;try{const info=await bridge.req('subscribe',{root:r});watch.bySym.set(info.symbol,r);const d=watch.data.get(r)||{};d.contract=info.symbol;d.exchange=info.exchange;watch.data.set(r,d)}catch{}}watchRender()}
function watchSoon(){if(!watch.el||watch.el.hidden||watch.timer)return;watch.timer=setTimeout(()=>{watch.timer=null;watchRender()},300)}
function watchToggle(on){if(!watch.el){const d=document.createElement('div');d.id='ztWatch';d.className='zt-watch';d.hidden=true;d.setAttribute('role','dialog');d.setAttribute('aria-label','Watchlist');document.body.append(d);watch.el=d;
    d.addEventListener('click',e=>{const row=e.target.closest('[data-watch]');if(row&&!watch.editing){T()?.switchMarket('rt:'+row.dataset.watch);return}if(e.target.closest('[data-watch-edit]')){watch.editing=!watch.editing;watchRender();return}if(e.target.closest('[data-watch-close]')){watchToggle(false);return}});
    d.addEventListener('change',e=>{const c=e.target.closest('[data-watch-root]');if(!c)return;const r=c.dataset.watchRoot;if(c.checked){if(!watch.roots.includes(r))watch.roots.push(r)}else{watch.roots=watch.roots.filter(x=>x!==r);for(const [sy,rr] of watch.bySym)if(rr===r){watch.bySym.delete(sy);if(bridge.cur?.info?.symbol!==sy){const ex=bridge.cur?.info?.exchange;bridge.req('unsubscribe',{symbol:sy,exchange:(watch.data.get(r)||{}).exchange||ex||'CME'}).catch(()=>{})}}}try{localStorage.setItem(WKEY,JSON.stringify(watch.roots))}catch{}watchSubscribe()})}
  watch.el.hidden=!(on??watch.el.hidden);if(!watch.el.hidden){watchSubscribe();watchRender()}window.dispatchEvent(new CustomEvent('zafa-watch',{detail:!watch.el.hidden}))}
function watchRender(){const el=watch.el;if(!el||el.hidden)return;const cur=String(sym()).slice(3);
  let body='';if(watch.editing){body='<div class="ztw-edit">'+Object.keys(FUT).map(r=>'<label><input type="checkbox" data-watch-root="'+r+'"'+(watch.roots.includes(r)?' checked':'')+'> '+r+'</label>').join('')+'</div>'}
  else if(!bridge.logged)body='<p class="muted">'+esc(L('Log in to Rithmic in the Trade panel to see live prices.','Conectează-te la Rithmic din panoul Trade ca să vezi prețurile live.'))+'</p>';
  else body=watch.roots.map(r=>{const d=watch.data.get(r)||{},tk=FUT[r][0],dec=X.decimals(tk),ch=pos(d.last)&&pos(d.first)?d.last-d.first:null,dir=d.prev==null||d.last===d.prev?'':d.last>d.prev?'up':'down';return '<button type="button" class="ztw-row'+(r===cur?' cur':'')+'" data-watch="'+r+'"><b>'+r+'</b><small>'+esc(d.contract||'')+'</small><span class="ztw-px '+dir+'">'+(pos(d.last)?d.last.toFixed(dec):'—')+'</span><em class="'+(ch>0?'posv':ch<0?'neg':'')+'">'+(ch==null?'':(ch>0?'+':ch<0?'−':'')+Math.abs(Math.round(ch/tk))+' t')+'</em></button>'}).join('');
  el.innerHTML='<div class="ztw-head"><strong>Watchlist</strong><button type="button" data-watch-edit>'+esc(watch.editing?L('Done','Gata'):L('Edit','Editează'))+'</button><button type="button" class="zt-x" data-watch-close aria-label="'+esc(L('Close','Închide'))+'">×</button></div>'+body+(watch.editing?'':'<small class="ztw-note">'+esc(L('Change in ticks since the list opened. Click a row to chart it.','Variația în ticks de la deschiderea listei. Click pe rând pentru grafic.'))+'</small>')}

// ------------------------------------------------------------------ auto break-even and trailing stop
// Only tightens the stop of the position on the chart's contract, never past the market, at most one change per second.
const mgState={busy:false,last:0,beDone:new Set()};
async function manage(){
  if(!EXITS_UI||!(mg.be.on||mg.trail.on)||mgState.busy||(T()?.replay&&acc.kind!=='replay'))return;const s=sym();if(!acc.usable(s))return;
  const p=acc.position(s);if(!p.qty||!pos(p.avg))return;const l=lastPrice();if(!pos(l))return;
  const t=tickOf(),stops=acc.orders(s).filter(o=>o.type==='stop'&&o.side===(p.qty>0?'sell':'buy')&&pos(o.price)),key=acc.id+'|'+s+'|'+p.avg+'|'+p.qty;
  const plan=X.stopPlan({qty:p.qty,avg:p.avg,last:l,tick:t,be:mg.be,trail:mg.trail,beDone:mgState.beDone.has(key),stops});if(!plan)return;const {target,why,todo}=plan;
  if(!todo.length){if(why==='be')mgState.beDone.add(key);return}
  const now=Date.now();if(now-mgState.last<1000)return;mgState.busy=true;mgState.last=now;
  try{let ok=true;for(const o of todo){const r=await acc.modify(o.id,target);if(!r.ok){ok=false;ui.toast(r.error,true);break}}
    if(ok){if(why==='be'){mgState.beDone.add(key);ui.toast(L('Stop moved to break-even: ','Stop mutat la break-even: ')+fmtP(target))}else ui.toast(L('Trailing stop: ','Trailing stop: ')+fmtP(target))}}
  finally{mgState.busy=false;ui.soon();T()?.redraw()}}
setInterval(()=>{manage().catch(()=>{mgState.busy=false})},500);

if(ui.build()){setupChart();setupDOM();if(meta)bridge.open();else WEB?.attach({bridge,toast:(t,bad)=>ui.toast(t,bad)});const fromHash=()=>{if(location.hash==='#trade'){ui.toggle(true);window.history.replaceState(null,'',location.pathname+location.search)}};addEventListener('hashchange',fromHash);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fromHash);else setTimeout(fromHash,0);try{if(sessionStorage.getItem('zafa-trade-open')){const go=()=>ui.toggle(true);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else setTimeout(go,0)}}catch{}}
window.ZafaTrade={draw,onTrade,levels(){const s=sym(),p=acc.position(s);return [p.qty?p.avg:null,...acc.orders(s).flatMap(o=>[o.price,o.sl,o.tp])].filter(pos)},replayLevels:s=>replay.on?rsim.working(s).map(o=>o.price).filter(pos):[],bridge,paper:sim,say:msg,get _chart(){return {anchor:{...ticket.anchor},hits:ticket.hits.map(h=>({id:h.id,y:h.y,x0:h.x0,x1:h.x1,price:h.price,off:h.off}))}},journal:()=>journal.open(),watchlist:on=>watchToggle(on),hit:(x,y)=>!!hitAt(x,y),get account(){return acc.kind},get isOpen(){return ui.open},open:on=>{if(!PANE)ui.toggle(on)}};
})();
