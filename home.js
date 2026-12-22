// ZAFA home: hero with a balance. A bull and a bear (original low-poly meshes) fight on it; the stronger side sinks.
// Everything here is synthetic and local; the page opens no network connections.
(()=>{'use strict';
const TEAL='#4FD1C5',CORAL='#FF6B5A';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);
// ---- beasts: original silhouettes (hand-drawn paths), turned into a low-poly mesh at load.
// Bull faces right: charging, head down, horns forward, near hoof raised. Bear faces left: lunging, head up, jaws open.
const BULL={w:440,h:300,anchor:[214,296],parts:[
 ['far','M286,240 C290,256 294,272 298,284 L302,296 L282,296 L280,286 C276,272 272,258 268,246 Z'],
 ['far','M124,236 C110,252 96,266 82,278 L66,292 L56,296 L52,288 L64,278 L80,262 C92,248 104,234 114,222 Z'],
 ['body','M60,110 C100,96 150,90 196,84 C222,64 252,46 286,44 C312,44 330,58 340,78 C350,96 362,118 376,140 C388,158 400,182 406,204 C410,218 408,230 400,236 C392,242 380,240 372,232 C362,224 350,218 338,216 C326,220 314,228 306,236 C300,244 296,250 294,256 C306,262 322,266 336,262 L346,270 L344,284 L334,286 L332,276 C318,280 300,280 284,272 C280,260 276,250 270,244 C240,248 200,246 168,240 C164,252 160,266 164,278 L170,296 L150,296 L146,282 C140,266 128,252 112,240 C96,226 80,200 72,170 C66,146 60,126 60,110 Z'],
 ['tail','M62,114 C46,108 34,96 30,78 C28,66 30,54 36,44 L30,36 L42,38 L46,48 C42,60 42,72 46,84 C50,96 58,104 68,106 Z'],
 ['head','M352,118 C360,98 376,84 396,80 C410,77 422,68 430,52 C434,70 426,88 410,96 C394,104 380,112 372,128 Z'],
 ['head','M340,104 C344,86 356,72 372,66 C384,62 394,52 398,38 C404,54 398,70 384,78 C370,86 360,96 356,112 Z'],
 ['head','M346,112 L324,114 L340,124 Z']],
 pivots:{head:[326,126],tail:[64,110],leg:[276,248]},
 tag:(n,x,y)=>n==='far'?[null,0]:n==='tail'?['tail',Math.min(1,Math.max(.25,(64-x)/34))]:n==='head'?['head',1]:(x>326&&y<250?['head',Math.min(1,(x-326)/26)]:x>282&&y>252?['leg',1]:[null,0]),
 strike:{part:'head',wind:.2,hit:-.42,back:-18,fwd:30,tip:[430,52],dir:1},eye:[368,150],fine:(x,y)=>x>318&&y<250};
const BEAR={w:470,h:300,anchor:[330,296],parts:[
 ['far','M300,232 C304,250 306,268 308,282 L312,294 L270,294 C270,286 276,282 284,280 L282,262 C280,250 278,240 276,232 Z'],
 ['far','M400,228 C392,244 384,260 376,274 L368,292 L330,292 C330,284 336,280 344,280 L352,262 C360,248 370,236 380,226 Z'],
 ['body','M92,128 C96,118 104,110 114,106 C124,100 132,92 138,82 C144,70 154,60 166,56 C166,46 172,38 182,38 C192,38 198,48 194,58 C206,62 218,70 228,78 C244,66 266,56 292,54 C314,52 334,58 352,68 C378,80 404,86 424,96 C442,104 454,120 456,138 L463,140 L458,149 C460,170 456,192 448,210 C446,232 448,256 452,276 L456,294 L400,294 C398,286 404,280 412,278 L410,258 C404,246 396,236 386,230 C356,238 320,240 290,236 C284,250 276,264 266,276 L256,288 L246,292 L232,294 L222,296 L212,296 L218,290 L210,288 L218,284 C230,280 240,272 248,262 C254,248 256,232 254,214 C246,200 236,188 222,180 C206,176 188,172 172,170 C156,170 140,170 126,166 C118,163 112,160 108,156 L113,152 L112,147 L118,148 L120,143 C128,138 136,136 144,132 C132,130 116,130 104,132 L100,128 L98,134 L94,130 Z']],
 pivots:{head:[230,112],jaw:[148,134],arm:[262,228]},
 tag:(n,x,y)=>n==='far'?[null,0]:(x<148&&y>135?['jaw',Math.min(1,(148-x)/22)]:x<230&&y<182?['head',Math.min(1,(230-x)/30)]:x>206&&x<294&&y>238?['arm',1]:[null,0]),
 strike:{part:'arm',wind:.5,hit:-.12,back:20,fwd:-34,tip:[214,292],dir:-1,mouth:[108,140]},eye:[150,92],fine:(x,y)=>x<236&&y<186};
// Delaunay (Bowyer-Watson), small and dependency-free
function circ(a,b,c){const [ax,ay]=a,[bx,by]=b,[cx,cy]=c,d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by));if(Math.abs(d)<1e-9)return [0,0,Infinity];const A=ax*ax+ay*ay,B=bx*bx+by*by,C=cx*cx+cy*cy,ux=(A*(by-cy)+B*(cy-ay)+C*(ay-by))/d,uy=(A*(cx-bx)+B*(ax-cx)+C*(bx-ax))/d;return [ux,uy,(ax-ux)**2+(ay-uy)**2]}
function delaunay(P){const n=P.length,big=1e5,pts=[...P,[-big,-big],[big,-big],[0,big]];let T=[[n,n+1,n+2,...circ(pts[n],pts[n+1],pts[n+2])]];
  for(let i=0;i<n;i++){const [x,y]=pts[i],bad=[],keep=[];for(const t of T)((x-t[3])**2+(y-t[4])**2<t[5]?bad:keep).push(t);
    const cnt=new Map;for(const t of bad)for(const [u,v] of [[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]]){const k=u<v?u+'_'+v:v+'_'+u;cnt.set(k,(cnt.get(k)||0)+1)}
    T=keep;for(const [k,c] of cnt)if(c===1){const [u,v]=k.split('_').map(Number);T.push([u,v,i,...circ(pts[u],pts[v],pts[i])])}}
  return T.filter(t=>t[0]<n&&t[1]<n&&t[2]<n).map(t=>[t[0],t[1],t[2]])}
