// ZAFA Execution Core: simulated fills, brackets, P&L math and every risk-guard rule. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const ctx={Intl,Date,Math,Number,JSON,Object,Array,Set,Map,String,Error};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(readFileSync(resolve(root,'exec-core.js'),'utf8'),ctx);
const {SimBroker,roundTick,tradingDay,MARKETS}=ctx.ZafaExec;let n=0;const ok=(c,m)=>{assert.ok(c,m);n++},eq=(a,b,m)=>{assert.equal(a,b,m);n++};
let clock=Date.UTC(2026,11,7,15,0,0);const now=()=>clock;
const mk=(rules={})=>{const b=new SimBroker({now,rules:{startBalance:50000,dailyLossLimit:1000,maxDrawdown:2000,maxContracts:5,...rules}});b.setSpec('xyz:XYZ100','MNQ');return b};
const q=(b,bid,ask,last=(bid+ask)/2)=>b.quote('xyz:XYZ100',{bid,ask,last,t:clock});
const t=(b,p)=>b.trade('xyz:XYZ100',{p,t:clock});
eq(roundTick(26455.37,1),26455,'tick rounding');eq(roundTick(20995.3,.25),20995.25,'quarter tick keeps 2 decimals');eq(roundTick(70.123,.01),70.12);eq(ctx.ZafaExec.decimals(.25),2);eq(roundTick(7225.26,.1),7225.3,'decimal tick rounding');
// trading day starts 18:00 New York
eq(tradingDay(Date.UTC(2026,11,7,22,59)),'2026-12-07');eq(tradingDay(Date.UTC(2026,11,7,23,1)),'2026-12-08');
// stale feed blocks orders
let b=mk();let r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});eq(r.ok,false,'no quote, no order');ok(/proaspăt/.test(r.error));
q(b,26455,26456);clock+=11000;r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});eq(r.ok,false,'stale quote rejected');
// market buy fills at ask, P&L in MNQ dollars (2 $/point)
q(b,26455,26456);r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:2});eq(r.ok,true);eq(b.position('xyz:XYZ100').qty,2);eq(b.position('xyz:XYZ100').avg,26456);
q(b,26466,26467);eq(b.unrealized('xyz:XYZ100'),(26466-26456)*2*2,'long exits at bid');
r=b.place({sym:'xyz:XYZ100',side:'sell',type:'market',qty:2});eq(b.position('xyz:XYZ100').qty,0);eq(b.s.balance,50040,'realized 10 pts x 2 x 2$');eq(b.s.trades.length,1);
// fractional qty rejected
eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1.5}).ok,false);
// limit order: trade-through required by default, then bracket children created, OCO cancels sibling
r=b.place({sym:'xyz:XYZ100',side:'buy',type:'limit',qty:1,price:26460,tp:26480,sl:26450});eq(r.ok,true);eq(b.working('xyz:XYZ100').length,1);
t(b,26460);eq(b.position('xyz:XYZ100').qty,0,'touch is not a fill with trade-through');
t(b,26459);eq(b.position('xyz:XYZ100').qty,1,'trade through fills');eq(b.position('xyz:XYZ100').avg,26460,'limit fills at limit price');
let w=b.working('xyz:XYZ100');eq(w.length,2,'TP + SL children');ok(w.every(x=>x.reduce&&x.oco));
q(b,26480,26481);t(b,26481);eq(b.position('xyz:XYZ100').qty,0,'TP filled');eq(b.working('xyz:XYZ100').length,0,'SL cancelled by OCO');eq(b.s.balance,50040+40,'+20 pts x 2$');
// marketable limit fills immediately at ask
q(b,26480,26481);r=b.place({sym:'xyz:XYZ100',side:'buy',type:'limit',qty:1,price:26490});eq(r.marketable,true);eq(b.position('xyz:XYZ100').avg,26481);
// stop that is already through is rejected; valid stop triggers with slippage rule
eq(b.place({sym:'xyz:XYZ100',side:'sell',type:'stop',qty:1,price:26485}).ok,false,'sell stop above market rejected');
b.setRules({slippageTicks:2});r=b.place({sym:'xyz:XYZ100',side:'sell',type:'stop',qty:1,price:26470});eq(r.ok,true);t(b,26468);eq(b.position('xyz:XYZ100').qty,0);eq(b.s.fills.at(-1).price,26466,'stop fill = min(trade, stop) - 2 ticks');b.setRules({slippageTicks:0});
// modify order and cancel
r=b.place({sym:'xyz:XYZ100',side:'buy',type:'limit',qty:1,price:26400});eq(b.modify(r.order.id,26410).ok,true);eq(b.working('xyz:XYZ100')[0].price,26410);eq(b.modify(r.order.id,26999).ok,false,'modify to marketable rejected');ok(b.cancel(r.order.id));
// position flip: long 1 then sell 3 -> short 2 at sell price
q(b,26500,26501);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});b.place({sym:'xyz:XYZ100',side:'sell',type:'market',qty:3});eq(b.position('xyz:XYZ100').qty,-2);eq(b.position('xyz:XYZ100').avg,26500);b.flatten();eq(b.position('xyz:XYZ100').qty,0);
// max contracts includes working orders
b=mk({maxContracts:3});q(b,100,101);b.place({sym:'xyz:XYZ100',side:'buy',type:'limit',qty:2,price:90});r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:2});eq(r.ok,false,'2 working + 2 market > 3');ok(/3 contracte/.test(r.error));
// require SL and max risk per trade
b=mk({requireSL:true,maxRiskPerTrade:50});q(b,100,101);eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1}).ok,false,'SL required');
r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1,sl:70});eq(r.ok,false,'risk (101-70)*2 = 62 > 50');r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1,sl:80});eq(r.ok,true,'risk 42 <= 50');
eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1,sl:105}).ok,false,'SL above entry rejected for long');
// daily loss limit: flatten + lock, unlocked at next trading day
b=mk({dailyLossLimit:100,maxDrawdown:0});q(b,1000,1001);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:5});q(b,989,990);eq(b.position('xyz:XYZ100').qty,0,'flattened at daily limit');eq(b.s.lock?.kind,'daily');
eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1}).ok,false,'locked');clock=Date.UTC(2026,11,8,0,0);q(b,989,990);eq(b.s.lock,null,'new trading day unlocks');
// trailing EOD drawdown with lock at start balance
b=mk({dailyLossLimit:0,maxDrawdown:200,trailing:'eod',lockAtStart:true});q(b,1000,1000);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});q(b,1150,1150);b.flatten();eq(b.s.balance,50300);
eq(b.threshold(),49800,'EOD trailing does not move intraday');clock+=86400000;q(b,1150,1150);eq(b.s.peak,50300,'EOD peak updated at day roll');eq(b.threshold(),50000,'trailing stops at start balance');
b.place({sym:'xyz:XYZ100',side:'sell',type:'market',qty:1});q(b,1400,1400);eq(b.s.lock?.kind,'drawdown','equity hit threshold');eq(b.unlock(),false,'drawdown lock cannot be unlocked');
// kill switch
b=mk();q(b,100,101);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});b.place({sym:'xyz:XYZ100',side:'buy',type:'limit',qty:1,price:90});b.kill();eq(b.position('xyz:XYZ100').qty,0);eq(b.working().length,0);eq(b.s.lock.kind,'daily');ok(b.unlock());
// commission, stats, csv, persistence round trip
b=mk({commission:1.5});q(b,100,101);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:2});q(b,111,112);b.place({sym:'xyz:XYZ100',side:'sell',type:'market',qty:2});
eq(b.s.balance,50000+(111-101)*2*2-6,'commission per contract per side');const st=b.stats();eq(st.trades,1);eq(st.wins,1);eq(st.fees,6);ok(/time_utc,symbol/.test(b.csv()));
const copy=new SimBroker({now,state:JSON.parse(JSON.stringify(b.toJSON()))});eq(copy.s.balance,b.s.balance,'state restores');
// spec cannot change while a position is open
b=mk();q(b,100,101);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});eq(b.setSpec('xyz:XYZ100','NQ'),false);
ok(Object.keys(MARKETS).length===18);ok(MARKETS['td:EUR/USD'].tick===.00001&&MARKETS['td:EUR/USD'].specs.LOT.pointValue===100000&&!MARKETS['td:USD/JPY'],'forex on Paper only where the quote currency is the dollar');eq(ctx.ZafaExec.decimals(.00001),5);ok(MARKETS.BTC.tick===1&&MARKETS.BTC.specs.MBT.pointValue===.1);ok(MARKETS['us:QQQ'].tick===.01);ok(MARKETS.QQQUSDT.tick===.01&&MARKETS.QQQUSDT.specs.QQQ10.pointValue===10);ok(MARKETS.ETH.tick===.1&&MARKETS.SOL.tick===.01);
// runtime market for paper trading on a CME contract streamed by the local bridge
const {addMarket}=ctx.ZafaExec;eq(addMarket('rt:MNQ',{name:'MNQZ6',tick:.25,specs:{MNQ:{label:'MNQ',pointValue:2}}}).tick,.25);eq(addMarket('rt:BAD',{tick:0,specs:{}}),null,'invalid market refused');
b=new SimBroker({now,rules:{startBalance:50000,dailyLossLimit:0,maxDrawdown:0}});b.quote('rt:MNQ',{bid:21000,ask:21000.25,last:21000,t:clock});eq(b.place({sym:'rt:MNQ',side:'buy',type:'limit',qty:1,price:20990.1}).order.price,20990,'tick rounding on runtime market');
// auto break-even / trailing stop plan (pure)
{const {stopPlan,roundTrips}=ctx.ZafaExec,T=.25,st=[{id:'s1',price:20995}],BE={on:true,trigger:20,offset:2},TR={on:true,dist:20,step:4};
eq(stopPlan({qty:1,avg:21000,last:21004,tick:T,be:BE,stops:st}),null,'BE waits for the trigger');
let r=stopPlan({qty:1,avg:21000,last:21005,tick:T,be:BE,stops:st});eq(r.why,'be','BE fires at trigger');eq(r.target,21000.5,'BE = entry + 2 ticks');eq(r.todo.length,1,'BE moves the stop');
eq(stopPlan({qty:1,avg:21000,last:21005,tick:T,be:BE,beDone:true,stops:st}),null,'BE only once per position');
r=stopPlan({qty:-2,avg:21000,last:20995,tick:T,be:BE,stops:[{id:'s',price:21005}]});eq(r.target,20999.5,'short BE = entry - 2 ticks');
eq(stopPlan({qty:1,avg:21000,last:21005,tick:T,be:BE,stops:[{id:'s',price:21001}]}).todo.length,0,'never loosens a tighter stop');
eq(stopPlan({qty:1,avg:21000,last:21000.25,tick:T,be:{on:true,trigger:1,offset:2},stops:st}),null,'never within a tick of the market');
r=stopPlan({qty:1,avg:21000,last:21010,tick:T,trail:TR,stops:st});eq(r.why,'trail','trail engages after its distance');eq(r.target,21005,'trail = last - 20 ticks');
eq(stopPlan({qty:1,avg:21000,last:21010,tick:T,trail:TR,stops:[{id:'s',price:21004.5}]}).todo.length,0,'trail waits for the step');
eq(stopPlan({qty:1,avg:21000,last:21010,tick:T,trail:TR,stops:[{id:'s',price:21004}]}).todo.length,1,'trail moves after a full step');
r=stopPlan({qty:-1,avg:21000,last:20990,tick:T,be:BE,trail:TR,stops:[{id:'s',price:21005}]});eq(r.why,'trail','tighter of BE and trail wins');eq(r.target,20995,'short trail = last + 20 ticks');
eq(stopPlan({qty:1,avg:21000,last:21010,tick:T,trail:TR,stops:[]}),null,'no stop, nothing to manage');
// journal round trips (FIFO, scale in/out, flip)
const sp=()=>({tick:.25,pointValue:2}),F=(t,side,qty,price,acct='paper',sym='rt:MNQ')=>({t,acct,sym,side,qty,price});
let rt=roundTrips([F(1,'buy',1,21000),F(2,'sell',1,21010)],sp);eq(rt.length,1,'one round trip');eq(rt[0].pnl,20,'MNQ 10 pts = 20 $');eq(rt[0].ticks,40,'40 ticks');eq(rt[0].side,'long','long');
rt=roundTrips([F(1,'buy',1,21000),F(2,'buy',1,21010),F(3,'sell',2,21020)],sp);eq(rt[0].qty,2,'scaled-in size');eq(rt[0].pnl,60,'scale-in P&L');eq(rt[0].entry,21005,'average entry');
rt=roundTrips([F(1,'sell',2,21000),F(2,'buy',1,20990),F(3,'buy',1,21010)],sp);eq(rt.length,1,'partial exits close once');eq(rt[0].pnl,0,'short +10 then -10 = 0');
rt=roundTrips([F(1,'buy',1,21000),F(2,'sell',3,21004),F(3,'buy',2,21000)],sp);eq(rt.length,2,'flip makes two trips');eq(rt[0].side,'short','newest first');eq(rt[0].pnl,16,'short 2 x 4 pts');eq(rt[1].pnl,8,'long 4 pts');
rt=roundTrips([F(1,'buy',1,21000),F(2,'buy',1,5000,'live:1','rt:MES'),F(3,'sell',1,21001)],sp);eq(rt.length,1,'accounts and symbols kept apart');
eq(roundTrips([F(1,'buy',1,21000),F(2,'sell',1,21010)])[0].pnl,null,'unknown contract: no $ P&L');
// MAE / MFE: prices seen while open, matched to the round trip by account, root and opening time
{const {Excursions,excursion,journalStats}=ctx.ZafaExec;const x=new Excursions();const fl=[F(1,'buy',1,21000,'live:A','MNQH7'),F(5,'sell',1,21010,'live:A','MNQH7')];
 x.sync(fl.slice(0,1));x.price('rt:MNQ',20995);x.price('rt:MNQ',21020);x.price('rt:ES',1);x.sync(fl);x.sync(fl);
 const trip=roundTrips(fl,sp)[0],e=excursion(trip,x.of(trip));eq(e.mae,5,'MAE: 5 pts against the long');eq(e.mfe,20,'MFE: 20 pts for it');eq(Object.keys(x.open).length,0,'flat after exit, fills not counted twice');
 const y=new Excursions();const fs=[F(10,'sell',2,21000),F(11,'buy',1,20990),F(12,'buy',3,20980)];y.sync(fs.slice(0,1));y.price('rt:MNQ',21004);y.price('rt:MNQ',20985);y.sync(fs.slice(0,2));y.price('rt:MNQ',20970);y.sync(fs);
 const ts=roundTrips(fs,sp),sh=ts.find(t=>t.side==='short'),ex=excursion(sh,y.of(sh));eq(ex.mae,4,'short MAE');eq(ex.mfe,30,'short MFE incl. after scale-out');eq(y.open['paper|MNQ'].q,2,'flip leaves the new long open');eq(y.open['paper|MNQ'].t0,12,'new trip starts at the flip fill');
 {const r=new Excursions();r.sync([F(1,'buy',1,100,'replay:7'),F(1,'buy',1,100,'paper')]);r.price('rt:MNQ',90,'!replay');r.price('rt:MNQ',120,'replay:7');eq(r.open['replay:7|MNQ'].lo,100,'live prices skip replay sessions');eq(r.open['paper|MNQ'].hi,100,'replay prices skip the other accounts');eq(r.open['replay:7|MNQ'].hi,120,'replay prices reach that replay session');}
 const z=new Excursions(JSON.parse(JSON.stringify(y)));eq(z.of(sh).hi,21004,'state survives save/load');
 const st=journalStats([{pnl:20,t0:Date.UTC(2026,11,7,15)},{pnl:-10,t0:Date.UTC(2026,11,7,15,30)},{pnl:30,t0:Date.UTC(2026,11,8,16)},{pnl:null,t0:1}],t=>t.pnl>0?['ORB']:[],t=>new Date(t).getUTCHours());
 eq(st.setup[0].key,'ORB','best setup first');eq(st.setup[0].net,50,'setup net');eq(st.setup[0].winRate,1,'setup win rate');eq(st.setup[1].key,'—','untagged group');eq(st.hour.map(h=>h.key).join(),'15,16','hours sorted');eq(st.hour[0].pf,2,'profit factor per hour');eq(st.day.length,2,'two trading days');}}
