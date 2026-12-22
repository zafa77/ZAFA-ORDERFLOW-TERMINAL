// ZAFA journal reader for the site pages (trader card, evaluation). Reads the platform's own journal from this browser,
// never writes it and never sends it anywhere. Replay trades are left out: they are practice on known history.
(()=>{'use strict';
const X=window.ZafaExec;
// tick and dollars per point, as in zafa-trade.js
const FUT={NQ:[.25,20],MNQ:[.25,2],ES:[.25,50],MES:[.25,5],YM:[1,5],MYM:[1,.5],RTY:[.1,50],M2K:[.1,5],GC:[.1,100],MGC:[.1,10],CL:[.01,1000],MCL:[.01,100]};
const load=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const root=s=>String(s).startsWith('rt:')?String(s).slice(3):String(s).replace(/[FGHJKMNQUVXZ]\d{1,2}$/,'');
const list=a=>(Array.isArray(a)?a:[]).filter(f=>f&&f.sym&&(f.side==='buy'||f.side==='sell')&&Number(f.qty)>0&&Number(f.price)>0&&Number.isFinite(Number(f.t))).map(f=>({...f,t:Number(f.t),qty:Number(f.qty),price:Number(f.price)})).sort((a,b)=>a.t-b.t);
function trips(fills){const spec={};for(const f of fills)if(f.spec)spec[f.sym]=f.spec;
  return X.roundTrips(fills,s=>{const f=FUT[root(s)];if(f)return {tick:f[0],pointValue:f[1]};const m=X.MARKETS[s],p=m&&(m.specs[spec[s]]||Object.values(m.specs)[0]);return p?{tick:m.tick,pointValue:p.pointValue}:null}).filter(t=>Number.isFinite(t.pnl)).reverse()}
function read(){if(!X)return {live:[],paper:[]};const sim=load('zafa-exec-sim-v1');
  return {live:trips(list(load('zafa-journal-live-v1'))),paper:trips(list(sim&&sim.fills).map(f=>({...f,acct:'paper'})))}}
const sum=a=>a.reduce((x,y)=>x+y,0),mid=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?b[b.length>>1]:0};
// t: finished trades, oldest first. 1R = the average losing trade, so no dollar amount has to be shown.
function stats(t){const w=t.filter(x=>x.pnl>0),l=t.filter(x=>x.pnl<0),avgWin=w.length?sum(w.map(x=>x.pnl))/w.length:0,avgLoss=l.length?-sum(l.map(x=>x.pnl))/l.length:0,R=avgLoss||avgWin||1;
  const day=new Map(),sym=new Map(),hour=new Map(),add=(m,k,v)=>m.set(k,(m.get(k)||0)+v),top=m=>[...m].sort((a,b)=>b[1]-a[1])[0];
  for(const x of t){add(day,X.tradingDay(x.t0),x.pnl);add(sym,root(x.sym),1);add(hour,new Date(x.t0).getHours(),x.pnl)}
  const days=[...day.values()],green=days.filter(x=>x>0),gain=sum(green),worst=l.length?-Math.min(...l.map(x=>x.pnl)):0;let c=0;
  return {n:t.length,wins:w.length,losses:l.length,winRate:w.length+l.length?w.length/(w.length+l.length):0,avgWin,avgLoss,ratio:avgLoss?avgWin/avgLoss:null,
    days:days.length,green:days.length?green.length/days.length:0,even:gain>0?1-Math.max(...green)/gain:0,control:worst?avgLoss/worst:1,worstR:worst/R,netR:sum(t.map(x=>x.pnl))/R,
    curve:[0,...t.map(x=>c+=x.pnl/R)],sym:top(sym)?.[0]||'',hour:top(hour)?.[0]??0,hold:mid(t.map(x=>x.t1-x.t0))/60000,longs:t.length?t.filter(x=>x.side==='long').length/t.length:0}}
window.ZafaJournal={read,stats};
})();
