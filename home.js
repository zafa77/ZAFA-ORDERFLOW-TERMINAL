// ZAFA home: animated hero (simulated candles, a constellation bull and bear pulling the market), scroll reveals.
// Everything here is synthetic and local; the page opens no network connections.
(()=>{'use strict';
const TEAL='#4FD1C5',CORAL='#FF6B5A',BG='#0E1220';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);

// ---- shapes: original low-poly outlines, 200x130 box. Bull faces right, bear faces left.
const BULL={o:[[8,42],[38,30],[78,27],[108,21],[124,13],[144,18],[146,4],[154,-10],[168,-20],[178,-22],[166,-12],[158,2],[158,22],[171,27],[184,40],[196,55],[191,68],[171,70],[148,76],[141,126],[131,126],[126,88],[92,86],[64,86],[58,126],[48,126],[42,80],[18,70]],i:[[60,52],[100,50],[134,44],[160,48],[40,58],[118,70],[84,68]]};
const BEAR={o:[[178,40],[160,22],[130,6],[100,10],[76,20],[58,16],[52,6],[42,10],[40,22],[24,32],[8,48],[4,56],[12,62],[32,64],[48,62],[60,82],[62,126],[73,126],[80,94],[118,96],[140,92],[146,126],[157,126],[163,82],[182,62]],i:[[38,44],[70,44],[110,44],[146,48],[96,72],[130,70],[64,64]]};
function mesh(s){const pts=[...s.o,...s.i],e=new Set,add=(a,b)=>e.add(a<b?a+'-'+b:b+'-'+a);s.o.forEach((_,k)=>add(k,(k+1)%s.o.length));
  s.i.forEach((p,k)=>{const id=s.o.length+k;pts.map((q,j)=>[j,Math.hypot(p[0]-q[0],p[1]-q[1])]).filter(([j])=>j!==id).sort((a,b)=>a[1]-b[1]).slice(0,4).forEach(([j])=>add(id,j))});
  return {pts,edges:[...e].map(x=>x.split('-').map(Number)),phase:pts.map(()=>Math.random()*6.28)}}
const bull=mesh(BULL),bear=mesh(BEAR);

// ---- simulated market
const cv=$('scene'),ctx=cv.getContext('2d');let W=0,H=0,dpr=1;
const candles=[];let price=21500,force=0,forceT=0,stepT=0,last=performance.now(),mx=0,my=0;
const STEP=reduce?1e9:650;
function newCandle(){const o=candles.length?candles.at(-1).c:price;return {o,h:o,l:o,c:o,target:o+(force*9+(Math.random()-.5)*14)}}
for(let k=0;k<90;k++){force=Math.sin(k/11)*.8;const c=newCandle();c.c=c.target;c.h=Math.max(c.o,c.c)+Math.random()*5;c.l=Math.min(c.o,c.c)-Math.random()*5;candles.push(c)}
candles.push(newCandle());
const sparks=[];
function resize(){dpr=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5},{passive:true});

