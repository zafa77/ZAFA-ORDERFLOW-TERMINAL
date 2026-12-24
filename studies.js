/* ZAFA classic studies: EMA, SMA, Bollinger, RSI, MACD, ATR, bars of any size built from smaller candles, and the pane painter.
   Pure functions on supplied values. A value that cannot be computed yet is null, never zero. */
(function(root){
'use strict';
const MIN=60000,DAY=1440,WEEK=10080,finite=Number.isFinite;
const Cvd=root.ZafaCvd||(typeof require==='function'?require('./cvd.js'):null);

// ---- timeframes
const STANDARD=[1,5,15,30,60,240,1440];
// Whole minutes that divide a day (so every day starts on a new bar), two or three days, or one week.
function validTf(p){return Number.isInteger(p)&&p>=1&&(p<=DAY?DAY%p===0:p===2*DAY||p===3*DAY||p===WEEK)}
// The nearest allowed sizes around a refused one, to suggest instead.
function nearTf(p){
  if(!finite(p)||p<=1)return [1];
  let a=Math.min(WEEK,Math.floor(p)),b=Math.ceil(p);
  while(a>1&&!validTf(a))a--;
  while(b<WEEK&&!validTf(b))b++;
  return [...new Set([a,Math.min(b,WEEK)])];
}
// The largest candle the exchanges send that fits a whole number of times.
function sourceTf(p){
  if(STANDARD.includes(p))return p;
  if(!validTf(p))return 1;
  for(let i=STANDARD.length-1;i>=0;i--)if(p>STANDARD[i]&&p%STANDARD[i]===0)return STANDARD[i];
  return 1;
}
function tfName(p){return p===WEEK?'1w':p%DAY===0?p/DAY+'d':p%60===0?p/60+'h':p+'m'}
// Bars start at multiples of their size from 1 January 1970 UTC; weeks start on Monday.
const MONDAY=4*DAY*MIN;
function barStart(t,p){const step=p*MIN,off=p===WEEK?MONDAY:0;return Math.floor((t-off)/step)*step+off}
// Daily candles of forex and futures open the evening before; six hours forward puts them in their own week.
const seat=(t,p)=>barStart(p>DAY?t+6*60*MIN:t,p);

function join(rows,p,src){
  const f=rows[0],l=rows.at(-1),t=seat(f.t,p),b={t,o:f.o,h:-Infinity,l:Infinity,c:l.c,vol:0,quote:0,buy:0,n:0,closed:!!l.closed&&l.t+src*MIN>=t+p*MIN,event:l.event};
  for(const k of rows){b.h=Math.max(b.h,k.h);b.l=Math.min(b.l,k.l);b.vol+=k.vol;b.quote+=k.quote;b.buy+=k.buy;b.n+=k.n}
  return b;
}
// rows: candles of `src` minutes in any order -> candles of `p` minutes. The oldest one is dropped when its beginning is missing.
function aggregate(rows,p,src=sourceTf(p)){
  const sorted=[...rows].sort((a,b)=>a.t-b.t),groups=[];
  for(const k of sorted){const t=seat(k.t,p);if(groups.at(-1)?.t===t)groups.at(-1).rows.push(k);else groups.push({t,rows:[k]})}
  if(groups.length>1&&groups[0].rows[0].t-groups[0].t>src*MIN/2)groups.shift();
  return groups.map(g=>join(g.rows,p,src));
}
// A live view of a map of smaller candles. Only the last bar is redone while the newest candle changes.
class Bigger{
  constructor(p){this.p=p;this.src=sourceTf(p);this.map=new Map();this.size=-1;this.last=null;this.at=0;this.tail=[];this.sign=''}
  read(source,now=Date.now()){
    const step=this.src*MIN,k=this.last===null?null:source.get(this.last);
    if(!k||source.size!==this.size||source.has(this.last+step)||now-this.at>=1000){
      const rows=[...source.values()].sort((a,b)=>a.t-b.t);
      this.map.clear();for(const b of aggregate(rows,this.p,this.src))this.map.set(b.t,b);
      this.size=source.size;this.at=now;this.last=rows.at(-1)?.t??null;
      const t=this.last===null?0:seat(this.last,this.p);this.tail=rows.filter(r=>seat(r.t,this.p)===t).map(r=>r.t);this.sign='';
      return this.map;
    }
    const sign=[k.o,k.h,k.l,k.c,k.vol,k.closed].join();
    if(sign!==this.sign){this.sign=sign;const rows=this.tail.map(t=>source.get(t)).filter(Boolean);if(rows.length){const b=join(rows,this.p,this.src);this.map.set(b.t,b)}}
    return this.map;
  }
}

// ---- studies: arrays in, arrays of the same length out
function sma(v,n){const out=Array(v.length).fill(null);let sum=0;for(let i=0;i<v.length;i++){sum+=v[i];if(i>=n)sum-=v[i-n];if(i>=n-1)out[i]=sum/n}return out}
// The first value is the simple average of the first n; leading nulls in the input are skipped.
function ema(v,n){
  const out=Array(v.length).fill(null),k=2/(n+1);let sum=0,seen=0,e=null;
  for(let i=0;i<v.length;i++){const x=v[i];if(x===null)continue;if(e===null){sum+=x;if(++seen===n)out[i]=e=sum/n}else out[i]=e=x*k+e*(1-k)}
  return out;
}
function bollinger(v,n,mult){
  const mid=sma(v,n),up=[],low=[];
  for(let i=0;i<v.length;i++){
    if(mid[i]===null){up.push(null);low.push(null);continue}
    let s=0;for(let j=i-n+1;j<=i;j++)s+=(v[j]-mid[i])**2;
    const d=Math.sqrt(s/n)*mult;up.push(mid[i]+d);low.push(mid[i]-d);
  }
  return {mid,up,low};
}
// Wilder's RSI; a stretch with no movement at all reads 50.
function rsi(v,n){
  const out=Array(v.length).fill(null);let gain=0,loss=0;
  for(let i=1;i<v.length;i++){
    const d=v[i]-v[i-1],g=Math.max(d,0),l=Math.max(-d,0);
    if(i<=n){gain+=g/n;loss+=l/n;if(i<n)continue}else{gain=(gain*(n-1)+g)/n;loss=(loss*(n-1)+l)/n}
    out[i]=gain+loss===0?50:100*gain/(gain+loss);
  }
  return out;
}
function macd(v,fast,slow,signal){
  const a=ema(v,fast),b=ema(v,slow),line=v.map((_,i)=>a[i]===null||b[i]===null?null:a[i]-b[i]),sig=ema(line,signal);
  return {line,signal:sig,hist:line.map((x,i)=>x===null||sig[i]===null?null:x-sig[i])};
}
function atr(rows,n){
  const out=Array(rows.length).fill(null);let a=0;
  for(let i=1;i<rows.length;i++){
    const r=rows[i],c=rows[i-1].close,tr=Math.max(r.high-r.low,Math.abs(r.high-c),Math.abs(r.low-c));
    if(i<=n){a+=tr/n;if(i<n)continue}else a=(a*(n-1)+tr)/n;
    out[i]=a;
  }
  return out;
}
// One value per bar from time stamped samples [[t,v],...] in order: the last one before the bar ends, unless it is older than `keep` ms at the bar's start.
function sampled(samples,starts,end,keep=0){
  const out=[];let j=-1;
  for(let i=0;i<starts.length;i++){const e=end(i);while(j+1<samples.length&&samples[j+1][0]<e)j++;out.push(j>=0&&samples[j][0]>=starts[i]-keep?samples[j][1]:null)}
  return out;
}

// Pane heights: the wanted ones, made smaller together when they would take more than `share` of the chart.
function fitPanes(wanted,height,share){const sum=wanted.reduce((a,b)=>a+b,0),k=sum>0?Math.min(1,height*share/sum):1;return wanted.map(v=>Math.floor(v*k))}

/* g: {ctx,x:index=>px,cw,y0,y1,width,right,begin,end,theme,compact,showGrid,hover:{i,y}|null,title,empty,
       lines:[{v,color,width}],bars:{v,color:(value,i)=>css}|null,levels:[{v,color}],range:{lo,hi}|null,zero,format:(v,step)=>text,
       read:i=>[{text,color}]} */
function paint(g){
  const {ctx,x,cw,y0,y1,width,right,theme}=g,px=n=>Math.round(n)+.5,size=g.compact?10:11,head=g.compact?16:20,top=y0+head,bot=y1-5;
  const text=(s,tx,ty,color,align,bold)=>{ctx.font=(bold?'700 ':'500 ')+size+'px ui-monospace,monospace';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(s,tx,ty)};
  const line=(ax,ay,bx,by,color,w,dash)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash||[]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();ctx.setLineDash([])};
  ctx.save();ctx.fillStyle=theme.bg;ctx.fillRect(0,y0,width,y1-y0);line(0,px(y0),width,px(y0),theme.hgrid,1);
  const all=[...(g.bars?[g.bars.v]:[]),...g.lines.map(l=>l.v)],seen=[];
  for(let i=Math.max(0,g.begin);i<=g.end;i++){const c=x(i);if(c>=-cw&&c<=right+cw)seen.push(i)}
  let range=g.range||null,any=false;
  {let lo=Infinity,hi=-Infinity;for(const v of all)for(const i of seen)if(finite(v[i])){any=true;lo=Math.min(lo,v[i]);hi=Math.max(hi,v[i])}
    if(!range&&any){if(g.zero){lo=Math.min(lo,0);hi=Math.max(hi,0)}const pad=(hi-lo)*.1||Math.abs(hi)*.05||1e-9;range={lo:lo-pad,hi:hi+pad}}}
  if(any&&bot-top>=10){
    const Y=v=>bot-(v-range.lo)/(range.hi-range.lo)*(bot-top),ax=g.levels?.length?{step:null,values:g.levels.map(l=>l.v)}:Cvd.ticks(range.lo,range.hi,Math.max(2,Math.floor((bot-top)/28)));
    ctx.save();ctx.beginPath();ctx.rect(0,y0+1,right,y1-y0-1);ctx.clip();
    if(g.levels?.length)for(const l of g.levels)line(0,px(Y(l.v)),right,px(Y(l.v)),l.color,1,[4,4]);
    else if(g.showGrid)for(const v of ax.values)line(0,px(Y(v)),right,px(Y(v)),theme.hgrid,1);
    if(g.zero&&range.lo<0&&range.hi>0){ctx.globalAlpha=.6;line(0,px(Y(0)),right,px(Y(0)),theme.text,1);ctx.globalAlpha=1}
    if(g.bars){const z=Math.max(top,Math.min(bot,Y(0))),w=Math.max(1,Math.min(cw*.7,24));for(const i of seen){const v=g.bars.v[i];if(!finite(v))continue;const yy=Y(v);ctx.fillStyle=g.bars.color(v,i);ctx.fillRect(x(i)-w/2,Math.min(yy,z),w,Math.max(1,Math.abs(yy-z)))}}
    for(const l of g.lines)trace(ctx,seen,l.v,x,Y,l.color,l.width||1.5);
    if(g.hover)line(px(x(g.hover.i)),y0,px(x(g.hover.i)),y1,theme.text,1,[2,4]);
    ctx.restore();
    const main=g.lines[0]?.v||g.bars.v,last=main[g.end],tag=finite(last)&&last>=range.lo&&last<=range.hi?Math.max(top,Math.min(bot,Y(last))):null;
    for(const v of ax.values){const yy=Y(v);if(yy<top-2||yy>bot+2||tag!==null&&Math.abs(yy-tag)<14)continue;text(g.format(v,ax.step),width-6,yy,theme.text,'right',false)}
    if(tag!==null){const c=g.lines[0]?.color||g.bars.color(last,g.end);ctx.fillStyle=c;ctx.fillRect(right+2,tag-8,width-right-3,16);text(g.format(last,null),width-6,tag+.5,'#0b111c','right',true)}
  }else text(g.empty||'',right/2,(top+bot)/2,theme.text,'center',false);
  ctx.globalAlpha=.82;ctx.fillStyle=theme.bg;ctx.fillRect(0,y0+1,right,head-2);ctx.globalAlpha=1;
  let hx=8;const put=(s,color,bold)=>{text(s,hx,y0+head/2+1,color,'left',bold);hx+=ctx.measureText(s).width+10};
  put(g.title,theme.text,true);if(any)for(const r of g.read(g.hover?g.hover.i:g.end))if(hx<right-40)put(r.text,r.color||theme.text,false);
  ctx.restore();
}
// A line through the known values; an unknown one breaks it. A value alone between unknown ones is a dot.
function trace(ctx,seen,v,x,Y,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.beginPath();let on=false;const alone=[];
  seen.forEach((i,k)=>{if(!finite(v[i])){on=false;return}const cx=x(i),cy=Y(v[i]);if(on)ctx.lineTo(cx,cy);else{ctx.moveTo(cx,cy);if(!finite(v[seen[k+1]]))alone.push([cx,cy])}on=true});
  ctx.stroke();ctx.fillStyle=color;for(const [cx,cy]of alone){ctx.beginPath();ctx.arc(cx,cy,2.5,0,Math.PI*2);ctx.fill()}
}
// The area between two lines, for the bands.
function fillBetween(ctx,seen,a,b,x,Y,color){
  let run=[];const flush=()=>{if(run.length>1){ctx.fillStyle=color;ctx.beginPath();run.forEach((i,k)=>k?ctx.lineTo(x(i),Y(a[i])):ctx.moveTo(x(i),Y(a[i])));for(const i of [...run].reverse())ctx.lineTo(x(i),Y(b[i]));ctx.closePath();ctx.fill()}run=[]};
  for(const i of seen)if(finite(a[i])&&finite(b[i]))run.push(i);else flush();
  flush();
}

const api={STANDARD,WEEK,validTf,nearTf,sourceTf,tfName,barStart,aggregate,Bigger,sma,ema,bollinger,rsi,macd,atr,sampled,fitPanes,paint,trace,fillBetween};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.ZafaStudies=api;
})(typeof window!=='undefined'?window:globalThis);
