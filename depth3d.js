// The order book in 3D: price across, time into the distance, resting size as height. The first part is pure and tested; the second is the window.
// The samples come from terminal.js (ZafaTerminal.book3d); nothing is requested here and nothing is stored.
(function(root){'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// One value for every price row and time slice. null = the book did not reach that price then, which is not the same as nothing resting there.
// view = {ms, step, last, slices:[{start,end,bins:[[price,buy,sell]]}]}. Rows are centred on the last price.
function build(view,maxRows=60){
  const kept=new Map();
  for(const s of view?.slices||[]){if(!s.bins.length)continue;const at=Math.floor(s.start/view.ms),old=kept.get(at);if(!old||s.end-s.start>old.end-old.start)kept.set(at,s)}
  const slices=[...kept].sort((a,b)=>a[0]-b[0]);if(!slices.length||!(view.step>0))return null;
  const row=p=>Math.round(p/view.step);let lo=Infinity,hi=-Infinity;
  for(const [,s]of slices)for(const b of s.bins){const r=row(b[0]);if(r<lo)lo=r;if(r>hi)hi=r}
  if(hi-lo+1>maxRows){const mid=Number.isFinite(view.last)?clamp(Math.floor(view.last/view.step),lo,hi):Math.round((lo+hi)/2);lo=clamp(mid-Math.floor(maxRows/2),lo,hi-maxRows+1);hi=lo+maxRows-1}
  const n=hi-lo+1,all=[],out=slices.map(([at,s])=>{const buy=new Array(n).fill(null),sell=new Array(n).fill(null),rows=s.bins.map(b=>row(b[0])),from=Math.max(lo,Math.min(...rows)),to=Math.min(hi,Math.max(...rows));
    for(let r=from;r<=to;r++)buy[r-lo]=sell[r-lo]=0;
    for(const [p,b,a]of s.bins){const i=row(p)-lo;if(i>=0&&i<n){buy[i]+=b;sell[i]+=a}}
    for(let i=0;i<n;i++)if(buy[i]!==null&&buy[i]+sell[i]>0)all.push(buy[i]+sell[i]);
    return {at,start:s.start,buy,sell}});
  if(!all.length)return null;all.sort((a,b)=>a-b);
  // one huge order must not flatten the rest: heights stop at the 99th percentile
  const top=all[Math.min(all.length-1,Math.floor(all.length*.99))],first=out[0].at,last=out.at(-1).at;
  return {ms:view.ms,step:view.step,lo,n,slices:out,first,last,top,max:all.at(-1),price:i=>(lo+i)*view.step}}
const size=(s,i)=>s.buy[i]===null?null:s.buy[i]+s.sell[i];
const height=(q,top)=>q===null?null:clamp(q/top,0,1);

// Camera: yaw turns around the vertical axis, pitch 0 looks from the side and 90 from above. Scene: x -1..1, z -1..1 (1 = now), y 0..1 up.
function camera(yaw,pitch,zoom,w,h){const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),far=4.6,k=Math.min(w*1.32,h*1.9)*zoom;
  return {eye:{x:far*cp*sy,z:far*cp*cy},
    at(x,y,z){const u=y*.62-.18,a=x*cy-z*sy,b=x*sy+z*cy,d=far-(b*cp+u*sp),f=k*1.85/d/2;return {x:w/2+a*f,y:h*.48-(u*cp-b*sp)*f,d}}}}
// Indices from the farthest from the eye to the nearest: drawn in this order, near tiles cover far ones.
function order(count,pos,eye){return Array.from({length:count},(_,i)=>i).sort((a,b)=>Math.abs(pos(b)-eye)-Math.abs(pos(a)-eye))}
// Round values for an axis, about `want` of them
function ticks(a,b,want){const raw=(b-a)/Math.max(1,want);if(!(raw>0))return [];const e=10**Math.floor(Math.log10(raw)),s=[1,2,5,10].map(m=>m*e).find(v=>v>=raw*.999),out=[];for(let i=Math.ceil(a/s-1e-9);i*s<=b+s*1e-9;i++)out.push(Number((i*s).toPrecision(12)));return out}
const api={build,size,height,camera,order,ticks};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ZafaDepth3D=api;
})(typeof window!=='undefined'?window:globalThis);

