// The chart screen on "How it works": footprint, liquidity heatmap and an order on the chart, drawn from one simulated market.
// Colours and rules (point of control, 3:1 diagonal imbalance, heat scale) are the platform's own. Nothing here is market data.
// It rests as a still picture and runs only under the pointer or after Run.
(()=>{'use strict';
const cv=document.getElementById('scCanvas');if(!cv)return;
const g=cv.getContext('2d'),$=id=>document.getElementById(id),tr=(e,r)=>window.ZafaI18n?ZafaI18n.tr(e,r):e;
const TEAL='#4FD1C5',CORAL='#FF6B5A',GOLD='#F6C343',INK='#EEF1F8',MUTED='#8D97B2',GRID='#1A2035',BG='#0B0F1C',MONO='"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace';
const HEAT=[[14,21,49],[22,37,85],[27,68,132],[35,131,170],[81,183,185],[233,218,100],[255,166,49],[255,243,188]];
const cl=(x,a,b)=>Math.max(a,Math.min(b,x)),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let seed=179;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},gauss=()=>Math.sqrt(-2*Math.log(rnd()+1e-9))*Math.cos(6.2832*rnd());
// ---- the market: prices are whole ticks above BASE, one step is a quarter of a second, one bar is a minute
const TICK=.25,BASE=24000,N=1200,STEP=.25,BAR=60,KEEP=1700,T0=15*3600+31*60;
const px=p=>(BASE+p*TICK).toFixed(2),clock=(t,sec)=>{t=Math.round(T0+t);const h=Math.floor(t/3600)%24,m=Math.floor(t/60)%60,z=v=>String(v).padStart(2,'0');return z(h)+':'+z(m)+(sec?':'+z(t%60):'')};
const own=Float32Array.from({length:N},(_,p)=>(12+46*rnd()*rnd())*(p%20===0?2.3:p%4===0?1.35:1)),book=Float32Array.from(own);
let time=0,bid=600,push=0,walls=[],bars=[],secs=[],prints=[];
function wall(){const up=rnd()<.5,big=rnd()<.2,d=4+Math.floor(rnd()*34);walls.push({p:cl(up?bid+1+d:bid-d,5,N-5),q:big?220+rnd()*300:40+rnd()*120,from:time,to:time+(big?60+rnd()*300:15+rnd()*150)})}
function trade(buy,q){const p=buy?bid+1:bid,b=bars[bars.length-1];let v=b.lv.get(p);if(!v)b.lv.set(p,v=[0,0]);v[buy?1:0]+=q;b.vol+=q;b.d+=buy?q:-q;b.c=p;b.h=Math.max(b.h,p);b.l=Math.min(b.l,p);
  const s=secs[secs.length-1];s.c=p;s.h=Math.max(s.h,p);s.l=Math.min(s.l,p);if(buy)s.b+=q;else s.s+=q;
  const last=prints[prints.length-1];if(last&&last.buy===buy&&time-last.t<=.5&&Math.abs(last.p-p)<=1)last.q+=q;else prints.push({t:time,p,q,buy});
  book[p]-=q;if(book[p]<=0){for(const w of walls)if(w.p===p)w.to=time;book[p]=4+rnd()*8;bid+=buy?1:-1}}
function step(){if(time%BAR===0){const o=bars.length?bars[bars.length-1].c:bid;bars.push({t:time,o,h:o,l:o,c:o,vol:0,d:0,lv:new Map()});if(bars.length>40)bars.shift()}
  if(time%1===0){const o=secs.length?secs[secs.length-1].c:bid;secs.push({t:time,o,h:o,l:o,c:o,b:0,s:0,bid,book:Uint16Array.from(book)});if(secs.length>KEEP)secs.shift();while(prints.length&&prints[0].t<time-KEEP)prints.shift()}
  push=push*.988+gauss()*.036-(bid-600)*.00004;for(let i=0;i<2;i++){const p=cl(bid-60+Math.floor(rnd()*120),0,N-1);own[p]=(8+62*rnd()*rnd())*(p%20===0?2.2:p%4===0?1.4:1)}for(const w of walls){if(rnd()<.05)w.q=Math.min(620,w.q*(.86+.28*rnd()));if(Math.abs(w.p-bid)<4&&rnd()<.035)w.to=time}
  walls=walls.filter(w=>w.to>time&&w.q>20);while(walls.length<30)wall();
  const n=rnd()<.7?1+Math.floor(rnd()*3):0;for(let i=0;i<n;i++)trade(rnd()<cl(.5+push,.15,.85),Math.max(1,Math.round(Math.exp(1.1+gauss()*.95)*(rnd()<.006?9:1))));
  for(let p=Math.max(0,bid-90);p<Math.min(N,bid+91);p++){const d=p>bid?p-bid-1:bid-p;let want=own[p]*(.22+.78*Math.min(1,d/8));for(const w of walls)if(w.p===p)want+=w.q*Math.min(1,(time-w.from)/3)*(d<1?.55:1);book[p]+=(want*(.9+.2*rnd())-book[p])*(want>book[p]?.16:.3)}
  time+=STEP}
for(let i=0;i<28*BAR/STEP+140;i++)step();
// ---- drawing
let W=0,H=0,mode='foot',mid=0,mouse=null,order=null,drag=null;
const text=(s,x,y,c,z=12,a='left',w=500)=>{g.font=w+' '+z+'px '+MONO;g.textAlign=a;g.textBaseline='middle';g.fillStyle=c;g.fillText(s,x,y)};
const line=(x1,y1,x2,y2,c,w=1,d=[])=>{g.strokeStyle=c;g.lineWidth=w;g.setLineDash(d);g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();g.setLineDash([])};
const tag=(s,y,bg,fg,x,w)=>{w=Math.min(w,W-x);g.fillStyle=bg;g.beginPath();g.roundRect(x,y-10,w,20,4);g.fill();text(s,x+w/2,y+.5,fg,12,'center',700)};
const heat=(q,a=1)=>{const z=cl(q,0,1)*(HEAT.length-1),i=Math.min(HEAT.length-2,Math.floor(z)),f=z-i;return HEAT[i].map((v,j)=>[11,15,28][j]*(1-a)+(v+(HEAT[i+1][j]-v)*f)*a)};
const narrow=()=>W<620,AX=()=>narrow()?72:78;
let view={};
let first=true;
function scale(rowH,bottom,span,keep=[]){const top=0,rows=(bottom-top)/rowH;let lo=bid,hi=bid;for(let i=secs.length-1;i>=0&&i>=secs.length-span;i--){lo=Math.min(lo,secs[i].l);hi=Math.max(hi,secs[i].h)}
  for(const p of keep){lo=Math.min(lo,p);hi=Math.max(hi,p)}if(keep.length&&hi-lo>rows*.9){lo=Math.min(bid,...keep);hi=Math.max(bid,...keep)}
  const want=cl((lo+hi)/2,bid-rows*.36,bid+rows*.36);mid=first?want:mid+(want-mid)*.05;first=false;const Y=p=>top+(bottom-top)/2-(p-mid)*rowH;view={Y,rowH,top,bottom,right:W-AX(),P:y=>Math.round(mid-(y-top-(bottom-top)/2)/rowH)};return view}
function axis(v,every,busy=[]){busy=[secs[secs.length-1].c,...busy].map(v.Y);for(let p=v.P(v.bottom);p<=v.P(v.top);p++)if(p%every===0){const y=v.Y(p);if(y>8&&y<v.bottom-6&&busy.every(b=>Math.abs(b-y)>17)){text(px(p),W-10,y,MUTED,narrow()?11:12,'right')}}}
function grid(v,every){for(let p=v.P(v.bottom);p<=v.P(v.top);p++)if(p%every===0){const y=Math.round(v.Y(p))+.5;line(0,y,v.right,y,GRID)}}
function lastPrice(v){const s=secs[secs.length-1],up=s.c>=bars[bars.length-1].o,y=v.Y(s.c);line(0,y,v.right,y,'rgba(246,195,67,.55)',1,[4,4]);tag(px(s.c),y,up?TEAL:CORAL,'#0B0F1C',v.right+3,AX()-6)}
function cross(v){if(!mouse||drag||mouse.x>v.right||mouse.y>v.bottom)return;line(0,mouse.y,v.right,mouse.y,'rgba(238,241,248,.35)',1,[3,3]);line(mouse.x,0,mouse.x,v.bottom,'rgba(238,241,248,.35)',1,[3,3]);tag(px(v.P(mouse.y)),mouse.y,'#2F3854',INK,v.right+3,AX()-6)}
const poc=lv=>{let b=null,m=-1;for(const [p,v] of lv)if(v[0]+v[1]>m){m=v[0]+v[1];b=p}return b};
function foot(){const foot=74,rowH=narrow()?15:15.5,v=scale(rowH,H-foot,narrow()?170:460),{Y,right,bottom}=v,bw=narrow()?112:122,prof=narrow()?0:96;grid(v,4);
  g.save();g.beginPath();g.rect(0,0,right,bottom);g.clip();
  const n=Math.ceil((right-prof)/bw),show=bars.slice(-n),x0=right-8-show.length*bw;
  show.forEach((b,i)=>{const x=x0+i*bw,up=b.c>=b.o,k=up?TEAL:CORAL,cx=x+7,m=x+14+(bw-20)/2,half=(bw-20)/2,pc=poc(b.lv);let lim=1;for(const c of b.lv.values())lim=Math.max(lim,c[0],c[1]);
    line(cx,Y(b.h)-rowH/2,cx,Y(b.l)+rowH/2,k,1.5);g.fillStyle=k;g.fillRect(cx-3,Y(Math.max(b.o,b.c))-rowH/2+1,6,(Math.abs(b.c-b.o)+1)*rowH-2);
    for(const [p,c] of b.lv){const y=Y(p);if(y<-rowH||y>bottom+rowH)continue;const lo=b.lv.get(p-1),hi=b.lv.get(p+1),buyIm=lo&&c[1]>=12&&c[1]>=3*Math.max(1,lo[0]),sellIm=hi&&c[0]>=12&&c[0]>=3*Math.max(1,hi[1]);
      const a=half*Math.min(1,c[0]/lim),e=half*Math.min(1,c[1]/lim);g.fillStyle=`rgba(189,63,96,${sellIm?.85:.42})`;g.fillRect(m-a,y-rowH/2+.5,a,rowH-1);g.fillStyle=`rgba(34,159,124,${buyIm?.85:.42})`;g.fillRect(m,y-rowH/2+.5,e,rowH-1);
      text(c[0],m-7,y+.5,sellIm?'#FFFFFF':'#E3B6C2',12,'right',sellIm?800:500);text(c[1],m+7,y+.5,buyIm?'#FFFFFF':'#A9DCCB',12,'left',buyIm?800:500);
      if(p===pc){g.strokeStyle=GOLD;g.lineWidth=1.5;g.strokeRect(m-half,y-rowH/2+.5,half*2,rowH-1)}}
    line(m,Y(b.h)-rowH/2,m,Y(b.l)+rowH/2,'rgba(238,241,248,.16)')});
  if(prof){const all=new Map();for(const b of bars)for(const [p,c] of b.lv){const o=all.get(p)||[0,0];o[0]+=c[0];o[1]+=c[1];all.set(p,o)}const pc=poc(all),mx=all.get(pc)[0]+all.get(pc)[1];g.fillStyle=BG;g.fillRect(0,0,prof,bottom);
    for(const [p,c] of all){const w=(prof-10)*(c[0]+c[1])/mx,s=w*c[0]/(c[0]+c[1]),y=Y(p)-rowH/2+.5;g.fillStyle=p===pc?GOLD:'#5B658C';g.globalAlpha=p===pc?1:.75;g.fillRect(0,y,w,rowH-1);g.globalAlpha=1}line(prof,0,prof,bottom,GRID)}
  g.restore();axis(v,4);lastPrice(v);
  g.fillStyle=BG;g.fillRect(0,bottom,W,foot);line(0,bottom+.5,W,bottom+.5,'#262C42');
  g.save();g.beginPath();g.rect(prof,bottom,right-prof,foot);g.clip();const md=Math.max(...show.map(b=>Math.abs(b.d)),1);
  show.forEach((b,i)=>{const x=x0+i*bw,k=b.d>=0?'34,159,124':'189,63,96';g.fillStyle=`rgba(${k},${(.18+.6*Math.abs(b.d)/md).toFixed(2)})`;g.fillRect(x+4,bottom+5,bw-8,20);text((b.d>0?'+':'')+b.d,x+bw/2,bottom+15.5,INK,12,'center',700);text(b.vol,x+bw/2,bottom+37,'#C9CFDD',12,'center');text(clock(b.t),x+bw/2,bottom+60,MUTED,12,'center')});g.restore();
  text('Delta',prof?10:W-10,bottom+15.5,MUTED,12,prof?'left':'right');text(tr('Volume','Volum'),prof?10:W-10,bottom+37,MUTED,12,prof?'left':'right');cross(v)}
const off=document.createElement('canvas'),og=off.getContext('2d');
function heatmap(){const v=scale(narrow()?12:12.5,H-30,narrow()?150:390),{Y,rowH,bottom}=v,lad=narrow()?54:92,right=v.right-lad,cw=narrow()?1.6:2.6,n=Math.min(secs.length,Math.ceil(right/cw)),show=secs.slice(-n),lo=Math.max(0,v.P(bottom)-1),hi=Math.min(N-1,v.P(0)+1),rows=hi-lo+1;
  off.width=n;off.height=rows;const im=og.createImageData(n,rows),d=im.data;const lut=Array.from({length:256},(_,i)=>heat(i/255,.94));
  show.forEach((s,x)=>{for(let p=lo;p<=hi;p++){const q=s.book[p],c=lut[Math.round(255*Math.min(1,Math.pow(q/640,.7)))],o=((hi-p)*n+x)*4;d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=255}});og.putImageData(im,0,0);
  g.save();g.beginPath();g.rect(0,0,right,bottom);g.clip();g.imageSmoothingEnabled=false;const x0=right-n*cw;g.drawImage(off,x0,Y(hi)-rowH/2,n*cw,rows*rowH);
  const X=t=>x0+(t-show[0].t)*cw;for(const [k,o] of [[TEAL,0],[CORAL,1]]){g.strokeStyle=k;g.lineWidth=1.6;g.beginPath();show.forEach((s,i)=>{const y=Y(s.bid+o);if(i){g.lineTo(x0+i*cw,y);g.lineTo(x0+(i+1)*cw,y)}else g.moveTo(x0,y)});g.stroke()}
  for(const t of prints){if(t.t<show[0].t||t.q<34)continue;const r=Math.min(24,2.1*Math.sqrt(t.q/2.2)),x=X(t.t),y=Y(t.p);g.fillStyle=t.buy?'rgba(79,209,197,.78)':'rgba(255,107,90,.8)';g.strokeStyle='rgba(11,15,28,.9)';g.lineWidth=1.5;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.stroke();if(r>11)text(t.q,x,y+.5,'#0B0F1C',11,'center',800)}g.restore();
  // the book right now
  g.fillStyle=BG;g.fillRect(right,0,lad,bottom);line(right+.5,0,right+.5,bottom,'#262C42');for(let p=lo;p<=hi;p++){const q=book[p],w=(lad-6)*Math.min(1,Math.pow(q/640,.7)),y=Y(p),ask=p>bid;g.fillStyle=ask?'rgba(189,63,96,.6)':'rgba(34,159,124,.6)';g.fillRect(right+lad-w,y-rowH/2+.5,w,rowH-1);if(y<bottom-4)text(Math.round(q),right+lad-5,y+.5,q>150?'#fff':'#C9CFDD',10,'right',q>150?800:500)}
  axis(v,4);lastPrice(v);g.fillStyle=BG;g.fillRect(0,bottom,W,30);line(0,bottom+.5,W,bottom+.5,'#262C42');for(const s of show)if(s.t%60===0){const x=X(s.t);if(x>30&&x<right-30)text(clock(s.t),x,bottom+16,MUTED,12,'center')}cross(v)}
// ---- a Paper order with lines that can be dragged
const QTY=2,POINT=2,LOOK=15;
function fresh(){const s=secs[Math.max(0,secs.length-(order?1:95))];order={t:s.t,p:s.c,tp:s.c+22,sl:s.c-14,done:null}}
function settle(){if(!order)return;if(order.done){if(time-order.done.t>24)fresh();return}const s=secs[secs.length-1];if(s.h>=order.tp)order.done={t:time,p:order.tp,k:'TP'};else if(s.l<=order.sl)order.done={t:time,p:order.sl,k:'SL'}}
const cash=d=>(d>=0?'+':'−')+'$'+Math.abs(d*TICK*QTY*POINT).toFixed(0);
function orders(){if(!order){fresh();for(const s of secs)if(s.t>order.t){order.tp=Math.max(order.tp,s.h+9);order.sl=Math.min(order.sl,s.l-7)}}
  const v=scale(narrow()?6.5:7,H-30,narrow()?330:1000,order.done?[]:[order.tp,order.sl]),{Y,right,bottom}=v,cw=narrow()?10:14;grid(v,10);const cs=[];for(const s of secs){const k=Math.floor(s.t/LOOK),c=cs[cs.length-1];if(!c||c.k!==k)cs.push({k,t:k*LOOK,o:s.o,h:s.h,l:s.l,c:s.c,b:s.b,s:s.s});else{c.h=Math.max(c.h,s.h);c.l=Math.min(c.l,s.l);c.c=s.c;c.b+=s.b;c.s+=s.s}}
  const room=narrow()?40:90,n=Math.ceil((right-room)/cw),show=cs.slice(-n),x0=right-room-show.length*cw,mv=Math.max(...show.map(c=>c.b+c.s));g.save();g.beginPath();g.rect(0,0,right,bottom);g.clip();
  const oy=Y(order.p),xe=cl(x0+(order.t/LOOK-show[0].k)*cw,0,right);g.fillStyle='rgba(79,209,197,.07)';g.fillRect(xe,Y(order.tp),right-xe,oy-Y(order.tp));g.fillStyle='rgba(255,107,90,.08)';g.fillRect(xe,oy,right-xe,Y(order.sl)-oy);
  show.forEach((c,i)=>{const x=x0+i*cw+cw/2,up=c.c>=c.o,k=up?TEAL:CORAL,h=70*(c.b+c.s)/mv;g.globalAlpha=.28;g.fillStyle=k;g.fillRect(x-cw*.36,bottom-h,cw*.72,h);g.globalAlpha=1;line(x,Y(c.h),x,Y(c.l),k,1.3);g.fillStyle=k;g.fillRect(x-cw*.36,Y(Math.max(c.o,c.c)),cw*.72,Math.max(1.5,Math.abs(c.o-c.c)*v.rowH))});
  g.restore();const now=secs[secs.length-1].c,live=order.done?order.done.p:now,mine=order.done?[order.done.p]:[order.p,order.tp,order.sl];axis(v,10,mine);if(mine.every(p=>Math.abs(Y(p)-Y(now))>20))lastPrice(v);
  const row=(p,k,l,m)=>{const y=Y(p);if(y<8||y>bottom-8)return;line(0,y,right,y,k,1.5);g.font='700 12px '+MONO;const s=l+'  '+m,w=g.measureText(s).width+20;tag(s,y,k,'#0B0F1C',narrow()?6:14,w);tag(px(p),y,k,'#0B0F1C',right+3,AX()-6)};
  if(!order.done){row(order.tp,TEAL,'TP',cash(order.tp-order.p));row(order.sl,CORAL,'SL',cash(order.sl-order.p));row(order.p,INK,'Buy '+QTY,cash(live-order.p))}
  else row(order.done.p,order.done.k==='TP'?TEAL:CORAL,order.done.k+' '+tr('hit','atins'),cash(order.done.p-order.p));
  g.fillStyle=BG;g.fillRect(0,bottom,W,30);line(0,bottom+.5,W,bottom+.5,'#262C42');for(const c of show)if(c.t%(narrow()?180:120)===0){const x=x0+(c.k-show[0].k)*cw+cw/2;if(x>24)text(clock(c.t),x,bottom+16,MUTED,12,'center')}cross(v)}
const paint=()=>{if(!W)return;g.fillStyle=BG;g.fillRect(0,0,W,H);({foot,heat:heatmap,order:orders})[mode]()};
function fit(){const r=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=Math.round(W*r);cv.height=Math.round(H*r);g.setTransform(r,0,0,r,0,0);paint()}
// ---- running: six market seconds a second
let over=false,pin=false,raf=0,last=0,due=0;const runs=()=>pin||over&&!reduce;
function loop(now){raf=0;const dt=Math.min(.1,(now-last)/1000);last=now;if(runs()&&!document.hidden){due+=dt*6/STEP;let k=0;while(due>=1&&k++<8){step();if(mode==='order'&&!drag)settle();due--}}paint();if(runs())wake()}
function wake(){if(!raf){raf=requestAnimationFrame(t=>{if(t-last>200)last=t;loop(t)})}}
const run=$('scRun'),state=()=>{run.textContent=pin?tr('Pause','Pauză'):tr('Run','Pornește');run.setAttribute('aria-pressed',String(pin));wake()};
run.addEventListener('click',()=>{pin=!pin;state()});
const at=e=>{const b=cv.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}},near=m=>mode==='order'&&order&&!order.done?['tp','sl'].find(k=>Math.abs(view.Y(order[k])-m.y)<(narrow()?18:9)):null;
cv.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){over=true;wake()}});
cv.addEventListener('pointerleave',()=>{over=false;mouse=null;wake()});
cv.addEventListener('pointerdown',e=>{drag=near(at(e));if(drag){cv.setPointerCapture(e.pointerId);e.preventDefault()}});
cv.addEventListener('pointermove',e=>{const m=at(e);if(e.pointerType==='mouse')mouse=m;if(drag){const p=view.P(m.y),now=secs[secs.length-1].c;order[drag]=drag==='tp'?Math.max(p,Math.max(now,order.p)+2):Math.min(p,Math.min(now,order.p)-2)}cv.style.cursor=drag||near(m)?'ns-resize':'crosshair';wake()});
for(const k of ['pointerup','pointercancel'])cv.addEventListener(k,()=>{drag=null;wake()});
cv.addEventListener('touchstart',e=>{const t=e.touches[0];if(near(at(t)))e.preventDefault()},{passive:false});
for(const b of document.querySelectorAll('[data-screen]'))b.addEventListener('click',()=>{mode=b.dataset.screen;first=true;for(const x of document.querySelectorAll('[data-screen]'))x.setAttribute('aria-pressed',String(x===b));for(const x of document.querySelectorAll('[data-say]'))x.hidden=x.dataset.say!==mode;wake()});
new ResizeObserver(fit).observe(cv);state();window.ZafaScreen={get stats(){return{bars:bars.map(b=>[b.h-b.l,b.vol,b.l,b.h]),time,mode}}};
})();