// moving a bracket's stop to break-even in the simulator, then getting stopped there
{const b=mk();q(b,26459,26460,26460);const r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1,tp:26500,sl:26440});eq(r.ok,true,'bracket entry');
const slo=b.working('xyz:XYZ100').find(o=>o.type==='stop');ok(slo&&slo.reduce,'SL child is reduce-only stop');q(b,26469,26470,26470);
eq(b.modify(slo.id,26461).ok,true,'SL moved to entry + 1');t(b,26461);q(b,26460,26461,26461);t(b,26460);eq(b.position('xyz:XYZ100').qty,0,'stopped out at break-even');eq(b.working('xyz:XYZ100').length,0,'OCO target cancelled');}
// a stale or wrong ask far from the last trade must never fill a market order (regression: cached ask 890 pts away)
{const b=mk();b.quote('xyz:XYZ100',{bid:26459,ask:27376.5,last:26460,t:clock});const r=b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1});eq(r.ok,false,'suspect ask refused');ok(/Cotația/.test(r.error),'clear reason');eq(b.position('xyz:XYZ100').qty,0,'no fill');
b.quote('xyz:XYZ100',{bid:26461,ask:26460,last:26460,t:clock});eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1}).ok,false,'crossed book refused');
q(b,26459,26460,26460);eq(b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1}).ok,true,'sane quote fills');}
// SL/TP added to an open position: exact price, whole position, cancelled when flat
{const b=mk();q(b,26459,26460,26460);eq(b.attach('xyz:XYZ100','sl',26400).ok,false,'attach needs a position');b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:2});
 eq(b.attach('xyz:XYZ100','sl',26470).ok,false,'SL above market on a long refused');const r=b.attach('xyz:XYZ100','sl',26440.3);eq(JSON.stringify([r.ok,r.order.side,r.order.type,r.order.qty,r.order.price,r.order.reduce]),JSON.stringify([true,'sell','stop',2,26440,true]),'SL attached at exact tick for the whole position');
 eq(b.attach('xyz:XYZ100','sl',26430).ok,false,'one SL per position');eq(b.attach('xyz:XYZ100','tp',26500).ok,true,'TP attached');
 q(b,26439,26440,26439);b.trade('xyz:XYZ100',{p:26439,t:clock});eq(b.position('xyz:XYZ100').qty,0,'SL fills and closes');eq(b.working('xyz:XYZ100').length,0,'TP cancelled when flat');}
