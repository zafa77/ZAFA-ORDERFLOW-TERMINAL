/* ZAFA Advanced Flow Engine. Pure calculations over supplied observations; no network. */
(function(root){
'use strict';
const sum=(a)=>a.reduce((s,x)=>s+x,0), finite=Number.isFinite;
function flow(rows,step){const bins=new Map();let buy=0,sell=0;if(!finite(step)||step<=0)return null;for(const t of rows||[]){if(!finite(t.p)||!finite(t.q)||t.q<=0||!['buy','sell'].includes(t.side))continue;const k=Math.floor(t.p/step+1e-8),r=bins.get(k)||{buy:0,sell:0};r[t.side]+=t.q;bins.set(k,r);if(t.side==='buy')buy+=t.q;else sell+=t.q}return {bins,buy,sell,vol:buy+sell,delta:buy-sell}}
function stacks(f,ratio,min,count){const out=[];if(!f?.bins.size)return out;for(const side of ['buy','sell']){const other=side==='buy'?'sell':'buy',dir=side==='buy'?-1:1,levels=[...f.bins].filter(([k,v])=>{const opposite=f.bins.get(k+dir);return opposite&&v[side]>=min&&opposite[other]>0&&v[side]>=opposite[other]*ratio}).map(([k])=>k).sort((a,b)=>a-b);let run=[];function flush(){if(run.length>=count)out.push({side,lo:run[0],hi:run.at(-1),count:run.length});run=[]}for(const k of levels){if(run.length&&k!==run.at(-1)+1)flush();run.push(k)}flush()}return out}
function analyze(rows,cfg){
 const out=[],step=cfg.tf*60000;let segment=[],cvd=0,prevLow=null,prevHigh=null;
 const valid=b=>b&&!b.empty&&[b.time,b.high,b.low,b.open,b.close].every(finite)&&b.high>=b.low;
 function emit(b,k,side,p,label,quality,extra={}){out.push({time:b.time,k,side,p,label,quality,...extra})}
 for(let i=0;i<rows.length;i++){const b=rows[i],prev=rows[i-1];if(!valid(b)||b.time+step>cfg.closedBefore||prev&&b.time-prev.time!==step){segment=[];cvd=0;prevLow=prevHigh=null;if(!valid(b)||b.time+step>cfg.closedBefore)continue}
 const d=b.delta,vol=b.vol,has=finite(d)&&finite(vol)&&vol>0,eligible=has&&(cfg.observed||b.quality==='exchange'||b.quality==='verified'),q=b.quality||'observed',range=b.high-b.low,body=Math.abs(b.close-b.open),fraction=has?Math.abs(d)/vol:0;
 const prior=segment.slice(-cfg.lookback),vols=prior.filter(x=>x.eligible).map(x=>x.vol),base=vols.length>=Math.min(5,cfg.lookback)?sum(vols)/vols.length:null;
 if(cfg.active.absorption&&eligible&&base>0&&vol>=base*cfg.volFactor&&fraction>=cfg.deltaFraction&&range>0&&body/range<=cfg.bodyFraction){if(d<0&&b.close>=b.low+range*.5)emit(b,'absorption','buy',b.low,'ABS+',q);if(d>0&&b.close<=b.high-range*.5)emit(b,'absorption','sell',b.high,'ABS−',q)}
 if(cfg.active.velocity&&eligible&&base>0&&vol>=base*cfg.velocityFactor)emit(b,'velocity',d>=0?'buy':'sell',d>=0?b.low:b.high,'VOL ×'+(vol/base).toFixed(1),q);
 if(cfg.active.exhaustion&&eligible&&prior.length>=2){const a=prior.at(-1),z=prior.at(-2);if(a.eligible&&z.eligible&&Math.sign(d)===Math.sign(a.delta)&&Math.sign(d)===Math.sign(z.delta)&&Math.abs(a.delta)<Math.abs(z.delta)&&Math.abs(d)<=Math.abs(a.delta)*cfg.exhaustFactor){if(d>0&&b.high>=a.high)emit(b,'exhaustion','sell',b.high,'EXH−',q);if(d<0&&b.low<=a.low)emit(b,'exhaustion','buy',b.low,'EXH+',q)}}
 if(cfg.active.sweep&&prior.length>=cfg.lookback){const hi=Math.max(...prior.map(x=>x.high)),lo=Math.min(...prior.map(x=>x.low));if(b.high>hi&&b.close<hi)emit(b,'sweep','sell',b.high,'SWEEP−','OHLC heuristic');if(b.low<lo&&b.close>lo)emit(b,'sweep','buy',b.low,'SWEEP+','OHLC heuristic')}
 if((cfg.active.stacked||cfg.active.auctions)&&b.flow&&(cfg.observed||b.flowQuality==='verified')){const f=b.flow,fq=b.flowQuality;if(cfg.active.stacked)for(const v of stacks(f,cfg.ratio,cfg.min,cfg.stackCount))emit(b,'stacked',v.side,(v.lo+.5)*cfg.bin,'STACK '+v.count,fq,{lo:v.lo*cfg.bin,hi:(v.hi+1)*cfg.bin});if(cfg.active.auctions&&f.bins.size){let low=Infinity,high=-Infinity;for(const k of f.bins.keys()){low=Math.min(low,k);high=Math.max(high,k)}for(const [k,side,p]of [[low,'buy',b.low],[high,'sell',b.high]]){const r=f.bins.get(k);if((side==='buy'||low!==high)&&r.buy>=cfg.min&&r.sell>=cfg.min&&Math.floor(p/cfg.bin+1e-8)===k)emit(b,'auctions',side,p,'UA',fq)}}}
 if(!eligible){cvd=0;prevLow=prevHigh=null;segment.push({...b,eligible:false,cvd:null});if(segment.length>cfg.lookback+3)segment.shift();continue}
 cvd+=d;const node={...b,eligible,cvd};segment.push(node);

 if(segment.length>cfg.lookback+3)segment.shift();
 }if(cfg.active.divergence)out.push(...divergence(rows,cfg).signals);return out
}
function depth(book,n){if(!book||book.bids.length<n||book.asks.length<n)return null;const bid=sum(book.bids.slice(0,n).map(x=>x[1])),ask=sum(book.asks.slice(0,n).map(x=>x[1]));return {bid,ask,pct:bid+ask?100*(bid-ask)/(bid+ask):null}}
function changes(a,b){if(!a||!b||a.market!==b.market||b.t<=a.t||b.t-a.t>5000)return null;const out={};for(const side of ['bids','asks']){const x=a[side],y=b[side];if(!x.length||!y.length)return null;const low=Math.max(Math.min(x[0][0],x.at(-1)[0]),Math.min(y[0][0],y.at(-1)[0])),high=Math.min(Math.max(x[0][0],x.at(-1)[0]),Math.max(y[0][0],y.at(-1)[0]));if(low>high)return null;const old=new Map(x),next=new Map(y);let added=0,removed=0;for(const p of new Set([...old.keys(),...next.keys()]))if(p>=low&&p<=high){const d=(next.get(p)||0)-(old.get(p)||0);if(d>0)added+=d;else removed-=d}out[side]={added,removed,low,high}}return out}
function tape(rows,end,seconds){let n=0,buy=0,sell=0;const start=end-seconds*1000;for(let i=rows.length-1;i>=0;i--){const t=rows[i];if(t.t<start)break;if(t.t>end)continue;n++;if(t.side==='buy')buy+=t.q;else sell+=t.q}return {n,buy,sell,eps:n/seconds,vps:(buy+sell)/seconds,coverage:!!rows.length&&rows[0].t<=start}}

// CVD is relative to each uninterrupted eligible segment. Price pivots are
// confirmed by one closed bar to their right. Both CVD samples use the same times.
function divergence(rows,cfg){
 const points=[],signals=[],step=cfg.tf*60000;let segment=0,cvd=0,observedCount=0,prev=null,prevLow=null,prevHigh=null,tail=[];
 function reset(){segment++;cvd=0;observedCount=0;prevLow=prevHigh=null;tail=[]}
 for(const b of rows){if(b.time+step>cfg.closedBefore)break;
  if(prev!==null&&b.time-prev!==step)reset();prev=b.time;
  if(b.empty||![b.time,b.high,b.low,b.delta,b.vol].every(finite)||b.high<b.low||b.vol<0||Math.abs(b.delta)>b.vol+1e-8||(!cfg.observed&&!['exchange','verified'].includes(b.quality))){reset();continue}
  cvd+=b.delta;if(b.quality==='observed')observedCount++;
  const p={time:b.time,low:b.low,high:b.high,cvd,segment,quality:b.quality,observedCount};points.push(p);tail.push(p);
  if(tail.length<3)continue;
  const [a,m,c]=tail;tail.shift();
  for(const [side,key,old] of [['buy','low',prevLow],['sell','high',prevHigh]]){
   const bull=side==='buy',isPivot=bull?m.low<a.low&&m.low<c.low:m.high>a.high&&m.high>c.high;if(!isPivot)continue;
   if(old&&m.time-old.time<=cfg.lookback*step&&(bull?m.low<old.low&&m.cvd>old.cvd:m.high>old.high&&m.cvd<old.cvd)){
    const quality=old.quality==='observed'||m.observedCount>old.observedCount||c.quality==='observed'?'observed':'exchange';
    signals.push({k:'divergence',side,time:c.time,p:c[key],label:bull?'CVD+':'CVD−',quality,pivot:m.time,
     first:{time:old.time,price:old[key],cvd:old.cvd},second:{time:m.time,price:m[key],cvd:m.cvd},segment});
   }
   if(bull)prevLow=m;else prevHigh=m;
  }
 }
 return {points,signals}
}
// Track grouped displayed top-of-book levels at sampled timestamps. Absence or
// a sampling gap resets age; age never means the same individual order survived.
// Select actual available depth within a requested percentage of mid.
// The coverage returned is observed, not a promise of complete depth.
function zoneWindow(book,rangePct,maxLevels=1000){
 if(!book?.bids?.length||!book?.asks?.length||!finite(rangePct)||rangePct<=0)return null;
 const mid=(book.bids[0][0]+book.asks[0][0])/2;if(!finite(mid)||mid<=0||book.bids[0][0]>=book.asks[0][0])return null;
 const limit=Math.max(1,Math.min(1000,Math.floor(maxLevels))),bids=book.bids.filter(([p,q])=>finite(p)&&finite(q)&&q>0&&p>=mid*(1-rangePct/100)&&p<mid).slice(0,limit),asks=book.asks.filter(([p,q])=>finite(p)&&finite(q)&&q>0&&p<=mid*(1+rangePct/100)&&p>mid).slice(0,limit);
 if(!bids.length||!asks.length)return null;
 return {...book,bids,asks,mid,scope:rangePct+'/'+limit,bidCoverage:100*(mid-bids.at(-1)[0])/mid,askCoverage:100*(asks.at(-1)[0]-mid)/mid}
}
function trackZones(previous,book,bin){
 if(!book||!finite(book.t)||!finite(bin)||bin<=0)return null;
 if(previous&&previous.market===book.market&&previous.bin===bin&&previous.scope===book.scope&&book.t===previous.t)return previous;
 const continuity=previous&&previous.market===book.market&&previous.bin===bin&&previous.scope===book.scope&&book.t>previous.t&&book.t-previous.t<=3000;
 const levels=new Map(),mid=(book.bids[0]?.[0]+book.asks[0]?.[0])/2;
 for(const [side,arr]of [['bid',book.bids],['ask',book.asks]]){
  const groups=new Map(),total=sum(arr.map(x=>x[1]));for(const [p,q]of arr){if(!finite(p)||!finite(q)||q<=0)continue;const k=Math.floor(p/bin+1e-8),g=groups.get(k)||{q:0,notional:0,low:p,high:p};g.q+=q;g.notional+=p*q;g.low=Math.min(g.low,p);g.high=Math.max(g.high,p);groups.set(k,g)}
  for(const [k,g]of groups){const id=side+':'+k,old=continuity?previous.levels.get(id):null;levels.set(id,{...g,id,side,bandLow:k*bin,bandHigh:(k+1)*bin,first:old?.first??book.t,last:book.t,initial:old?.initial??g.q,samples:(old?.samples??0)+1,share:total>0?g.q/total:0,distance:finite(mid)&&mid>0?100*((g.low+g.high)/2-mid)/mid:null})}
 }
 return {market:book.market,t:book.t,bin,scope:book.scope,mid,bidCount:book.bids.length,askCount:book.asks.length,bidCoverage:book.bidCoverage,askCoverage:book.askCoverage,bidTotal:sum(book.bids.map(x=>x[1])),askTotal:sum(book.asks.map(x=>x[1])),levels}
}

root.ZafaAdvanced={flow,stacks,analyze,depth,changes,tape,divergence,trackZones,zoneWindow};
})(typeof window==='undefined'?globalThis:window);
