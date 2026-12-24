// ZAFA home effects, all original and synthetic: the fading background that follows the market, the glass candle, the
// liquidity landscape, the terminal in layers, the bull that turns into a bear and the liquid metal mark.
// They answer to the pointer and to clicks, never to scrolling (see fx.js).
(()=>{'use strict';
const F=window.ZafaFx,home=window.ZafaHome;if(!F||!home)return;
const {reduce,cl,mix,ap,stage}=F,$=id=>document.getElementById(id),TAU=Math.PI*2,ez=t=>t*t*(3-2*t);
const tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const T=[79,209,197],C=[255,107,90],V=[180,140,255],G=[232,201,135],rgba=(c,a)=>'rgba('+c+','+a+')';

// ---- mood of the page: -1 sellers, +1 buyers. The hero market feeds it and every Buy or Sell on the page pushes it.
let push=0,mood=0,flash=0;
const aura=stage($('aura'),F.shader(`void main(){vec2 u=gl_FragCoord.xy/R,q0=vec2(u.x*R.x/R.y,u.y),p=q0*.9;
vec2 q=vec2(fb(p+t*.05),fb(p*1.1-t*.04+5.));float f=fb(p*vec2(.8,1.3)+q*2.2+vec2(t*.05,0));float g=fb(p*.9+q*1.6-t*.03+9.);
float b=u.x+(q.x-.5)*1.2-m*.75;vec3 c=mix(T,V,smoothstep(.12,.5,b));c=mix(c,C,smoothstep(.45,.88,b));c=mix(c,G,smoothstep(.55,.8,g)*.45);
float r=smoothstep(.3,.75,f),fold=pow(1.-abs(2.*fract(f*3.2+g)-1.),3.);
float side=mix(.4,1.,smoothstep(.12,.5,abs(u.x-.5)));float lift=(.42+.5*k)*side;
vec3 o=B+c*(r*.62+fold*.2*r)*lift;o+=c*.16*exp(-7.*length((u-M)*vec2(R.x/R.y,1.)));
o+=(m>0.?T:C)*k*.5*exp(-3.*length(vec2((u.x-.5)*R.x/R.y,u.y-.02)));o+=(h(gl_FragCoord.xy)-.5)*.012;gl_FragColor=vec4(o,1);}`,
  (s,dt)=>{push*=Math.pow(.72,dt);if(Math.abs(push)<.01)push=0;const to=cl(home.force()*.55+push,-1,1);mood=ap(mood,to,3,dt);flash=ap(flash,0,1.6,dt);return {k:flash,m:mood,busy:Math.abs(to-mood)>.004||flash>.004||push!==0}}),
  {hit:document.documentElement,px:460,fps:30,move:1.2,always:home.seen,gl:true,clock:14});
function lean(d,f=.8){push=cl(push+d,-1.2,1.2);flash=f;aura.poke()}
home.lean=lean;
document.querySelectorAll('[data-push],[data-side]').forEach(b=>b.addEventListener('click',()=>lean((b.dataset.push==='1'||b.dataset.side==='buy')?.7:-.7)));

// ---- glass candle: turns under the pointer; a click spins it open and story.js shows the footprint inside
{const sec=$('inside'),cv=$('glassCanvas');if(sec&&cv){let open=0,to=0;
 const s=stage(cv,F.shader(`mat3 rot;float bx(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float d3(vec3 p){p=rot*p;float w=max(length(p.xz)-.05,abs(p.y)-1.5);float a=bx(p,vec3(.46,.86,.46),.17);float q=clamp(.5+.5*(w-a)/.06,0.,1.);return mix(w,a,q)-.06*q*(1.-q);}
vec3 nr(vec3 p){vec2 e=vec2(.002,0);return normalize(vec3(d3(p+e.xyy)-d3(p-e.xyy),d3(p+e.yxy)-d3(p-e.yxy),d3(p+e.yyx)-d3(p-e.yyx)));}
vec3 env(vec3 d){float a=d.x*.9+d.y*.5+.25*sin(d.y*4.+t*.6);vec3 c=mix(T,V,smoothstep(-.9,-.25,a));c=mix(c,C,smoothstep(-.35,.25,a));c=mix(c,G,smoothstep(.55,1.,a));float s=smoothstep(.12,.0,abs(fract(d.y*1.3+d.x*.6+.1)-.5)-.13);return c*(.5+.75*s)+pow(max(d.y,0.),6.)*.7;}
void main(){vec2 p=(gl_FragCoord.xy*2.-R)/min(R.x,R.y);float a=.62+t*.7+(M.x-.5)*2.6+k*k*8.,b=(M.y-.5)*.9-.2,z=.14*(1.-k);
rot=mat3(cos(a),0,sin(a),0,1,0,-sin(a),0,cos(a))*mat3(1,0,0,0,cos(b),-sin(b),0,sin(b),cos(b))*mat3(cos(z),-sin(z),0,sin(z),cos(z),0,0,0,1);
vec3 o=vec3(0,0,4.6),d=normalize(vec3(p,-2.75-k*1.2));float s=2.6,q=1.,near=1.;for(int i=0;i<72;i++){q=d3(o+d*s);near=min(near,q/s);if(q<.002||s>6.5)break;s+=q;}
float px=2./(min(R.x,R.y)*2.75);float al=q<.004?1.:1.-smoothstep(0.,px*1.6,near);vec3 c=vec3(1.,.72,.66);
if(q<.004){vec3 x=o+d*s,N=nr(x);float F=pow(1.-max(dot(-d,N),0.),3.);vec3 r=refract(d,N,.7);float l=.05;for(int i=0;i<26;i++){float e=-d3(x+r*l);if(e<.002)break;l+=max(e,.02);}
vec3 y=x+r*l,K=-nr(y),g;for(int i=0;i<3;i++){float j=1.32+float(i)*.07;vec3 v=refract(r,K,j);if(dot(v,v)<.1)v=reflect(r,K);vec3 e=env(v);if(i==0)g.r=e.r;else if(i==1)g.g=e.g;else g.b=e.b;}
c=g*exp(-l*.14)*1.15;c=mix(c,C*(.35+.8*dot(c,vec3(.33))),.62);c=mix(c,env(reflect(d,N))*1.5+.12,.12+.8*F);c+=pow(max(dot(reflect(d,N),normalize(vec3(-.5,.8,.7))),0.),70.)*1.1;c=pow(c,vec3(.88));}
vec2 e=gl_FragCoord.xy/R;float ed=smoothstep(0.,.25,e.x)*smoothstep(0.,.25,1.-e.x)*smoothstep(0.,.2,e.y)*smoothstep(0.,.2,1.-e.y);
vec3 gw=mix(T,C,smoothstep(-.9,.3,p.x))*(.26+.5*k)*exp(-length(p*vec2(1.,.75))*1.7)*ed;gl_FragColor=vec4(clamp(c,0.,1.)*al+gw*(1.-al),al);}`,
  (st,dt)=>{open=reduce?to:to>open?Math.min(1,open+dt/.75):Math.max(0,open-dt/.6);cv.style.opacity=(1-ez(cl((open-.5)/.5))).toFixed(3);cv.style.visibility=open>=1?'hidden':'';return {k:open,busy:open!==to}}),{hit:cv.parentElement,scale:.85,gl:true});
 const ready=()=>{if(s.paint)sec.classList.add('glass')};
 // the 2D chart hands over to the glass only once WebGL is known to work
 const probe=document.createElement('canvas').getContext('webgl');if(probe){sec.classList.add('glass');probe.getExtension('WEBGL_lose_context')?.loseContext()}
 sec.addEventListener('zafa:step',e=>{to=e.detail>0?1:0;ready();s.kick(1.2)});if(+sec.dataset.step>0){to=open=1}}}

// ---- liquidity landscape: resting orders as mountains, price as the lit path between them
{const cv=$('landCanvas'),sec=$('depth'),tag=$('landTag');if(cv&&sec){const walls=[];let hov=0,ground=null,side=1,lastA=0;const Z0=.7;
 const pr=(z)=>{let x=.55*Math.sin(z*.55)+.28*Math.sin(z*1.3+1);for(const w of walls)x-=Math.sign(w.x-w.p0)*.55*cl(w.a/1.9)*Math.exp(-((z-w.z)**2)*.5);return x};
 const HF=`uniform vec4 Wl[4];uniform vec3 P;
float pr(float z){float x=.55*sin(z*.55)+.28*sin(z*1.3+1.);for(int i=0;i<4;i++)x-=sign(Wl[i].x)*.55*clamp(Wl[i].z/1.9,0.,1.)*exp(-(z-Wl[i].y)*(z-Wl[i].y)*.5);return x;}
float hg(vec2 w,float c){float d=abs(w.x-c);float e=pow(n(vec2(floor(w.x*3.)*7.3,w.y*.35))*.6+n(vec2(w.x*3.2,w.y*.7))*.5,2.6)*1.9;e*=smoothstep(.12,.9,d)*(1.-smoothstep(3.6,6.,abs(w.x))*.55);
for(int i=0;i<4;i++){vec2 q=w-vec2(Wl[i].x+sign(Wl[i].x)*.35,Wl[i].y);float r=length(q);e+=Wl[i].z*exp(-dot(q*vec2(1.5,1.1),q*vec2(1.5,1.1))*3.2)*smoothstep(.05,.5,d);float g=Wl[i].w;e+=.28*exp(-(r-g*3.4)*(r-g*3.4)*9.)*exp(-g*1.7)*step(.001,g)*smoothstep(.05,.4,d);}
vec2 q=w-P.xy;e+=P.z*.5*exp(-dot(q,q)*2.6)*smoothstep(.1,.6,d);return e;}`;
 const s=stage(cv,st=>{const g=F.gl(cv);if(!g)return null;
  const P=F.program(g,'precision highp float;attribute vec2 a;uniform float t,asp;uniform vec2 M;'+F.NOISE+HF+`varying vec3 v;varying vec2 w;
vec4 pj(vec3 p){float a=(M.x-.5)*.34;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;p.y-=1.75;p.z-=4.3;p.yz=mat2(cos(.36),sin(.36),-sin(.36),cos(.36))*p.yz;return vec4(p.x*1.55/asp,p.y*1.55,-p.z*1.002-.1,-p.z);}
void main(){w=vec2(a.x,a.y-t*.7);float c=pr(w.y),y=hg(w,c)*(1.-smoothstep(1.2,3.,a.y)*.85);v=vec3(a.x-c,y,a.y);gl_Position=pj(vec3(a.x,y,a.y));}`,
  'precision highp float;varying vec3 v;varying vec2 w;uniform vec2 R;uniform vec3 P;'+F.NOISE+`void main(){float y=v.y;vec3 s=mix(T,C,step(0.,v.x));vec3 c=mix(B*1.1,mix(s,V,.45)*.55,smoothstep(0.,.45,y));c=mix(c,s,smoothstep(.3,.9,y));c=mix(c,G*1.15,smoothstep(1.05,1.9,y));
float g=smoothstep(.93,1.,fract(w.y*4.)),x=smoothstep(.9,1.,fract(w.x*6.));c+=s*(g*.26+x*.12)*(.25+min(y,1.5));vec2 q=w-P.xy;c+=s*P.z*.35*exp(-dot(q,q)*2.);
float f=smoothstep(2.,-7.8,v.z);c+=smoothstep(.07,.0,abs(v.x))*(1.-f)*.95+s*.25*exp(-abs(v.x)*5.)*(1.-f);
float al=(1.-pow(f,2.2))*(1.-smoothstep(5.2,8.,abs(w.x)))*smoothstep(0.,.16,gl_FragCoord.y/R.y);gl_FragColor=vec4(min(c,1.)*al,al);}`);
  const X=230,Z=170,a=[],ix=[];for(let j=0;j<Z;j++)for(let i=0;i<X;i++)a.push(-8+16*i/(X-1),-9+12.5*j/(Z-1));for(let j=0;j<Z-1;j++)for(let i=0;i<X-1;i++){const q=j*X+i;ix.push(q,q+1,q+X,q+1,q+X+1,q+X)}
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array(a),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),g.STATIC_DRAW);g.enable(g.DEPTH_TEST);g.useProgram(P.p);
  const W=new Float32Array(16);
  return (st,dt)=>{lastA=(st.x-.5)*.34;let busy=false;if(st.over)aim(st);else ground=null;const hp=ground?1:0;hov=ap(hov,hp,6,dt);if(hov!==hp)busy=true;
   W.fill(0);walls.forEach((w,i)=>{w.age+=reduce?9:dt;w.a=w.amp*(1-Math.exp(-4.5*w.age)*Math.cos(8*w.age));if(w.age<2.5)busy=true;W.set([w.x,w.z,w.a,w.age],i*4)});
   g.viewport(0,0,cv.width,cv.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.uniform1f(P.u('t'),st.clock);g.uniform1f(P.u('asp'),cv.width/cv.height);g.uniform2f(P.u('M'),st.x,st.y);g.uniform2f(P.u('R'),cv.width,cv.height);g.uniform4fv(P.u('Wl[0]'),W);
   const h=ground||s.lastG||[0,-99];if(ground)s.lastG=ground;g.uniform3f(P.u('P'),h[0],h[1],hov);g.drawElements(g.TRIANGLES,ix.length,g.UNSIGNED_SHORT,0);return busy}},{hit:sec,gl:true,clock:6});
 // where the pointer meets the ground: undo the projection of the shader above
 function aim(st){const asp=st.W/st.H,nx=(st.px*2-1)*asp/1.55,ny=(1-st.py*2)/1.55,c=Math.cos(.36),q=Math.sin(.36);let y=c*ny-q,z=-q*ny-c,k=-1.75/y;if(y>=-.02||k<0||k>16){ground=null;tag.hidden=true;return}
  const X=nx*k,Z=z*k+4.3,a=lastA,ca=Math.cos(a),sa=Math.sin(a),x=ca*X-sa*Z,zz=sa*X+ca*Z,wz=zz-st.clock*Z0;if(Math.abs(x)>6||zz>2.4){ground=null;tag.hidden=true;return}
  ground=[x,wz];side=x>pr(wz)?-1:1;tag.hidden=false;tag.style.transform=`translate(${cl(st.px*st.W+18,8,Math.max(8,st.W-tag.offsetWidth-8))}px,${cv.offsetTop+st.py*st.H-46}px)`;tag.className='land-tag '+(side>0?'buy':'sell');
  tag.textContent=(side>0?tr('Add a buy wall','Pune un zid de cumpărare'):tr('Add a sell wall','Pune un zid de vânzare'))+' · '+(Math.round((26480+x*6)*4)/4).toFixed(2)}
 function wall(x,z){const p0=0;x=Math.sign(x)*Math.max(.5,Math.abs(x));walls.push({x,z,p0,amp:1.55+Math.random()*.5,a:0,age:0});if(walls.length>4)walls.shift();lean(x<0?.55:-.55,.5);s.kick(3.2)}
 s.left=()=>{tag.hidden=true;ground=null};
 sec.addEventListener('click',e=>{const b=e.target.closest('[data-wall]');if(b){wall(+b.dataset.wall>0?-1.5-Math.random():1.5+Math.random(),-1.2-s.clock*Z0-Math.random()*1.5);return}if(e.target.closest('a,button')||!s.paint)return;s.point(e);aim(s);if(ground)wall(...ground);if(e.pointerType==='touch'){tag.hidden=true;ground=null}})}}

// ---- the terminal in layers: hover spreads it, a click keeps it open, each feature lights its own layer
{const box=$('xp'),root=$('xpStack'),items=[...document.querySelectorAll('.xp-i')],btn=$('xpToggle');if(box&&root){
 const cols=[V,T,C,G],pl=cols.map((c,i)=>{const e=document.createElement('div'),k=document.createElement('canvas');k.width=1120;k.height=630;e.style.borderColor=rgba(c,.5);e.append(k);root.append(e);return {e,g:k.getContext('2d'),z:i*2,o:1,lift:0}});
 let sd=5;const rnd=()=>(sd=sd*16807%2147483647)/2147483647,K=[];let y=380;for(let i=0;i<26;i++){const n=cl(y+(rnd()-.54)*95,150,500);K.push([y,n]);y=n}
 let g=pl[0].g;g.fillStyle='#10152A';g.fillRect(0,0,1120,630);for(let j=0;j<33;j++){let v=rnd();for(let i=0;i<56;i++){v=cl(v+(rnd()-.5)*.35);g.fillStyle=rgba(v>.8?G:v>.5?C:V,v*v*.6);g.fillRect(i*20,j*19,20,18)}}
 g=pl[1].g;g.fillStyle='rgba(12,16,30,.62)';g.fillRect(0,0,1120,630);K.forEach(([a,b],i)=>{g.fillStyle=rgba(b<a?T:C,1);g.fillRect(30+i*41+11,Math.min(a,b)-20,3,Math.abs(a-b)+40);g.fillRect(30+i*41,Math.min(a,b),25,Math.max(4,Math.abs(a-b)))});
 g=pl[2].g;g.fillStyle='rgba(18,23,41,.4)';g.fillRect(0,0,1120,630);g.font='600 19px "JetBrains Mono",ui-monospace,monospace';for(let i=0;i<6;i++)for(let j=0;j<14;j++){const a=rnd(),b=rnd(),x=60+i*172,yy=66+j*36;g.fillStyle=rgba(C,a*.6);g.fillRect(x,yy,62,32);g.fillStyle=rgba(T,b*.6);g.fillRect(x+65,yy,62,32);g.fillStyle='#EEF1F8';g.fillText((a*900|0)+9,x+9,yy+23);g.fillText((b*900|0)+9,x+74,yy+23)}
 g=pl[3].g;g.font='800 24px Manrope,"Segoe UI",sans-serif';for(const [yy,c,l] of [[150,T,'TP  +$480'],[330,G,'BUY  2 NQ'],[430,C,'SL  −$240']]){g.strokeStyle=g.fillStyle=rgba(c,1);g.lineWidth=3;g.setLineDash(c===G?[]:[14,10]);g.beginPath();g.moveTo(0,yy);g.lineTo(1120,yy);g.stroke();g.beginPath();g.roundRect?g.roundRect(850,yy-24,226,48,12):g.rect(850,yy-24,226,48);g.fill();g.fillStyle='#0B0F1B';g.fillText(l,874,yy+9)}
 let o=0,vel=0,pin=false,hot=-1,held=-1;
 const s=stage(root,()=>(st,dt)=>{const to=pin||st.over||hot>=0?1:0;if(reduce)o=to;else{vel+=(to-o)*90*dt;vel*=Math.exp(-13*dt);o+=vel*dt}const n=cl(o,0,1.15),k=st.W/600,on=hot>=0?hot:held;let mv=Math.abs(to-o)+Math.abs(vel)>.004;
  root.style.transform=`rotateX(${10+n*46+(st.y-.5)*-10}deg) rotateY(${(st.x-.5)*(1-n)*16}deg) rotateZ(${n*(-27+(st.x-.5)*22)}deg)`;
  pl.forEach((p,i)=>{const lf=on===i?26:0,op=(i===2?mix(.0,1,cl(n*1.6)):1)*(on<0||on===i?1:mix(1,.28,n));p.lift=ap(p.lift,lf,9,dt);p.o=ap(p.o,op,9,dt);if(p.lift!==lf||p.o!==op)mv=true;p.e.style.transform=`translateZ(${((i-1.5)*112*n+p.lift*n+i*1.5)*k}px)`;p.e.style.opacity=p.o.toFixed(3)});return mv},{hit:box});
 const label=()=>{btn.textContent=pin?tr('Close it','Închide-l'):tr('Take it apart','Desfă-l');btn.setAttribute('aria-pressed',String(pin));items.forEach(b=>{const me=+b.dataset.layer===(hot>=0?hot:held);b.classList.toggle('on',me);b.setAttribute('aria-pressed',String(+b.dataset.layer===held))})};
 const toggle=()=>{pin=!pin;if(!pin)held=-1;label();s.kick(1.2)};btn.addEventListener('click',toggle);box.addEventListener('click',toggle);
 items.forEach(b=>{const i=+b.dataset.layer;b.addEventListener('pointerenter',e=>{if(e.pointerType==='touch')return;hot=i;label();s.poke()});b.addEventListener('pointerleave',()=>{hot=-1;label();s.poke()});b.addEventListener('click',()=>{if(held===i){held=-1;pin=false}else{held=i;pin=true}hot=-1;label();s.kick(1.2)})});label()}}

// ---- bull, bear, candles, mark: one cloud of points. Click for the next shape; hover pushes the points apart
{const cv=$('herd');if(cv){const N=innerWidth<700?2600:4200,W=480,H=300,g=cv.getContext('2d');let A=null,E=null,u=1,cur=0,sh=[];const off=new Float32Array(N*2),ph=Float32Array.from({length:N},Math.random);
 const sample=f=>{const c=document.createElement('canvas');c.width=W;c.height=H;const q=c.getContext('2d',{willReadFrequently:true});f(q);const D=q.getImageData(0,0,W,H).data,p=[];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;if(D[i+3]>99){const e=x<2||y<2||x>W-3||y>H-3||D[i-5]<99||D[i+11]<99||D[i-W*8+3]<99||D[i+W*8+3]<99;for(let z=0;z<(e?7:1);z++)p.push([x-W/2,y-H/2,D[i],D[i+1],D[i+2],e])}}
  const o=[];for(let i=0;i<N;i++){const s=p[Math.random()*p.length|0];o.push([s[0]+Math.random(),s[1]+Math.random(),(Math.random()-.5)*(s[5]?14:46),s[2],s[3],s[4],s[0]+(Math.random()-.5)*60])}return o.sort((a,b)=>a[6]-b[6])};
 const beast=(d,c)=>q=>{q.fillStyle='rgb('+c+')';d.parts.forEach(p=>q.fill(new Path2D(p[1])))};
 const make=[()=>sample(beast(home.BULL,T)),()=>sample(beast(home.BEAR,C)),()=>sample(q=>{let y=210,s=7;const r=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<11;i++){const up=r()>.36,h=22+r()*48,n=cl(y+(up?-h:h*.8),30,270);q.fillStyle='rgb('+(up?T:C)+')';q.fillRect(24+i*40,Math.min(y,n),24,Math.abs(n-y));q.fillRect(34+i*40,Math.min(y,n)-16,4,Math.abs(n-y)+32);y=n}}),
  ()=>sample(q=>{q.translate(90,0);q.scale(3,3);q.fillStyle='rgb('+T+')';q.fill(new Path2D('M15 16H85V32.8L20.8 60.4 51 36H15Z'));q.fillStyle='rgb('+C+')';q.fill(new Path2D('M85 84H15V67.2L79.2 39.6 49 64H85Z'))})];
 const get=i=>sh[i]||(sh[i]=make[i]());
 const names=[tr('Bull','Taur'),tr('Bear','Urs'),tr('Candles','Lumânări'),'ZAFA'],said=$('herdName');
 const s=stage(cv,()=>{E=A=get(cur);return (st,dt)=>{u=reduce?1:Math.min(1,u+dt/1.15);const k=Math.min(st.W/560,st.H/350),a=(st.x-.5)*1.1,ca=Math.cos(a),sa=Math.sin(a),mx=st.px*st.W,my=st.py*st.H,hot=st.over&&!reduce;let mv=u<1;
  g.setTransform(st.r,0,0,st.r,0,0);g.clearRect(0,0,st.W,st.H);g.globalCompositeOperation='lighter';const back=Math.exp(-5*dt);
  for(let n=0;n<N;n++){const v=ez(cl((u-ph[n]*.35)/.65)),b=Math.sin(v*Math.PI),p=A[n],e=E[n],an=ph[n]*TAU*3;const x=mix(p[0],e[0],v)+Math.cos(an+v*3)*b*70,y=mix(p[1],e[1],v)+Math.sin(an+v*3)*b*55,z=mix(p[2],e[2],v),q=520/(520+x*sa+z*ca),X=st.W/2+(x*ca-z*sa)*q*k,Y=st.H/2+y*q*k;
   let ox=off[n*2]*back,oy=off[n*2+1]*back;if(hot){const dx=X+ox-mx,dy=Y+oy-my,r=dx*dx+dy*dy;if(r<5200){const f=(1-r/5200)*7/Math.sqrt(r+1);ox+=dx*f;oy+=dy*f}}if(ox*ox+oy*oy>.2)mv=true;else ox=oy=0;off[n*2]=ox;off[n*2+1]=oy;
   const w=(.8+ph[n]*1.1)*q*Math.max(.8,k);g.fillStyle='rgba('+(mix(p[3],e[3],v)|0)+','+(mix(p[4],e[4],v)|0)+','+(mix(p[5],e[5],v)|0)+','+(.45+.5*ph[n]).toFixed(2)+')';g.fillRect(X+ox,Y+oy,w,w)}g.globalCompositeOperation='source-over';return mv}},{hit:cv.parentElement});
 const show=i=>{if(i===cur)return;if(!s.paint){cur=i;said.textContent=names[i];return}A=get(cur);E=get(i);cur=i;u=0;said.textContent=names[i];s.poke()};
 cv.parentElement.addEventListener('click',()=>{const i=(cur+1)%4;show(i);if(i<2)lean(i?-.6:.6,.4)});
 document.querySelectorAll('[data-herd]').forEach(a=>{const i=+a.dataset.herd;a.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show(i)});a.addEventListener('focus',()=>show(i))})}}

