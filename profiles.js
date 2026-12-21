/* ZAFA session profiles: volume profile, TPO (market profile) and low-volume-node detection.
   Pure calculations over supplied observations (trades and candles, in display prices). No network, no invented data. */
(function(root){
'use strict';
const finite=Number.isFinite;
const LETTERS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// Round a price down onto the row grid. Rows are keyed by their lower edge.
function rowOf(p,row){return Number((Math.floor(p/row+1e-9)*row).toPrecision(12))}

// A readable row size: 1, 2, 2.5, 5 x 10^n, at least `min`, and a whole number of ticks when a tick is given.
function niceRow(min,tick){
  if(!(min>0))min=tick>0?tick:1;
  const e=10**Math.floor(Math.log10(min));let r=[1,2,2.5,5,10].map(v=>v*e).find(v=>v>=min-1e-12)||10*e;
  if(tick>0)r=Math.max(tick,Math.round(r/tick)*tick);
  return Number(r.toPrecision(12));
}

// Volume at price from trades {p,q,side}. Returns Map rowPrice -> {buy,sell}.
function volumeProfile(trades,row){
  const m=new Map();if(!(row>0))return m;
  for(const t of trades||[]){if(!finite(t.p)||!finite(t.q)||t.q<=0)continue;const k=rowOf(t.p,row),x=m.get(k)||{buy:0,sell:0};if(t.side==='sell')x.sell+=t.q;else x.buy+=t.q;m.set(k,x)}
  return m;
}

// Point of control and value area over Map price -> value (a number, or {buy,sell}).
// Classic CBOT rule: start at the POC and add the larger of the next row above / below until `pct` of the total is inside.
function valueArea(map,pct=.7,row){
  const val=v=>typeof v==='number'?v:(v.buy||0)+(v.sell||0);
  const keys=[...map.keys()].sort((a,b)=>a-b);if(!keys.length)return null;
  // fill empty rows inside the range so the walk never jumps a gap
  const step=row>0?row:null,rows=[];
  if(step){for(let p=keys[0],i=0;p<=keys.at(-1)+step*1e-6&&i<100000;p=Number((p+step).toPrecision(12)),i++)rows.push([p,map.has(p)?val(map.get(p)):0])}
  else for(const k of keys)rows.push([k,val(map.get(k))]);
  let peak=0,total=0;for(let i=0;i<rows.length;i++){total+=rows[i][1];if(rows[i][1]>rows[peak][1])peak=i}
  if(!(total>0))return null;
  // equal maxima: the one closest to the middle of the range (usual tie rule)
  const mid=(rows.length-1)/2;for(let i=0;i<rows.length;i++)if(rows[i][1]===rows[peak][1]&&Math.abs(i-mid)<Math.abs(peak-mid))peak=i;
  let lo=peak,hi=peak,sum=rows[peak][1];
  while(sum<total*pct-1e-12&&(lo>0||hi<rows.length-1)){const up=hi<rows.length-1?rows[hi+1][1]:-1,dn=lo>0?rows[lo-1][1]:-1;if(up>=dn)sum+=rows[++hi][1];else sum+=rows[--lo][1]}
  return {poc:rows[peak][0],vah:rows[hi][0],val:rows[lo][0],total,max:rows[peak][1],rows};
}

// TPO (market profile) from candles {time,high,low,open,close} in display prices.
// Each `periodMs` bracket gets a letter; every row the candle range touches in that bracket gets the letter once.
function tpo(candles,{start,periodMs=1800000,row,ibPeriods=2}={}){
  const out={rows:new Map(),periods:0,ibHigh:null,ibLow:null,open:null,close:null,high:-Infinity,low:Infinity,singles:[],count:0};
  if(!(row>0)||!finite(start))return out;
  const seen=new Set();
  for(const c of candles||[]){
    if(!c||!finite(c.time)||!finite(c.high)||!finite(c.low)||c.time<start)continue;
    const k=Math.floor((c.time-start)/periodMs);if(k<0)continue;
    if(out.open===null&&finite(c.open))out.open=c.open;if(finite(c.close))out.close=c.close;
    out.periods=Math.max(out.periods,k+1);out.high=Math.max(out.high,c.high);out.low=Math.min(out.low,c.low);
    if(k<ibPeriods){out.ibHigh=out.ibHigh===null?c.high:Math.max(out.ibHigh,c.high);out.ibLow=out.ibLow===null?c.low:Math.min(out.ibLow,c.low)}
    const letter=LETTERS[k%LETTERS.length];
    for(let p=rowOf(c.low,row),i=0;p<=c.high+1e-9&&i<5000;p=Number((p+row).toPrecision(12)),i++){
      const key=k+'|'+p;if(seen.has(key))continue;seen.add(key);
      const r=out.rows.get(p)||{count:0,letters:''};r.count++;r.letters+=letter;out.rows.set(p,r);out.count++;
    }
  }
  if(!out.rows.size)return out;
  const va=valueArea(new Map([...out.rows].map(([p,r])=>[p,r.count])),.7,row);
  Object.assign(out,{poc:va.poc,vah:va.vah,val:va.val});
  // single prints: one-letter rows inside the session range, not at its very top or bottom row
  const keys=[...out.rows.keys()].sort((a,b)=>a-b);
  for(let i=1;i<keys.length-1;i++)if(out.rows.get(keys[i]).count===1)out.singles.push(keys[i]);
  return out;
}

// Low-volume nodes: rows whose (lightly smoothed) volume is a deep valley between two clear high-volume peaks.
// map: price -> value; row: row size. Returns zones [{lo,hi,price,value,left,right,depth}] sorted by depth (deepest first).
function lowVolumeNodes(map,{row,smooth=1,ratio=.35,minPeak=.2,look=6,maxZones=6,edgeRows=2}={}){
  const val=v=>typeof v==='number'?v:(v.buy||0)+(v.sell||0);
  if(!(row>0)||!map||!map.size)return [];
  const keys=[...map.keys()].sort((a,b)=>a-b),prices=[],raw=[];
  for(let p=keys[0],i=0;p<=keys.at(-1)+row*1e-6&&i<100000;p=Number((p+row).toPrecision(12)),i++){prices.push(p);raw.push(map.has(p)?val(map.get(p)):0)}
  const n=raw.length;if(n<2*edgeRows+3)return [];
  const s=raw.map((_,i)=>{let a=0,c=0;for(let j=Math.max(0,i-smooth);j<=Math.min(n-1,i+smooth);j++){a+=raw[j];c++}return a/c});
  const top=Math.max(...s);if(!(top>0))return [];
  const qualifies=new Array(n).fill(false),info=new Array(n).fill(null);
  for(let i=edgeRows;i<n-edgeRows;i++){
    let left=0,right=0;
    for(let j=Math.max(0,i-look);j<i;j++)left=Math.max(left,s[j]);
    for(let j=i+1;j<=Math.min(n-1,i+look);j++)right=Math.max(right,s[j]);
    const wall=Math.min(left,right);
    if(wall>=top*minPeak&&s[i]<=wall*ratio){qualifies[i]=true;info[i]={left,right,wall}}
  }
  const zones=[];
  for(let i=0;i<n;i++){
    if(!qualifies[i])continue;let j=i;while(j+1<n&&qualifies[j+1])j++;
    let best=i;for(let k=i;k<=j;k++)if(s[k]<s[best])best=k;
    const w=info[best].wall;
    zones.push({lo:prices[i],hi:Number((prices[j]+row).toPrecision(12)),price:Number((prices[best]+row/2).toPrecision(12)),value:raw[best],left:info[best].left,right:info[best].right,depth:w>0?1-s[best]/w:0});
    i=j;
  }
  return zones.sort((a,b)=>b.depth-a.depth||a.price-b.price).slice(0,Math.max(0,maxZones));
}

// Session windows. mode: 'day' (00:00 Romania), 'utc' (00:00 UTC), 'rth' (09:30-16:00 New York), 'eth' (18:00-17:00 New York, CME Globex day).
const fmtCache=new Map();
function parts(t,zone){let f=fmtCache.get(zone);if(!f){f=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});fmtCache.set(zone,f)}const o={};for(const x of f.formatToParts(t))o[x.type]=x.value;return o}
// UTC ms of wall time y-m-d hh:mm in `zone` (two refinement passes handle DST)
function wall(y,m,d,hh,mm,zone){let g=Date.UTC(y,m-1,d,hh,mm);for(let i=0;i<3;i++){const p=parts(g,zone),shown=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);g+=Date.UTC(y,m-1,d,hh,mm)-shown}return g}
function addDays(y,m,d,k){const x=new Date(Date.UTC(y,m-1,d+k));return [x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate()]}
function session(t,mode='day'){
  if(mode==='utc'){const s=Math.floor(t/86400000)*86400000;return {start:s,end:s+86400000}}
  if(mode==='day'){const p=parts(t,'Europe/Bucharest'),[y,m,d]=[+p.year,+p.month,+p.day],s=wall(y,m,d,0,0,'Europe/Bucharest'),n=addDays(y,m,d,1);return {start:s,end:wall(n[0],n[1],n[2],0,0,'Europe/Bucharest')}}
  const z='America/New_York',p=parts(t,z),y=+p.year,m=+p.month,d=+p.day,hm=+p.hour*60+ +p.minute;
  // week: CME week, Sunday 18:00 to Friday 17:00 New York
  if(mode==='week'){const z='America/New_York',q=parts(t+6*3600000,z),y0=+q.year,m0=+q.month,d0=+q.day,wd=new Date(Date.UTC(y0,m0-1,d0)).getUTCDay(),back=wd===0?6:wd-1,mon=addDays(y0,m0,d0,-back),sun=addDays(mon[0],mon[1],mon[2],-1),fri=addDays(mon[0],mon[1],mon[2],4);return {start:wall(sun[0],sun[1],sun[2],18,0,z),end:wall(fri[0],fri[1],fri[2],17,0,z),kind:'Week'}}
  if(WINDOWS[mode]){const [z,h0,m0,h1,m1,kind]=WINDOWS[mode],q=parts(t,z),y0=+q.year,mo=+q.month,d0=+q.day,st=wall(y0,mo,d0,h0,m0,z);if(t<st){const b=addDays(y0,mo,d0,-1);return {start:wall(b[0],b[1],b[2],h0,m0,z),end:wall(b[0],b[1],b[2],h1,m1,z),kind,zone:z,closed:true}}const en=wall(y0,mo,d0,h1,m1,z);return {start:st,end:en,kind,zone:z,closed:t>=en}}
  if(mode==='rth'){const s=wall(y,m,d,9,30,z),e=wall(y,m,d,16,0,z);if(t<s){const q=addDays(y,m,d,-1);return {start:wall(q[0],q[1],q[2],9,30,z),end:wall(q[0],q[1],q[2],16,0,z),closed:true}}return {start:s,end:e,closed:t>=e}}
  // eth: the CME day that starts 18:00 New York the evening before and ends 17:00
  // on: only the overnight (Globex) part of it, 18:00 the evening before to 09:30
  let base=[y,m,d];if(hm>=18*60)base=addDays(y,m,d,1);const prev=addDays(base[0],base[1],base[2],-1);
  if(mode==='on')return {start:wall(prev[0],prev[1],prev[2],18,0,z),end:wall(base[0],base[1],base[2],9,30,z),kind:'ETH'};
  return {start:wall(prev[0],prev[1],prev[2],18,0,z),end:wall(base[0],base[1],base[2],17,0,z)};
}
// Cash-session windows in their own city's time (summer time handled by the time zone)
const WINDOWS={asia:['Asia/Tokyo',9,0,15,0,'Asia'],london:['Europe/London',8,0,16,30,'London'],ny:['America/New_York',9,30,16,0,'NY']};
// New York weekday (0 Sunday) of a session start
function nyDay(t){const p=parts(t,'America/New_York');return new Date(Date.UTC(+p.year,+p.month-1,+p.day)).getUTCDay()}
// CME index futures do not trade from Friday 17:00 to Sunday 18:00 New York
function tradingSession(s,mode){if(mode==='day'||mode==='utc'||mode==='week')return true;if(WINDOWS[mode]){const q=parts(s.start,WINDOWS[mode][0]),wd=new Date(Date.UTC(+q.year,+q.month-1,+q.day)).getUTCDay();return wd>=1&&wd<=5}const d=nyDay(s.start);return mode==='rth'?d>=1&&d<=5:d>=0&&d<=4}
// The last `count` sessions that overlap [from,to], oldest first.
function sessions(from,to,mode='day',count=3){
  // split: RTH and overnight ETH as separate profiles; `count` is then the number of trading days
  if(mode==='split'){const r=sessions(from,to,'rth',count).map(x=>({...x,kind:'RTH'})),o=sessions(from,to,'on',count);return [...r,...o].sort((a,b)=>a.start-b.start)}
  const out=[];let s=session(to,mode),guard=0;
  while(s&&s.end>from&&out.length<count&&guard++<400){if(tradingSession(s,mode)&&!out.some(x=>x.start===s.start))out.unshift(mode==='rth'?{...s,kind:'RTH'}:s);const next=session(s.start-60000,mode);s=next.start===s.start?session(s.start-86400000,mode):next}
  return out;
}

const api={rowOf,niceRow,volumeProfile,valueArea,tpo,lowVolumeNodes,session,sessions,LETTERS};
if(typeof module==='object'&&module.exports)module.exports=api;
root.ZafaProfiles=api;
})(typeof window!=='undefined'?window:globalThis);
