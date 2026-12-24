import {createRequire} from 'node:module';
const R=createRequire(import.meta.url)('../candle-replay.js'),M=60000,T0=Date.UTC(2026,11,7);
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
const price=t=>100+10*Math.sin(t/7e6)+3*Math.sin(t/3e5);
const candle=(t,p)=>{let h=-Infinity,l=Infinity;for(let x=t;x<=t+p*M;x+=M/2){h=Math.max(h,price(x));l=Math.min(l,price(x))}return {t,o:price(t),h,l,c:price(t+p*M),vol:p,quote:p*100,buy:p/2,n:p}};
const feed=(p,log=[],shut=()=>false)=>async(from,to)=>{log.push([from,to]);const out=[];for(let t=Math.ceil(from/(p*M))*p*M;t<to;t+=p*M)if(!shut(t))out.push(candle(t,p));return out};
const make=(p,o={})=>new R.Series({period:p,end:T0+20*864e5,fetch:feed(p,o.log,o.shut),...o});

// no look-ahead at any step, and the open candle ends up equal to the closed one
{const main=await make(15).open(T0),fine=await make(1).open(T0,0);let bad=0,forming=0;
 for(let c=T0;c<T0+3*36e5;c+=M){const v=R.visible(main,fine,c),last=v.at(-1);for(const k of v)if(k.t+15*M>c&&k!==last)bad++;
  if(last.closed===false){forming++;let h=-Infinity;for(let x=last.t;x<=c;x+=M/2)h=Math.max(h,price(x));if(last.t+15*M<=c||Math.abs(last.c-price(c))>1e-9||last.h>h+1e-9)bad++}else if(last.t+15*M>c)bad++}
 ok(!bad,'nothing after the replay time is shown');ok(forming===12*14,'the open candle grows each minute');
 const a=R.visible(main,fine,T0+14*M).at(-1),b=R.visible(main,fine,T0+15*M).at(-1);ok(a.t===b.t&&a.closed===false&&b.closed!==false&&a.vol===14&&b.vol===15,'open candle is replaced by the closed one');
 ok(R.visible(main,null,T0+7*M).at(-1).t===T0-15*M,'without smaller candles only closed ones are shown');
 ok(R.visible(main,fine,T0+7*M,10).length===11,'number of shown candles is capped')}
// chunks: no hole or double at the seams, stops at the end, candles that close after the end are never kept
{const log=[],s=await make(1,{log,end:T0+4000*M+30000,chunk:1500}).open(T0,1000);ok(s.rows.length===1500&&!s.done,'first chunk');
 await Promise.all([s.more(),s.more()]);ok(log.length===2,'a chunk is asked once');while(!s.done)await s.more();
 ok(s.rows.length===5000&&s.rows.every((k,i)=>!i||k.t-s.rows[i-1].t===M),'chunks join without holes');ok(s.rows.at(-1).t+M<=s.end,'the unfinished live candle is left out');
 const before=log.length;await s.more();ok(log.length===before,'nothing is asked past the end');}
// closed market: the next close jumps over the gap, empty chunks are skipped
{const shut=t=>t>=T0+60*M&&t<T0+3000*M,s=await make(1,{shut,chunk:500}).open(T0,100);ok(s.nextEnd(T0+60*M)===null&&!s.done,'gap: nothing loaded yet');await s.more();ok(s.nextEnd(T0+60*M)===T0+3001*M,'gap is jumped')}
{const s=await make(5,{shut:()=>true}).open(T0);ok(!s.has(T0)&&s.nextEnd(T0)===null,'no data')}
{let fail=true;const s=new R.Series({period:1,end:T0+9000*M,fetch:async(a,b)=>{if(fail)throw Error('HTTP 429');return feed(1)(a,b)}});let e=null;await s.open(T0).catch(x=>e=x);ok(e&&!s.rows.length,'failed load is reported');fail=false;await s.open(T0);ok(s.has(T0),'and can be tried again');
 fail=true;const to=s.to;e=null;await s.more().catch(x=>e=x);ok(e&&s.to===to&&!s.loading,'failed chunk keeps its place')}
// prices played to the replay account
{const up={t:0,o:100,h:110,l:95,c:105},seq=(k,l)=>[...R.path(k,M,l)].map(x=>x.p);
 ok(seq(up).join()==='100,95,110,105','rising candle: low first');ok(seq({t:0,o:100,h:110,l:95,c:98}).join()==='100,110,95,98','falling candle: high first');
 ok(seq(up,()=>[97,108]).join()==='100,97,95,97,108,110,108,105','stops at order prices, both ways');
 const live=[97],got=[];for(const x of R.path(up,M,()=>live)){got.push(x.p);if(x.p===97&&live.length===1)live.push(96)}ok(got.slice(0,4).join()==='100,97,96,95','an order added by a fill is seen in the same candle');
 const ts=[...R.path(up,M,()=>[97])].map(x=>x.t);ok(ts.every((t,i)=>!i||t>=ts[i-1])&&ts.at(-1)===M,'time only moves forward');ok(seq({t:0,o:5,h:5,l:5,c:5},()=>[5]).length===4,'flat candle ends')}
// one clock for several charts
{const s=(clock,next,state='ready')=>({clock,next,state}),N=R.nextClock;
 ok(N([s(10,15),s(10,11)],10).clock===11,'nearest close wins');ok(N([s(10,15),s(9,11)],10).wait,'waits for a late chart');ok(N([s(10,15),undefined],10).wait,'waits for a chart that is still opening');
 ok(N([s(10,15),s(10,null,'busy')],10).wait,'waits for a loading chart');ok(N([s(10,15),s(3,null,'error')],10).clock===15,'a chart without data does not block');
 ok(N([s(10,null,'end'),s(10,20)],10).clock===20&&N([s(10,null,'end')],10).end&&N([s(0,null,'error')],10).end,'ends with the last chart')}
console.log('ZAFA candle replay: '+n+' tests passed');
