// ZAFA home: animated hero (simulated candles; a bull and a bear made of light fight over the price), scroll reveals.
// Everything here is synthetic and local; the page opens no network connections.
(()=>{'use strict';
const TEAL='#4FD1C5',CORAL='#FF6B5A',BG='#0E1220';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);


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
let MX=-9999,MY=-9999,heroVis=true;cv.addEventListener('pointermove',e=>{const b=cv.getBoundingClientRect();MX=e.clientX-b.left;MY=e.clientY-b.top},{passive:true});cv.addEventListener('pointerleave',()=>{MX=MY=-9999});
if('IntersectionObserver' in window)new IntersectionObserver(es=>{heroVis=es[0].isIntersecting}).observe(cv);
// ---- beasts: original silhouettes (hand-drawn paths) rendered as thousands of light particles.
// Bull (facing right) charges with its horns; bear (facing left) rears up and swipes. Parts rotate around joints.
const BULL={w:440,h:300,parts:[
 ['body','M70,100 C110,84 160,80 200,76 C228,58 262,40 298,46 C322,50 338,66 346,84 C356,96 366,108 376,120 C388,134 398,156 402,176 C405,190 404,202 398,208 C390,214 378,214 370,208 C360,202 350,196 340,194 C330,196 318,200 308,206 C302,214 298,220 296,226 C300,243.6 304,264.4 306,280 L310,295.6 L290,295.6 L288,274.8 C284,254 280,233.2 276,224 C246,228 206,226 172,220 C168,228 166,248.8 170,269.6 L174,295.6 L154,295.6 L150,269.6 C144,238.4 132,220 116,210 C100,198 84,176 78,150 C74,130 70,112 70,100 Z'],
 ['body','M296,214 C312,220 330,226 346,233.2 C356,243.6 362,259.2 366,280 L370,295.6 L352,295.6 L348,274.8 C340,264.4 326,259.2 312,254 C300,248.8 290,238.4 282,226 Z'],
 ['body','M128,206 C114,218 100,228 86,248.8 L68,274.8 L60,290.4 L54,269.6 L66,248.8 L84,222 C96,210 108,198 118,190 Z'],
 ['tail','M72,104 C54,104 44,118 40,136 C36,152 34,166 28,178 L22,194 L34,192 C34,184 38,176 42,168 C48,152 52,136 58,124 C62,116 68,112 76,112 Z'],
 ['head','M354,110 C362,92 378,82 398,80 C412,79 424,72 430,60 C432,74 424,88 408,94 C392,100 378,106 370,120 Z'],
 ['head','M344,100 C348,82 360,70 376,64 C388,60 396,52 400,40 C404,54 398,68 384,76 C370,84 360,94 358,108 Z'],
 ['head','M350,104 L330,108 L346,118 Z']],
 pivots:{head:[328,122],tail:[74,106]},anchor:[220,295.6],
 tag:(n,x,y)=>n==='body'?(x>322&&y<216?['head',Math.min(1,(x-322)/30)]:[null,0]):n==='tail'?['tail',Math.min(1,Math.max(.2,(74-x)/40))]:[n,1],
 strike:{part:'head',wind:.24,hit:-.5,back:-16,fwd:34,rotW:-.03,rotH:.045,tip:[430,60],dir:1},nose:[400,206]};
const BEAR={w:300,h:340,parts:[
 ['body','M150,52 C160,40 176,36 190,40 L196,30 L208,34 L206,48 C220,62 228,82 232,104 C244,140 256,180 260,220 C264,250 262,272 256,288 C258,302 262,316 266,326 L268,334 L214,334 C212,326 218,320 226,316 L228,300 C220,290 206,282 196,270 C186,250 178,226 172,204 C168,186 164,170 160,156 C152,150 144,142 138,132 C130,130 120,128 112,126 C102,124 94,120 90,114 L83,108 C84,100 90,94 98,90 C114,82 130,70 140,60 C144,56 146,54 150,52 Z'],
 ['arm','M214,146 C196,140 174,140 154,146 C138,150 124,156 110,160 C100,162 90,160 82,164 L70,160 L74,168 L62,170 L72,176 L62,182 L76,182 L72,190 L86,186 C96,188 106,186 116,182 C132,176 150,174 168,176 C186,178 202,182 214,186 Z'],
 ['arm2','M208,132 C192,124 172,122 154,124 C140,126 128,128 116,130 C106,130 98,128 90,130 L80,126 L82,134 L72,136 L82,142 L74,148 L88,148 L86,154 L98,150 C110,152 122,150 134,148 C152,146 172,148 190,154 C198,158 204,160 208,162 Z']],
 pivots:{arm:[210,160],head:[176,104]},anchor:[240,334],
 tag:(n,x,y)=>n==='arm'?['arm',1]:n==='arm2'?['arm',.82]:(x<170&&y<142?['head',Math.min(1,(170-x)/26)]:[null,0]),
 strike:{part:'arm',wind:1.15,hit:-.32,back:12,fwd:-30,rotW:.06,rotH:-.07,tip:[62,176],dir:-1}};
const sprite=(()=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.25,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32);return c})();
const tinted=(col)=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.drawImage(sprite,0,0);g.globalCompositeOperation='source-in';g.fillStyle=col;g.fillRect(0,0,32,32);return c};
function makeBeast(def,color,tint,nFill,nEdge){const g=document.createElement('canvas').getContext('2d'),paths=def.parts.map(([n,d])=>[n,new Path2D(d)]),P=[];
  const add=(x,y,n,edge)=>{const [part,w]=def.tag(n,x,y);P.push({hx:x,hy:y,part,w,edge,x:NaN,y:0,vx:0,vy:0,dx:0,dy:0,ph:Math.random()*6.283,th:Math.random(),hot:Math.random()<(edge?.1:.05),sz:edge?1.7:1.1+Math.random()*.9})};
  for(let k=0;P.length<nFill&&k<nFill*30;k++){const x=Math.random()*def.w,y=Math.random()*def.h;for(const [n,p] of paths)if(g.isPointInPath(p,x,y)){add(x,y,n,false);break}}
  g.lineWidth=2.4;let e=0;for(let k=0;e<nEdge&&k<nEdge*120;k++){const x=Math.random()*def.w,y=Math.random()*def.h;for(const [n,p] of paths)if(g.isPointInStroke(p,x,y)){add(x,y,n,true);e++;break}}
  return {def,P,color,tint,glowSprite:tinted(color),ang:{},lunge:0,rot:0,phase:'idle',pt:0,cool:1.2+Math.random()*2,strength:.5,x:0,y:0,k:1,snort:2}}
