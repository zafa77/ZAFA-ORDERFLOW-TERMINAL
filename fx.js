// ZAFA stages: a small runner for the site's canvas effects.
// Rule of the site: nothing is tied to scrolling. A stage rests as a still picture, moves while the pointer is over it
// or for a moment after a click, then stops drawing. Stages are built only when they come near the screen.
(()=>{'use strict';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
// move v towards t at a rate per second; with reduced motion it lands at once
const ap=(v,t,rate,dt)=>reduce?t:Math.abs(t-v)<.0005?t:v+(t-v)*(1-Math.exp(-rate*dt));
const all=[];let raf=0,last=0;
function wake(){if(!raf){raf=requestAnimationFrame(loop)}}
function loop(now){raf=0;const gap=(now-last)/1000,dt=cl(gap,.001,.05);last=now;let more=false;
  for(const s of all){if(!s.seen||!s.paint)continue;const want=!reduce&&(s.over||now<s.until||(s.o.always&&s.o.always()));
    if(!want&&!s.busy&&!s.dirty&&s.e===0)continue;more=true;
    if(s.o.fps&&!s.dirty&&now-s.at<1000/s.o.fps-4)continue;
    const d=s.o.fps?cl((now-s.at)/1000,.001,.08):dt;s.at=now;
    s.e=want?ap(s.e,1,4,d):s.e<.01?0:ap(s.e,0,2.2,d);s.clock+=d*s.e;
    s.x=ap(s.x,s.over||want?s.px:.5,6,d);s.y=ap(s.y,s.over||want?s.py:.5,6,d);
    // a slow graphics card gets fewer pixels, not fewer frames
    if(s.o.gl&&!s.dirty){s.slow=gap>.034&&gap<.4?s.slow+1:Math.max(0,s.slow-1);if(s.slow>12&&s.q>.35){s.q*=.72;s.slow=0;size(s)}}
    s.dirty=false;s.busy=!!s.paint(s,d)&&!reduce}
  if(more)wake()}
function size(s){const b=s.el;s.W=b.clientWidth;s.H=b.clientHeight;if(!s.W||!s.H)return;
  s.r=(s.o.px?Math.min(1,s.o.px/s.W):Math.min(2,devicePixelRatio||1)*(s.o.scale||1))*s.q;
  if(b.tagName==='CANVAS'){b.width=Math.max(1,Math.round(s.W*s.r));b.height=Math.max(1,Math.round(s.H*s.r))}s.fit&&s.fit();s.dirty=true;wake()}
// el: what is drawn; make(s) returns the painter, or null when it cannot run (no WebGL)
function stage(el,make,o={}){const s={el,o,W:0,H:0,r:1,q:1,x:.5,y:.5,px:.5,py:.5,over:false,e:0,clock:o.clock||0,until:0,seen:false,busy:false,dirty:true,paint:null,at:0,slow:0};
  const hit=o.hit||el.parentElement;
  s.kick=(sec=2)=>{s.until=Math.max(s.until,performance.now()+sec*1000);s.dirty=true;wake()};
  s.poke=()=>{s.dirty=true;wake()};
  s.point=e=>{const b=el.getBoundingClientRect();s.px=cl((e.clientX-b.left)/(b.width||1));s.py=cl((e.clientY-b.top)/(b.height||1))};
  hit.addEventListener('pointermove',e=>{s.point(e);if(o.move||e.pointerType==='touch')s.kick(o.move||1.4);else if(!s.over){s.over=true;wake()}s.moved&&s.moved(e)},{passive:true});
  hit.addEventListener('pointerleave',()=>{s.over=false;s.left&&s.left();wake()});
  const build=()=>{s.paint=make(s);if(!s.paint){(el.closest('section')||el.parentElement).classList.add('no-gl');return}size(s)};
  new IntersectionObserver(es=>{s.seen=es[0].isIntersecting;if(s.seen){if(!s.paint)build();s.dirty=true;wake()}},{rootMargin:'160px'}).observe(el);
  new ResizeObserver(()=>s.paint&&size(s)).observe(el);
  el.addEventListener('webglcontextlost',e=>{e.preventDefault();s.paint=null});el.addEventListener('webglcontextrestored',build);
  all.push(s);return s}
// ---- WebGL helpers
const NOISE=`float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.03+7.)*.28+n(p*4.1+3.)*.14;}
const vec3 T=vec3(.31,.82,.77),C=vec3(1.,.42,.35),V=vec3(.7,.55,1.),G=vec3(.91,.79,.53),B=vec3(.043,.055,.102);`;
const HEAD='precision highp float;uniform vec2 R,M;uniform float t,k,m;'+NOISE;
function gl(el){return el.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,powerPreference:'low-power'})}
function program(g,vs,fs){const p=g.createProgram();for(const [ty,src] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){const o=g.createShader(ty);g.shaderSource(o,src);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS)&&!g.isContextLost())console.error('ZAFA shader: '+g.getShaderInfoLog(o));g.attachShader(p,o)}
  g.bindAttribLocation(p,0,'a');g.linkProgram(p);const c={};return {p,u:n=>n in c?c[n]:(c[n]=g.getUniformLocation(p,n))}}
