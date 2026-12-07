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
ok(Object.keys(MARKETS).length===4);
// runtime market for paper trading on a CME contract streamed by the local bridge
const {addMarket}=ctx.ZafaExec;eq(addMarket('rt:MNQ',{name:'MNQZ6',tick:.25,specs:{MNQ:{label:'MNQ',pointValue:2}}}).tick,.25);eq(addMarket('rt:BAD',{tick:0,specs:{}}),null,'invalid market refused');
b=new SimBroker({now,rules:{startBalance:50000,dailyLossLimit:0,maxDrawdown:0}});b.quote('rt:MNQ',{bid:21000,ask:21000.25,last:21000,t:clock});eq(b.place({sym:'rt:MNQ',side:'buy',type:'limit',qty:1,price:20990.1}).order.price,20990,'tick rounding on runtime market');
console.log('ZAFA Execution Core: '+n+' assertions passed (simulated only, no network).');
