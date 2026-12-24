/* ZAFA Execution Core v1 — simulated broker, practice contract specs and risk guard.
 * No network access, no credentials, no exchange or broker orders. Every fill here is simulated from public prices.
 * The broker interface (place / cancel / modify / flatten / kill / events) is the contract a live adapter must honour
 * later (stage 2, e.g. Rithmic R|Protocol in a local app); until then only the simulator exists.
 */
(function(root){
'use strict';
const fin=Number.isFinite,pos=x=>fin(x)&&x>0;
// Practice contract specs over public venue prices. Point values mirror CME contract sizes so risk is sized in dollars,
// but prices come from the named venue, not from CME.
const MARKETS={
 'BTCUSDT':{name:'BTCUSDT',venue:'Binance Futures',tick:.1,specs:{MBT:{label:'MBT-style · 0,1 BTC / contract',pointValue:.1},BTC:{label:'1 BTC / contract',pointValue:1}}},
 'BTC':{name:'BTC',venue:'Hyperliquid',tick:1,specs:{MBT:{label:'0,1 BTC / contract',pointValue:.1},BTC:{label:'1 BTC / contract',pointValue:1}}},
 'us:QQQ':{name:'QQQ',venue:'IEX via Alpaca',tick:.01,specs:{QQQ10:{label:'10 QQQ / contract',pointValue:10},QQQ:{label:'1 QQQ / contract',pointValue:1},QQQ100:{label:'100 QQQ / contract',pointValue:100}}},
 'QQQUSDT':{name:'QQQUSDT',venue:'Binance Futures',tick:.01,specs:{QQQ10:{label:'10 QQQ / contract',pointValue:10},QQQ:{label:'1 QQQ / contract',pointValue:1},QQQ100:{label:'100 QQQ / contract',pointValue:100}}},
 'ETH':{name:'ETH',venue:'Hyperliquid',tick:.1,specs:{ETH:{label:'1 ETH / contract',pointValue:1},MET:{label:'0,1 ETH / contract',pointValue:.1}}},
 'SOL':{name:'SOL',venue:'Hyperliquid',tick:.01,specs:{SOL:{label:'10 SOL / contract',pointValue:10},MSOL:{label:'1 SOL / contract',pointValue:1}}},
 'td:EUR/USD':{name:'EUR/USD',venue:'Twelve Data',tick:.00001,specs:{LOT:{label:'1 lot · 100,000 EUR',pointValue:100000},MINI:{label:'0.1 lot · 10,000 EUR',pointValue:10000},MICRO:{label:'0.01 lot · 1,000 EUR',pointValue:1000}}},
 'td:GBP/USD':{name:'GBP/USD',venue:'Twelve Data',tick:.00001,specs:{LOT:{label:'1 lot · 100,000 GBP',pointValue:100000},MINI:{label:'0.1 lot · 10,000 GBP',pointValue:10000},MICRO:{label:'0.01 lot · 1,000 GBP',pointValue:1000}}},
 'td:AUD/USD':{name:'AUD/USD',venue:'Twelve Data',tick:.00001,specs:{LOT:{label:'1 lot · 100,000 AUD',pointValue:100000},MINI:{label:'0.1 lot · 10,000 AUD',pointValue:10000},MICRO:{label:'0.01 lot · 1,000 AUD',pointValue:1000}}},
 'td:XAU/USD':{name:'XAU/USD',venue:'Twelve Data',tick:.01,specs:{OZ10:{label:'10 oz / contract',pointValue:10},OZ1:{label:'1 oz / contract',pointValue:1},OZ100:{label:'100 oz / contract',pointValue:100}}},
 'td:QQQ':{name:'QQQ',venue:'Twelve Data',tick:.01,specs:{S10:{label:'10 QQQ / contract',pointValue:10},S1:{label:'1 QQQ / contract',pointValue:1},S100:{label:'100 QQQ / contract',pointValue:100}}},
 'td:SPY':{name:'SPY',venue:'Twelve Data',tick:.01,specs:{S10:{label:'10 SPY / contract',pointValue:10},S1:{label:'1 SPY / contract',pointValue:1},S100:{label:'100 SPY / contract',pointValue:100}}},
 'td:AAPL':{name:'AAPL',venue:'Twelve Data',tick:.01,specs:{S10:{label:'10 AAPL / contract',pointValue:10},S1:{label:'1 AAPL / contract',pointValue:1},S100:{label:'100 AAPL / contract',pointValue:100}}},
 'td:NVDA':{name:'NVDA',venue:'Twelve Data',tick:.01,specs:{S10:{label:'10 NVDA / contract',pointValue:10},S1:{label:'1 NVDA / contract',pointValue:1},S100:{label:'100 NVDA / contract',pointValue:100}}},
 'td:TSLA':{name:'TSLA',venue:'Twelve Data',tick:.01,specs:{S10:{label:'10 TSLA / contract',pointValue:10},S1:{label:'1 TSLA / contract',pointValue:1},S100:{label:'100 TSLA / contract',pointValue:100}}},
 'xyz:XYZ100':{name:'XYZ100',venue:'Hyperliquid HIP-3',tick:1,specs:{MNQ:{label:'MNQ size · 2 $/point',pointValue:2},NQ:{label:'NQ size · 20 $/point',pointValue:20}}},
 'xyz:SP500':{name:'SP500',venue:'Hyperliquid HIP-3',tick:.1,specs:{MES:{label:'MES size · 5 $/point',pointValue:5},ES:{label:'ES size · 50 $/point',pointValue:50}}},
 'xyz:GOLD':{name:'GOLD',venue:'Hyperliquid HIP-3',tick:.1,specs:{MGC:{label:'MGC size · 10 $/point',pointValue:10},GC:{label:'GC size · 100 $/point',pointValue:100}}}
};
// decimals of the tick itself: 0.25 → 2, 0.1 → 1, 1 → 0 (log10 would give 1 for 0.25 and break quarter ticks)
const decimals=tick=>{const t=String(Number(tick));if(/e-/i.test(t))return Number(t.split('e-')[1]);return t.includes('.')?t.split('.')[1].length:0};
const roundTick=(p,tick)=>Number((Math.round(p/tick)*tick).toFixed(decimals(tick)));
const nyDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
// CME-style trading day: a new day starts at 18:00 New York time.
const tradingDay=t=>nyDay.format(new Date(t+6*3600000));
const DEFAULT_RULES={startBalance:50000,dailyLossLimit:1000,maxDrawdown:2000,trailing:'eod',lockAtStart:true,maxContracts:5,requireSL:false,maxRiskPerTrade:0,staleMs:10000,commission:0,slippageTicks:0,tradeThrough:true};
function cleanRules(r){const d=DEFAULT_RULES,o={...d};if(!r||typeof r!=='object')return o;
 for(const k of ['startBalance','dailyLossLimit','maxDrawdown','maxContracts','maxRiskPerTrade','staleMs','commission','slippageTicks'])if(fin(Number(r[k]))&&Number(r[k])>=0)o[k]=Number(r[k]);
 if(!(o.startBalance>0))o.startBalance=d.startBalance;o.maxContracts=Math.floor(o.maxContracts);o.slippageTicks=Math.floor(o.slippageTicks);
 if(['eod','intraday','none'].includes(r.trailing))o.trailing=r.trailing;for(const k of ['lockAtStart','requireSL','tradeThrough'])if(typeof r[k]==='boolean')o[k]=r[k];return o}
function freshState(rules){return {v:1,rules,balance:rules.startBalance,peak:rules.startBalance,day:null,dayStart:rules.startBalance,positions:{},orders:[],fills:[],trades:[],seq:0,lock:null,curve:[]}}

class SimBroker{
 constructor(opts={}){this.now=opts.now||(()=>Date.now());this.listeners=new Set();this.market={};this.spec={};const s=opts.state;this.s=s&&s.v===1&&pos(s.balance)?{...freshState(cleanRules(s.rules)),...s,rules:cleanRules(s.rules)}:freshState(cleanRules(opts.rules));this.kind='sim';this.name='Simulator ZAFA'}
 on(fn){this.listeners.add(fn);return ()=>this.listeners.delete(fn)}
 emit(type,data){for(const fn of this.listeners)try{fn(type,data)}catch{}}
 get rules(){return this.s.rules}
 setRules(r){this.s.rules=cleanRules({...this.s.rules,...r});this.emit('rules',this.s.rules)}
 reset(rules){this.s=freshState(cleanRules(rules||this.s.rules));this.emit('reset',null)}
 setSpec(sym,key){const m=MARKETS[sym];if(!m||!m.specs[key])return false;const p=this.s.positions[sym];if(p&&p.qty&&p.spec!==key)return false;this.spec[sym]=key;return true}
 specOf(sym){const m=MARKETS[sym];if(!m)return null;const key=this.s.positions[sym]?.qty?this.s.positions[sym].spec:(this.spec[sym]||Object.keys(m.specs)[0]);return {key,...m.specs[key],tick:m.tick}}
 position(sym){return this.s.positions[sym]||{qty:0,avg:0,realized:0,spec:this.specOf(sym)?.key}}
 working(sym){return this.s.orders.filter(o=>o.status==='working'&&(!sym||o.sym===sym))}
 // ---------------------------------------------------------------- market input
 quote(sym,q){const m=this.market[sym]||(this.market[sym]={});if(pos(q.bid))m.bid=q.bid;if(pos(q.ask))m.ask=q.ask;if(pos(q.last))m.last=q.last;m.t=fin(q.t)?q.t:this.now();this.roll(m.t);this.guard()}
 trade(sym,tr){if(!MARKETS[sym]||!pos(tr?.p))return;const m=this.market[sym]||(this.market[sym]={});m.last=tr.p;m.t=fin(tr.t)?tr.t:this.now();this.roll(m.t);
  const tick=MARKETS[sym].tick,slip=this.s.rules.slippageTicks*tick;
  for(const o of this.working(sym)){if(o.status!=='working')continue;
   if(o.type==='limit'){const hit=o.side==='buy'?(this.s.rules.tradeThrough?tr.p<o.price:tr.p<=o.price):(this.s.rules.tradeThrough?tr.p>o.price:tr.p>=o.price);if(hit)this.fill(o,o.price,m.t)}
   else if(o.type==='stop'){const hit=o.side==='buy'?tr.p>=o.price:tr.p<=o.price;if(hit)this.fill(o,roundTick(o.side==='buy'?Math.max(tr.p,o.price)+slip:Math.min(tr.p,o.price)-slip,tick),m.t)}}
  this.guard()}
 fresh(sym){const m=this.market[sym];return !!m&&fin(m.t)&&this.now()-m.t<=this.s.rules.staleMs&&pos(m.last)}
 mark(sym){const m=this.market[sym];if(!m)return null;return pos(m.bid)&&pos(m.ask)?(m.bid+m.ask)/2:m.last||null}
 // ---------------------------------------------------------------- accounting
 unrealized(sym){const p=this.s.positions[sym];if(!p||!p.qty)return 0;const m=this.market[sym];if(!m)return 0;const exit=p.qty>0?(m.bid||m.last):(m.ask||m.last);if(!pos(exit))return 0;return (exit-p.avg)*p.qty*MARKETS[sym].specs[p.spec].pointValue}
 openPnL(){let u=0;for(const k in this.s.positions)u+=this.unrealized(k);return u}
 equity(){return this.s.balance+this.openPnL()}
 dayPnL(){return this.equity()-this.s.dayStart}
 threshold(){const r=this.s.rules;if(!(r.maxDrawdown>0))return null;let t=(r.trailing==='none'?r.startBalance:this.s.peak)-r.maxDrawdown;if(r.lockAtStart&&r.trailing!=='none')t=Math.min(t,r.startBalance);return t}
 roll(t){const d=tradingDay(t);if(this.s.day===d)return;const first=this.s.day===null;this.s.day=d;if(!first){if(this.s.rules.trailing==='eod')this.s.peak=Math.max(this.s.peak,this.s.balance);if(this.s.lock?.kind==='daily')this.s.lock=null}this.s.dayStart=this.s.balance;if(!first)this.emit('day',d)}
 fill(o,price,t){const sym=o.sym,spec=MARKETS[sym].specs[o.spec],p=this.s.positions[sym]||(this.s.positions[sym]={qty:0,avg:0,realized:0,spec:o.spec});
  let qty=o.qty;if(o.reduce){const room=o.side==='buy'?Math.max(0,-p.qty):Math.max(0,p.qty);qty=Math.min(qty,room);if(!qty){o.status='cancelled';o.note='poziția era deja închisă';this.emit('order',o);return}}
  if(!p.qty)p.spec=o.spec;const s=o.side==='buy'?1:-1,fee=this.s.rules.commission*qty;let pnl=0;
  if(!p.qty||Math.sign(p.qty)===s){p.avg=(p.avg*Math.abs(p.qty)+price*qty)/(Math.abs(p.qty)+qty);p.qty+=s*qty}
  else{const close=Math.min(Math.abs(p.qty),qty);pnl=(price-p.avg)*close*Math.sign(p.qty)*spec.pointValue;p.realized+=pnl;p.qty+=s*close;const rest=qty-close;
   this.s.trades.push({sym,side:s>0?'short':'long',qty:close,entry:p.avg,exit:price,pnl,fee,t,spec:o.spec});if(!p.qty)p.avg=0;if(rest>0){p.qty=s*rest;p.avg=price}}
  this.s.balance+=pnl-fee;o.status='filled';o.filledAt=price;o.filledQty=qty;o.ft=t;
  const f={id:++this.s.seq,order:o.id,sym,side:o.side,qty,price,pnl,fee,t,spec:o.spec,reason:o.reason||o.type};this.s.fills.push(f);if(this.s.fills.length>2000)this.s.fills.splice(0,500);
  this.s.curve.push([t,this.s.balance]);if(this.s.curve.length>2000)this.s.curve.splice(0,500);if(this.s.rules.trailing==='intraday')this.s.peak=Math.max(this.s.peak,this.s.balance);
  if(o.oco)for(const x of this.s.orders)if(x.oco===o.oco&&x!==o&&x.status==='working'){x.status='cancelled';x.note='OCO';this.emit('order',x)}
  if(!o.reduce&&(pos(o.tp)||pos(o.sl))){const grp='oco'+o.id,side=o.side==='buy'?'sell':'buy';if(pos(o.tp))this.add({sym,side,type:'limit',qty,price:o.tp,reduce:true,oco:grp,spec:o.spec,reason:'TP',parent:o.id});if(pos(o.sl))this.add({sym,side,type:'stop',qty,price:o.sl,reduce:true,oco:grp,spec:o.spec,reason:'SL',parent:o.id})}
  // flat, or turned to the other side: SL/TP of the closed position no longer protect anything
  for(const x of this.s.orders)if(x.sym===sym&&x.reduce&&x.status==='working'&&(!p.qty||(x.side==='buy')===p.qty>0)){x.status='cancelled';x.note='poziție închisă';this.emit('order',x)}
  this.s.orders=this.s.orders.filter(x=>x.status==='working'||this.now()-(x.ft||x.t)<86400000).slice(-400);
  this.emit('fill',f);this.emit('order',o)}
 add(o){const order={id:++this.s.seq,status:'working',t:this.now(),...o};this.s.orders.push(order);this.emit('order',order);return order}
 // ---------------------------------------------------------------- orders
 check(o){const r=this.s.rules,m=MARKETS[o.sym];if(!m)return 'Piață necunoscută.';if(this.s.lock)return 'Tranzacționare blocată: '+this.s.lock.reason;
  if(!['buy','sell'].includes(o.side))return 'Direcție invalidă.';if(!['market','limit','stop'].includes(o.type))return 'Tip de ordin invalid.';
  if(!Number.isInteger(o.qty)||o.qty<1)return 'Cantitatea trebuie să fie un număr întreg de contracte (minim 1).';
  if(!this.fresh(o.sym))return 'Fluxul de prețuri nu e proaspăt; ordinul nu a fost trimis.';
  if(r.dailyLossLimit>0&&this.dayPnL()<=-r.dailyLossLimit)return 'Limita de pierdere zilnică a fost atinsă.';
  {const q=this.market[o.sym],w=m.tick*50;if(pos(q.bid)&&pos(q.ask)&&(q.ask<q.bid||pos(q.last)&&(Math.abs(q.ask-q.last)>w||Math.abs(q.bid-q.last)>w)))return 'Cotația pare greșită (bid/ask departe de ultimul preț); ordinul nu a fost trimis.'}
  const mk=this.market[o.sym],ref=o.type==='market'?(o.side==='buy'?(mk.ask||mk.last):(mk.bid||mk.last)):o.price;
  if(o.type!=='market'&&!pos(o.price))return 'Prețul ordinului lipsește.';
  if(o.type==='stop'&&(o.side==='buy'?o.price<=mk.last:o.price>=mk.last))return 'Stop-ul este deja atins de preț; folosește market sau limit.';
  const p=this.position(o.sym),s=o.side==='buy'?1:-1,opening=!p.qty||Math.sign(p.qty)===s||o.qty>Math.abs(p.qty);
  if(p.qty&&p.spec!==o.spec)return 'Poziția deschisă folosește alt contract ('+p.spec+').';
  let buys=0,sells=0;for(const x of this.working(o.sym))if(!x.reduce){if(x.side==='buy')buys+=x.qty;else sells+=x.qty}
  const worst=Math.max(Math.abs(p.qty+buys+(s>0?o.qty:0)),Math.abs(p.qty-sells-(s<0?o.qty:0)));if(r.maxContracts>0&&worst>r.maxContracts)return 'Depășește maximul de '+r.maxContracts+' contracte (inclusiv ordinele în așteptare).';
  if(pos(o.sl)&&(s>0?o.sl>=ref:o.sl<=ref))return 'SL trebuie să fie '+(s>0?'sub':'peste')+' prețul de intrare.';
  if(pos(o.tp)&&(s>0?o.tp<=ref:o.tp>=ref))return 'TP trebuie să fie '+(s>0?'peste':'sub')+' prețul de intrare.';
  if(opening&&r.requireSL&&!pos(o.sl))return 'Regula ta cere SL la fiecare intrare.';
  if(opening&&r.maxRiskPerTrade>0&&pos(o.sl)){const risk=Math.abs(ref-o.sl)*o.qty*m.specs[o.spec].pointValue;if(risk>r.maxRiskPerTrade)return 'Risc de '+risk.toFixed(2)+' $ peste limita de '+r.maxRiskPerTrade+' $ pe tranzacție.'}
  return null}
 place(input){const sym=input.sym,m=MARKETS[sym],spec=this.specOf(sym);const o={sym,side:input.side,type:input.type,qty:Number(input.qty),spec:spec?.key,reason:input.reason};
  if(m){for(const k of ['price','tp','sl'])if(pos(Number(input[k])))o[k]=roundTick(Number(input[k]),m.tick)}
  const err=this.check(o);if(err){this.emit('reject',{...o,error:err});return {ok:false,error:err}}
  const mk=this.market[sym],slip=this.s.rules.slippageTicks*m.tick;
  if(o.type==='market'){const order=this.add(o);this.fill(order,roundTick(o.side==='buy'?(mk.ask||mk.last)+slip:(mk.bid||mk.last)-slip,m.tick),mk.t);this.guard();return {ok:true,order}}
  if(o.type==='limit'){const ask=mk.ask||mk.last,bid=mk.bid||mk.last;if(o.side==='buy'?o.price>=ask:o.price<=bid){const order=this.add(o);this.fill(order,o.side==='buy'?ask:bid,mk.t);this.guard();return {ok:true,order,marketable:true}}}
  return {ok:true,order:this.add(o)}}
 // add a SL (stop) or TP (limit) to an open position; it closes the whole position and is cancelled when the position is flat
 attach(sym,kind,price){const m=MARKETS[sym],p=this.position(sym),mk=this.market[sym];if(!m||!p.qty)return {ok:false,error:'Nu ai poziție deschisă.'};
  const side=p.qty>0?'sell':'buy',type=kind==='tp'?'limit':'stop',px=roundTick(Number(price),m.tick);if(!pos(px))return {ok:false,error:'Preț invalid.'};
  if(this.working(sym).some(x=>x.reduce&&x.type===type))return {ok:false,error:(kind==='tp'?'Poziția are deja TP':'Poziția are deja SL')+'; trage-l pe grafic.'};
  const l=mk?.last;if(pos(l)&&(type==='stop'?(side==='sell'?px>=l:px<=l):(side==='sell'?px<=l:px>=l)))return {ok:false,error:(kind==='tp'?'TP':'SL')+' este pe partea greșită a pieței.'};
  return {ok:true,order:this.add({sym,side,type,qty:Math.abs(p.qty),price:px,reduce:true,spec:p.spec,reason:kind==='tp'?'TP':'SL'})}}
 cancel(id){const o=this.s.orders.find(x=>x.id===id&&x.status==='working');if(!o)return false;o.status='cancelled';o.note='anulat';this.emit('order',o);return true}
 cancelAll(sym){let n=0;for(const o of this.working(sym)){o.status='cancelled';o.note='anulat';n++;this.emit('order',o)}return n}
 modify(id,price){const o=this.s.orders.find(x=>x.id===id&&x.status==='working');if(!o)return {ok:false,error:'Ordinul nu mai e activ.'};const m=MARKETS[o.sym],mk=this.market[o.sym];const px=roundTick(Number(price),m.tick);if(!pos(px))return {ok:false,error:'Preț invalid.'};
  if(this.s.lock&&!o.reduce)return {ok:false,error:'Tranzacționare blocată.'};
  if(mk&&pos(mk.last)){if(o.type==='stop'&&(o.side==='buy'?px<=mk.last:px>=mk.last))return {ok:false,error:'Stop-ul ar fi deja atins.'};if(o.type==='limit'&&(o.side==='buy'?px>=(mk.ask||mk.last):px<=(mk.bid||mk.last)))return {ok:false,error:'Limita ar fi executată imediat; folosește market.'}}
  if(!o.reduce&&pos(o.price)){const d=px-o.price;for(const k of ['sl','tp'])if(pos(o[k]))o[k]=roundTick(o[k]+d,m.tick)}
  o.price=px;this.emit('order',o);return {ok:true,order:o}}
 // SL or TP attached to a pending entry order (they become real orders when it fills); price null removes it
 setExit(id,kind,price){const o=this.s.orders.find(x=>x.id===id&&x.status==='working'&&!x.reduce);if(!o)return {ok:false,error:'Ordinul nu mai e activ.'};if(kind!=='sl'&&kind!=='tp')return {ok:false,error:'Tip necunoscut.'};
  if(price==null){delete o[kind];this.emit('order',o);return {ok:true,order:o}}const m=MARKETS[o.sym],px=roundTick(Number(price),m.tick);if(!pos(px))return {ok:false,error:'Preț invalid.'};
  if(pos(o.price)){const s=o.side==='buy'?1:-1,d=s*(px-o.price);if(kind==='sl'&&d>=0)return {ok:false,error:'SL trebuie să fie în pierdere față de intrare.'};if(kind==='tp'&&d<=0)return {ok:false,error:'TP trebuie să fie în profit față de intrare.'}}
  o[kind]=px;this.emit('order',o);return {ok:true,order:o}}
 flatten(sym,reason='flatten'){const syms=sym?[sym]:Object.keys(this.s.positions);for(const k of syms){this.cancelAll(k);const p=this.s.positions[k],mk=this.market[k];if(!p||!p.qty||!mk||!pos(mk.last))continue;const side=p.qty>0?'sell':'buy',px=side==='sell'?(mk.bid||mk.last):(mk.ask||mk.last);const o=this.add({sym:k,side,type:'market',qty:Math.abs(p.qty),spec:p.spec,reason});this.fill(o,roundTick(px,MARKETS[k].tick),mk.t)}}
 kill(reason='Buton de oprire'){this.flatten(null,'kill');this.cancelAll();this.s.lock={kind:'daily',reason:reason+' · până la următoarea zi de tranzacționare (18:00 New York)',t:this.now()};this.emit('lock',this.s.lock)}
 unlock(){if(this.s.lock?.kind==='drawdown')return false;this.s.lock=null;this.emit('lock',null);return true}
 guard(){const r=this.s.rules;if(this.s.lock?.kind==='drawdown')return;const eq=this.equity();if(r.trailing==='intraday')this.s.peak=Math.max(this.s.peak,eq);
  const th=this.threshold();if(th!==null&&eq<=th){this.flatten(null,'drawdown');this.cancelAll();this.s.lock={kind:'drawdown',reason:'Drawdown maxim atins (prag '+th.toFixed(2)+' $). Contul simulat trebuie resetat.',t:this.now()};this.emit('lock',this.s.lock);return}
  if(!this.s.lock&&r.dailyLossLimit>0&&this.dayPnL()<=-r.dailyLossLimit){this.flatten(null,'daily-loss');this.cancelAll();this.s.lock={kind:'daily',reason:'Limita de pierdere zilnică ('+r.dailyLossLimit+' $) atinsă · reia la 18:00 New York',t:this.now()};this.emit('lock',this.s.lock)}}
 stats(){const tr=this.s.trades,w=tr.filter(x=>x.pnl>0),l=tr.filter(x=>x.pnl<0),gw=w.reduce((a,x)=>a+x.pnl,0),gl=-l.reduce((a,x)=>a+x.pnl,0),fees=this.s.fills.reduce((a,x)=>a+x.fee,0);
  let peak=this.s.rules.startBalance,dd=0;for(const [,b] of this.s.curve){peak=Math.max(peak,b);dd=Math.max(dd,peak-b)}
  return {trades:tr.length,wins:w.length,losses:l.length,winRate:tr.length?w.length/tr.length:null,avgWin:w.length?gw/w.length:null,avgLoss:l.length?-gl/l.length:null,profitFactor:gl>0?gw/gl:null,net:this.s.balance-this.s.rules.startBalance,fees,maxDD:dd}}
 csv(){const rows=[['time_utc','symbol','contract','side','qty','price','pnl_usd','fee_usd','reason']];for(const f of this.s.fills)rows.push([new Date(f.t).toISOString(),f.sym,f.spec,f.side,f.qty,f.price,f.pnl.toFixed(2),f.fee.toFixed(2),f.reason]);return rows.map(r=>r.join(',')).join('\n')}
 toJSON(){return this.s}
}
// Live adapters are listed so the UI can show what stage 2 will add; none of them can send orders in this version.
const ADAPTERS=[{id:'sim',name:'Simulator ZAFA',available:true,note:'Execuție simulată pe prețuri publice.'},{id:'rithmic',name:'Rithmic (R|Protocol)',available:false,note:'Live prin conectorul local ZAFA Bridge (bridge/), numai pe calculatorul tău.'},{id:'tradovate',name:'Tradovate',available:false,note:'API indisponibil pentru conturi prop/evaluare (conform surselor publice).'}];
// Extra markets (e.g. CME contracts streamed by the local ZAFA Bridge) can be registered for paper trading at runtime.
function addMarket(sym,def){if(MARKETS[sym])return MARKETS[sym];if(typeof sym!=='string'||!def||!pos(def.tick)||!def.specs||typeof def.specs!=='object')return null;const specs={};for(const [k,v] of Object.entries(def.specs))if(v&&pos(v.pointValue))specs[k]={label:String(v.label||k),pointValue:v.pointValue};if(!Object.keys(specs).length)return null;MARKETS[sym]={name:String(def.name||sym),venue:String(def.venue||''),tick:def.tick,specs};return MARKETS[sym]}
// Stop management (auto break-even / trailing): which price the protective stops should move to. Pure, no orders sent here.
// pos {qty, avg}, last price, tick, be {on,trigger,offset}, trail {on,dist,step} in ticks, beDone (already moved for this position),
// stops [{id,price}] on the closing side. Returns null or {target, why:'be'|'trail', todo:[stops to move]}. Never tightens past 1 tick of the market.
function stopPlan({qty,avg,last,tick,be={},trail={},beDone=false,stops=[]}){
  if(!qty||!pos(avg)||!pos(last)||!pos(tick)||!stops.length)return null;const sg=qty>0?1:-1,profit=Math.round(sg*(last-avg)/tick);let target=null,why='';
  if(be.on&&profit>=Math.max(1,be.trigger||0)&&!beDone){target=roundTick(avg+sg*(be.offset||0)*tick,tick);why='be'}
  if(trail.on&&profit>=Math.max(1,trail.dist||0)){const tr=roundTick(last-sg*trail.dist*tick,tick);if(target==null||sg*(tr-target)>0){target=tr;why='trail'}}
  if(target==null||sg*(last-target)<tick-1e-9)return null;
  const min=(why==='trail'?Math.max(1,trail.step||1):1)*tick-1e-9;return {target,why,todo:stops.filter(o=>pos(o.price)&&sg*(target-o.price)>=min)}}
// Journal: FIFO round trips from fills [{t,acct,sym,side,qty,price}] (time order). specOf(sym) -> {tick,pointValue} or null.
function roundTrips(fills,specOf=()=>null){const open=new Map(),out=[];
  for(const f of fills){const k=f.acct+'|'+f.sym;let o=open.get(k);const sg=f.side==='buy'?1:-1;let q=f.qty;
    while(q>0){if(!o){o={acct:f.acct,sym:f.sym,side:sg>0?'long':'short',sg,t0:f.t,lots:[],inQ:0,inV:0,outQ:0,outV:0,pnlPts:0,max:0};open.set(k,o)}
      if(sg===o.sg){o.lots.push({q,p:f.price});o.inQ+=q;o.inV+=q*f.price;o.max=Math.max(o.max,o.lots.reduce((a,l)=>a+l.q,0));q=0;break}
      const lot=o.lots[0],m=Math.min(q,lot.q);o.pnlPts+=(f.price-lot.p)*o.sg*m;o.outQ+=m;o.outV+=m*f.price;lot.q-=m;q-=m;if(lot.q<=0)o.lots.shift();
      if(!o.lots.length){const sp=specOf(o.sym)||{},entry=o.inV/o.inQ,exit=o.outV/o.outQ;out.push({id:o.acct+'|'+o.sym+'|'+o.t0,acct:o.acct,sym:o.sym,side:o.side,qty:o.max,entry,exit,t0:o.t0,t1:f.t,pnl:pos(sp.pointValue)?o.pnlPts*sp.pointValue:null,ticks:pos(sp.tick)?Math.round(o.sg*(exit-entry)/sp.tick):null});open.delete(k);o=null}}}
  return out.reverse()}
// Journal: highest and lowest price seen while a position is open (for MAE/MFE). Fills open, add to, reduce or flip a position
// exactly like roundTrips (same key and same opening time), so each finished trip is found again as acct|root|t0.
const xRoot=sy=>String(sy).replace(/^(rt|ct):/,'').replace(/^([A-Z0-9]{1,4}?)[FGHJKMNQUVXZ]\d{1,2}$/,'$1');
class Excursions{
  constructor(state){const s=state&&typeof state==='object'?state:{};this.open=s.open&&typeof s.open==='object'?s.open:{};this.done=s.done&&typeof s.done==='object'?s.done:{};this.lastT=fin(s.lastT)?s.lastT:0;this.seen=Array.isArray(s.seen)?s.seen.slice(-50):[]}
  static key(acct,sym,t0){return acct+'|'+xRoot(sym)+'|'+t0}
  fill(f){const k=f.acct+'|'+xRoot(f.sym),sg=f.side==='buy'?1:-1;let q=Number(f.qty)||0,o=this.open[k];if(!(q>0)||!pos(f.price))return;
    if(o){o.hi=Math.max(o.hi,f.price);o.lo=Math.min(o.lo,f.price)}
    if(o&&o.sg!==sg){const m=Math.min(q,o.q);o.q-=m;q-=m;if(o.q<=1e-9){this.done[Excursions.key(f.acct,f.sym,o.t0)]=o.partial?{hi:o.hi,lo:o.lo,partial:true}:{hi:o.hi,lo:o.lo};delete this.open[k];o=null}}
    if(q>1e-9){if(o){o.q+=q}else this.open[k]={sg,q,t0:f.t,hi:f.price,lo:f.price}}
    const ks=Object.keys(this.done);if(ks.length>3000)for(const x of ks.slice(0,ks.length-3000))delete this.done[x]}
  // feed every fill once, in time order (fills may be re-read from storage: the ones already seen are skipped)
  sync(fills){for(const f of fills){const sig=f.t+'|'+f.acct+'|'+f.sym+'|'+f.side+'|'+f.qty+'|'+f.price;if(f.t<this.lastT||(f.t===this.lastT&&this.seen.includes(sig)))continue;if(f.t>this.lastT){this.lastT=f.t;this.seen=[]}this.seen.push(sig);this.fill(f)}}
  // acct: only that account; '!acct': every account but that one and its sub-accounts (acct:…)
  price(sym,p,acct){if(!pos(p))return false;const r=xRoot(sym),not=acct&&acct[0]==='!'?acct.slice(1):null;let hit=false;for(const k in this.open){const [a,s]=k.split('|');if(s!==r||(not?a===not||a.startsWith(not+':'):acct&&a!==acct))continue;const o=this.open[k];o.hi=Math.max(o.hi,p);o.lo=Math.min(o.lo,p);hit=true}return hit}
  of(trip){return this.done[Excursions.key(trip.acct,trip.sym,trip.t0)]||null}
  toJSON(){return {open:this.open,done:this.done,lastT:this.lastT,seen:this.seen}}}
// MAE / MFE of one round trip, in price points (always >= 0): the worst move against it and the best move for it
function excursion(trip,x){if(!x||!pos(trip?.entry))return null;const long=trip.side==='long';
  return {mae:Math.max(0,long?trip.entry-x.lo:x.hi-trip.entry),mfe:Math.max(0,long?x.hi-trip.entry:trip.entry-x.lo)}}
// Journal statistics: by setup tag, by hour of entry (local) and by trading day. trips need pnl; tagsOf(trip) -> [tags]
function journalStats(trips,tagsOf=()=>[],hourOf=t=>new Date(t).getHours(),dayOf=t=>tradingDay(t)){
  const add=(m,k,t)=>{let g=m.get(k);if(!g)m.set(k,g={key:k,n:0,wins:0,net:0,gw:0,gl:0});g.n++;g.net+=t.pnl;if(t.pnl>0){g.wins++;g.gw+=t.pnl}else if(t.pnl<0)g.gl-=t.pnl};
  const setup=new Map(),hour=new Map(),day=new Map();
  for(const t of trips){if(t.pnl==null||!fin(t.pnl))continue;const tags=(tagsOf(t)||[]).filter(Boolean);for(const g of tags.length?tags:['—'])add(setup,g,t);add(hour,hourOf(t.t0),t);add(day,dayOf(t.t0),t)}
  const fin2=m=>[...m.values()].map(g=>({...g,winRate:g.n?g.wins/g.n:0,avg:g.n?g.net/g.n:0,pf:g.gl>0?g.gw/g.gl:g.gw>0?Infinity:null}));
  return {setup:fin2(setup).sort((a,b)=>b.net-a.net),hour:fin2(hour).sort((a,b)=>a.key-b.key),day:fin2(day).sort((a,b)=>a.key<b.key?-1:1)}}
// Position size from a dollar risk: whole units (or lot steps) so that the loss at the stop never exceeds the risk
function riskSize({risk,entry,sl,tick,pv,min=1,step=1,max=Infinity}){
  if(!pos(risk))return {ok:false,why:'risk'};if(!pos(entry)||!pos(sl)||!pos(tick)||!pos(pv)||!pos(step))return {ok:false,why:'data'};
  const ticks=Math.round(Math.abs(entry-sl)/tick);if(ticks<1)return {ok:false,why:'sl'};
  const per=ticks*tick*pv,d=decimals(step);let qty=Number((Math.floor(risk/per/step+1e-9)*step).toFixed(d)),capped=false;
  if(fin(max)&&max>0&&qty>max){qty=Number((Math.floor(max/step+1e-9)*step).toFixed(d));capped=true}
  if(qty<min-1e-9)return {ok:false,why:'wide',ticks,per,minRisk:Number((min*per).toFixed(2))};
  return {ok:true,qty,ticks,per,risk:Number((qty*per).toFixed(2)),capped}}
root.ZafaExec={riskSize,MARKETS,DEFAULT_RULES,ADAPTERS,SimBroker,roundTick,decimals,tradingDay,cleanRules,addMarket,stopPlan,roundTrips,Excursions,excursion,journalStats};
})(typeof window!=='undefined'?window:globalThis);
