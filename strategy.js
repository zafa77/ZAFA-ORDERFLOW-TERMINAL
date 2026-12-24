// ZAFA Strategy Builder: rules built from menus (no code), signals on closed bars and a bar-by-bar backtest.
// Pure functions, no DOM. Bars come in as {t,o,h,l,c,buy,sell,day} with real prices.
(function(root){
'use strict';
const OPERANDS={
  close:{label:'Close',price:true},open:{label:'Open',price:true},high:{label:'High',price:true},low:{label:'Low',price:true},
  ema:{label:'EMA',price:true,n:20},sma:{label:'SMA',price:true,n:20},vwap:{label:'Session VWAP',price:true},
  highest:{label:'Highest high of previous N bars',price:true,n:20},lowest:{label:'Lowest low of previous N bars',price:true,n:20},
  delta:{label:'Bar delta (buy − sell)'},volume:{label:'Bar volume'},deltapct:{label:'Bar delta % of volume'},
  cvd:{label:'Session CVD'},avgvol:{label:'Average volume of previous N bars',n:20},avgdelta:{label:'Average |delta| of previous N bars',n:20},
  range:{label:'Bar range (ticks)'},body:{label:'Bar body (ticks, + up / − down)'},
  value:{label:'Number'}
};
const OPS={'>':'is above','<':'is below','>=':'is at or above','<=':'is at or below',crossAbove:'crosses above',crossBelow:'crosses below'};

const PRESETS={
  deltaPush:{name:'Delta push above VWAP',side:'long',conds:[{a:{kind:'delta'},op:'>',b:{kind:'avgdelta',n:20,mult:2}},{a:{kind:'close'},op:'>',b:{kind:'vwap'}}],exit:{sl:16,tp:32,maxBars:20}},
  vwapReclaim:{name:'VWAP reclaim',side:'long',conds:[{a:{kind:'close'},op:'crossAbove',b:{kind:'vwap'}},{a:{kind:'delta'},op:'>',b:{kind:'value',v:0}}],exit:{sl:12,tp:24,maxBars:15}},
  breakout:{name:'Breakout of the last 20 bars',side:'long',conds:[{a:{kind:'close'},op:'>',b:{kind:'highest',n:20}},{a:{kind:'volume'},op:'>',b:{kind:'avgvol',n:20,mult:1.5}}],exit:{sl:16,tp:40,maxBars:30}},
  breakdown:{name:'Breakdown with sellers',side:'short',conds:[{a:{kind:'close'},op:'<',b:{kind:'lowest',n:20}},{a:{kind:'deltapct'},op:'<',b:{kind:'value',v:-20}}],exit:{sl:16,tp:40,maxBars:30}},
  emaCross:{name:'EMA 9 crosses EMA 21',side:'long',conds:[{a:{kind:'ema',n:9},op:'crossAbove',b:{kind:'ema',n:21}}],exit:{sl:20,tp:40,maxBars:0}}
};

const num=(v,lo,hi,d)=>{v=Number(v);return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d};
function cleanOperand(o){o=o&&typeof o==='object'?o:{};const kind=Object.hasOwn(OPERANDS,o.kind)?o.kind:'close',out={kind};
  if(OPERANDS[kind].n)out.n=Math.round(num(o.n,1,500,OPERANDS[kind].n));if(kind==='value')out.v=num(o.v,-1e12,1e12,0);
  if(kind!=='value'){const m=num(o.mult,-100,100,1);if(m!==1)out.mult=m}return out}
function cleanRule(r){r=r&&typeof r==='object'?r:{};const conds=(Array.isArray(r.conds)?r.conds:[]).slice(0,5).map(c=>({a:cleanOperand(c?.a),op:Object.hasOwn(OPS,c?.op)?c.op:'>',b:cleanOperand(c?.b)}));
  const e=r.exit||{};return {name:String(r.name||'My strategy').slice(0,60),side:r.side==='short'?'short':'long',conds:conds.length?conds:[{a:{kind:'close'},op:'>',b:{kind:'vwap'}}],
    exit:{sl:Math.round(num(e.sl,0,10000,16)),tp:Math.round(num(e.tp,0,10000,32)),maxBars:Math.round(num(e.maxBars,0,10000,0)),sessionEnd:!!e.sessionEnd}}}

// series are computed once per operand key and cached on the context
function context(bars,tick){return {bars,tick:tick>0?tick:1,cache:new Map()}}
function series(ctx,o){const key=o.kind+':'+(o.n||'')+':'+(o.v??''),hit=ctx.cache.get(key);if(hit)return hit;const B=ctx.bars,N=B.length,out=new Array(N).fill(NaN),n=o.n||1;
  const vol=b=>(b.buy||0)+(b.sell||0);
  switch(o.kind){
    case 'close':case 'open':case 'high':case 'low':{const f=o.kind[0];for(let i=0;i<N;i++)out[i]=B[i][f];break}
    case 'value':out.fill(o.v);break;
    case 'delta':for(let i=0;i<N;i++)out[i]=(B[i].buy||0)-(B[i].sell||0);break;
    case 'volume':for(let i=0;i<N;i++)out[i]=vol(B[i]);break;
    case 'deltapct':for(let i=0;i<N;i++){const v=vol(B[i]);out[i]=v?((B[i].buy||0)-(B[i].sell||0))/v*100:0}break;
    case 'range':for(let i=0;i<N;i++)out[i]=Math.round((B[i].h-B[i].l)/ctx.tick*1e6)/1e6;break;
    case 'body':for(let i=0;i<N;i++)out[i]=Math.round((B[i].c-B[i].o)/ctx.tick*1e6)/1e6;break;
    case 'cvd':{let s=0,day;for(let i=0;i<N;i++){if(B[i].day!==day){day=B[i].day;s=0}s+=(B[i].buy||0)-(B[i].sell||0);out[i]=s}break}
    case 'vwap':{let pv=0,v=0,day;for(let i=0;i<N;i++){if(B[i].day!==day){day=B[i].day;pv=0;v=0}const w=vol(B[i]);pv+=(B[i].h+B[i].l+B[i].c)/3*w;v+=w;out[i]=v?pv/v:(i?out[i-1]:B[i].c)}break}
    case 'ema':{const k=2/(n+1);let e=NaN;for(let i=0;i<N;i++){e=Number.isNaN(e)?B[i].c:B[i].c*k+e*(1-k);if(i>=n-1)out[i]=e}break}
    case 'sma':{let s=0;for(let i=0;i<N;i++){s+=B[i].c;if(i>=n)s-=B[i-n].c;if(i>=n-1)out[i]=s/n}break}
    case 'highest':for(let i=n;i<N;i++){let m=-Infinity;for(let j=i-n;j<i;j++)m=Math.max(m,B[j].h);out[i]=m}break;
    case 'lowest':for(let i=n;i<N;i++){let m=Infinity;for(let j=i-n;j<i;j++)m=Math.min(m,B[j].l);out[i]=m}break;
    case 'avgvol':{let s=0;for(let i=0;i<N;i++){if(i>=n)out[i]=s/n;s+=vol(B[i]);if(i>=n)s-=vol(B[i-n])}break}
    case 'avgdelta':{let s=0;const d=i=>Math.abs((B[i].buy||0)-(B[i].sell||0));for(let i=0;i<N;i++){if(i>=n)out[i]=s/n;s+=d(i);if(i>=n)s-=d(i-n)}break}
  }
  ctx.cache.set(key,out);return out}
const val=(ctx,o,i)=>{const s=series(ctx,o)[i];return o.mult!=null&&o.kind!=='value'?s*o.mult:s};
function test(ctx,c,i){const a=val(ctx,c.a,i),b=val(ctx,c.b,i);if(!Number.isFinite(a)||!Number.isFinite(b))return false;
  switch(c.op){case '>':return a>b;case '<':return a<b;case '>=':return a>=b;case '<=':return a<=b;
    case 'crossAbove':case 'crossBelow':{if(i<1)return false;const a0=val(ctx,c.a,i-1),b0=val(ctx,c.b,i-1);if(!Number.isFinite(a0)||!Number.isFinite(b0))return false;return c.op==='crossAbove'?a0<=b0&&a>b:a0>=b0&&a<b}}return false}

// bar indexes whose close satisfies every condition; the last bar is still forming unless closedAll is set
function signals(bars,rule,{tick=1,closedAll=false}={}){const r=cleanRule(rule),ctx=context(bars,tick),end=closedAll?bars.length:bars.length-1,out=[];
  for(let i=0;i<end;i++)if(!bars[i].empty&&r.conds.every(c=>test(ctx,c,i)))out.push(i);return out}

// Enter at the next bar's open (plus slippage) after a signal, one position at a time.
// SL/TP are checked on each bar's high/low; when both could have filled inside one bar the SL is assumed first (conservative).
function backtest(bars,rule,{tick=1,pv=1,qty=1,commission=0,slippage=0,closedAll=false}={}){
  const r=cleanRule(rule),dir=r.side==='short'?-1:1,sig=signals(bars,r,{tick,closedAll}),trades=[],N=bars.length,lastClosed=closedAll?N-1:N-2;
  let k=0;const sl=r.exit.sl*tick,tp=r.exit.tp*tick;
  while(k<sig.length){const s=sig[k],ei=s+1;if(ei>=N)break;
    const entry=bars[ei].o+dir*slippage*tick,stop=sl?entry-dir*sl:null,target=tp?entry+dir*tp:null;let x=null;
    for(let j=ei;j<N;j++){const b=bars[j];
      const hitS=stop!=null&&(dir>0?b.l<=stop:b.h>=stop),hitT=target!=null&&(dir>0?b.h>=target:b.l<=target);
      if(hitS){x={i:j,price:(dir>0?b.o<=stop:b.o>=stop)?b.o:stop,reason:'SL',both:hitT};break}
      if(hitT){x={i:j,price:target,reason:'TP'};break}
      if(j>lastClosed)break;// the forming bar has no close yet: time and session exits wait for it
      if(r.exit.sessionEnd&&bars[j+1]&&bars[j+1].day!==b.day){x={i:j,price:b.c,reason:'Session end'};break}
      if(r.exit.maxBars&&j-ei+1>=r.exit.maxBars){x={i:j,price:b.c,reason:'Time'};break}}
    if(!x){trades.push(mk(s,ei,entry,{i:N-1,price:bars[N-1].c,reason:'Open'},true));break}
    trades.push(mk(s,ei,entry,x,false));k++;while(k<sig.length&&sig[k]<=x.i)k++;}
  function mk(s,ei,entry,x,open){const pts=(x.price-entry)*dir,cost=2*commission*qty,pnl=pts*pv*qty-cost;
    // mae: worst open result inside the trade; after a stop the rest of that bar no longer counts
    let bad=pts;for(let j=ei;j<=x.i;j++)if(j<x.i||x.reason!=='SL')bad=Math.min(bad,((dir>0?bars[j].l:bars[j].h)-entry)*dir);
    return {mae:Math.round((bad*pv*qty-cost)*100)/100,signal:s,entryI:ei,exitI:x.i,side:r.side,entry,exit:x.price,ticks:Math.round(pts/tick*100)/100,pnl:Math.round(pnl*100)/100,reason:x.reason,both:!!x.both,open}}
  return {rule:r,signals:sig,trades,stats:stats(trades.filter(t=>!t.open))}}

function stats(ts){let eq=0,peak=0,dd=0,gw=0,gl=0,w=0,l=0,streak=0,maxStreak=0;const curve=[];
  for(const t of ts){eq+=t.pnl;curve.push(Math.round(eq*100)/100);peak=Math.max(peak,eq);dd=Math.max(dd,peak-eq);
    if(t.pnl>0){w++;gw+=t.pnl;streak=0}else{l++;gl+=-t.pnl;streak++;maxStreak=Math.max(maxStreak,streak)}}
  const n=ts.length,r2=v=>Math.round(v*100)/100;
  return {trades:n,wins:w,losses:l,winRate:n?r2(w/n*100):0,net:r2(eq),grossWin:r2(gw),grossLoss:r2(gl),profitFactor:gl?r2(gw/gl):gw?Infinity:0,
    avgWin:w?r2(gw/w):0,avgLoss:l?r2(gl/l):0,expectancy:n?r2(eq/n):0,maxDrawdown:r2(dd),maxLosingStreak:maxStreak,curve}}

function describe(rule,unit){const r=cleanRule(rule),op=o=>{const b=OPERANDS[o.kind];let s=o.kind==='value'?String(o.v):b.label.replace(' of previous N bars','')+(o.n?' '+o.n:'');if(o.mult!=null&&o.kind!=='value')s=o.mult+' × '+s;return s};
  return (r.side==='long'?'BUY':'SELL')+' when '+r.conds.map(c=>op(c.a)+' '+OPS[c.op]+' '+op(c.b)).join(' AND ')+' · SL '+(r.exit.sl||'—')+' t · TP '+(r.exit.tp||'—')+' t'+(r.exit.maxBars?' · max '+r.exit.maxBars+' bars':'')+(r.exit.sessionEnd?' · out at session end':'')}

const api={OPERANDS,OPS,PRESETS,cleanRule,cleanOperand,signals,backtest,stats,describe,series:(bars,o,tick)=>series(context(bars,tick),cleanOperand(o))};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ZafaStrategy=api;
})(typeof window!=='undefined'?window:globalThis);
