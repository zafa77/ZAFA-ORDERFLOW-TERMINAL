/* ZAFA Tape: past trades of the Hyperliquid markets that ZAFA records (server/tape), for true Range, Renko, Tick and Volume bars and footprint.
 * Newest days: recorded by the zafa-tape Worker, minute by minute. Older days: Hydromancer Reservoir (CC BY 4.0), prepared by scripts/update-tape.py. */
(function(root){
'use strict';
const MIN=60000,DAY=86400000,BLOCK=6*3600000,HOLE=2*MIN,PATH={'xyz:XYZ100':'xyz100'},BASE='https://zafaterminal.com/api/tape/';
// "minute start|whole|dt,dp,size[,count];..." one line a minute: dt and dp are differences from the row before, size below zero = sell
function decode(text,into=new Map()){for(const line of String(text||'').split('\n')){const a=line.indexOf('|'),b=line.indexOf('|',a+1),m=Number(line.slice(0,a));if(a<1||b<0||!Number.isSafeInteger(m)||m%MIN)continue;const rows=[];let t=m,p=0,good=true;
  if(b+1<line.length)for(const x of line.slice(b+1).split(';')){const v=x.split(','),q=Number(v[2]);t+=Number(v[0]);p=Math.round((p+Number(v[1]))*1e6)/1e6;if(!Number.isFinite(t)||!(p>0)||!Number.isFinite(q)||!q||t<m||t>=m+MIN){good=false;break}rows.push({t,p,q:Math.abs(q),side:q<0?'sell':'buy',count:Number(v[3])||1})}
  if(good)into.set(m,rows)}return into}
// minutes: Map(minute → rows); days: starts of the days that are complete, where a missing minute only means that nobody traded
function join(minutes,days=[]){const keys=[...minutes.keys()].sort((a,b)=>a-b),rows=[],spans=[...days.map(d=>[d,d+DAY]),...keys.map(m=>[m,m+MIN])].sort((a,b)=>a[0]-b[0]),holes=[];
  for(const m of keys)for(const r of minutes.get(m))rows.push(r);let end=null;for(const [a,b]of spans){if(end!==null&&a-end>=HOLE)holes.push([end,a]);end=end===null?b:Math.max(end,b)}
  return {rows,holes,end,start:spans[0]?.[0]??null}}
async function get(path){const c=new AbortController(),timer=setTimeout(()=>c.abort(),20000);try{const r=await fetch(BASE+path,{signal:c.signal,credentials:'omit'});return r.ok?await r.text():''}finally{clearTimeout(timer)}}
const count=m=>{let n=0;for(const r of m.values())n+=r.length;return n};
// Newest trades first until there are `max` rows or `back` days
async function load(symbol,{max=160000,back=8,now=Date.now(),read=get}={}){const market=PATH[symbol];if(!market)return null;const minutes=new Map(),days=[],top=Math.floor(now/BLOCK);let n=0,empty=0,source=false;
  for(let b=top;b>top-back*4&&n<max;b--){const part=decode(await read(market+'/block/'+b));if(!part.size){if(++empty>1)break;continue}empty=0;for(const [m,r]of part)minutes.set(m,r);n+=count(part)}
  if(n<max){const own=new Set(minutes.keys()),list=(await read(market+'/days').catch(()=>'')).split('\n').filter(d=>/^20\d\d-\d\d-\d\d$/.test(d)).sort().reverse();
    for(const d of list){const start=Date.parse(d+'T00:00:00Z');if(n>=max||start<now-back*DAY)break;let whole=true;for(let m=start;m<start+DAY;m+=MIN)if(!own.has(m)){whole=false;break}if(whole)continue;const part=decode(await read(market+'/day/'+d).catch(()=>''));if(!part.size)continue;days.push(start);source=true;for(const [m,r]of part)if(!own.has(m)){minutes.set(m,r);n+=r.length}}}
  return {...join(minutes,days),reservoir:source}}
// The minutes recorded since `from`
async function since(symbol,from,{now=Date.now(),read=get}={}){const market=PATH[symbol];if(!market)return null;const minutes=new Map();for(let b=Math.floor(from/BLOCK);b<=Math.floor(now/BLOCK);b++)decode(await read(market+'/block/'+b),minutes);for(const m of [...minutes.keys()])if(m<from)minutes.delete(m);return join(minutes)}
root.ZafaTape={has:s=>!!PATH[s],decode,join,load,since};
})(typeof window==='undefined'?globalThis:window);
