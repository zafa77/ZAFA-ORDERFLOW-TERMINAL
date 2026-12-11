// ZAFA order-flow alerts: big trades, delta bursts, key-level crossings and iceberg detections.
// Pure logic (no DOM, no network): the terminal feeds the trades it receives and announces what comes back.
// Prices are real prices; sizes are contracts (or the market's base unit).
(function(root){
'use strict';
const fin=Number.isFinite,pos=v=>fin(v)&&v>0;
const LEVELS=['PDH','PDL','PDC','ONH','ONL','NY OPEN','IBH','IBL','IB×1.5↑','IB×1.5↓'];
const DEFAULTS={
  big:{on:false,min:50,side:'both'},       // one aggressive order: same-side prints less than gapMs apart are added up
  delta:{on:false,amount:300,secs:60},     // buy minus sell volume over the last secs seconds
  levels:{on:false},                       // price crosses a Key Levels line (the ones enabled in Key Levels)
  stoprun:{on:false},                      // a Stop Runs detection (thresholds from the Stop Runs settings)
  iceberg:{on:false,min:20},               // detections from the local bridge (Rithmic futures)
  gapMs:150,cooldownMs:5000,levelCooldownMs:60000};
const num=(v,lo,hi,d)=>{v=Number(v);return fin(v)?Math.min(hi,Math.max(lo,v)):d};
function clean(c){c=c&&typeof c==='object'?c:{};const d=DEFAULTS,b=c.big||{},x=c.delta||{},l=c.levels||{},i=c.iceberg||{},sr=c.stoprun||{};
  return {big:{on:!!b.on,min:num(b.min,1e-9,1e9,d.big.min),side:['both','buy','sell'].includes(b.side)?b.side:'both'},
    delta:{on:!!x.on,amount:num(x.amount,1e-9,1e12,d.delta.amount),secs:Math.round(num(x.secs,5,3600,d.delta.secs))},
    levels:{on:!!l.on},stoprun:{on:!!sr.on},iceberg:{on:!!i.on,min:num(i.min,1,1e9,d.iceberg.min)},
    gapMs:Math.round(num(c.gapMs,0,2000,d.gapMs)),cooldownMs:Math.round(num(c.cooldownMs,0,600000,d.cooldownMs)),levelCooldownMs:Math.round(num(c.levelCooldownMs,0,3600000,d.levelCooldownMs))}}
class FlowAlerts{
  constructor(cfg){this.set(cfg);this.reset()}
  set(cfg){this.cfg=clean(cfg)}
  reset(){this.cl=null;this.win=[];this.head=0;this.sum=0;this.armed=true;this.prevP=null;this.lastT=-Infinity;this.fired={};this.seenIce=new Set()}
  cool(key,t,ms){const last=this.fired[key];if(fin(last)&&t-last<ms)return false;this.fired[key]=t;return true}
  // t: {p, q, side:'buy'|'sell', t}; levels: [{name, p}] (real prices) or null. Returns the alerts to announce, oldest first.
  trade(tr,levels){const out=[],c=this.cfg;if(!tr||!pos(tr.p)||!pos(tr.q)||!fin(tr.t)||tr.t<this.lastT)return out;this.lastT=tr.t;const side=tr.side==='sell'?'sell':'buy',sg=side==='buy'?1:-1;
    // big trade: consecutive prints on one side within gapMs are one order
    let cl=this.cl;if(!cl||cl.side!==side||tr.t-cl.last>c.gapMs)cl=this.cl={side,qty:0,first:tr.t,last:tr.t,hi:tr.p,lo:tr.p,fired:false};
    cl.qty+=tr.q;cl.last=tr.t;cl.hi=Math.max(cl.hi,tr.p);cl.lo=Math.min(cl.lo,tr.p);
    if(c.big.on&&!cl.fired&&cl.qty>=c.big.min&&(c.big.side==='both'||c.big.side===side)){cl.fired=true;if(this.cool('big:'+side,tr.t,c.cooldownMs))out.push({kind:'big',side,qty:cl.qty,price:tr.p,from:cl.lo,to:cl.hi,t:tr.t})}
    // delta burst over a rolling window, re-armed once the delta has come back under half the threshold
    const w=c.delta.secs*1000;this.win.push({t:tr.t,d:sg*tr.q});this.sum+=sg*tr.q;
    while(this.head<this.win.length&&this.win[this.head].t<=tr.t-w){this.sum-=this.win[this.head].d;this.head++}
    if(this.head>4096){this.win=this.win.slice(this.head);this.head=0}
    if(Math.abs(this.sum)<1e-9)this.sum=0;
    if(c.delta.on){const a=Math.abs(this.sum);if(this.armed&&a>=c.delta.amount){this.armed=false;if(this.cool('delta',tr.t,c.cooldownMs))out.push({kind:'delta',side:this.sum>0?'buy':'sell',delta:this.sum,secs:c.delta.secs,price:tr.p,t:tr.t})}else if(!this.armed&&a<c.delta.amount/2)this.armed=true}
    // key level crossed between the previous print and this one (touching it from one side and leaving counts once)
    const prev=this.prevP;this.prevP=tr.p;
    if(c.levels.on&&pos(prev)&&Array.isArray(levels))for(const L of levels){if(!L||!pos(L.p)||!LEVELS.includes(L.name))continue;
      const up=prev<L.p&&tr.p>=L.p,down=prev>L.p&&tr.p<=L.p;if(!up&&!down)continue;
      if(this.cool('lvl:'+L.name,tr.t,c.levelCooldownMs))out.push({kind:'level',name:L.name,level:L.p,dir:up?'up':'down',price:tr.p,t:tr.t})}
    return out}
  // d: iceberg detection from the bridge {symbol, side, price, executed, shown, refills, evidence, t}
  iceberg(d){const c=this.cfg.iceberg;if(!c.on||!d||!pos(d.price)||!(Number(d.executed)>=c.min))return null;const k=d.side+'|'+d.price;if(this.seenIce.has(k))return null;this.seenIce.add(k);if(this.seenIce.size>500)this.seenIce=new Set([...this.seenIce].slice(-250));
    return {kind:'iceberg',side:d.side==='sell'?'sell':'buy',price:d.price,executed:Number(d.executed),shown:Number(d.shown)||null,evidence:d.evidence==='mbo'?'mbo':'level',t:fin(d.t)?d.t:Date.now()}}
}
// Stop run: a fast burst of market orders on one side that takes out the high (buyers) or low (sellers) of the
// last lookback window, where stop orders usually rest. Built from executed trades with their aggressor side.
// trades: [{p,q,side,t}] sorted by time; prices in any unit, o.tick in the same unit.
function stopRuns(trades,o){o=o||{};const tick=pos(o.tick)?o.tick:1,minTicks=pos(o.minTicks)?o.minTicks:6,minQty=pos(o.minQty)?o.minQty:50,gapMs=fin(o.gapMs)?o.gapMs:300,maxMs=pos(o.maxMs)?o.maxMs:3000,look=pos(o.lookbackMs)?o.lookbackMs:300000,from=fin(o.from)?o.from:-Infinity,eps=tick*1e-6;
  const out=[],hi=[],lo=[];let hh=0,lh=0,first=null,run=null;
  const close=()=>{const r=run;run=null;if(!r||r.prior==null)return;const ext=r.side==='buy'?r.hi:r.lo,ticks=Math.round(Math.abs(ext-r.p0)/tick),lvl=r.prior;
    const broke=r.side==='buy'?ext>lvl+eps&&r.p0<=lvl+tick+eps:ext<lvl-eps&&r.p0>=lvl-tick-eps;
    if(broke&&ticks>=minTicks&&r.qty>=minQty&&r.t1>=from)out.push({side:r.side,t0:r.t0,t1:r.t1,from:r.p0,to:ext,level:lvl,ticks,qty:r.qty,prints:r.n})};
  for(const t of trades||[]){if(!t||!pos(t.p)||!pos(t.q)||!fin(t.t))continue;const side=t.side==='sell'?'sell':'buy';if(first==null)first=t.t;
    // window of prior prices [t-look, t): monotonic deques of maxima and minima
    while(hh<hi.length&&hi[hh].t<t.t-look)hh++;while(lh<lo.length&&lo[lh].t<t.t-look)lh++;
    let joins=false;if(run){const back=side===run.side?(side==='buy'?run.last-t.p:t.p-run.last):0,small=side!==run.side&&t.q<=Math.max(1,run.qty*.1);
      joins=t.t-run.tl<=gapMs&&t.t-run.t0<=maxMs&&(side===run.side?back<=tick+eps:small)}
    if(run&&!joins)close();
    if(!run||!joins){const enough=t.t-first>=look/2;run={side,t0:t.t,t1:t.t,tl:t.t,p0:t.p,last:t.p,hi:t.p,lo:t.p,qty:0,n:0,prior:enough&&hh<hi.length?(side==='buy'?hi[hh].p:lo[lh].p):null}}
    if(side===run.side){run.qty+=t.q;run.n++;run.last=t.p;run.hi=Math.max(run.hi,t.p);run.lo=Math.min(run.lo,t.p);run.t1=t.t}run.tl=t.t;
    while(hi.length>hh&&hi[hi.length-1].p<=t.p)hi.pop();hi.push({p:t.p,t:t.t});while(lo.length>lh&&lo[lo.length-1].p>=t.p)lo.pop();lo.push({p:t.p,t:t.t});
    if(hh>4096){hi.splice(0,hh);hh=0}if(lh>4096){lo.splice(0,lh);lh=0}}
  close();return out}
// Delta profile: buy minus sell volume at each price row for the trades in [from, to].
function deltaProfile(trades,from,to,row){row=pos(row)?row:1;const m=new Map();let buy=0,sell=0;
  for(const t of trades||[]){if(!t||!fin(t.t)||t.t<from||t.t>to||!pos(t.p)||!pos(t.q))continue;const k=Math.round(Math.floor(t.p/row+1e-6)*row*1e8)/1e8;let r=m.get(k);if(!r)m.set(k,r={p:k,buy:0,sell:0});if(t.side==='sell'){r.sell+=t.q;sell+=t.q}else{r.buy+=t.q;buy+=t.q}}
  const rows=[...m.values()].sort((a,b)=>a.p-b.p);let maxAbs=0,maxVol=0;for(const r of rows){r.delta=r.buy-r.sell;maxAbs=Math.max(maxAbs,Math.abs(r.delta));maxVol=Math.max(maxVol,r.buy+r.sell)}
  return {rows,buy,sell,delta:buy-sell,maxAbs,maxVol,row}}
root.ZafaFlowAlerts={FlowAlerts,DEFAULTS,LEVELS,clean,stopRuns,deltaProfile};
})(typeof window!=='undefined'?window:globalThis);
