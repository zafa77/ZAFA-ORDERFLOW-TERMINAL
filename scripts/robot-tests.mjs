// ZAFA Robot: starts only with a stop and a loss limit, trades like the backtest, and always lets go cleanly. Paper only, no network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const ctx={Math,Number,Object,Array,Set,Map,String,Date,JSON,Intl};ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of ['exec-core.js','strategy.js','robot.js'])vm.runInContext(readFileSync(resolve(root,f),'utf8'),ctx);
const X=ctx.ZafaExec,S=ctx.ZafaStrategy,{Robot}=ctx.ZafaRobotCore;let n=0;
const plain=v=>JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(plain(a),plain(b),m);n++},ok=(v,m)=>{assert.ok(v,m);n++};
const SYM='xyz:XYZ100',MIN=60000,T0=Date.UTC(2026,11,23,15,0);// tick 1, MNQ-style 2 $ per point
const always={name:'t',side:'long',conds:[{a:{kind:'delta'},op:'>',b:{kind:'value',v:0}}],exit:{sl:10,tp:20}};
function rig(rules={}){const w={now:T0,bars:[],over:false,replay:false,key:'k'};
  w.b=new X.SimBroker({now:()=>w.now,rules:{dailyLossLimit:0,maxDrawdown:0,tradeThrough:false,...rules}});w.bot=new Robot({broker:w.b,strategy:S,markets:X.MARKETS,now:()=>w.now});
  w.snap=()=>({key:w.key,sym:SYM,tick:1,lastT:w.bars.at(-1)?.t||0,replay:w.replay,sessionOver:w.over,closing:w.closing,quietMs:w.quietMs,bars:()=>w.bars});
  w.tick=(t,p,side='buy',q=1)=>{w.now=t;const bt=t-t%MIN;let b=w.bars.at(-1);if(!b||b.t!==bt){b={t:bt,o:p,h:p,l:p,c:p,buy:0,sell:0,day:1};w.bars.push(b)}b.h=Math.max(b.h,p);b.l=Math.min(b.l,p);b.c=p;b[side]+=q;w.b.quote(SYM,{bid:p,ask:p,last:p,t});w.b.trade(SYM,{p,t});w.bot.step(w.snap())};
  w.go=(rule=always,o={})=>w.bot.start(w.snap(),{rule,qty:1,maxLoss:500,...o});return w}

// ---------- it refuses unsafe or impossible starts ----------
{const w=rig();eq(w.go(),['stale'],'no candles yet');w.tick(T0,100);
 eq(w.go({...always,exit:{sl:0,tp:20}}),['noStop'],'no stop loss, no robot');eq(w.go(always,{qty:1.5}),['qty']);eq(w.go(always,{qty:6}),['maxQty',5],'Paper rules apply');
 eq(w.go(always,{maxLoss:0}),['maxLoss']);eq(w.go(always,{maxLoss:19}),['risk',20],'one stop would already pass the limit');
 eq(w.bot.start({...w.snap(),tick:.01},{rule:always,qty:1,maxLoss:500}),['stopSmall',1],'stop below one price step');
 eq(w.bot.start({...w.snap(),sym:'none'},{rule:always,qty:1,maxLoss:500}),['noMarket']);w.replay=true;eq(w.go(),['replay']);w.replay=false;
 w.now+=60000;eq(w.go(),['stale'],'old prices');w.tick(w.now,100);w.b.place({sym:SYM,side:'buy',type:'market',qty:1});eq(w.go(),['busy'],'never on top of a manual position');w.b.flatten(SYM);
 w.b.kill();eq(w.go(),['locked']);w.b.unlock();eq(w.go(),null);eq(w.go(),['running']);}

