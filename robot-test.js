// ZAFA robot test: runs a robot FILE over past candles, one closed candle at a time, with the rules of the Paper robot (robot.js):
// the answer to a closed candle is filled at the next candle's open, a stop loss is required, one position at a time.
// The robot sits in its sandbox and never receives a candle before it has closed. Pure functions, no DOM, no network.
(function(root){
'use strict';
const r2=v=>Math.round(v*100)/100,CAP=2000;
// robot: {warm(x), bar(candle, context)} -> {acts, note, bad}; bars [{t,o,h,l,c,v}] closed candles, the first `warm` only as history
async function run({robot,bars,warm=0,tick=1,pv=1,maxQty=1,lossLimit=0,params={},symbol='',balance=50000,fee=0,commission=0,slippage=0,through=true,stats,dayOf=t=>Math.floor(t/864e5),deadline=Infinity,now=()=>Date.now()}){
  const trades=[],skipped={qty:0,stop:0,busy:0},N=bars.length,snap=d=>Math.max(1,Math.round(d/tick))*tick;
  let pos=null,realized=0,day=null,dayStart=0,note='',lossAt=null,pending=[];
  const cost=(price,qty)=>price*qty*pv*fee/100+commission*qty;
  const open=c=>pos?(c-pos.entry)*pos.dir*pv*pos.qty:0;
  const account=c=>({balance:r2(balance+realized),dayPnl:r2(realized+open(c)-dayStart),robotPnl:r2(realized)});
  const close=(i,price,reason,both=false,isOpen=false)=>{const p=pos,out=cost(price,p.qty),gross=(price-p.entry)*p.dir*pv*p.qty,pnl=r2(gross-p.in-out);realized+=gross-out;
    trades.push({side:p.dir>0?'long':'short',qty:p.qty,entryI:p.i,exitI:i,entryT:bars[p.i].t,exitT:bars[i].t,entry:p.entry,exit:price,stop:p.stop,target:p.target,pnl,gross:r2(gross),fees:r2(p.in+out),ticks:r2((price-p.entry)*p.dir/tick),reason,both,open:isOpen});pos=null};
  const first=await robot.warm({params,store:{},data:'',market:{symbol,tick,pointValue:pv},account:account(0),bars:bars.slice(0,warm)});
  if(first.bad)throw Error('The robot stopped itself: '+first.bad);
  for(let i=warm;i<N;i++){const b=bars[i];if(now()>deadline)throw Error('The test took too long. Use fewer candles or a simpler robot.');
    const d=dayOf(b.t);if(d!==day){day=d;dayStart=realized+open(b.o)}
    // what the robot asked for after the last candle happens at this candle's open
    for(const x of pending){if(x.do==='exit'){if(pos)close(i,b.o,'Exit');continue}if(x.do!=='buy'&&x.do!=='sell')continue;
      const qty=Number(x.qty),stop=Number(x.stop),target=Number(x.target)||0;if(pos){skipped.busy++;continue}
      if(!Number.isInteger(qty)||qty<1||qty>maxQty){skipped.qty++;continue}if(!(stop>0)||!Number.isFinite(stop)||!(target>=0)||!Number.isFinite(target)){skipped.stop++;continue}
      const dir=x.do==='buy'?1:-1,entry=b.o+dir*slippage*tick,fees=cost(entry,qty);realized-=fees;pos={dir,qty,entry,in:fees,i,stop:entry-dir*snap(stop),target:target?entry+dir*snap(target):null}}
    pending=[];
    if(pos){const p=pos,up=p.dir>0,hitS=up?b.l<=p.stop:b.h>=p.stop,hitT=p.target!=null&&(up?(through?b.h>p.target:b.h>=p.target):(through?b.l<p.target:b.l<=p.target));
      // both inside one candle: the stop is counted, because the order of prices inside a candle is not known
      const worst=realized+(hitS?0:open(up?b.l:b.h));if(hitS)close(i,(up?Math.min(b.o,p.stop):Math.max(b.o,p.stop))-p.dir*slippage*tick,'Stop',hitT);else if(hitT)close(i,p.target,'Target');
      if(lossLimit>0&&lossAt===null&&(worst<=-lossLimit||realized<=-lossLimit))lossAt=b.t}
    const p=pos,a=await robot.bar({t:b.t,o:b.o,h:b.h,l:b.l,c:b.c,v:b.v},{position:p?{side:p.dir>0?'buy':'sell',qty:p.qty,entry:p.entry,open:r2(open(b.c))}:null,account:account(b.c)});
    if(a.note)note=a.note;if(a.bad)throw Error('The robot stopped itself: '+a.bad);pending=a.acts||[];
    if(trades.length>=CAP)throw Error('More than '+CAP+' trades: the robot trades almost every candle.')}
  if(pos)close(N-1,bars[N-1].c,'End of test',false,true);
  const done=trades.filter(t=>!t.open),mid=bars[warm]?(bars[warm].t+bars[N-1].t)/2:0,part=f=>{const s=stats(done.filter(f));return {trades:s.trades,net:s.net,winRate:s.winRate}};
  return {trades,stats:stats(done),fees:r2(done.reduce((s,t)=>s+t.fees,0)),long:part(t=>t.side==='long'),short:part(t=>t.side==='short'),half1:part(t=>t.entryT<mid),half2:part(t=>t.entryT>=mid),
    reasons:done.reduce((o,t)=>(o[t.reason]=(o[t.reason]||0)+1,o),{}),bothHit:done.filter(t=>t.both).length,skipped,lossLimit,lossAt,note,from:bars[warm]?.t,to:bars[N-1]?.t,tested:N-warm,warm,
    // the same size held from the first tested candle to the last, for comparison
    hold:bars[warm]?r2((bars[N-1].c-bars[warm].o)*pv):0}}
const api={run};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ZafaRobotTest=api;
})(typeof window!=='undefined'?window:globalThis);