const small=matchMedia('(max-width:700px)').matches,DENS=small?.45:1;
const bull=makeBeast(BULL,TEAL,'#C9FFF8',Math.round(2300*DENS),Math.round(1100*DENS)),bear=makeBeast(BEAR,CORAL,'#FFD9D2',Math.round(2300*DENS),Math.round(1100*DENS));
const fx={rings:[],bolts:[],shake:0,bias:0,born:performance.now()};
const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2,easeIn=x=>x*x*x,easeOut=x=>1-Math.pow(1-x,3);
function toScreen(a,lx,ly,part){let x=lx,y=ly;if(part){const [px,py]=a.def.pivots[part],A=a.ang[part]||0;if(A){const c=Math.cos(A),s=Math.sin(A),dx=x-px,dy=y-py;x=px+dx*c-dy*s;y=py+dx*s+dy*c}}
  if(a.rot){const [ax,ay]=a.def.anchor,c=Math.cos(a.rot),s=Math.sin(a.rot),dx=x-ax,dy=y-ay;x=ax+dx*c-dy*s;y=ay+dx*s+dy*c}
  return [a.x+(x+a.lunge)*a.k,a.y+y*a.k]}
// strike cycle: wind-up, hit, recover. The hit moves the simulated price and fires a bolt into it.
function act(a,dt,t,impact){const S=a.def.strike,d=dt/1000;a.pt+=d;a.cool-=d;let ang=0,lunge=0,rot=0;
  if(a.phase==='idle'){ang=Math.sin(t*1.7+(a===bear?2:0))*(a===bear?.07:.035);if(a.cool<=0&&a.strength>.6&&!reduce){a.phase='wind';a.pt=0}}
  if(a.phase==='wind'){const e=ease(Math.min(1,a.pt/.5));ang=S.wind*e;lunge=S.back*e;rot=S.rotW*e;if(a.pt>=.5){a.phase='hit';a.pt=0}}
  else if(a.phase==='hit'){const e=easeIn(Math.min(1,a.pt/.13));ang=S.wind+(S.hit-S.wind)*e;lunge=S.back+(S.fwd-S.back)*e;rot=S.rotW+(S.rotH-S.rotW)*e;if(a.pt>=.13){a.phase='recover';a.pt=0;impact(a)}}
  else if(a.phase==='recover'){const e=easeOut(Math.min(1,a.pt/.8));ang=S.hit*(1-e);lunge=S.fwd*(1-e);rot=S.rotH*(1-e);if(a.pt>=.8){a.phase='idle';a.cool=1.4+Math.random()*2.4}}
  a.ang[S.part]=ang;a.lunge=lunge;a.rot=rot;
  if(a===bull)a.ang.tail=Math.sin(t*2.4)*.16+(a.phase==='hit'?.3:0);
  if(a===bear)a.ang.head=a.phase==='idle'?Math.sin(t*1.1)*.03:a.phase==='wind'?.1*ease(Math.min(1,a.pt/.5)):a.phase==='hit'?.1-.18*easeIn(Math.min(1,a.pt/.13)):-.08*(1-easeOut(Math.min(1,a.pt/.8)))}