// ---------- entry, target, stop ----------
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+30000,101);eq(w.b.position(SYM).qty,0,'nothing inside the candle');
 w.tick(T0+MIN,102);eq([w.b.position(SYM).qty,w.b.position(SYM).avg],[1,102],'buys at the next candle');
 eq(w.b.working(SYM).map(o=>[o.type,o.price]),[['limit',122],['stop',92]],'target and stop are real Paper orders');
 w.tick(T0+MIN+1000,122);eq([w.bot.r.trades,w.bot.r.wins,w.bot.pnl(),w.bot.running],[1,1,40,true],'target: 20 points × 2 $');
 w.tick(T0+2*MIN,120);eq(w.b.position(SYM).qty,0,'the candle that held the exit gives no new entry (as in the backtest)');
 w.tick(T0+3*MIN,121);eq(w.b.position(SYM).qty,1);w.tick(T0+3*MIN+1000,111);eq([w.bot.r.trades,w.bot.r.wins,w.bot.pnl()],[2,1,20],'stop: −10 points');}

// ---------- the ways it stops ----------
{const w=rig();w.tick(T0,100);w.go(always,{maxLoss:20});w.tick(T0+MIN,100);w.tick(T0+MIN+1,85);eq([w.bot.running,w.bot.r.ended.why,w.b.position(SYM).qty],[false,'loss',0],'loss limit: flat and stopped');
 w.tick(T0+2*MIN,85);w.tick(T0+3*MIN,85);eq(w.b.position(SYM).qty,0,'a stopped robot stays stopped');}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.bot.stop();eq([w.b.position(SYM).qty,w.b.working(SYM).length,w.bot.r.ended.why,w.bot.r.ended.left],[0,0,'user',false],'Stop closes the position and its orders');}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.key='other';w.bot.step(w.snap());eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'chart'],'another chart');}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.replay=true;w.bot.step(w.snap());eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'replay']);}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.b.kill();eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'locked'],'the kill switch stops it too');}
{const w=rig({dailyLossLimit:10});w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.tick(T0+MIN+1,94);eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'locked'],'the daily loss rule of the account comes first');}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.b.place({sym:SYM,side:'buy',type:'market',qty:1});eq([w.bot.r.ended.why,w.bot.r.ended.left,w.b.position(SYM).qty],['manual',true,2],'a manual trade takes over: the robot leaves the position alone');}
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN,100);w.b.flatten(SYM);eq([w.bot.running,w.bot.r.trades],[true,1],'closing its trade by hand counts as an exit');}
{const w=rig();w.tick(T0,100);w.go();w.b.reset();eq(w.bot.r.ended.why,'reset');}

// ---------- waiting instead of trading ----------
{const w=rig();w.tick(T0,100);w.go();w.tick(T0+MIN+25000,100);eq([w.b.position(SYM).qty,w.bot.r.note],[0,['late']],'late prices: skipped');}
{const w=rig();w.tick(T0,100);w.go();w.b.place({sym:SYM,side:'buy',type:'limit',qty:1,price:50});w.tick(T0+MIN,100);eq([w.b.position(SYM).qty,w.bot.r.note,w.b.working(SYM).length],[0,['busy'],1],'a waiting manual order: no entry, and the order is kept');}
{const w=rig();w.tick(T0,100);w.go({...always,exit:{sl:50,tp:0,maxBars:2}});w.tick(T0+MIN,100);w.tick(T0+2*MIN,100);eq(w.b.position(SYM).qty,1);w.tick(T0+3*MIN,100);eq([w.b.position(SYM).qty,w.bot.r.trades],[0,1],'out after 2 candles');}
{const w=rig();w.tick(T0,100);w.go({...always,exit:{sl:50,tp:0,sessionEnd:true}});w.tick(T0+MIN,100);w.over=true;w.bot.step(w.snap());eq(w.b.position(SYM).qty,0,'flat at session end');w.tick(T0+2*MIN,100);w.tick(T0+3*MIN,100);eq(w.b.position(SYM).qty,0,'and no entry until the next session');}