function buildMesh(def,edgeGap,innerGap){const w=def.w,h=def.h,cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d',{willReadFrequently:true});
  const masks=def.parts.map(([n,d])=>{const p=new Path2D(d);g.clearRect(0,0,w,h);g.fill(p);const f=g.getImageData(0,0,w,h).data;g.clearRect(0,0,w,h);g.lineWidth=2;g.stroke(p);const s=g.getImageData(0,0,w,h).data;return {n,f,s}});
  const idx=(x,y)=>(Math.round(y)*w+Math.round(x))*4+3,inF=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&masks.some(m=>m.f[idx(x,y)]>0||m.s[idx(x,y)]>0),partAt=(x,y,k)=>{for(const m of masks)if(m[k][idx(x,y)]>0)return m.n;return null};
  const cand=k=>{const L=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(masks.some(m=>m[k][(y*w+x)*4+3]>0))L.push(x,y);for(let i=L.length/2-1;i>0;i--){const j=Math.random()*(i+1)|0;[L[2*i],L[2*j]]=[L[2*j],L[2*i]];[L[2*i+1],L[2*j+1]]=[L[2*j+1],L[2*i+1]]}return L};
  const V=[],grid=new Map,cs=edgeGap,key=(x,y)=>(x/cs|0)+','+(y/cs|0);
  const ok=(x,y,m)=>{const r=Math.ceil(m/cs),cx=x/cs|0,cy=y/cs|0;for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const b=grid.get((cx+i)+','+(cy+j));if(b)for(const v of b)if((v.x-x)**2+(v.y-y)**2<m*m)return false}return true};
  const gapAt=(x,y,m)=>def.fine&&def.fine(x,y)?m*.62:m;const add=(x,y,n)=>{const [part,wt]=def.tag(n,x,y),v={x,y,part,w:wt,ph:Math.random()*6.283,th:Math.random(),dx:0,dy:0};V.push(v);const k=key(x,y);(grid.get(k)||grid.set(k,[]).get(k)).push(v)};
  for(const [k,gap] of [['s',edgeGap],['f',innerGap]]){const L=cand(k);for(let i=0;i<L.length;i+=2){const x=L[i],y=L[i+1];if(ok(x,y,gapAt(x,y,gap)))add(x,y,partAt(x,y,k))}}
  const T=delaunay(V.map(v=>[v.x,v.y])).filter(([a,b,c])=>{const A=V[a],B=V[b],C=V[c];if(Math.max(Math.hypot(A.x-B.x,A.y-B.y),Math.hypot(B.x-C.x,B.y-C.y),Math.hypot(C.x-A.x,C.y-A.y))>innerGap*2.4)return false;
    return inF((A.x+B.x+C.x)/3,(A.y+B.y+C.y)/3)&&inF((A.x+B.x)/2,(A.y+B.y)/2)&&inF((B.x+C.x)/2,(B.y+C.y)/2)&&inF((C.x+A.x)/2,(C.y+A.y)/2)}).map(t=>({v:t,shade:Math.random()}));
  const E=new Map;for(const {v:[a,b,c]} of T)for(const [u,q] of [[a,b],[b,c],[c,a]])E.set(u<q?u+'_'+q:q+'_'+u,[u,q]);
  const used=new Set;for(const [u,q] of E.values()){used.add(u);used.add(q)}V.forEach((v,i)=>v.used=used.has(i));
  return {V,T,E:[...E.values()]}}