// one full-screen triangle with a fragment shader; vals(s,dt) returns {k,m,busy}
function shader(body,vals){return s=>{const g=gl(s.el);if(!g)return null;const P=program(g,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}',HEAD+body);
  g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.useProgram(P.p);
  return (st,dt)=>{const v=vals(st,dt);g.viewport(0,0,st.el.width,st.el.height);g.uniform2f(P.u('R'),st.el.width,st.el.height);g.uniform2f(P.u('M'),st.x,1-st.y);g.uniform1f(P.u('t'),st.clock);g.uniform1f(P.u('k'),v.k||0);g.uniform1f(P.u('m'),v.m||0);g.drawArrays(g.TRIANGLES,0,3);return v.busy}}}
// ---- 2D helpers shared by the site's canvases
const T=[79,209,197],C=[255,107,90],V=[180,140,255],G=[232,201,135],I=[238,241,248],M=[169,177,199];
const ro=()=>!!window.ZafaI18n&&ZafaI18n.lang==='ro',tr=(en,r)=>ro()?r:en;
const num=(n,d=0)=>n.toLocaleString(ro()?'ro-RO':'en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
// money with its sign: +$1,200 in English, +1.200 $ in Romanian
const usd=(n,sign=true)=>{const v=Math.round(n),a=num(Math.abs(v)),s=v<0?'\u2212':sign&&v>0?'+':'';return s+(ro()?a+' $':'$'+a)};
const rgba=(c,a=1)=>`rgba(${c},${a})`,font=(px,w=700)=>`${w} ${px}px Manrope,"Segoe UI",system-ui,sans-serif`;
const seed=s=>()=>(s=s*16807%2147483647)/2147483647;
function text(g,t,x,y,c,f,al='left'){g.font=f;g.fillStyle=c;g.textAlign=al;g.textBaseline='middle';g.fillText(t,x,y)}
// a 2D stage: draw(g,s,dt)=>busy in CSS pixels
function flat(el,draw,o){return stage(el,s=>{const g=el.getContext('2d');return (st,dt)=>{g.setTransform(s.r,0,0,s.r,0,0);g.clearRect(0,0,s.W,s.H);return draw(g,s,dt)}},o)}
// made-up candles: never market data
function candles(n,sd=7,vol=()=>1){const r=seed(sd),out=[];let p=50,v=0;for(let i=0;i<n;i++){const k=vol(i);v=v*.7+(r()-.5)*2.4*k;const o=p,c=p+v+(r()-.5)*2*k;out.push({o,c,h:Math.max(o,c)+r()*1.2*k,l:Math.min(o,c)-r()*1.2*k});p=c}return out}
function candle(g,d,x,w,Y,up,down,a=1){g.globalAlpha=a;g.fillStyle=g.strokeStyle=d.c>=d.o?up:down;g.lineWidth=1;g.beginPath();g.moveTo(x,Y(d.h));g.lineTo(x,Y(d.l));g.stroke();const y=Y(Math.max(d.o,d.c));g.fillRect(x-w/2,y,w,Math.max(1.5,Y(Math.min(d.o,d.c))-y));g.globalAlpha=1}
window.ZafaFx={reduce,cl,mix,ap,stage,gl,program,shader,NOISE,draw:{T,C,V,G,I,M,tr,num,usd,rgba,font,seed,text,flat,candles,candle}};
})();