// ---------- the same trades as the backtest, both sides, on random candles ----------
let compared=0;
for(const side of ['long','short'])for(let seed=1;seed<=6;seed++){let x=seed*7919;const rnd=()=>(x=(x*48271)%2147483647)/2147483647,w=rig();let p=20000;
  const rule={name:'p',side,conds:[{a:{kind:'close'},op:side==='long'?'crossAbove':'crossBelow',b:{kind:'sma',n:5}},{a:{kind:'delta'},op:side==='long'?'>':'<',b:{kind:'value',v:0}}],exit:{sl:12,tp:18,maxBars:7}};
  w.tick(T0,p);eq(w.go(rule,{maxLoss:1e6}),null);
  for(let i=1;i<8000;i++){const d=Math.round((rnd()-.5)*5);p+=d;w.tick(T0+i*5000,p,rnd()<.5+d*.1?'buy':'sell',1+Math.floor(rnd()*5))}
  const bt=S.backtest(w.bars,rule,{tick:1,pv:2}).trades.filter(t=>!t.open),live=w.b.s.trades;
  // same entries; exits by time fill at the next candle's first price instead of the last close
  const same=bt.filter(t=>!t.both&&live.some(l=>l.entry===t.entry&&(t.reason==='Time'||Math.abs(l.exit-t.exit)<=2)));
  ok(bt.length>20&&Math.abs(live.length-bt.length)<=2,'same number of trades ('+side+' '+seed+'): '+live.length+' / '+bt.length);ok(same.length>=bt.length*.93,'same prices ('+side+' '+seed+'): '+same.length+' / '+bt.length);compared+=bt.length}

// ---------- a robot from a file: untrusted code, so every request is checked by the platform ----------
const {align}=ctx.ZafaRobotCore,turn=()=>new Promise(r=>setImmediate(r));
async function fileRig(answers,o={}){const w=rig();w.seen=[];w.tick(T0,100);const script={bar:async(b,c)=>{w.seen.push([b.t,c.position?.side||null]);const a=answers.shift();if(a instanceof Error)throw a;return {acts:[],note:'',bad:'',...a}}};
  w.no=w.bot.startFile({...w.snap(),minutes:1},{script,name:'f',minutes:1,maxQty:3,maxLoss:500,...o});w.next=async(i,p=100)=>{w.tick(T0+i*MIN,p);await turn();await turn()};return w}
{const w=await fileRig([{acts:[{do:'buy',qty:2,stop:10}]},{},{acts:[{do:'exit'}]}]);eq(w.no,null);await w.next(1);eq([w.b.position(SYM).qty,w.b.working(SYM).map(o=>[o.type,o.price])],[2,[['stop',90]]],'buys with its stop as a real Paper order');
 await w.next(2,105);await w.next(3,105);eq([w.b.position(SYM).qty,w.bot.pnl(),w.bot.r.trades],[0,20,1],'closes when the file says so');eq(w.seen,[[T0,null],[T0+MIN,'buy'],[T0+2*MIN,'buy']],'every closed candle once, with the position');}