// ---- scene
const cv=$('scene'),ctx=cv.getContext('2d');let W=0,H=0,VH=0,dpr=1;
function resize(){dpr=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;VH=Math.min(H,innerHeight);cv.width=W*dpr;cv.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();
let mx=0,my=0,MX=-9999,MY=-9999,heroVis=true;
let moved=0,drawn=0;
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5;moved=performance.now()},{passive:true});
cv.addEventListener('pointermove',e=>{const b=cv.getBoundingClientRect();MX=e.clientX-b.left;MY=e.clientY-b.top},{passive:true});cv.addEventListener('pointerleave',()=>{MX=MY=-9999});
if('IntersectionObserver' in window)new IntersectionObserver(es=>{const v=es[0].isIntersecting;if(v&&!heroVis&&!reduce){last=performance.now();requestAnimationFrame(frame)}heroVis=v}).observe(cv);
const sprite=(col)=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,0,16,16,16);r.addColorStop(0,col);r.addColorStop(.3,col+'88');r.addColorStop(1,col+'00');g.fillStyle=r;g.fillRect(0,0,32,32);return c};
const WHITE=sprite('#ffffff');
function beast(def,color,tint){const m=buildMesh(def,11,25);return {def,...m,color,tint,glow:sprite(color),S:new Float32Array(m.V.length*2),ang:{},lunge:0,rot:0,phase:'idle',pt:0,cool:1.5+Math.random()*2,strength:.5,k:1,bx:0,by:0,beam:0,born:performance.now()}}
const bull=beast(BULL,TEAL,'#D5FFFA'),bear=beast(BEAR,CORAL,'#FFE0DA');
// simulated market: price, force (+ bulls, - bears) and a volume profile under the balance
let price=26480,force=0,forceT=Math.random()*20,bias=0,last=performance.now();const prof=new Float32Array(41);
const bal={ang:0,vel:0},fx={rings:[],sparks:[],labels:[],shake:0,labelT:0};
const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2,easeIn=x=>x*x*x,easeOut=x=>1-Math.pow(1-x,3);
// local point -> screen: part joint, body lean, scale, then stand on the beam
function project(a,lx,ly,part,w,out,i){let x=lx,y=ly;if(part&&w){const [px,py]=a.def.pivots[part],A=(a.ang[part]||0)*w;if(A){const c=Math.cos(A),s=Math.sin(A),dx=x-px,dy=y-py;x=px+dx*c-dy*s;y=py+dx*s+dy*c}}
  const [ax,ay]=a.def.anchor,R=a.rot+a.beam,c=Math.cos(R),s=Math.sin(R),dx=(x-ax+a.lunge)*a.k,dy=(y-ay)*a.k;out[i]=a.bx+dx*c-dy*s;out[i+1]=a.by+dx*s+dy*c}
