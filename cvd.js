/* ZAFA Cumulative Volume Delta pane: series, scale and canvas painter.
   Works only on supplied observations (exchange taker volume or recorded trades). A bar without data is a gap, never a zero. */
(function(root){
'use strict';
const finite=Number.isFinite;

// Running delta inside one bar: total, highest and lowest value reached. `state` continues an earlier call when trades are appended.
function intrabar(trades,state){
  const s=state&&state.n<=trades.length?state:{n:0,sum:0,hi:0,lo:0,vol:0};
  for(;s.n<trades.length;s.n++){
    const t=trades[s.n];
    if(!(t.q>0))continue;
    s.sum+=t.side==='buy'?t.q:-t.q;s.vol+=t.q;
    if(s.sum>s.hi)s.hi=s.sum;
    if(s.sum<s.lo)s.lo=s.sum;
  }
  return s;
}

// rows: [{delta|null, hi?, lo?, session?}] -> one CVD candle per row (null where delta is unknown).
// The total restarts at zero when `session` changes. hi/lo are the extremes of the running delta inside the bar.
function series(rows){
  let sum=0,session,started=false;
  return rows.map(r=>{
    if(!r||!finite(r.delta))return null;
    const reset=started&&r.session!==session;
    if(reset)sum=0;
    session=r.session;started=true;
    const open=sum,close=sum+r.delta;sum=close;
    return {open,close,delta:r.delta,reset,
      high:Math.max(open,close,finite(r.hi)?open+r.hi:open),
      low:Math.min(open,close,finite(r.lo)?open+r.lo:open)};
  });
}

function niceStep(span,count){
  const raw=span/Math.max(1,count);
  if(!(raw>0)||!finite(raw))return 1;
  const e=10**Math.floor(Math.log10(raw)),m=raw/e;
  return (m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*e;
}

// Visible range with breathing room; zero is kept in view when the data is already close to it.
function scale(points){
  let lo=Infinity,hi=-Infinity;
  for(const p of points)if(p){lo=Math.min(lo,p.low);hi=Math.max(hi,p.high)}
  if(!finite(lo))return null;
  const span=hi-lo;
  if(lo>0&&lo<span*.35)lo=0;
  if(hi<0&&-hi<span*.35)hi=0;
  const pad=(hi-lo)*.08||Math.max(Math.abs(hi)*.1,1);
  return {lo:lo-pad,hi:hi+pad};
}

// Manual view on top of the automatic range: zoom 1 = automatic, shift moves the centre by a share of the automatic span.
const AUTO=Object.freeze({zoom:1,shift:0});
function applyView(range,view){
  if(!range||!view)return range;
  const span=range.hi-range.lo,mid=(range.lo+range.hi)/2+view.shift*span,half=span/view.zoom/2;
  return {lo:mid-half,hi:mid+half};
}
// `at` = position in the plot that must stay in place, 0 top .. 1 bottom.
function zoomView(view,factor,at=.5){
  const zoom=Math.max(.2,Math.min(25,view.zoom*factor)),u=.5-at;
  return {zoom,shift:moveLimit(view.shift+u/view.zoom-u/zoom)};
}
function panView(view,share){return {zoom:view.zoom,shift:moveLimit(view.shift+share/view.zoom)}}
function moveLimit(v){return Math.max(-1,Math.min(1,v))}

function ticks(lo,hi,count){
  const step=niceStep(hi-lo,count),out=[];
  for(let i=Math.ceil(lo/step-1e-9);i*step<=hi+step*1e-9&&out.length<50;i++)out.push(i===0?0:Number((i*step).toPrecision(12)));
  return {step,values:out};
}

// Short readable quantity: 1.25K, -733, 0.042. `step` fixes the decimals so that axis labels line up.
function format(v,step){
  const a=Math.abs(v),big=Math.max(a,step?step:0),unit=big>=1e6?[1e6,'M']:big>=1e4||a>=1e3?[1e3,'K']:[1,''];
  if(a===0)return '0';
  const x=a/unit[0];
  let d;
  if(step){const s=step/unit[0];d=0;while(d<4&&Math.abs(s*10**d-Math.round(s*10**d))>1e-6)d++}
  else d=unit[1]?2:x>=100?0:x>=10?1:x>=1?2:3;
  const text=x.toFixed(d);
  return (v<0&&Number(text)!==0?'\u2212':'')+text+unit[1];
}
const signed=v=>(v>0?'+':'')+format(v);

function paneHeight(height,wanted,compact){return Math.round(Math.min(wanted,Math.max(0,height*(compact?.26:.6))))}

/* g: {ctx,x:index=>px,cw,y0,y1,width,right,begin,end,points,last,view,grip,theme,up,down,line,style,unit,note,showGrid,hover:{i,y}|null,compact} */
function paint(g){
  const {ctx,x,cw,y0,y1,width,right,points,theme,up,down}=g,font='ui-monospace,monospace',px=n=>Math.round(n)+.5;
  const text=(s,tx,ty,color,align,bold,size)=>{ctx.font=(bold?'700 ':'500 ')+size+'px '+font;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(s,tx,ty)};
  const line=(ax,ay,bx,by,color,w,dash)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.setLineDash(dash||[]);ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();ctx.setLineDash([])};
  const labelSize=g.compact?10:11,head=g.compact?18:24,plotTop=y0+head,plotBottom=y1-4;
  ctx.save();
  ctx.fillStyle=theme.bg;ctx.fillRect(0,y0,width,y1-y0);
  line(0,px(y0),width,px(y0),theme.hgrid,1);

  const visible=[];
  for(let i=g.begin;i<=g.end;i++){const c=x(i);if(points[i]&&c>=-cw&&c<=right+cw)visible.push(i)}
  const range=applyView(scale(visible.map(i=>points[i])),g.view);
  const hovered=g.hover&&points[g.hover.i]?points[g.hover.i]:null,shown=hovered||g.last;

  if(range){
    const Y=v=>plotBottom-(v-range.lo)/(range.hi-range.lo)*(plotBottom-plotTop);
    const axis=ticks(range.lo,range.hi,Math.max(2,Math.floor((plotBottom-plotTop)/30)));
    const tag=g.last?Math.max(plotTop+2,Math.min(plotBottom-7,Y(g.last.close))):null;
    ctx.save();ctx.beginPath();ctx.rect(0,y0+1,right,y1-y0-1);ctx.clip();
    if(g.showGrid)for(const v of axis.values)if(v!==0)line(0,px(Y(v)),right,px(Y(v)),theme.hgrid,1);
    if(g.hover){ctx.globalAlpha=.07;ctx.fillStyle=theme.text;ctx.fillRect(x(g.hover.i)-cw/2,y0,cw,y1-y0);ctx.globalAlpha=1}
    for(const i of visible)if(points[i].reset)line(px(x(i)-cw/2),y0,px(x(i)-cw/2),y1,theme.text,1,[2,4]);
    const zero=Y(0),zeroSeen=zero>=plotTop&&zero<=plotBottom;
    if(zeroSeen){ctx.globalAlpha=.75;line(0,px(zero),right,px(zero),theme.text,1,[5,4]);ctx.globalAlpha=1}

    if(g.style==='candles'){
      const body=Math.max(1,Math.min(cw*.68,cw-1,22));
      for(const i of visible){
        const p=points[i],c=x(i),color=p.close>=p.open?up:down,top=Y(Math.max(p.open,p.close)),h=Math.max(1.5,Math.abs(Y(p.open)-Y(p.close)));
        if(p.high>Math.max(p.open,p.close)||p.low<Math.min(p.open,p.close))line(c,Y(p.high),c,Y(p.low),color,Math.max(1,Math.min(1.5,body*.2)));
        ctx.fillStyle=color;ctx.fillRect(c-body/2,top,body,h);
      }
    }else{
      const runs=[];let run=null;
      for(const i of visible){const p=points[i];if(!run||p.reset||run.at(-1).i!==i-1)runs.push(run=[]);run.push({i,cx:x(i),cy:Y(p.close)})}
      const base=Math.max(plotTop,Math.min(plotBottom,zero));
      for(const [side,a,b]of [[up,y0,zero],[down,zero,y1]]){
        if(b<=y0||a>=y1)continue;
        ctx.save();ctx.beginPath();ctx.rect(0,Math.max(y0,a),right,Math.min(y1,b)-Math.max(y0,a));ctx.clip();
        for(const r of runs){
          if(g.style==='area'){
            const fill=ctx.createLinearGradient(0,side===up?plotTop:plotBottom,0,base);fill.addColorStop(0,side+'66');fill.addColorStop(1,side+'08');
            ctx.beginPath();ctx.moveTo(r[0].cx,base);for(const q of r)ctx.lineTo(q.cx,q.cy);ctx.lineTo(r.at(-1).cx,base);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
          }
          ctx.beginPath();r.forEach((q,k)=>k?ctx.lineTo(q.cx,q.cy):ctx.moveTo(q.cx,q.cy));
          ctx.strokeStyle=side;ctx.lineWidth=g.line;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();
        }
        ctx.restore();
      }
    }
    const pointerInside=g.hover&&finite(g.hover.y)&&g.hover.y>=plotTop&&g.hover.y<=plotBottom;
    if(g.last&&g.last.close>=range.lo&&g.last.close<=range.hi){ctx.globalAlpha=.8;line(0,px(tag),right,px(tag),g.last.close>=0?up:down,1,[1,3]);ctx.globalAlpha=1}
    if(pointerInside)line(0,px(g.hover.y),right,px(g.hover.y),theme.text,1,[3,3]);
    ctx.restore();

    const axisX=width-6;
    for(const v of axis.values){
      const y=Y(v);
      if(y<plotTop+2||y>plotBottom-4||tag!==null&&Math.abs(y-tag)<15||pointerInside&&Math.abs(y-g.hover.y)<15)continue;
      text(format(v,axis.step),axisX,y,theme.text,'right',v===0,labelSize);
    }
    const chip=(y,value,fill,color)=>{ctx.fillStyle=fill;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(right+2,y-9,width-right-3,18,4);else ctx.rect(right+2,y-9,width-right-3,18);ctx.fill();text(format(value),axisX,y+.5,color,'right',true,labelSize)};
    if(tag!==null)chip(tag,g.last.close,g.last.close>=0?up:down,'#0b111c');
    if(pointerInside)chip(g.hover.y,range.lo+(plotBottom-g.hover.y)/(plotBottom-plotTop)*(range.hi-range.lo),theme.text,'#0b111c');
  }else text(g.empty||'Waiting for trades\u2026',right/2,(plotTop+plotBottom)/2,theme.text,'center',false,12);

  // Header: name, value of the hovered bar (or the last one), that bar's own delta, and when the total starts.
  const hy=y0+head/2+1;let hx=8;
  const put=(s,color,bold,gap)=>{text(s,hx,hy,color,'left',bold,labelSize);hx+=ctx.measureText(s).width+gap};
  ctx.globalAlpha=.82;ctx.fillStyle=theme.bg;ctx.fillRect(0,y0+1,right,head-2);ctx.globalAlpha=1;
  put('CVD',theme.text,true,8);
  if(shown){
    put(signed(shown.close)+' '+g.unit,shown.close>=0?up:down,true,14);
    put('\u0394 '+signed(shown.delta),shown.delta>=0?up:down,false,14);
  }
  if(g.note&&!g.compact)put(g.note,theme.text,false,0);
  // Handle on the top edge: drag it to resize the pane.
  ctx.globalAlpha=g.grip?1:.55;ctx.fillStyle=theme.text;ctx.fillRect(Math.round(right/2)-18,y0-(g.grip?2:1),36,g.grip?4:3);
  if(g.grip)ctx.fillRect(0,y0,width,1);
  ctx.globalAlpha=1;
  ctx.restore();
}

const api={AUTO,intrabar,series,scale,applyView,zoomView,panView,niceStep,ticks,format,signed,paneHeight,paint};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.ZafaCvd=api;
})(typeof window!=='undefined'?window:globalThis);