for(const [act,note] of [[{do:'buy',qty:2},'noStop'],[{do:'buy',qty:2,stop:-5},'noStop'],[{do:'sell',qty:4,stop:10},'badQty'],[{do:'buy',qty:1.5,stop:10},'badQty'],[{do:'buy',qty:'x',stop:10},'badQty'],[{do:'buy',qty:1,stop:Infinity},'noStop']]){
  const w=await fileRig([{acts:[act]}]);await w.next(1);eq([w.b.position(SYM).qty,w.bot.r.note[0]],[0,note],'refused: '+JSON.stringify(act));}
{const w=await fileRig([{acts:[{do:'buy',qty:1,stop:10},{do:'buy',qty:3,stop:10}]}]);await w.next(1);eq(w.b.position(SYM).qty,1,'one position at a time');}
{const w=await fileRig([{acts:[{do:'buy',qty:1,stop:50}]},new Error('boom')]);await w.next(1);await w.next(2);eq([w.b.position(SYM).qty,w.bot.r.ended.why,w.bot.r.err],[0,'file','boom'],'a file that breaks is stopped and flat');}
{const w=await fileRig([{acts:[{do:'buy',qty:3,stop:400}]}],{maxLoss:100});await w.next(1);w.tick(T0+MIN+1,80);eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'loss'],'the loss limit works over the file');}
{const w=await fileRig([{acts:[{do:'buy',qty:1,stop:10}]},{}]);w.tick(T0+30000,100);w.tick(T0+MIN,100);w.tick(T0+2*MIN,100);await turn();await turn();await turn();eq(w.b.position(SYM).qty,0,'an answer about an older candle cannot open a trade');}
eq((await fileRig([],{minutes:5})).no,['chartTf',5]);eq((await fileRig([],{maxQty:19})).no,['maxQtyFile',[19,5]]);
{const ticks=[],start=[];for(let i=0;i<20;i++){const h=100+i*3%7,l=90-i*5%11;ticks.push([T0+i*MIN+1000,h],[T0+i*MIN+2000,l]);start.push({t:T0+i*MIN,h,l})}
 eq(align(start,ticks),0,'history stamped with the start');eq(align(start.map(r=>({...r,t:r.t+MIN})),ticks),-MIN,'history stamped with the end');eq(align(start,ticks.slice(0,6)),null,'too few minutes to tell');eq(align(start.map(r=>({...r,h:100,l:90})),ticks),null,'both fit the same: no guess');}
{// the sandbox prelude: a small robot, start to finish
 const html=readFileSync(resolve(root,'robot-box.html'),'utf8'),sent=[],c={Intl,JSON,String,Number,Object,Array,postMessage:m=>sent.push(m)};c.self=c;vm.createContext(c);vm.runInContext(html.match(/const PRELUDE=`([\s\S]*?)`;/)[1],c);
 c.__go();eq(sent.pop().type,'error','a file without a robot');vm.runInContext(readFileSync(resolve(root,'robot-example.js'),'utf8'),c);c.__go();const meta=JSON.parse(sent.pop().meta);eq([meta.minutes,meta.maxQty],[5,1]);
 const bar=(i,h,l,cl)=>({t:T0+i*5*MIN,o:cl,h,l,c:cl,v:1}),acc={balance:1,dayPnl:0,robotPnl:0};c.onmessage({data:{type:'warm',params:meta.params,store:{},account:acc,market:{tick:1,pointValue:2},bars:Array.from({length:30},(_,i)=>bar(i,101,99,i>20?103:100))}});eq(sent.pop().acts,[],'old candles never trade');
 c.onmessage({data:{type:'bar',bar:bar(30,110,99,109),position:null,account:acc}});const a=sent.pop().acts;eq([a.length,a[0].do,a[0].qty],[1,'buy',1],'a breakout asks for one contract');ok(a[0].stop>0,'with a stop');}

// ---------- the market closes, also earlier than usual ----------
{const c=ctx.ZafaRobotCore.closeMinute,at=s=>c(...s.split('-').map(Number));
 for(const d of ['2026-12-24','2026-11-27','2025-07-03','2025-12-24','2027-11-26'])eq(at(d),795,d+' is a short day');
 for(const d of ['2026-01-19','2026-02-16','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2027-07-05','2027-06-18'])eq(at(d),780,d+' is a holiday');
 for(const d of ['2026-04-03','2027-03-26','2025-04-18'])eq(at(d),555,d+' is Good Friday');
 for(const d of ['2026-12-23','2026-12-28','2026-11-20','2026-07-02','2026-05-18','2026-04-02','2027-12-23'])eq(at(d),1020,d+' is a normal day');}
{const w=await fileRig([{acts:[{do:'buy',qty:1,stop:50}]},{acts:[{do:'buy',qty:1,stop:50}]}]);await w.next(1);eq(w.b.position(SYM).qty,1);w.closing=true;w.bot.step(w.snap());eq([w.b.position(SYM).qty,w.b.working(SYM).length,w.bot.running],[0,0,true],'a file robot is flat before the close, without a new candle');
 await w.next(2);eq([w.b.position(SYM).qty,w.bot.r.note[0]],[0,'closing'],'and opens nothing in the last minute');}
{const w=await fileRig([{acts:[{do:'buy',qty:1,stop:50}]}]);w.quietMs=300000;await w.next(1);w.now+=299000;w.bot.step(w.snap());eq(w.b.position(SYM).qty,1,'a short silence is fine');w.now+=2000;w.bot.step(w.snap());eq([w.b.position(SYM).qty,w.bot.r.ended.why],[0,'quiet'],'an unexpected close: flat at the last price and stopped');}
{const w=await fileRig([{}]);w.quietMs=300000;await w.next(1);w.now+=3600000;w.bot.step(w.snap());eq(w.bot.running,true,'silence without a position does not stop it');}

console.log('ZAFA Robot: '+n+' tests passed ('+compared+' trades compared with the backtest, Paper only)');