const tmp=new Float32Array(2);const at=(a,lx,ly,part)=>{project(a,lx,ly,part,1,tmp,0);return [tmp[0],tmp[1]]};
// strike: wind-up, hit, recover; the hit jolts the balance and the price
function act(a,d,t){const S=a.def.strike;a.pt+=d;a.cool-=d;let ang=0,lunge=0,rot=0,e;
  if(a.phase==='idle'){ang=Math.sin(t*1.8+(a===bear?2:0))*.04;if(a.cool<=0&&a.strength>.58&&!reduce){a.phase='wind';a.pt=0}}
  if(a.phase==='wind'){e=ease(Math.min(1,a.pt/.55));ang=S.wind*e;lunge=S.back*e;rot=-S.dir*.035*e;if(a.pt>=.55){a.phase='hit';a.pt=0}}
  else if(a.phase==='hit'){e=easeIn(Math.min(1,a.pt/.12));ang=S.wind+(S.hit-S.wind)*e;lunge=S.back+(S.fwd-S.back)*e;rot=-S.dir*.035+S.dir*.07*e;if(a.pt>=.12){a.phase='recover';a.pt=0;impact(a)}}
  else if(a.phase==='recover'){e=easeOut(Math.min(1,a.pt/.9));ang=S.hit*(1-e);lunge=S.fwd*(1-e);rot=S.dir*.035*(1-e);if(a.pt>=.9){a.phase='idle';a.cool=1.2+Math.random()*2.6}}
  a.ang[S.part]=ang;a.lunge=lunge;a.rot=rot;const ph=a.phase,q=Math.min(1,a.pt/(ph==='wind'?.55:ph==='hit'?.12:.9));
  if(a===bull){a.ang.tail=Math.sin(t*3.1)*.22+(ph==='hit'?.35:0);a.ang.leg=ph==='wind'?-.45*ease(q):ph==='hit'?-.45+.75*easeIn(q):ph==='recover'?.3*(1-easeOut(q)):Math.max(0,Math.sin(t*2.2))*-.18}
  else{a.ang.head=ph==='wind'?.16*ease(q):ph==='hit'?.16-.06*q:ph==='recover'?.1*(1-easeOut(q)):Math.sin(t*1.2)*.03;a.ang.jaw=ph==='wind'?-.1-.3*ease(q):ph==='hit'?-.4:ph==='recover'?-.4*(1-easeOut(q)):-.08-Math.sin(t*1.7)*.05}}
function impact(a){const S=a.def.strike,[x,y]=at(a,S.tip[0],S.tip[1],S.part);fx.shake=10;fx.rings.push({x,y,r:4,life:1,c:a.color},{x,y,r:2,life:.7,c:'#ffffff'});
  for(let i=0;i<70;i++){const g=Math.random()*6.283,v=1+Math.random()*5;fx.sparks.push({x,y,vx:Math.cos(g)*v+S.dir*2,vy:Math.sin(g)*v-1.5,life:1,c:Math.random()<.3?'#ffffff':a.color})}
  if(a===bear){const [mx2,my2]=at(a,S.mouth[0],S.mouth[1],'jaw');for(let k=0;k<3;k++)fx.rings.push({x:mx2,y:my2,r:6+k*14,life:1-k*.2,c:a.color,arc:true,dir:-1})}
  else for(let i=0;i<28;i++){const [hx,hy]=at(a,150+Math.random()*190,294,null);fx.sparks.push({x:hx,y:hy,vx:(Math.random()-.3)*2.4,vy:-Math.random()*2,life:.8,c:'#A9B1C7',s:2.4})}
  bal.vel-=S.dir*.022;bias+=S.dir*.28;price+=S.dir*(4+Math.random()*4);
  for(let k=0;k<2;k++)label(a,(S.dir>0?'+':'−')+(2+Math.random()*9).toFixed(2),true)}
function label(a,text,big){const i=(Math.random()*a.V.length)|0;if(!a.V[i].used)return;fx.labels.push({a,i,text,life:1,big,ox:(a===bull?-1:1)*(18+Math.random()*40),oy:-20-Math.random()*50})}
// wandering market
function market(d){forceT+=d;bias*=Math.pow(.25,d);force=Math.max(-1,Math.min(1,Math.sin(forceT*.31)*.72+Math.sin(forceT*1.07+1)*.28+bias));price+=force*d*3+(Math.random()-.5)*.6;
  const b=Math.max(0,Math.min(40,Math.round(20+(force+(Math.random()-.5)*1.2)*14)));prof[b]+=d*6;for(let i=0;i<prof.length;i++)prof[i]*=Math.pow(.86,d)}
