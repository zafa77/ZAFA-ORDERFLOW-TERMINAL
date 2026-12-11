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
  iceberg:{on:false,min:20},               // detections from the local bridge (Rithmic futures)
  gapMs:150,cooldownMs:5000,levelCooldownMs:60000};
const num=(v,lo,hi,d)=>{v=Number(v);return fin(v)?Math.min(hi,Math.max(lo,v)):d};
function clean(c){c=c&&typeof c==='object'?c:{};const d=DEFAULTS,b=c.big||{},x=c.delta||{},l=c.levels||{},i=c.iceberg||{};
  return {big:{on:!!b.on,min:num(b.min,1e-9,1e9,d.big.min),side:['both','buy','sell'].includes(b.side)?b.side:'both'},
    delta:{on:!!x.on,amount:num(x.amount,1e-9,1e12,d.delta.amount),secs:Math.round(num(x.secs,5,3600,d.delta.secs))},
    levels:{on:!!l.on},iceberg:{on:!!i.on,min:num(i.min,1,1e9,d.iceberg.min)},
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
root.ZafaFlowAlerts={FlowAlerts,DEFAULTS,LEVELS,clean};
})(typeof window!=='undefined'?window:globalThis);
