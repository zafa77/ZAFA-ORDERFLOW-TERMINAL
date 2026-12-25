/* ZAFA order flow drawing: liquidity heatmap, book column beside it, footprint cells and the per-candle strip.
   Drawing and small pure rules only; the data (trades, book samples) comes from terminal.js unchanged. */
(function(){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const MONO='"JetBrains Mono",Consolas,"SF Mono",ui-monospace,monospace';
const PALETTE=[[13,18,38],[17,34,74],[24,62,122],[32,118,160],[74,180,180],[232,214,98],[255,158,44],[255,244,205]];

function rgb(hex){const m=/^#?([0-9a-f]{6})/i.exec(String(hex||''));if(!m)return [148,163,184];const n=parseInt(m[1],16);return [n>>16,n>>8&255,n&255]}
const rgba=(c,a)=>'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';

// ---- Hyperliquid book steps. Prices carry five significant figures and whole numbers are always allowed.
// The wide book is asked for one figure coarser, so its 20 levels a side reach ten times further.
function bookSteps(price){
  if(!(price>0))return null;
  const e=Math.floor(Math.log10(price)+1e-9),wide=price<1e5?4:5;
  return {tick:Number((10**Math.min(0,e-4)).toPrecision(6)),figures:wide,step:Number((10**(e+1-wide)).toPrecision(6))};
}
// A wide bid at P holds orders in [P, P+step), a wide ask at P those in (P-step, P]; rows are keyed by their lower price.
function wideBins(bids,asks,step,unit){
  const out=new Map(),put=(p,q,side)=>{if(!(p>0)||!(q>0))return;const k=Number((p/unit).toPrecision(14)),v=out.get(k)||{buy:0,sell:0};v[side]+=q;out.set(k,v)};
  for(const x of bids||[])put(Math.round(Number(x.px)/step)*step,Number(x.sz),'buy');
  for(const x of asks||[])put((Math.round(Number(x.px)/step)-1)*step,Number(x.sz),'sell');
  return out;
}

// ---- heat scale: 0 = nothing resting there, 1 = at or above the 99th percentile on screen. Small size stays dark.
function heatLevel(q,limits){
  if(!(q>0)||q<limits.low)return 0;
  // with a usual size (ref): the chart's own colour at that size, and only real walls, up to three times larger, go on to white
  if(limits.ref){const x=(q-limits.low)/Math.max(1e-12,limits.ref-limits.low);return x<1?.75*Math.pow(x,1.25):Math.min(1,.75+.125*(x-1))}
  return Math.pow(clamp((q-limits.low)/Math.max(1e-12,limits.high-limits.low),0,1),1.25);
}
// The size that counts as large: three times the average order size per row, without the largest tenth. It comes from the recent book and
// not from what is on screen, so the same wall keeps the same colour at any zoom.
function usualSize(list){const q=list.filter(v=>v>0).sort((a,b)=>a-b);if(!q.length)return 0;const n=Math.max(1,Math.ceil(q.length*.9));let sum=0;for(let i=0;i<n;i++)sum+=q[i];return 3*sum/n}
const lutCache=new Map();
function heatLut(opacity,bg){
  const key=opacity+'|'+bg;let lut=lutCache.get(key);if(lut)return lut;
  const back=rgb(bg);lut=new Uint8ClampedArray(256*3);
  for(let i=0;i<256;i++){const z=i/255*(PALETTE.length-1),k=Math.min(PALETTE.length-2,Math.floor(z)),f=z-k;
    for(let j=0;j<3;j++){const v=PALETTE[k][j]+(PALETTE[k+1][j]-PALETTE[k][j])*f;lut[i*3+j]=back[j]+(v-back[j])*opacity}}
  if(lutCache.size>40)lutCache.clear();lutCache.set(key,lut);return lut;
}
// One colour per side, made from the chart's own buy and sell colours: resting buy orders and resting sell orders are told apart,
// small size stays almost black and only real walls light up.
function sideLut(opacity,bg,color){
  const key='side|'+opacity+'|'+bg+'|'+color;let lut=lutCache.get(key);if(lut)return lut;
  const back=rgb(bg),c=rgb(color),dark=back[0]*.3+back[1]*.59+back[2]*.11<128,mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k),base=mix(back,[0,0,0],dark?.4:.04),end=dark?[255,255,255]:[0,0,0];
  const stops=[[0,base],[.2,mix(base,c,.06)],[.45,mix(base,c,.2)],[.75,c],[1,mix(c,end,.8)]];lut=new Uint8ClampedArray(256*3);
  for(let i=0;i<256;i++){const z=i/255;let k=0;while(k<stops.length-2&&z>stops[k+1][0])k++;const v=mix(stops[k][1],stops[k+1][1],(z-stops[k][0])/(stops[k+1][0]-stops[k][0]));for(let j=0;j<3;j++)lut[i*3+j]=back[j]+(v[j]-back[j])*opacity}
  if(lutCache.size>40)lutCache.clear();lutCache.set(key,lut);return lut;
}
const heatCss=(level,lut)=>{const i=Math.round(clamp(level,0,1)*255)*3;return 'rgb('+lut[i]+','+lut[i+1]+','+lut[i+2]+')'};

let sheet=null,sheetCtx=null;
// cells: [{start,end,bins}] in time order. One column of pixels per screen pixel, one row per price group.
// Inside the recorded price range an empty row is painted as "no size"; outside it nothing is known, so nothing is painted.
function drawHeat(ctx,o){
  const {cells,limits,group,minP,maxP,tx,Y,top,bottom,right,opacity,bg}=o,cols=[],rows=Math.round((maxP-minP)/group);
  if(!cells.length||rows<1||rows>4000||right<2)return cols;
  const w=Math.ceil(right),sides=o.up&&o.down,lutB=sides?sideLut(opacity,bg,o.up):heatLut(opacity,bg),lutS=sides?sideLut(opacity,bg,o.down):lutB;
  if(!sheet){sheet=document.createElement('canvas');sheetCtx=sheet.getContext('2d')}
  if(sheet.width!==w||sheet.height!==rows){sheet.width=w;sheet.height=rows}
  const image=sheetCtx.createImageData(w,rows),d=image.data;
  for(const c of cells){
    const x1=clamp(Math.round(tx(c.start)),0,w),x2=clamp(Math.round(tx(c.end)),0,w);if(x2<=x1)continue;
    let lo=Infinity,hi=-Infinity;const levels=new Map(),sold=new Set();let turn=-Infinity;
    for(const [p,v]of c.bins){const r=Math.round((p-minP)/group);if(r<0||r>=rows)continue;lo=Math.min(lo,r);hi=Math.max(hi,r);if(v.sell>v.buy){sold.add(r);turn=Math.min(turn,r)}levels.set(r,heatLevel(v.buy+v.sell,limits))}
    if(hi<lo)continue;
    cols.push({x1,x2,cell:c});
    for(let r=lo;r<=hi;r++){const lut=levels.has(r)?sold.has(r)?lutS:lutB:r>=turn?lutS:lutB,k=Math.round((levels.get(r)||0)*255)*3;let i=((rows-1-r)*w+x1)*4;for(let x=x1;x<x2;x++,i+=4){d[i]=lut[k];d[i+1]=lut[k+1];d[i+2]=lut[k+2];d[i+3]=255}}
  }
  sheetCtx.putImageData(image,0,0);
  const y1=Y(maxP),y2=Y(minP),rh=(y2-y1)/rows;
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(sheet,0,y1,w,y2-y1);
  if(rh>=7&&!sides){ctx.fillStyle='rgba(6,9,20,.38)';for(let r=0;r<=rows;r++){const y=Math.round(y1+r*rh);if(y>=top&&y<=bottom)ctx.fillRect(0,y,w,1)}}
  ctx.restore();return cols;
}
function heatAt(cols,group,mx,my,price){
  const c=cols.find(v=>mx>=v.x1&&mx<v.x2);if(!c)return null;
  const p=Number((Math.floor(price(my)/group+1e-8)*group).toPrecision(14));
  for(const [k,q]of c.cell.bins)if(Math.abs(k-p)<group*1e-4)return {p,group,q,start:c.cell.start,end:c.cell.end};
  return null;
}

// ---- executed trades on the heatmap: one circle per side and time slice, only the largest ones
function tradeDots(trades,sliceMs,most){
  const out=[],open={buy:null,sell:null};
  for(const t of trades){const slot=Math.floor(t.t/sliceMs);let g=open[t.side];if(!g||g.slot!==slot){g=open[t.side]={slot,side:t.side,q:0,pq:0,t:0};out.push(g)}g.q+=t.q;g.pq+=t.p*t.q;g.t+=t.t*t.q}
  const dots=out.filter(g=>g.q>0).map(g=>({side:g.side,q:g.q,p:g.pq/g.q,t:g.t/g.q})),sizes=dots.map(g=>g.q).sort((a,b)=>b-a),cut=sizes[Math.min(sizes.length-1,most)]||0;
  return {dots:dots.filter(g=>g.q>=cut),max:sizes[0]||0};
}
// ---- big orders. A buyer or seller who takes several resting orders at once shows up as several trades: they are joined into one.
// Trades with the same exchange transaction (h, Hyperliquid) are one order for certain. Without it, trades of the same side that follow
// each other within windowMs are joined and marked as an estimate.
function orders(trades,windowMs){
  const out=[],byHash=new Map(),open={buy:null,sell:null};
  for(const t of trades){if(!(t.q>0))continue;let g;
    if(t.h){const k=t.side+t.h;g=byHash.get(k);if(g&&t.t!==g.start)g=null;if(!g){g={sure:true};byHash.set(k,g)}}
    else{g=open[t.side];if(!g||t.t-g.start>windowMs)g=open[t.side]={sure:false}}
    if(!g.n){g.side=t.side;g.start=t.t;g.q=g.pq=g.n=0;g.low=Infinity;g.high=-Infinity;out.push(g)}
    g.q+=t.q;g.pq+=t.p*t.q;g.n++;g.end=t.t;g.low=Math.min(g.low,t.p);g.high=Math.max(g.high,t.p)}
  for(const g of out)g.p=g.pq/g.q;return out;
}
const NICE=[1,2,5];
// The next round size up (dir 1) or down (dir -1): 1, 2, 5, 10, 20, 50 ...
function niceSize(v,dir){
  if(!(v>0))return 0;const e=Math.floor(Math.log10(v)+1e-9),all=[];for(let k=e-1;k<=e+1;k++)for(const n of NICE)all.push(Number((n*10**k).toPrecision(3)));
  return dir>0?all.find(x=>x>v*(1+1e-9)):dir<0?all.findLast(x=>x<v*(1-1e-9)):all.find(x=>x>=v*(1-1e-9));
}
// Automatic minimum: the smallest round size that leaves at most "most" circles.
function autoMinimum(list,most,whole){
  const q=list.map(g=>g.q).sort((a,b)=>b-a);if(!q.length)return 0;
  let v=niceSize(q[Math.min(q.length-1,most)],0);for(let i=0;i<30&&q.filter(x=>x>=v).length>most;i++)v=niceSize(v,1);
  while(v>q[0]&&niceSize(v,-1)>0)v=niceSize(v,-1);return whole?Math.max(1,v):v;
}
// Circles for the orders of at least "min": area follows the size (the smallest ones are only as large as their number), the size is written inside. Returns them with their place on screen.
function drawOrders(ctx,o){
  const {list,min,tx,Y,right,top,bottom,up,down,label}=o,big=[];let max=0;
  for(const g of list){if(g.q<min)continue;const x=tx(g.start),y=Y(g.p);if(x<-24||x>right+24||y<top-24||y>bottom+24)continue;max=Math.max(max,g.q);big.push({g,x,y})}
  if(o.full>0)max=o.full;big.sort((a,b)=>b.g.q-a.g.q);const shown=big.slice(0,500),R=o.radius||24,few=shown.length<=60;ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  for(const v of shown){const c=rgb(v.g.side==='buy'?up:down),text=label(v.g.q);let r=clamp(R*Math.sqrt(v.g.q/max),3,R);ctx.font='700 '+(r>=17?12:10)+'px '+MONO;const need=ctx.measureText(text).width/2+3;if(few&&need<=13)r=Math.max(r,need);v.r=r;
    ctx.beginPath();ctx.arc(v.x,v.y,r,0,7);ctx.fillStyle=rgba(c,.88);ctx.fill();ctx.strokeStyle='rgba(5,7,14,.95)';ctx.lineWidth=1.5;ctx.stroke();
    if(r>=need-.5){ctx.fillStyle=c[0]*.3+c[1]*.59+c[2]*.11>105?'#070A12':'#FFFFFF';ctx.fillText(text,v.x,v.y+.5)}}
  ctx.restore();return shown;
}
// ---- what really traded at each price while the map was open, buys and sells side by side, in a column beside the book
function tradedRows(trades,group){
  const out=new Map();for(const t of trades){const k=Number((Math.floor(t.p/group+1e-8)*group).toPrecision(14)),v=out.get(k)||{buy:0,sell:0};v[t.side]+=t.q;out.set(k,v)}return out;
}
function drawTraded(ctx,o){
  const {rows,group,Y,top,bottom,x,width,up,down,bg,name}=o;let max=0;for(const [p,v]of rows)if(Y(p)>top&&Y(p+group)<bottom)max=Math.max(max,v.buy+v.sell);
  ctx.save();ctx.fillStyle=bg;ctx.fillRect(x,top,width,bottom-top);ctx.fillStyle='rgba(148,163,184,.28)';ctx.fillRect(x,top,1,bottom-top);const rh=Y(0)-Y(group),h=Math.max(1,rh-1),end=x+width-1;
  if(max)for(const [p,v]of rows){const y=Y(p+group);if(y+rh<top||y>bottom)continue;const w=Math.max(1,(width-4)*(v.buy+v.sell)/max),b=w*v.buy/(v.buy+v.sell),full=v.buy+v.sell===max;ctx.fillStyle=rgba(rgb(up),full?.95:.6);ctx.fillRect(end-b,y+.5,b,h);ctx.fillStyle=rgba(rgb(down),full?.95:.6);ctx.fillRect(end-w,y+.5,w-b,h)}
  if(name){ctx.font='600 9px '+MONO;ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText(name).width;if(w<width-2){ctx.fillStyle=bg;ctx.fillRect(x+1,top,width-1,13);ctx.fillStyle='#8D97B2';ctx.fillText(name,x+width/2,top+7)}}
  ctx.restore();
}
function drawCross(ctx,o){const {x,y,right,top,bottom}=o;ctx.save();ctx.strokeStyle='rgba(226,232,240,.55)';ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.beginPath();const a=Math.round(x)+.5,b=Math.round(y)+.5;ctx.moveTo(a,top);ctx.lineTo(a,bottom);ctx.moveTo(0,b);ctx.lineTo(right,b);ctx.stroke();ctx.restore()}
function drawTrades(ctx,o){
  const {trades,tx,Y,right,up,down,label}=o;if(!trades.length)return;
  const path=()=>{ctx.beginPath();let y=null;const stride=Math.max(1,Math.ceil(trades.length/6000));for(let i=0;i<trades.length;i+=stride){const x=tx(trades[i].t),n=Y(trades[i].p);if(y===null)ctx.moveTo(x,n);else{ctx.lineTo(x,y);ctx.lineTo(x,n)}y=n}ctx.stroke()};
  ctx.save();ctx.lineJoin='round';ctx.strokeStyle='rgba(6,9,20,.75)';ctx.lineWidth=4;path();ctx.strokeStyle='#F4F7FB';ctx.lineWidth=1.4;path();
  if(o.dots){const px=Math.max(1e-9,(tx(trades.at(-1).t)-tx(trades[0].t))/Math.max(1,trades.at(-1).t-trades[0].t)),set=tradeDots(trades,Math.max(250,14/px),Math.round(right/40));
    const names=[];for(const g of set.dots.sort((a,b)=>b.q-a.q)){const r=clamp(20*Math.sqrt(g.q/set.max),2.5,20),x=tx(g.t),y=Y(g.p),c=rgb(g.side==='buy'?up:down);ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle=rgba(c,.8);ctx.fill();ctx.strokeStyle='rgba(6,9,20,.85)';ctx.lineWidth=1.2;ctx.stroke();
if(r>=11)names.push([label(g.q),x,y,r])}
    ctx.textAlign='center';ctx.textBaseline='middle';for(const [t,x,y,r]of names){ctx.font='700 '+(r>=15?11:10)+'px '+MONO;if(ctx.measureText(t).width>r*2-3)continue;ctx.lineWidth=3;ctx.strokeStyle='rgba(6,9,20,.8)';ctx.strokeText(t,x,y+.5);ctx.fillStyle='#FFFFFF';ctx.fillText(t,x,y+.5)}}
  ctx.restore();
}

// ---- the book right now, beside the price scale, in the same rows and scale as the map
function drawBook(ctx,o){
  const {bins,limits,group,Y,top,bottom,right,width,up,down,bg,label}=o,x0=right-width;
  ctx.save();ctx.fillStyle=bg;ctx.fillRect(x0,top,width,bottom-top);ctx.fillStyle='rgba(148,163,184,.28)';ctx.fillRect(x0,top,1,bottom-top);
  const rh=Y(0)-Y(group),size=rh>=11?Math.min(11,Math.floor(rh-1)):0;ctx.textBaseline='middle';ctx.textAlign='right';
  for(const [p,v]of bins){const y=Y(p+group);if(y+rh<top||y>bottom)continue;const total=v.buy+v.sell,w=Math.max(1,(width-4)*heatLevel(total,limits)),b=total?w*v.buy/total:0,h=Math.max(1,rh-1);
    ctx.fillStyle=rgba(rgb(up),.5);ctx.fillRect(right-b,y+.5,b,h);ctx.fillStyle=rgba(rgb(down),.5);ctx.fillRect(right-w,y+.5,w-b,h);
    if(size){const strong=total>=limits.high*.6;ctx.font=(strong?'700 ':'500 ')+size+'px '+MONO;ctx.fillStyle=strong?'#FFFFFF':'#BFC8D8';ctx.fillText(label(total),right-5,y+rh/2+.5)}}
  ctx.restore();
}
function drawLegend(ctx,o){
  const {x,y,limits,opacity,bg,label,unit}=o,sides=o.up&&o.down,luts=sides?[sideLut(opacity,bg,o.down),sideLut(opacity,bg,o.up)]:[heatLut(opacity,bg)],w=112;ctx.save();ctx.font='500 10px '+MONO;ctx.textBaseline='middle';const a=label(limits.low),b=label(limits.high)+'+ '+unit,wa=ctx.measureText(a).width,wb=ctx.measureText(b).width;
  ctx.fillStyle='rgba(8,12,24,.82)';ctx.fillRect(x,y-10,w+wa+wb+28,20);for(let i=0;i<w;i++){luts.forEach((lut,n)=>{ctx.fillStyle=heatCss(i/(w-1),lut);ctx.fillRect(x+wa+14+i,y-4+n*4.5,1,8/luts.length-(sides?.5:0))})}
  ctx.fillStyle='#BFC8D8';ctx.textAlign='left';ctx.fillText(a,x+7,y+.5);ctx.fillText(b,x+wa+w+21,y+.5);ctx.restore();
}

// ---- footprint: one candle's price rows
function footColumn(cw){const candle=clamp(Math.round(cw*.07),3,8),gap=cw>=60?5:2,x=-cw/2+gap+candle/2,left=x+candle/2+gap;return {candle,x,left,width:Math.max(1,cw/2-gap-left)}}
// Full width of a candle's bars: its largest side, unless one print dwarfs the rest; then that one saturates and the others stay readable.
function barScale(levels,max){const q=[];for(const v of levels.values())q.push(v.buy,v.sell);q.sort((a,b)=>b-a);return q.length>7&&q[3]>0?Math.min(max,q[3]*2.5):max}
// Short text for a size too small for the usual formats, so that a blank cell never stands for a real trade.
function tiny(v){return !(v>0)?'':v>=.005&&v<1?v.toFixed(2).slice(1):v<.005?'~0':''}
function drawFootprint(ctx,o){
  const {levels,group,rh,Y,top,bottom,left,width,fp,max,peak,area,imbalance,up,down,layout,value}=o,fit=(v,w,f)=>o.fit(v,w,f)||tiny(Math.abs(v)),height=group/500*rh,profile=fp.mode!=='numbers',texts=fp.mode!=='profile',two=fp.type==='bidask',U=rgb(up),D=rgb(down),mid=left+width/2,half=width/2,font=layout?.font||0;
  let hiY=Infinity,loY=-Infinity;const rows=[];
  for(const [p,v]of levels){const y=Y((p+group)/500);if(y+height<top||y>bottom)continue;rows.push({p,v,y});hiY=Math.min(hiY,y);loY=Math.max(loY,y+height)}
  if(!rows.length)return rows;
  ctx.save();ctx.textBaseline='middle';
  const face=(bold)=>(bold?'700 ':'500 ')+font+'px '+MONO;
  // rows between the high and the low stay visible as rows even where nothing traded; profile modes keep a clean background
  if(profile&&texts&&two&&width>=24&&height>=4){ctx.fillStyle='rgba(148,163,184,.07)';for(let i=0,n=Math.min(2000,Math.round((loY-hiY)/height));i<n;i++)ctx.fillRect(left,hiY+i*height+.5,width,Math.max(1,height-1))}
  for(const {p,v,y}of rows){
    const h=Math.max(1,height-1),yy=y+.5,val=value(v),out=area&&(p<area.val||p>area.vah),a=fp.opacity*(out?.55:1),buyIm=!!imbalance?.asks.has(p),sellIm=!!imbalance?.bids.has(p);
    if(two){const s=clamp(v.sell/max,0,1),b=clamp(v.buy/max,0,1);
      if(profile){ctx.fillStyle=rgba(D,(a*(sellIm?.95:.5)).toFixed(3));ctx.fillRect(mid-half*s,yy,half*s,h);ctx.fillStyle=rgba(U,(a*(buyIm?.95:.5)).toFixed(3));ctx.fillRect(mid,yy,half*b,h)}
      else{ctx.fillStyle=rgba(D,(a*(sellIm?.8:.06+.44*s)).toFixed(3));ctx.fillRect(left,yy,half-.5,h);ctx.fillStyle=rgba(U,(a*(buyIm?.8:.06+.44*b)).toFixed(3));ctx.fillRect(mid+.5,yy,half-.5,h)}
    }else{const c=fp.type==='volume'?[96,146,214]:fp.type==='buy'?U:fp.type==='sell'?D:v.buy>=v.sell?U:D,q=clamp(Math.abs(val)/max,0,1);ctx.fillStyle=rgba(c,(a*(profile?.6:.08+.5*q)).toFixed(3));ctx.fillRect(left,yy,profile?width*q:width,h)}
    if(texts&&layout){const strong=q=>'rgba(236,241,248,'+(.5+.5*Math.sqrt(clamp(q/max,0,1))).toFixed(2)+')',put=(s,x,align,color,bold)=>{if(!s)return;ctx.font=face(bold);ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(s,x,y+height/2+.5)};
      if(layout.kind==='wide'){put(fit(v.sell,half-8,font),mid-6,'right',sellIm?'#FFFFFF':strong(v.sell),sellIm);put(fit(v.buy,half-8,font),mid+6,'left',buyIm?'#FFFFFF':strong(v.buy),buyIm)}
      else if(layout.kind==='stack'){ctx.font=face(false);ctx.textAlign='center';ctx.fillStyle=rgba(D.map(c=>Math.round(c+(255-c)*.45)),1);ctx.fillText(fit(v.sell,width-2,font),mid,y+height/2-font*.52);ctx.fillStyle=rgba(U.map(c=>Math.round(c+(255-c)*.45)),1);ctx.fillText(fit(v.buy,width-2,font),mid,y+height/2+font*.56)}
      else put(fit(val,width-4,font),mid,'center',strong(Math.abs(val)),false)}
  }
  if(two&&width>=24){ctx.fillStyle='rgba(226,232,240,.22)';ctx.fillRect(Math.round(mid),hiY,1,loY-hiY)}
  for(const {p,y}of rows){const h=Math.max(1,height-1);if(imbalance?.stackBid.has(p)){ctx.fillStyle=down;ctx.fillRect(left-3,y,2,height)}if(imbalance?.stackAsk.has(p)){ctx.fillStyle=up;ctx.fillRect(left+width+1,y,2,height)}
    if(fp.poc&&p===peak&&width>=8){ctx.strokeStyle='#F6C343';ctx.lineWidth=1.25;ctx.strokeRect(left+.5,y+.5,width-1,h)}}
  if(area&&width>=24){ctx.fillStyle='rgba(114,182,255,.8)';const a=Y((area.vah+group)/500),b=Y(area.val/500);ctx.fillRect(left,a,width,1);ctx.fillRect(left,b,width,1)}
  ctx.restore();return rows;
}
// ---- delta and volume of each candle, in their own strip under the chart
function drawStrip(ctx,o){
  const {items,y,height,right,bg,line,up,down,label,names}=o,row=height/2;ctx.save();ctx.beginPath();ctx.rect(0,y,right,height);ctx.clip();ctx.fillStyle=bg;ctx.fillRect(0,y,right,height);ctx.fillStyle=line;ctx.fillRect(0,y,right,1);
  let md=1e-12,mv=1e-12;for(const v of items){md=Math.max(md,Math.abs(v.delta));mv=Math.max(mv,v.volume)}ctx.textBaseline='middle';ctx.textAlign='center';
  for(const v of items){const w=v.width-4,x=v.x-w/2,c=v.delta>=0?up:down;ctx.fillStyle=rgba(rgb(c),(.14+.56*Math.abs(v.delta)/md).toFixed(3));ctx.fillRect(x,y+2,w,row-2);ctx.fillStyle='rgba(148,163,184,'+(.07+.25*v.volume/mv).toFixed(3)+')';ctx.fillRect(x,y+row+1,w,row-2);
    const say=(s,yy,bold,color)=>{ctx.font=(bold?'700 ':'500 ')+'11px '+MONO;if(ctx.measureText(s).width>w-2)return;ctx.fillStyle=color;ctx.fillText(s,v.x,yy)};say((v.partial?'~':'')+(v.delta>0?'+':'')+label(v.delta),y+1+row/2,true,'#F4F7FB');say(label(v.volume),y+row+row/2+.5,false,'#C4CDDB')}
  if(names){ctx.textAlign='left';ctx.font='600 10px '+MONO;for(const [s,yy]of [[names[0],y+1+row/2],[names[1],y+row+row/2+.5]]){const w=ctx.measureText(s).width;ctx.fillStyle=bg;ctx.fillRect(0,yy-row/2+1,w+12,row-1);ctx.fillStyle='#8D97B2';ctx.fillText(s,6,yy)}}
  ctx.restore();
}
// ---- the card next to the pointer
function drawCard(ctx,o){
  const {x,y,lines,right,top,bottom}=o;ctx.save();ctx.font='500 11px '+MONO;let a=0,b=0;for(const [k,v]of lines){a=Math.max(a,ctx.measureText(k).width);b=Math.max(b,ctx.measureText(v).width)}
  const w=a+b+34,h=lines.length*17+12,xx=x+16+w>right?Math.max(2,x-16-w):x+16,yy=clamp(y+14,top+2,Math.max(top+2,bottom-h-2));
  ctx.fillStyle='rgba(9,13,26,.95)';ctx.strokeStyle='rgba(148,163,184,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(xx+.5,yy+.5,w,h,6);ctx.fill();ctx.stroke();ctx.textBaseline='middle';
  lines.forEach(([k,v,c],i)=>{const ly=yy+15+i*17;ctx.textAlign='left';ctx.fillStyle='#8D97B2';ctx.fillText(k,xx+10,ly);ctx.textAlign='right';ctx.fillStyle=c||'#EEF1F8';ctx.fillText(v,xx+w-10,ly)});ctx.restore();
}
const api={usualSize,bookSteps,barScale,tiny,wideBins,heatLevel,heatLut,heatAt,tradeDots,footColumn,drawHeat,drawTrades,sideLut,orders,niceSize,autoMinimum,drawOrders,tradedRows,drawTraded,drawCross,drawBook,drawLegend,drawFootprint,drawStrip,drawCard};
if(typeof window!=='undefined')window.ZafaFlowRender=api;if(typeof globalThis!=='undefined')globalThis.ZafaFlowRender=api;
})();