for(let i=0;i<400;i++)market(.05);
function updateBeast(a,t){const kS=reduce?1:Math.min(.16,.02+(performance.now()-a.born)/1000*.07),br=Math.sin(t*1.6+(a===bear?1:0))*.012,[,ay]=a.def.anchor;
  for(let i=0;i<a.V.length;i++){const v=a.V[i];
    project(a,v.x+Math.sin(t*1.4+v.ph)*.6,v.y+(v.y-ay)*br+Math.cos(t*1.2+v.ph)*.6,v.part,v.w,tmp,0);
    const j=i*2;if(!v.sx){v.sx=reduce?tmp[0]:W*(a===bull?.2:.8)+(Math.random()-.5)*W*.5;v.sy=reduce?tmp[1]:Math.random()*VH;v.vx=0;v.vy=0}
    v.vx=(v.vx+(tmp[0]-v.sx)*kS)*.74;v.vy=(v.vy+(tmp[1]-v.sy)*kS)*.74;const mdx=v.sx-MX,mdy=v.sy-MY,d2=mdx*mdx+mdy*mdy;if(d2<10000){const f=(1-d2/10000)*2.4/Math.sqrt(d2+1);v.vx+=mdx*f;v.vy+=mdy*f}
    if(reduce){v.sx=tmp[0];v.sy=tmp[1]}else{v.sx+=v.vx;v.sy+=v.vy}a.S[j]=v.sx;a.S[j+1]=v.sy}}
function drawBeast(a,t){const S=a.S,glow=.3+.7*a.strength,[cx,cy]=at(a,a.def.w*.5,a.def.h*.5,null),R=a.def.w*a.k*.8;
  ctx.globalCompositeOperation='lighter';const au=ctx.createRadialGradient(cx,cy,0,cx,cy,R);au.addColorStop(0,a.color+Math.round((.06+.12*glow)*255).toString(16).padStart(2,'0'));au.addColorStop(1,a.color+'00');ctx.fillStyle=au;ctx.globalAlpha=1;ctx.fillRect(cx-R,cy-R,2*R,2*R);
  ctx.fillStyle=a.color;for(const tri of a.T){const [p,q,r]=tri.v;const ly=(S[p*2+1]+S[q*2+1]+S[r*2+1])/3;ctx.globalAlpha=(.04+.16*tri.shade+.1*Math.max(0,Math.sin(t*.9+tri.shade*9)))*glow*(ly<cy?1.25:.85);ctx.beginPath();ctx.moveTo(S[p*2],S[p*2+1]);ctx.lineTo(S[q*2],S[q*2+1]);ctx.lineTo(S[r*2],S[r*2+1]);ctx.fill()}
  ctx.strokeStyle=a.color;ctx.beginPath();for(const [u,w] of a.E){ctx.moveTo(S[u*2],S[u*2+1]);ctx.lineTo(S[w*2],S[w*2+1])}ctx.lineWidth=4;ctx.globalAlpha=(.42+.4*glow)*.18;ctx.stroke();ctx.lineWidth=1;ctx.globalAlpha=.42+.4*glow;ctx.stroke();
  ctx.fillStyle=a.tint;for(let i=0;i<a.V.length;i++){const v=a.V[i];if(!v.used)continue;const tw=.5+.5*Math.sin(t*2.6+v.ph*3);ctx.globalAlpha=(.45+.55*tw)*glow;const z=1.4+tw*1.4;ctx.fillRect(S[i*2]-z/2,S[i*2+1]-z/2,z,z);
    if(v.th<.1){ctx.globalAlpha=.55*tw*glow;ctx.drawImage(a.glow,S[i*2]-11,S[i*2+1]-11,22,22)}}
  if(a.def.eye){const [ex,ey]=at(a,a.def.eye[0],a.def.eye[1],'head'),hot=a.phase==='hit'||a.phase==='wind'?1:.65+.35*Math.sin(t*3);ctx.globalAlpha=hot;ctx.drawImage(a.glow,ex-16,ey-16,32,32);ctx.drawImage(WHITE,ex-6,ey-6,12,12)}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1}