if(typeof document!=='undefined')(()=>{'use strict';
const D=window.ZafaDepth3D,T=()=>window.ZafaTerminal,tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
if(!T()?.book3d||T().pane!=null)return;
const el=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e};
const HOME={yaw:-.62,pitch:.62,zoom:1},TOP={yaw:0,pitch:Math.PI/2-.001,zoom:1},SIDE={yaw:0,pitch:.16,zoom:1};
let ui=null,cam={...HOME},grid=null,view=null,hover=null,mouse=null,queued=false,timer=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),compact=v=>v>=1e6?(v/1e6).toFixed(1)+'M':v>=1e4?(v/1e3).toFixed(0)+'K':v>=1e3?(v/1e3).toFixed(1)+'K':v>=10?v.toFixed(0):v>=1?v.toFixed(1):v.toPrecision(2);
const css=n=>getComputedStyle(document.body).getPropertyValue(n).trim(),rgb=h=>{const n=parseInt((/^#([0-9a-f]{6})/i.exec(h)||[])[1]||'94a3b8',16);return [n>>16,n>>8&255,n&255]},mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const clock=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Bucharest',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(t),money=p=>p.toFixed(grid.step<1?Math.min(6,Math.ceil(-Math.log10(grid.step))):0);

function make(){
  const d=el('dialog',{id:'depth3d',class:'indicator-window','aria-label':tr('Order book in 3D','Ordinele din piață în 3D')}),head=el('div',{class:'window-head'}),x=el('button',{type:'button','aria-label':tr('Close','Închide'),'data-window-close':'depth3d'},'×'),body=el('div',{class:'window-body'}),bar=el('div',{class:'d3-bar'});
  x.onclick=()=>d.close();head.append(el('strong',{},tr('Order book in 3D','Ordinele din piață în 3D')),x);
  const group=(label,list,now,pick)=>{const g=el('div',{class:'d3-group',role:'group','aria-label':label});for(const [v,t]of list){const b=el('button',{type:'button','aria-pressed':String(v===now)},t);b.onclick=()=>{for(const o of g.children)o.setAttribute('aria-pressed',String(o===b));pick(v)};g.append(b)}return g};
  ui={d,minutes:5,wide:true,canvas:el('canvas',{tabindex:'0',role:'img','aria-label':tr('3D view. Drag or use the arrow keys to turn it, plus and minus to zoom.','Vedere 3D. Trage sau folosește săgețile ca să o rotești, plus și minus pentru zoom.')}),note:el('p',{class:'note'}),read:el('div',{class:'d3-read','aria-live':'off'})};
  const cams=el('div',{class:'d3-group'});for(const [t,c]of [[tr('3D','3D'),HOME],[tr('Top','De sus'),TOP],[tr('Side','Din față'),SIDE]]){const b=el('button',{type:'button'},t);b.onclick=()=>{cam={...c};draw()};cams.append(b)}
  bar.append(group(tr('Time','Timp'),[[5,'5m'],[15,'15m'],[30,'30m']],ui.minutes,v=>{ui.minutes=v;refresh()}),group(tr('Prices','Prețuri'),[[true,tr('Wide','Larg')],[false,tr('Near price','Lângă preț')]],ui.wide,v=>{ui.wide=v;refresh()}),cams);
  const stage=el('div',{class:'d3-stage'});stage.append(ui.canvas,ui.read);body.append(bar,stage,ui.note);d.append(head,body);document.body.append(d);T().dragWindow(d);
  d.addEventListener('close',()=>{clearInterval(timer);timer=null;T().book3dOpen=false});
  new ResizeObserver(draw).observe(stage);controls(ui.canvas)}

function controls(c){const down=new Map();let gap=0;
  c.addEventListener('pointerdown',e=>{down.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId);gap=0;c.focus({preventScroll:true})});
  c.addEventListener('pointermove',e=>{const old=down.get(e.pointerId);if(!old){point(e);return}
    mouse=null;
    const now=[e.clientX,e.clientY];down.set(e.pointerId,now);
    if(down.size===2){const [a,b]=[...down.values()],g=Math.hypot(a[0]-b[0],a[1]-b[1]);if(gap)cam.zoom=clamp(cam.zoom*g/gap,.5,4);gap=g}
    else if(down.size===1){cam.yaw-=(now[0]-old[0])*.008;cam.pitch=clamp(cam.pitch+(now[1]-old[1])*.006,.06,TOP.pitch)}
    draw()});
  const up=e=>{down.delete(e.pointerId);gap=0;if(!down.size)point(e)};c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);
  c.addEventListener('pointerleave',()=>{if(!down.size&&mouse&&matchMedia('(hover:hover)').matches){mouse=null;draw()}});
  c.addEventListener('wheel',e=>{e.preventDefault();cam.zoom=clamp(cam.zoom*Math.exp(-clamp(e.deltaY,-120,120)*.0015),.5,4);draw()},{passive:false});
  c.addEventListener('keydown',e=>{const k=e.key;if(k==='ArrowLeft')cam.yaw+=.1;else if(k==='ArrowRight')cam.yaw-=.1;else if(k==='ArrowUp')cam.pitch=clamp(cam.pitch+.08,.06,TOP.pitch);else if(k==='ArrowDown')cam.pitch=clamp(cam.pitch-.08,.06,TOP.pitch);else if(k==='+'||k==='=')cam.zoom=clamp(cam.zoom*1.12,.5,4);else if(k==='-')cam.zoom=clamp(cam.zoom/1.12,.5,4);else return;e.preventDefault();e.stopPropagation();draw()})}
let spots=[];
function point(e){const r=ui.canvas.getBoundingClientRect();mouse=[e.clientX-r.left,e.clientY-r.top];draw()}
// the drawn point under the pointer; looked up again at every drawing, because the surface moves on with time
function pick(){if(!mouse)return null;let best=null,near=22*22;for(const s of spots){const q=(s.x-mouse[0])**2+(s.y-mouse[1])**2;if(q<near){near=q;best=s}}return best}

function refresh(){if(!ui?.d.open)return;view=document.hidden?view:T().book3d({minutes:ui.minutes,wide:ui.wide});grid=view?D.build(view):null;
  ui.note.textContent=!grid?'':tr('Height = size resting at each price, averaged over ','Înălțimea = câte ordine stau la fiecare preț, media pe ')+view.ms/1000+' s. '+(view.recorded<ui.minutes*6e4*.8?tr('Recorded so far: ','Înregistrat până acum: ')+Math.max(1,Math.round(view.recorded/6e4))+' min. ':'')+tr('Orders can be cancelled at any moment.','Ordinele pot fi retrase oricând.');draw()}
function draw(){if(queued||!ui?.d.open)return;queued=true;requestAnimationFrame(()=>{queued=false;paint()})}

function paint(){const c=ui.canvas,w=c.parentElement.clientWidth,h=c.parentElement.clientHeight,k=Math.min(2,devicePixelRatio||1);if(!w||!h)return;
  if(c.width!==Math.round(w*k)||c.height!==Math.round(h*k)){c.width=Math.round(w*k);c.height=Math.round(h*k)}
  const x=c.getContext('2d'),light=document.documentElement.classList.contains('zen-light'),bg=light?'#FFFFFF':css('--z-bg')||'#0E1220',back=rgb(bg),ink=light?'#141a26':'#f3f6fb',soft=light?'#5a6475':'#93a0b4',buy=rgb(css('--z-up')||'#4FD1C5'),sell=rgb(css('--z-down')||'#FF6B5A'),line=light?'rgba(20,26,38,.16)':'rgba(255,255,255,.14)';
  x.setTransform(k,0,0,k,0,0);x.fillStyle=bg;x.fillRect(0,0,w,h);spots=[];ui.read.textContent='';
  if(!grid||grid.slices.length<2){x.fillStyle=soft;x.font='500 13px Manrope,system-ui,sans-serif';x.textAlign='center';x.fillText(T().replay?tr('No recorded orders in this replay.','Replay-ul acesta nu are ordine înregistrate.'):tr('Collecting the order book…','Se adună ordinele din piață…'),w/2,h/2);return}
  const P=D.camera(cam.yaw,cam.pitch,cam.zoom,w,h),span=Math.max(1,grid.last-grid.first),X=i=>grid.n>1?i/(grid.n-1)*2-1:0,Z=at=>(at-grid.first)/span*2-1,S=grid.slices;
  // floor and its grid, under everything
  const path=(pts,close)=>{x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p.x,p.y):x.moveTo(p.x,p.y));if(close)x.closePath()};
  x.lineWidth=1;x.strokeStyle=line;path([P.at(-1,0,-1),P.at(1,0,-1),P.at(1,0,1),P.at(-1,0,1)],true);x.stroke();
  const flat=cam.pitch>1.35,small=w<560,front=P.eye.z>=0?1:-1,side=P.eye.x>=0?1:-1,rowMid=view.range?.5:0;x.font='500 '+(small?10:11)+'px "JetBrains Mono",ui-monospace,monospace';
  const prices=D.ticks(grid.price(0),grid.price(grid.n-1),small?4:7),px=p=>X(p/grid.step-grid.lo-rowMid);
  for(const p of prices){path([P.at(px(p),0,-1),P.at(px(p),0,1)]);x.stroke()}
  const total=span*grid.ms,cuts=[0,.25,.5,.75,1];for(const q of cuts){const z=1-q*2;path([P.at(-1,0,z),P.at(1,0,z)]);x.stroke()}
  // tiles between four known points, far ones first
  const pts=S.map((s,j)=>{const z=Z(s.at);return s.buy.map((_,i)=>{const q=D.size(s,i);if(q===null)return null;const p=P.at(X(i),flat?0:D.height(q,grid.top),z);p.v=D.height(q,grid.top);p.i=i;p.j=j;return p})});
  const js=D.order(S.length-1,j=>(Z(S[j].at)+Z(S[j+1].at))/2,P.eye.z),is=D.order(grid.n-1,i=>(X(i)+X(i+1))/2,P.eye.x),color=(s,i,v,lit)=>{const b=s.buy[i],a=s.sell[i],base=mix(sell,buy,a+b>0?b/(a+b):.5),t=clamp(.13+v*.87,0,1);return 'rgb('+mix(back,mix(base,light?[0,0,0]:[255,255,255],Math.max(0,lit)*.35),t).join(',')+')'};
  x.lineJoin='round';
  for(const j of js){if(S[j+1].at-S[j].at>2)continue;for(const i of is){const a=pts[j][i],b=pts[j][i+1],c2=pts[j+1][i+1],d=pts[j+1][i];if(!a||!b||!c2||!d)continue;
    const v=Math.max(a.v,b.v,c2.v,d.v),near=[a,b,c2,d].find(p=>p.v===v),fill=color(S[near.j],near.i,(a.v+b.v+c2.v+d.v)/4*.55+v*.45,(a.v+d.v-b.v-c2.v)*.5);
    path([a,b,c2,d],true);x.fillStyle=fill;x.fill();x.strokeStyle=fill;x.lineWidth=.6;x.stroke()}}
  for(const r of pts)for(const p of r)if(p&&p.v>.04)spots.push(p);
  // the traded price, just above the surface at that point
  x.beginPath();let on=false;for(const [t,p]of view.path){const z=t/grid.ms,i=p/grid.step-grid.lo-rowMid;if(z<grid.first||z>grid.last+1||i<0||i>grid.n-1){on=false;continue}const q=P.at(X(i),.02,clamp(Z(z),-1,1));if(on)x.lineTo(q.x,q.y);else x.moveTo(q.x,q.y);on=true}
  x.strokeStyle=ink;x.lineWidth=1.8;x.stroke();
  // labels on the edges nearest to the viewer
  x.fillStyle=soft;x.textBaseline='middle';const edge=(p,q,gap)=>{const n=Math.hypot(p.x-q.x,p.y-q.y)||1;return {x:p.x+(p.x-q.x)/n*gap,y:p.y+(p.y-q.y)/n*gap}},used=[],put=(s,at)=>{const m=x.measureText(s).width/2+4,X0=clamp(at.x,m,w-m),Y0=clamp(at.y,8,h-8);if(used.some(u=>Math.abs(u[0]-X0)<u[2]+m&&Math.abs(u[1]-Y0)<13))return;used.push([X0,Y0,m]);x.textAlign='center';x.fillText(s,X0,Y0)};
  if(Number.isFinite(view.last)){const i=view.last/grid.step-grid.lo-rowMid;if(i>=0&&i<=grid.n-1){x.fillStyle=ink;put(money(view.last),edge(P.at(X(i),0,front),P.at(X(i),0,-front),flat?16:26));x.fillStyle=soft}}
  for(const p of prices)put(money(p),edge(P.at(px(p),0,front),P.at(px(p),0,-front),14));
  for(const q of cuts){const m=q*total/6e4;put(q?'−'+(m>=1?Number(m.toFixed(1))+'m':Math.round(m*60)+'s'):tr('now','acum'),edge(P.at(side,0,1-q*2),P.at(-side,0,1-q*2),small?20:26))}
  if(!flat){const a=P.at(side,0,-front),b=P.at(side,1,-front);x.strokeStyle=line;x.lineWidth=1;path([a,b]);x.stroke();put(compact(grid.top)+(grid.max>grid.top?'+':''),{x:b.x,y:b.y-10})}
  hover=pick();if(hover){const s=S[hover.j],p=pts[hover.j]?.[hover.i];if(s&&p){const foot=P.at(X(hover.i),0,Z(s.at));x.strokeStyle=ink;x.lineWidth=1.2;path([foot,p]);x.stroke();x.beginPath();x.arc(p.x,p.y,4,0,Math.PI*2);x.fillStyle=ink;x.fill();
    const both=s.buy[hover.i]>0&&s.sell[hover.i]>0,q=D.size(s,hover.i);ui.read.textContent=money(grid.price(hover.i))+(view.range?' … '+money(grid.price(hover.i+1)):'')+' · '+clock(s.start)+' · '+compact(q)+(view.unit==='units'?'':' '+view.unit)+' · '+(both?tr('buy and sell orders','ordine de cumpărare și vânzare'):s.buy[hover.i]>0?tr('buy orders','ordine de cumpărare'):tr('sell orders','ordine de vânzare'))}}}

function open(){if(!ui)make();T().book3dOpen=true;T().openWindow('depth3d');clearInterval(timer);timer=setInterval(refresh,1000);refresh()}
window.ZafaDepth3D.open=open;
})();