// size by risk: MNQ 2 $/pt, tick .25 -> 0.50 $/tick
{const R=ctx.ZafaExec.riskSize;let r=R({risk:100,entry:21000,sl:20990,tick:.25,pv:2});eq(r.ok,true);eq(r.qty,5,'100 $ / (40 ticks x 0.50 $) = 5 MNQ');eq(r.risk,100);eq(r.ticks,40);
 r=R({risk:100,entry:21000,sl:20985,tick:.25,pv:2});eq(r.qty,3,'rounds down: 100/30 = 3.33 -> 3');eq(r.risk,90,'never above the risk');
 r=R({risk:100,entry:21000,sl:21010,tick:.25,pv:2});eq(r.qty,5,'short side uses the distance');
 r=R({risk:100,entry:21000,sl:20900,tick:.25,pv:20});eq(r.ok,false,'NQ 100 pts = 2000 $ per contract > 100 $');eq(r.why,'wide');eq(r.minRisk,2000);
 r=R({risk:1000,entry:21000,sl:20990,tick:.25,pv:2,max:5});eq(r.qty,5,'capped at the account max');eq(r.capped,true);
 r=R({risk:50,entry:1.08,sl:1.079,tick:.00001,pv:100000,min:.01,step:.01});eq(r.qty,0.5,'cTrader EURUSD: 100 pips = 100 $ per lot, 50 $ -> 0.5 lots');
 r=R({risk:7,entry:1.08,sl:1.079,tick:.00001,pv:100000,min:.01,step:.01});eq(r.qty,0.07,'lot step without float noise');
 eq(R({risk:100,entry:21000,sl:21000,tick:.25,pv:2}).why,'sl');eq(R({risk:0,entry:21000,sl:20990,tick:.25,pv:2}).why,'risk');eq(R({risk:100,entry:null,sl:20990,tick:.25,pv:2}).why,'data');}