// balance: beam on a post, on top of a live volume profile; the stronger side sinks
function drawBalance(cx,cy,L,t){const hw=Math.min(W*.36,560),hb=VH-cy-24,mxp=Math.max(...prof)||1,n=prof.length,bw=hw*2/n,cur=Math.round(20+force*14);
  for(let i=0;i<n;i++){const h=Math.max(2,prof[i]/mxp*hb*.92),x=cx-hw+i*bw,hot=i===cur;const gr=ctx.createLinearGradient(0,VH-h,0,VH);gr.addColorStop(0,hot?'rgba(255,255,255,.85)':i<20?'rgba(255,107,90,.55)':'rgba(79,209,197,.55)');gr.addColorStop(1,'rgba(20,25,41,.1)');ctx.fillStyle=gr;ctx.fillRect(x+1,VH-h,bw-2,h)}
  ctx.strokeStyle='rgba(169,177,199,.35)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx,VH-hb*.2);ctx.stroke();
  ctx.save();ctx.translate(cx,cy);ctx.rotate(bal.ang);const g=ctx.createLinearGradient(-L/2,0,L/2,0);g.addColorStop(0,TEAL);g.addColorStop(.5,'#EEF1F8');g.addColorStop(1,CORAL);
  ctx.shadowColor=force>0?TEAL:CORAL;ctx.shadowBlur=18+Math.abs(force)*14;ctx.fillStyle=g;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(-L/2,-3.5,L,7,4);else ctx.rect(-L/2,-3.5,L,7);ctx.fill();ctx.shadowBlur=0;
  ctx.fillStyle='rgba(14,18,32,.7)';for(let i=-10;i<=10;i++){if(!i)continue;ctx.fillRect(i*L/22-.5,-2,1,4)}ctx.restore();
  ctx.fillStyle='#EEF1F8';ctx.beginPath();ctx.arc(cx,cy,6,0,6.283);ctx.fill();ctx.fillStyle=force>0?TEAL:CORAL;ctx.beginPath();ctx.arc(cx,cy,3,0,6.283);ctx.fill();
  // price tag on the pivot
  ctx.font='600 12px "JetBrains Mono",ui-monospace,monospace';ctx.textAlign='center';ctx.fillStyle='rgba(238,241,248,.9)';ctx.fillText(price.toFixed(2),cx,cy-16);ctx.font='700 10px Manrope,sans-serif';ctx.fillStyle=force>0?TEAL:CORAL;ctx.fillText((force>0?'▲ ':'▼ ')+Math.round(Math.abs(force)*100)+'%',cx,cy-31);ctx.textAlign='start'}