function updateBeast(a,t,MX,MY){const kS=reduce?1:Math.min(.13,.012+(performance.now()-fx.born)/1000*.05),s=a.strength,breath=1+Math.sin(t*1.5+(a===bear?1:0))*.008;
  for(const p of a.P){let [tx,ty]=toScreen(a,p.hx,p.hy*breath+(1-breath)*a.def.anchor[1],p.part&&p.w?p.part:null);
    if(p.part&&p.w<1&&p.w>0){const [ux,uy]=toScreen(a,p.hx,p.hy*breath+(1-breath)*a.def.anchor[1],null);tx=ux+(tx-ux)*p.w;ty=uy+(ty-uy)*p.w}
    const loose=p.th>.74+.55*s;if(loose&&!reduce){p.dy=Math.max(-170,p.dy-(.35+p.th*.6));p.dx+=Math.sin(t*1.7+p.ph)*.35}else{p.dx*=.92;p.dy*=.92}
    tx+=(p.dx+Math.sin(t*1.3+p.ph)*.8)*a.k;ty+=(p.dy+Math.cos(t*1.1+p.ph*1.3)*.8)*a.k;
    if(p.x!==p.x){if(reduce){p.x=tx;p.y=ty}else{p.x=Math.random()*W;p.y=Math.random()*H*.9}}
    p.vx+=(tx-p.x)*kS;p.vy+=(ty-p.y)*kS;p.vx*=.78;p.vy*=.78;
    const mdx=p.x-MX,mdy=p.y-MY,d2=mdx*mdx+mdy*mdy;if(d2<9000){const f=(1-d2/9000)*3/Math.sqrt(d2+1);p.vx+=mdx*f;p.vy+=mdy*f}
    p.x+=p.vx;p.y+=p.vy}}
function drawBeast(a,t){const glow=.45+.55*a.strength,[cx,cy]=toScreen(a,a.def.w/2,a.def.h*.55,null),R=a.def.w*a.k*.75;
  ctx.globalCompositeOperation='lighter';
  const au=ctx.createRadialGradient(cx,cy,0,cx,cy,R);au.addColorStop(0,a.color+Math.round((.05+.13*glow)*255).toString(16).padStart(2,'0'));au.addColorStop(1,a.color+'00');ctx.fillStyle=au;ctx.globalAlpha=1;ctx.fillRect(cx-R,cy-R,R*2,R*2);
  // streaks for fast particles
  ctx.strokeStyle=a.color;ctx.lineWidth=1;ctx.globalAlpha=.35;ctx.beginPath();for(const p of a.P){if(p.vx*p.vx+p.vy*p.vy>9){ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*3,p.y-p.vy*3)}}ctx.stroke();
  for(const pass of [0,1]){ctx.fillStyle=pass?a.tint:a.color;for(const p of a.P){if(pass!==(p.edge&&p.th<.3?1:0))continue;const fade=1-Math.min(1,-p.dy/170),tw=.65+.35*Math.sin(t*3+p.ph*3);
      ctx.globalAlpha=(p.edge?.95:.55)*(.5+.5*glow)*fade*tw;const z=p.sz*Math.max(.8,a.k);ctx.fillRect(p.x-z/2,p.y-z/2,z,z)}}
  for(const p of a.P){if(!p.hot)continue;const fade=1-Math.min(1,-p.dy/170);ctx.globalAlpha=.32*glow*fade*(.5+.5*Math.sin(t*2+p.ph));const z=10*a.k+4;ctx.drawImage(a.glowSprite,p.x-z/2,p.y-z/2,z,z)}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1}