function drawBeast(m,x,y,s,color,power,flip,t){ctx.save();ctx.translate(x,y);ctx.scale(s*(flip?-1:1),s);ctx.translate(flip?-200:0,0);
  const glow=.35+power*.65;ctx.lineWidth=1.1/s;ctx.strokeStyle=color;ctx.shadowColor=color;ctx.shadowBlur=14*glow;
  ctx.globalAlpha=.18+glow*.35;ctx.beginPath();for(const [a,b] of m.edges){ctx.moveTo(...m.pts[a]);ctx.lineTo(...m.pts[b])}ctx.stroke();
  ctx.globalAlpha=.05+glow*.08;ctx.fillStyle=color;ctx.beginPath();m.pts.slice(0,m===bull?BULL.o.length:BEAR.o.length).forEach((p,k)=>k?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fill();
  ctx.shadowBlur=10;for(let k=0;k<m.pts.length;k++){const tw=.5+.5*Math.sin(t*2.2+m.phase[k]);ctx.globalAlpha=.35+glow*.5*tw;ctx.beginPath();ctx.arc(m.pts[k][0],m.pts[k][1],(1.6+tw*1.4)/Math.sqrt(s),0,6.283);ctx.fill()}
  ctx.restore()}

function frame(now){const dt=Math.min(64,now-last);last=now;const t=now/1000;
  // market force wanders between bulls (+) and bears (-)
  forceT+=dt/1000;force=Math.max(-1,Math.min(1,Math.sin(forceT*.33)*.75+Math.sin(forceT*1.1)*.25));
  stepT+=dt;const cur=candles.at(-1);
  cur.c+=(cur.target-cur.c)*Math.min(1,dt/260)+(Math.random()-.5)*1.2;cur.h=Math.max(cur.h,cur.c);cur.l=Math.min(cur.l,cur.c);
  if(stepT>=STEP){stepT=0;candles.push(newCandle());if(candles.length>140)candles.shift()}
  const prog=reduce?0:stepT/STEP;
  ctx.clearRect(0,0,W,H);
  // background glow follows the winning side
  const gx=W*(.5+force*.25),g=ctx.createRadialGradient(gx,H*.75,0,gx,H*.75,W*.6);g.addColorStop(0,force>0?'rgba(79,209,197,.10)':'rgba(255,107,90,.10)');g.addColorStop(1,'rgba(14,18,32,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  // grid
  ctx.strokeStyle='rgba(38,44,66,.45)';ctx.lineWidth=1;ctx.beginPath();for(let y=H*.12;y<H;y+=H/9){ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();
  // candles
  const cw=Math.max(9,Math.min(16,W/110)),gap=cw*.55,step=cw+gap,n=Math.ceil(W/step)+2,vis=candles.slice(-n);
  let hi=-Infinity,lo=Infinity;for(const c of vis){hi=Math.max(hi,c.h);lo=Math.min(lo,c.l)}const pad=(hi-lo)*.15+4;hi+=pad;lo-=pad;
  const top=H*.6,bot=H*.9,Y=p=>bot-(p-lo)/(hi-lo)*(bot-top),x0=W-step*1.6-mx*20;
  const closes=[];
  vis.forEach((c,k)=>{const x=x0-(vis.length-1-k)*step-prog*step+step,edge=Math.min(1,x/(W*.18),(W-x)/(W*.08));if(edge<=0)return;const up=c.c>=c.o,col=up?TEAL:CORAL;
    ctx.globalAlpha=.55*edge;ctx.strokeStyle=col;ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(x,Y(c.h));ctx.lineTo(x,Y(c.l));ctx.stroke();
    const yo=Y(c.o),yc=Y(c.c);ctx.globalAlpha=.75*edge;ctx.fillRect(x-cw/2,Math.min(yo,yc),cw,Math.max(1.5,Math.abs(yc-yo)));closes.push([x,yc,edge])});
  // price line + live dot
  ctx.globalAlpha=1;ctx.lineWidth=2;ctx.strokeStyle=force>0?TEAL:CORAL;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=16;ctx.beginPath();closes.forEach(([x,y],k)=>k?ctx.lineTo(x,y-0):ctx.moveTo(x,y));ctx.globalAlpha=.25;ctx.stroke();ctx.shadowBlur=0;
  const lp=closes.at(-1);if(lp){const r=4+2*Math.sin(t*5);ctx.globalAlpha=1;ctx.fillStyle=cur.c>=cur.o?TEAL:CORAL;ctx.beginPath();ctx.arc(lp[0],lp[1],r,0,6.283);ctx.fill();ctx.globalAlpha=.25;ctx.beginPath();ctx.arc(lp[0],lp[1],r*3,0,6.283);ctx.fill();
    ctx.globalAlpha=.8;ctx.setLineDash([4,6]);ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,lp[1]);ctx.lineTo(W,lp[1]);ctx.stroke();ctx.setLineDash([])}
  // bull vs bear tug of war
  const s=Math.max(.9,Math.min(2.4,W/720)),by=H-130*s-H*.04,push=force*W*.03;
  const bp=Math.max(0,force),rp=Math.max(0,-force),bob=Math.sin(t*1.6)*4;
  drawBeast(bull,W*.03+push-mx*30,by+bob*(1+bp)-my*10,s,TEAL,bp,false,t);
  drawBeast(bear,W*.97-200*s+push-mx*30,by-bob*(1+rp)-my*10,s,CORAL,rp,false,t);
  // sparks from the winning side
  if(!reduce&&Math.random()<.5){const win=force>0,x=win?W*.03+push+170*s:W*.97-200*s+push+30*s;sparks.push({x,y:by+40*s,vx:(Math.random()-.5)*1.2+(win?1:-1)*.6,vy:-Math.random()*1.8-.4,life:1,c:win?TEAL:CORAL})}
  for(let k=sparks.length-1;k>=0;k--){const p=sparks[k];p.x+=p.vx;p.y+=p.vy;p.vy+=.012;p.life-=.012;if(p.life<=0){sparks.splice(k,1);continue}ctx.globalAlpha=p.life*.8;ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,2,2)}
  ctx.globalAlpha=1;
  const bar=$('meterBar');if(bar)bar.style.width=(50+force*42).toFixed(1)+'%';
  if(!reduce)requestAnimationFrame(frame)}
requestAnimationFrame(frame);
// ticker arrows follow the simulated force with a little noise
setInterval(()=>{for(let k=0;k<5;k++){const e=$('tk'+k);if(!e)continue;const up=force+(Math.random()-.5)*1.1>0;e.className=up?'up':'down';e.textContent=up?'▲':'▼'}},1400);

// ---- small interactive chart in the "Grafic fluid" card: drag to pan, wheel to zoom
const mc=$('miniChart');if(mc){const m=mc.getContext('2d'),data=[];let p=100;for(let k=0;k<400;k++){const o=p;p+=Math.sin(k/17)*.6+(Math.random()-.5)*2.2;data.push({o,c:p,h:Math.max(o,p)+Math.random()*1.2,l:Math.min(o,p)-Math.random()*1.2})}
  let off=0,zoom=10,drag=null,hx=null;
  const draw=()=>{const w=mc.clientWidth,h=mc.clientHeight,r=Math.min(2,devicePixelRatio||1);if(mc.width!==w*r){mc.width=w*r;mc.height=h*r}m.setTransform(r,0,0,r,0,0);m.clearRect(0,0,w,h);
    const n=Math.floor(w/zoom),end=Math.max(n,Math.min(data.length,data.length-Math.round(off))),vis=data.slice(end-n,end);let hi=-Infinity,lo=Infinity;for(const c of vis){hi=Math.max(hi,c.h);lo=Math.min(lo,c.l)}const Y=v=>8+(hi-v)/(hi-lo||1)*(h-16);
    vis.forEach((c,k)=>{const x=k*zoom+zoom/2,col=c.c>=c.o?TEAL:CORAL;m.strokeStyle=m.fillStyle=col;m.beginPath();m.moveTo(x,Y(c.h));m.lineTo(x,Y(c.l));m.stroke();m.fillRect(x-zoom*.32,Math.min(Y(c.o),Y(c.c)),zoom*.64,Math.max(1,Math.abs(Y(c.o)-Y(c.c))))});
    if(hx!=null){m.strokeStyle='rgba(169,177,199,.5)';m.setLineDash([3,4]);m.beginPath();m.moveTo(hx,0);m.lineTo(hx,h);m.stroke();m.setLineDash([])}};
  mc.addEventListener('pointerdown',e=>{drag={x:e.clientX,off};mc.setPointerCapture(e.pointerId)});
  mc.addEventListener('pointermove',e=>{const b=mc.getBoundingClientRect();hx=e.clientX-b.left;if(drag)off=Math.max(0,Math.min(data.length-20,drag.off+(e.clientX-drag.x)/zoom));draw()});
  mc.addEventListener('pointerup',()=>drag=null);mc.addEventListener('pointerleave',()=>{hx=null;draw()});
  mc.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(4,Math.min(28,zoom*(e.deltaY>0?.9:1.1)));draw()},{passive:false});
  mc.style.cursor='grab';addEventListener('resize',draw);draw();
  if(!reduce)setInterval(()=>{const l=data.at(-1),o=l.c,c=o+(Math.random()-.5)*2;data.push({o,c,h:Math.max(o,c)+Math.random(),l:Math.min(o,c)-Math.random()});draw()},900)}

// ---- page polish: solid nav after scroll, reveals, card spotlight
const nav=$('nav'),onScroll=()=>nav.classList.toggle('solid',scrollY>40);addEventListener('scroll',onScroll,{passive:true});onScroll();
const io='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15}):null;
document.querySelectorAll('.reveal').forEach(el=>io?io.observe(el):el.classList.add('in'));
document.querySelectorAll('.card').forEach(c=>c.addEventListener('pointermove',e=>{const b=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-b.left)+'px');c.style.setProperty('--my',(e.clientY-b.top)+'px')}));
})();