function frame(now){if(!heroVis&&!reduce)return;if(!reduce&&now-moved>1500&&now-drawn<30){requestAnimationFrame(frame);return}drawn=now;const dt=Math.min(64,now-last);last=now;const t=now/1000,d=dt/1000;
  market(d);ctx.clearRect(-30,-30,W+60,H+60);ctx.save();if(fx.shake>.3){ctx.translate((Math.random()-.5)*fx.shake,(Math.random()-.5)*fx.shake);fx.shake*=.86}
  const narrow=W<760,cy=VH*(narrow?.86:.88),L=narrow?W*.94:Math.min(W*.88,1420),k=narrow?W/1180:Math.max(.42,Math.min(.85,Math.min(W/2100,VH/900)));
  // glow of the winning side and a faint grid
  const gx=W*(.5-force*.3),gg=ctx.createRadialGradient(gx,cy,0,gx,cy,W*.55);gg.addColorStop(0,force>0?'rgba(79,209,197,.09)':'rgba(255,107,90,.09)');gg.addColorStop(1,'rgba(14,18,32,0)');ctx.fillStyle=gg;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(38,44,66,.4)';ctx.lineWidth=1;ctx.beginPath();for(let y=VH*.12;y<VH;y+=VH/9){ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();
  bal.vel+=((-force*.15)-bal.ang)*.018;bal.vel*=.93;bal.ang=Math.max(-.17,Math.min(.17,bal.ang+bal.vel));
  const cx=W/2-mx*16,c=Math.cos(bal.ang),s=Math.sin(bal.ang),off=L*(narrow?.3:.4);
  bull.k=bear.k=k;bull.beam=bear.beam=bal.ang;bull.bx=cx-off*c;bull.by=cy-off*s-3.5;bear.bx=cx+off*c;bear.by=cy+off*s-3.5;
  bull.strength=Math.max(0,Math.min(1,.5+force*.8));bear.strength=Math.max(0,Math.min(1,.5-force*.8));
  act(bull,d,t);act(bear,d,t);updateBeast(bull,t);updateBeast(bear,t);
  drawBalance(cx,cy,L,t);drawBeast(bull,t);drawBeast(bear,t);
  // floating price labels tied to mesh nodes
  if(!reduce&&(fx.labelT-=d)<=0&&!(narrow&&fx.labels.length>=2)){fx.labelT=.35+Math.random()*.5;const a=Math.random()<.5+force*.3?bull:bear;label(a,Math.random()<.5?(price+(Math.random()-.5)*8).toFixed(2):(a===bull?'▲ ':'▼ ')+(Math.random()*2).toFixed(2)+'%',false)}
  ctx.font='600 10px "JetBrains Mono",ui-monospace,monospace';const placed=[];
  for(let i=fx.labels.length-1;i>=0;i--){const l=fx.labels[i];l.life-=d/(l.big?1.6:2.6);if(l.life<=0){fx.labels.splice(i,1);continue}const x0=l.a.S[l.i*2],y0=l.a.S[l.i*2+1],x1=x0+l.ox,y1=y0+l.oy-(1-l.life)*14,al=Math.min(1,l.life*2.5)*(l.big?1:.75);
    {const lw=(l.big?8:6.2)*l.text.length+6,lx=l.ox>0?x1:x1-lw,ly=y1-(l.big?18:14);if(placed.some(r=>lx<r[0]+r[2]&&lx+lw>r[0]&&ly<r[1]+18&&ly+18>r[1]))continue;placed.push([lx,ly,lw])}
    ctx.globalAlpha=al*.5;ctx.strokeStyle=l.a.color;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.lineTo(x1+(l.ox>0?24:-24),y1);ctx.stroke();ctx.globalAlpha=al;ctx.fillStyle=l.big?'#ffffff':l.a.tint;ctx.font=(l.big?'700 13px ':'600 10px ')+'"JetBrains Mono",ui-monospace,monospace';ctx.textAlign=l.ox>0?'left':'right';ctx.fillText(l.text,x1+(l.ox>0?2:-2),y1-4)}
  ctx.textAlign='start';ctx.globalCompositeOperation='lighter';
  for(let i=fx.rings.length-1;i>=0;i--){const r=fx.rings[i];r.r+=dt*(r.arc?.22:.32);r.life-=dt/700;if(r.life<=0){fx.rings.splice(i,1);continue}ctx.globalAlpha=r.life*.85;ctx.strokeStyle=r.c;ctx.lineWidth=2.4*r.life+.5;ctx.beginPath();if(r.arc)ctx.arc(r.x,r.y,r.r,Math.PI*.72,Math.PI*1.28);else ctx.arc(r.x,r.y,r.r,0,6.283);ctx.stroke()}
  for(let i=fx.sparks.length-1;i>=0;i--){const p=fx.sparks[i];p.x+=p.vx;p.y+=p.vy;p.vx*=.97;p.vy=p.vy*.97+.04;p.life-=.018;if(p.life<=0){fx.sparks.splice(i,1);continue}const z=p.s||2;ctx.globalAlpha=p.life;ctx.fillStyle=p.c;ctx.fillRect(p.x-z/2,p.y-z/2,z,z)}
  // embers drifting off the losing side
  if(!reduce&&Math.random()<.5){const a=force>0?bear:bull,i=(Math.random()*a.V.length)|0;if(a.V[i].used)fx.sparks.push({x:a.S[i*2],y:a.S[i*2+1],vx:(Math.random()-.5)*.6,vy:-.6-Math.random()*.8,life:.9,c:a.color,s:1.6})}
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.restore();
  if(!reduce)requestAnimationFrame(frame)}
requestAnimationFrame(frame);
// Buy / Sell under the balance: the visitor's push moves the simulated market and sends that side's beast to strike
document.querySelectorAll('[data-push]').forEach(b=>b.addEventListener('click',()=>{const dir=+b.dataset.push,a=dir>0?bull:bear;bias=Math.max(-1.6,Math.min(1.6,bias+dir*.45));moved=performance.now();
  if(reduce){market(0);bal.ang=-force*.15;requestAnimationFrame(frame);return}
  if(a.phase==='idle'||a.phase==='recover'){a.phase='wind';a.pt=0}}));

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