function impact(a){const S=a.def.strike,[x,y]=toScreen(a,S.tip[0],S.tip[1],S.part);fx.rings.push({x,y,r:4,life:1,c:a.color});fx.shake=a===bull?9:11;
  for(let i=0;i<80;i++){const g=Math.random()*6.283,v=1+Math.random()*5.5;sparks.push({x,y,vx:Math.cos(g)*v+S.dir*2,vy:Math.sin(g)*v-(S.dir>0?2.2:-1.2),life:1,c:Math.random()<.3?'#ffffff':a.color})}
  const R=170*a.k;for(const p of a.P){const dx=p.x-x,dy=p.y-y,d=Math.hypot(dx,dy);if(d<R){const f=(1-d/R)*7;p.vx+=dx/(d+1)*f;p.vy+=dy/(d+1)*f}}
  const o=a===bull?bear:bull;for(const p of o.P)p.vx+=S.dir*Math.random()*2.5;
  fx.bolts.push({x,y,f:0,c:a.color,dir:S.dir,sprite:a.glowSprite,done:false});
  if(a===bull)for(let i=0;i<26;i++){const [hx,hy]=toScreen(a,290+Math.random()*80,294,null);sparks.push({x:hx,y:hy,vx:(Math.random()-.25)*2.6,vy:-Math.random()*1.8,life:.8,c:'#A9B1C7',s:2.5})}}