// SL/TP attached to a pending entry: set, validated, follow the entry when it moves, removable, armed on fill
{const b=mk();b.quote('xyz:XYZ100',{bid:26480,ask:26480.25,last:26480,t:now()});const r=b.place({sym:'xyz:XYZ100',side:'sell',type:'stop',qty:1,price:26470,sl:26480,tp:26450});eq(r.ok,true,'sell stop with SL/TP');const id=r.order.id;
eq(b.setExit(id,'sl',26460).ok,false,'SL below a sell entry rejected');eq(b.setExit(id,'tp',26475).ok,false,'TP above a sell entry rejected');eq(b.setExit(id,'sl',26485).ok,true,'SL moved before fill');eq(b.working('xyz:XYZ100')[0].sl,26485);
eq(b.modify(id,26465).ok,true,'entry moved');eq(b.working('xyz:XYZ100')[0].sl,26480,'SL follows the entry');eq(b.working('xyz:XYZ100')[0].tp,26445,'TP follows the entry');
eq(b.setExit(id,'tp',null).ok,true,'TP removed');eq(b.working('xyz:XYZ100')[0].tp,undefined);}
// one order that turns a long into a short: the long's SL/TP go away, and the short can get its own SL
{const b=mk();q(b,26440,26441,26440);b.place({sym:'xyz:XYZ100',side:'buy',type:'market',qty:1,sl:26430,tp:26460});eq(b.working('xyz:XYZ100').length,2);
b.place({sym:'xyz:XYZ100',side:'sell',type:'market',qty:2});eq(b.position('xyz:XYZ100').qty,-1);eq(b.working('xyz:XYZ100').length,0,'no SL/TP of the old side left');eq(b.attach('xyz:XYZ100','sl',26450).ok,true,'the short gets its own SL');}
console.log('ZAFA Execution Core: '+n+' assertions passed (simulated only, no network).');
