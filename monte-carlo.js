// ZAFA Monte Carlo on a strategy: the closed trades of a backtest are drawn again, at random, under evaluation rules.
// Pure functions, no DOM, no network. Used by the Strategy Builder (history) and by the evaluation page (simulate, range).
(function(root){
'use strict';
const KEY='zafa-strategy-mc-v1',MIN=10,DAYS=10,MAX=5000,fin=Number.isFinite,r2=v=>Math.round(v*100)/100;
const random=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
// bars {t,day,empty} and backtest trades {exitI,pnl,mae,open}; dayMs = how long a full session lasts.
// days: every trading day on the chart with its trades, quiet days included. cover: how many full days that really is.
// Ten or more full days are drawn whole, so good and bad days keep their shape. With fewer, single trades are drawn.
function history(bars,trades,dayMs){
  const map=new Map(),real=bars.filter(b=>!b.empty),step=real.length>1?(real.at(-1).t-real[0].t)/(real.length-1):0;
  for(const b of real){const d=map.get(b.day);if(d)d.b=b.t;else map.set(b.day,{a:b.t,b:b.t,list:[]})}
  const cov=d=>Math.min(1,(d.b-d.a+Math.min(step,dayMs/4))/dayMs);
  for(const t of trades.filter(t=>!t.open&&fin(t.pnl)).slice(-MAX))map.get(bars[t.exitI]?.day)?.list.push([t.pnl,Math.min(t.pnl,fin(t.mae)?t.mae:t.pnl)]);
  const all=[...map.values()],full=all.filter(d=>cov(d)>=.5),cover=Math.max(.05,all.reduce((s,d)=>s+cov(d),0)),whole=full.length>=DAYS&&full.reduce((s,d)=>s+d.list.length,0)>=MIN;
  return {mode:whole?'days':'trades',days:(whole?full:all).map(d=>d.list),cover:r2(whole?full.length:cover)}}
// anything read back from storage is checked before use
function clean(h){if(!h||!Array.isArray(h.days)||!h.days.length||h.days.length>5000||!(h.cover>0))return null;
  const days=h.days.map(d=>(Array.isArray(d)?d:[]).filter(t=>Array.isArray(t)&&fin(t[0])&&fin(t[1])).map(t=>[t[0],Math.min(t[0],t[1])]));
  return days.reduce((s,d)=>s+d.length,0)>=MIN?{mode:h.mode==='days'?'days':'trades',days,cover:h.cover}:null}
function stats(h){const t=h.days.flat().map(x=>x[0]),w=t.filter(x=>x>0),l=t.filter(x=>x<0),sum=a=>a.reduce((x,y)=>x+y,0);
  return {n:t.length,winRate:t.length?w.length/t.length:0,avgWin:w.length?sum(w)/w.length:0,avgLoss:l.length?-sum(l)/l.length:0,mean:t.length?sum(t)/t.length:0,perDay:t.length/h.cover}}
function poisson(m,rnd){let n=0;while(m>0){const s=Math.min(m,30),L=Math.exp(-s);let p=rnd();while(p>L){n++;p*=rnd()}m-=s}return n}
// o: {target,loss,days,trail:'eod'|'live'|'fix',size}. Outcome of an account: 0 passed, 1 failed, 2 out of time.
// The loss limit is also checked at the worst point inside each trade. p holds the balance at the end of each day.
function simulate(h,o,n,show,seed){const res=[0,0,0],runs=[],when=[],pool=h.days.flat(),rate=pool.length/h.cover,byDay=h.mode==='days',size=o.size||1;
  for(let i=0;i<n;i++){const rnd=random(seed+i*7919);let b=0,peak=0,floor=-o.loss,out=2,d=0;const p=i<show?[0]:null;
    for(;d<o.days&&out>1;d++){const day=byDay?h.days[Math.floor(rnd()*h.days.length)]:null,k=byDay?day.length:pool.length?poisson(rate,rnd):0;
      for(let j=0;j<k&&out>1;j++){const t=byDay?day[j]:pool[Math.floor(rnd()*pool.length)];
        if(b+t[1]*size<=floor){b=floor;out=1;break}
        b+=t[0]*size;if(b>=o.target){b=o.target;out=0}
        else if(o.trail==='live'){peak=Math.max(peak,b);floor=Math.min(0,Math.max(floor,peak-o.loss))}}
      if(out>1&&o.trail==='eod')floor=Math.min(0,Math.max(floor,b-o.loss));if(p)p.push(b)}
    res[out]++;if(!out)when.push(d);if(p)runs.push({p,k:out,d})}
  when.sort((a,b)=>a-b);return {pass:res[0]/n,fail:res[1]/n,open:res[2]/n,runs,days:when.length?when[when.length>>1]:0}}
// How far the chance could be off because the test is short: the history itself is drawn again, then simulated.
// Returns the middle 80% of the answers.
function range(h,o,seed,{reps=60,n=300}={}){const out=[],pool=h.days.flat();
  for(let r=0;r<reps;r++){const rnd=random(seed+r*104729),pick=a=>a[Math.floor(rnd()*a.length)];
    const g=h.mode==='days'?{...h,days:h.days.map(()=>pick(h.days))}:{...h,days:[Array.from({length:poisson(pool.length,rnd)},()=>pick(pool))]};
    out.push(simulate(g,o,n,0,seed+r).pass)}
  out.sort((a,b)=>a-b);return {lo:out[Math.floor(reps*.1)],hi:out[Math.min(reps-1,Math.floor(reps*.9))]}}
// sizes to try: the average loss goes from 2.5% to 50% of the loss limit. qty is the size the trades were tested with.
function sizes(s,loss,qty,contract){const one=(s.avgLoss||s.avgWin||1)/qty,fit=q=>contract?Math.max(1,Math.round(q)):Number(q.toPrecision(q<1?1:2));
  return [...new Set([.025,.05,.075,.1,.125,.15,.2,.25,.3,.4,.5].map(x=>fit(loss*x/one)))]}
// a ready-made rule gets a stop of 1.5 average candles, so it fits any market and timeframe; the reward stays in proportion
function fitExit(rule,bars,tick){const b=bars.filter(x=>!x.empty);if(!b.length||!rule.exit.sl)return rule;const sl=Math.max(4,Math.round(1.5*b.reduce((s,x)=>s+x.h-x.l,0)/b.length/tick));
  return {...rule,exit:{...rule.exit,sl,tp:Math.round(sl*rule.exit.tp/rule.exit.sl)}}}
// every rule tested on the same candles, each with its best size, best chance first; rules with too few trades go last
function rank(S,bars,rules,o,{tick,pv=1,commission=0,slippage=0,dayMs,contract,n=600,seed=7}){
  return rules.map(rule=>{const r=S.backtest(bars,rule,{tick,pv,qty:1,commission,slippage}),h=history(bars,r.trades,dayMs),s=stats(h);if(!clean(h))return {rule,h,s,pass:null,size:1};
    const cap=Math.max(100,Math.min(n,Math.floor(1e6/(o.days*Math.max(1,s.perDay)))));let best={pass:-1,size:1};for(const q of sizes(s,o.loss,1,contract)){const pass=simulate(h,{...o,size:q},cap,0,seed).pass;if(pass>best.pass)best={pass,size:q}}
    return {rule,h,s,...best}}).sort((a,b)=>(b.pass??-1)-(a.pass??-1))}
root.ZafaMonteCarlo={KEY,MIN,history,clean,stats,simulate,range,sizes,fitExit,rank};
})(typeof window!=='undefined'?window:globalThis);
