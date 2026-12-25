/* ZAFA heatmap history: the order book and the big trades of BTC and ETH recorded by ZAFA all day (server/book), read hour by hour.
 * Prices come back in quote units, sizes in coins. Pure rules here; terminal.js decides when to load and draws. */
(function(root){
'use strict';
const MIN=60000,HOUR=3600000,HOLD=11000,THIN=6,PATH={BTC:'btc',ETH:'eth'},BASE='https://zafaterminal.com/api/book/';
// "first index,size,size,..." with the index in steps; an empty size = no orders there. dir -1 for bids, 1 for asks.
function levels(text,dir,put){if(!text)return;const v=text.split(',');let i=Number(v[0]);if(!Number.isSafeInteger(i))return;for(let k=1;k<v.length;k++,i+=dir){const q=Number(v[k]);if(v[k]&&q>0)put(i,q)}}
// One recorded minute → {m,whole,step,samples:[{t,p,bins}],orders,traded}. Bins are keyed by the lower price of the row, in steps:
// a wide bid at P holds the orders in [P,P+step), a wide ask those in (P-step,P] (the same rule as wideBins in flow-render.js).
function minute(line,every=1){
  const f=line.split('|'),m=Number(f[0]),step=Number(f[2]);if(f.length!==6||!Number.isSafeInteger(m)||m%MIN||!(step>0))return null;
  const samples=[],orders=[],traded=new Map();
  (f[3]?f[3].split(';'):[]).forEach((s,n)=>{if(n%every)return;const [head,bids,asks]=s.split('/'),[dt,p]=head.split(',').map(Number);if(!(dt>=0&&dt<MIN))return;const bins=new Map(),add=(i,q,side)=>{const v=bins.get(i)||{buy:0,sell:0};v[side]+=q;bins.set(i,v)};
    levels(bids,-1,(i,q)=>add(i,q,'buy'));levels(asks,1,(i,q)=>add(i-1,q,'sell'));if(bins.size)samples.push({t:m+dt,p:p>0?p:null,bins})});
  for(const s of f[4]?f[4].split(';'):[]){const [dt,p,q,n,low,high]=s.split(',').map(Number);if(dt>=0&&dt<MIN&&p>0&&q)orders.push({start:m+dt,p,q:Math.abs(q),side:q<0?'sell':'buy',n:n||1,low,high})}
  for(const s of f[5]?f[5].split(';'):[]){const [i,buy,sell]=s.split(',').map(Number);if(Number.isSafeInteger(i))traded.set(i,{buy:buy||0,sell:sell||0})}
  return {m,whole:f[1]==='1',step,samples,orders,traded};
}
function decode(text,every=1){const out=[];for(const l of String(text||'').split('\n')){if(!l)continue;const v=minute(l,every);if(v)out.push(v)}return out}
async function hour(symbol,h,every=1,read=get){return decode(await read(PATH[symbol]+'/hour/'+h),every)}
async function get(path){const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);try{const r=await fetch(BASE+path,{signal:c.signal,credentials:'omit'});if(r.ok)return await r.text();if(r.status===404)return '';throw Error('HTTP '+r.status)}finally{clearTimeout(timer)}}
// Recorded samples where this browser has none of its own within `near` ms, in time order.
function merge(past,own,near=4000){if(!past.length)return own;if(!own.length)return past;const out=[];let j=0;
  for(const s of past){while(j<own.length&&own[j].t<=s.t)out.push(own[j++]);if((j&&s.t-own[j-1].t<=near)||(j<own.length&&own[j].t-s.t<=near))continue;out.push(s)}
  while(j<own.length)out.push(own[j++]);return out}
root.ZafaHeatPast={HOUR,HOLD,THIN,has:s=>!!PATH[s],decode,hour,merge};
})(typeof window==='undefined'?globalThis:window);