// ---- the mark in liquid metal: reflections follow the pointer, a click pulls the drops apart
{const cv=$('mark');if(cv){let b=0,v=0;const s=stage(cv,F.shader(`void eg(vec2 p,vec2 a,vec2 b,inout float d,inout float s){vec2 e=b-a,w=p-a,q=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(q,q));bvec3 c=bvec3(p.y>=a.y,p.y<b.y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;}
float hz(vec2 p){float d=1e3,s=1.;eg(p,vec2(-0.7875,0.7650),vec2(0.7875,0.7650),d,s);eg(p,vec2(0.7875,0.7650),vec2(0.7875,0.3870),d,s);eg(p,vec2(0.7875,0.3870),vec2(-0.6570,-0.2340),d,s);eg(p,vec2(-0.6570,-0.2340),vec2(0.0225,0.3150),d,s);eg(p,vec2(0.0225,0.3150),vec2(-0.7875,0.3150),d,s);eg(p,vec2(-0.7875,0.3150),vec2(-0.7875,0.7650),d,s);return s*sqrt(d);}
float f(vec2 p){p+=(vec2(n(p*2.2+t*.6),n(p*2.2-t*.5+9.))-.5)*(.03+.22*abs(k));vec2 o=vec2(.35,.8)*(.012*sin(t*1.2)+.012+k*.34);return min(hz(p-o),hz(-p-o))-.012;}
void main(){vec2 p=(gl_FragCoord.xy*2.-R)/min(R.x,R.y)*1.26;float d=f(p);vec2 e=vec2(.012,0);vec2 g=vec2(f(p+e)-f(p-e),f(p+e.yx)-f(p-e.yx))/.024;
float b=clamp(-d/.17,0.,1.),H=sqrt(1.-(1.-b)*(1.-b));vec3 N=normalize(vec3(g*(1.-b)*1.5,H+.12));N.xy+=(fb(p*2.6+t*.3)-.5)*.6;vec2 q=(M-.5)*1.9;
float a=N.y*.9+N.x*.55+q.x*.7+q.y*.6+p.y*.35,s=.5+.5*sin(a*7.+t*.6);vec3 c=mix(vec3(.05,.06,.12),vec3(.95,.96,1.),smoothstep(.25,.9,s));
vec3 w=mix(T,V,smoothstep(-.7,-.1,a));w=mix(w,C,smoothstep(-.1,.45,a));w=mix(w,G,smoothstep(.5,1.1,a));c=mix(c*w*1.35,c,.22+.3*pow(s,6.));c+=w*pow(1.-b,3.)*.55;
float px=2.52/min(R.x,R.y),al=1.-smoothstep(-px,px,d);vec2 z=gl_FragCoord.xy/R;float ed=smoothstep(0.,.2,z.x)*smoothstep(0.,.2,1.-z.x)*smoothstep(0.,.2,z.y)*smoothstep(0.,.2,1.-z.y);
gl_FragColor=vec4(clamp(c,0.,1.)*al+w*.2*exp(-max(d,0.)*3.2)*ed*(1.-al),al);}`,
  (st,dt)=>{if(reduce)b=0;else{v+=-b*60*dt;v*=Math.exp(-3.2*dt);b+=v*dt}return {k:b,busy:Math.abs(b)+Math.abs(v)>.01}}),{hit:cv.parentElement,gl:true,clock:5});
 cv.parentElement.addEventListener('click',()=>{v+=8.5;s.kick(2.4)})}}
})();