function frame(now){const dt=Math.min(64,now-last);last=now;const t=now/1000;if(!heroVis&&!reduce){requestAnimationFrame(frame);return}
  ctx.save();if(fx.shake>.3){ctx.translate((Math.random()-.5)*fx.shake,(Math.random()-.5)*fx.shake);fx.shake*=.86}
  // market force wanders between bulls (+) and bears (-)
  forceT+=dt/1000;fx.bias*=.985;force=Math.max(-1,Math.min(1,Math.sin(forceT*.33)*.75+Math.sin(forceT*1.1)*.25+fx.bias));
  stepT+=dt;const cur=candles.at(-1);
  cur.c+=(cur.target-cur.c)*Math.min(1,dt/260)+(Math.random()-.5)*1.2;cur.h=Math.max(cur.h,cur.c);cur.l=Math.min(cur.l,cur.c);
  if(stepT>=STEP){stepT=0;candles.push(newCandle());if(candles.length>140)candles.shift()}
  const prog=reduce?0:stepT/STEP;
  ctx.clearRect(-30,-30,W+60,H+60);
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
  // bull vs bear: strength follows the market force; the stronger side winds up and strikes
  const vh=Math.min(H,innerHeight),narrow=W<700,k=narrow?Math.max(.42,W/790):Math.max(.4,Math.min(1.2,Math.min(W/1500,vh/600))),gy=narrow?vh*.8:vh*.965,ox=-mx*30+force*W*.012,oy=-my*10;
  bull.k=bear.k=k;bull.x=W*.005+ox;bull.y=gy-295.6*k+oy;bear.x=W*.985-290*k+ox;bear.y=gy-334*k+oy;
  bull.strength=Math.max(0,Math.min(1,.5+force*.8));bear.strength=Math.max(0,Math.min(1,.5-force*.8));
  act(bull,dt,t,impact);act(bear,dt,t,impact);
  if(!reduce&&bull.phase==='idle'&&(bull.snort-=dt/1000)<=0){bull.snort=1.6+Math.random()*2.2;const [nx,ny]=toScreen(bull,BULL.nose[0],BULL.nose[1],'head');for(let i=0;i<12;i++)sparks.push({x:nx,y:ny,vx:.6+Math.random()*1.4,vy:.2+Math.random()*.6,life:.6,c:'#C9FFF8',s:1.5,grow:.06})}
  updateBeast(bull,t,MX,MY);updateBeast(bear,t,MX,MY);
  // ground light under each beast
  for(const a of [bull,bear]){const [gx2]=toScreen(a,a.def.w/2,0,null),rw=a.def.w*k*.6,gr=ctx.createRadialGradient(gx2,gy,0,gx2,gy,rw);gr.addColorStop(0,a.color+Math.round(40*a.strength+10).toString(16).padStart(2,'0'));gr.addColorStop(1,a.color+'00');ctx.fillStyle=gr;ctx.save();ctx.translate(0,gy);ctx.scale(1,.18);ctx.translate(0,-gy);ctx.fillRect(gx2-rw,gy-rw,rw*2,rw*2);ctx.restore()}
  drawBeast(bull,t);drawBeast(bear,t);
  // bolts from the strike into the live price, shock rings, sparks
  // comet: the strike's energy runs along the price line into the live candle and moves it
  for(let i=fx.bolts.length-1;i>=0;i--){const b=fx.bolts[i];if(closes.length<2){fx.bolts.splice(i,1);continue}
    let j0=0;for(let j=0;j<closes.length;j++)if(Math.abs(closes[j][0]-b.x)<Math.abs(closes[j0][0]-b.x))j0=j;
    const path=[[b.x,b.y],...closes.slice(j0).map(c=>[c[0],c[1]])],seg=[];let L=0;for(let j=1;j<path.length;j++){const d=Math.hypot(path[j][0]-path[j-1][0],path[j][1]-path[j-1][1]);seg.push(d);L+=d}
    b.f=Math.min(1,b.f+dt/Math.max(260,Math.min(900,L*.9)));
    const at=f=>{let d=f*L;for(let j=0;j<seg.length;j++){if(d<=seg[j]||j===seg.length-1){const u=seg[j]?Math.min(1,d/seg[j]):1;return [path[j][0]+(path[j+1][0]-path[j][0])*u,path[j][1]+(path[j+1][1]-path[j][1])*u]}d-=seg[j]}return path.at(-1)};
    ctx.globalCompositeOperation='lighter';const tail=Math.max(0,b.f-.22);ctx.lineCap='round';
    for(let q=0;q<10;q++){const f0=tail+(b.f-tail)*q/10,f1=tail+(b.f-tail)*(q+1)/10,p0=at(f0),p1=at(f1);ctx.globalAlpha=(q+1)/10*.9;ctx.strokeStyle=q>7?'#ffffff':b.c;ctx.lineWidth=1+q*.45;ctx.beginPath();ctx.moveTo(p0[0],p0[1]);ctx.lineTo(p1[0],p1[1]);ctx.stroke()}
    const h=at(b.f);ctx.globalAlpha=1;ctx.drawImage(b.sprite,h[0]-28,h[1]-28,56,56);ctx.drawImage(sprite,h[0]-9,h[1]-9,18,18);
    if(Math.random()<.8)sparks.push({x:h[0],y:h[1],vx:(Math.random()-.5)*1.5,vy:(Math.random()-.5)*1.5,life:.5,c:b.c});
    ctx.globalCompositeOperation='source-over';
    if(b.f>=1){fx.bolts.splice(i,1);const cur=candles.at(-1);cur.target+=b.dir*(13+Math.random()*10);fx.bias+=b.dir*.3;fx.shake=Math.max(fx.shake,5);fx.rings.push({x:h[0],y:h[1],r:3,life:1,c:b.c},{x:h[0],y:h[1],r:3,life:.6,c:'#ffffff'});for(let k=0;k<40;k++){const g=Math.random()*6.283,v=1+Math.random()*4;sparks.push({x:h[0],y:h[1],vx:Math.cos(g)*v,vy:Math.sin(g)*v,life:.9,c:Math.random()<.3?'#ffffff':b.c})}}}
  ctx.globalCompositeOperation='lighter';
  for(let i=fx.rings.length-1;i>=0;i--){const r=fx.rings[i];r.r+=dt*.32;r.life-=dt/650;if(r.life<=0){fx.rings.splice(i,1);continue}ctx.globalAlpha=r.life*.9;ctx.strokeStyle=r.c;ctx.lineWidth=2.5*r.life+.5;ctx.beginPath();ctx.arc(r.x,r.y,r.r,0,6.283);ctx.stroke()}
  for(let k2=sparks.length-1;k2>=0;k2--){const p=sparks[k2];p.x+=p.vx;p.y+=p.vy;p.vx*=.975;p.vy=p.vy*.975+.03;p.life-=.016;if(p.grow)p.s+=p.grow;if(p.life<=0){sparks.splice(k2,1);continue}const z=p.s||2;ctx.globalAlpha=p.life*(p.grow?.25:.9);ctx.fillStyle=p.c;ctx.fillRect(p.x-z/2,p.y-z/2,z,z)}
  ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=1;
  const bar=$('meterBar');if(bar)bar.style.width=(50+force*42).toFixed(1)+'%';
  ctx.restore();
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
const io='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15}):null;
document.querySelectorAll('.reveal').forEach(el=>io?io.observe(el):el.classList.add('in'));
document.querySelectorAll('.card').forEach(c=>c.addEventListener('pointermove',e=>{const b=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-b.left)+'px');c.style.setProperty('--my',(e.clientY-b.top)+'px')}));
})();
