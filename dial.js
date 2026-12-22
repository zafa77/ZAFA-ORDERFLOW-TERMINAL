// ZAFA day dial (Calendar): turn a 24-hour clock and watch a made-up trading day fill in. Session hours are the exchanges'
// usual ones, converted to the reader's time zone (Romania in Romanian). The candles are not market data.
(()=>{'use strict';
const F=window.ZafaFx,$=id=>document.getElementById(id),knob=$('dialKnob'),chart=$('dialChart');if(!F||!knob||!chart)return;
const {cl,mix,ap,reduce,draw:{T,C,V,G,I,tr,rgba,font,text,flat,candles,candle}}=F,TAU=Math.PI*2,RO=window.ZafaI18n&&ZafaI18n.lang==='ro';
const zone=RO?'Europe/Bucharest':Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
// minutes east of UTC today
const off=tz=>{const d=new Date(),q={};for(const p of new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(d))q[p.type]=+p.value;return Math.round((Date.UTC(q.year,q.month-1,q.day,q.hour,q.minute)-d.getTime())/60000)};
const mine=off(zone),at=(tz,h)=>(((h*60-off(tz)+mine)/60)%24+24)%24,NY='America/New_York';
const SE=[{n:tr('Asia','Asia'),a:at('Asia/Tokyo',9),b:at('Asia/Tokyo',15.5),c:V},{n:tr('London','Londra'),a:at('Europe/London',8),b:at('Europe/London',16.5),c:T},{n:'New York',a:at(NY,9.5),b:at(NY,16),c:C}];
const BREAK={a:at(NY,17),b:at(NY,18)},NEWS=at(NY,8.5);
const within=(h,o)=>o.a<o.b?h>=o.a&&h<o.b:h>=o.a||h<o.b,len=o=>(o.b-o.a+24)%24;
const clock=h=>{const m=Math.floor(h*60/5+1e-6)*5%1440;return String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const VOL=h=>within(h,BREAK)?0:within(h,SE[2])?3:within(h,SE[1])?1.8:within(h,SE[0])?1:.6,DAY=candles(96,97,i=>VOL(i/4)),lo=Math.min(...DAY.map(d=>d.l)),hi=Math.max(...DAY.map(d=>d.h));
const col=h=>{let c=[70,82,130],on=SE.filter(s=>within(h,s));if(on.length)c=on.map(s=>s.c).reduce((a,b)=>a.map((v,i)=>(v+b[i])/2|0));return c};
function words(h){const [as,lo,ny]=SE.map(s=>within(h,s));
  if(within(h,BREAK))return [tr('CME break','Pauză CME'),tr('Futures stop for an hour. Nothing trades.','Futures se opresc o oră. Nu se tranzacționează nimic.')];
  if(lo&&ny)return [tr('London and New York','Londra și New York'),tr('Both are open. This is usually the busiest part of the day.','Ambele sunt deschise. De obicei e cea mai activă parte a zilei.')];
  if(ny)return ['New York',tr('US stocks are open. Index futures usually move most in the first and last hour.','Bursa americană e deschisă. Futures pe indici se mișcă de obicei cel mai mult în prima și ultima oră.')];
  if(lo&&as)return [tr('Asia and London','Asia și Londra'),tr('Asia closes while Europe starts.','Asia se închide, iar Europa începe.')];
  if(lo)return [tr('London','Londra'),Math.abs(h-NEWS)<.51?tr(`US economic news often comes out at ${clock(NEWS)}.`,`La ${clock(NEWS)} ies des știrile economice din SUA.`):tr('Europe is open and volume builds up before New York.','Europa e deschisă, iar volumul crește până la New York.')];
  if(as)return ['Asia',tr('Index futures are usually calmer now.','Futures pe indici sunt de obicei mai liniștite acum.')];
  return [tr('Between sessions','Între sesiuni'),tr('Futures trade, but usually with little volume.','Futures se tranzacționează, dar de obicei cu volum mic.')]}
const now=()=>{const d=new Date();return (((d.getUTCHours()*60+d.getUTCMinutes()+mine)/60)%24+24)%24};
let hr=now(),to=hr,tint=col(hr).slice(),drag=false,said='';
const step=dt=>{let d=((to-hr)%24+36)%24-12;hr=reduce||Math.abs(d)<.01?to:(hr+d*(1-Math.exp(-11*dt))+24)%24;tint=tint.map((v,i)=>ap(v,col(to)[i],7,dt));return hr!==to||tint.some((v,i)=>Math.abs(v-col(to)[i])>1)};
const A=h=>h/24*TAU-Math.PI/2,geo=s=>({cx:s.W/2,cy:s.H/2,R:Math.min(s.W,s.H)/2-30});
const ks=flat(knob,(g,s,dt)=>{const busy=step(dt),{cx,cy,R}=geo(s);let w=g.createRadialGradient(cx,cy,0,cx,cy,R+30);w.addColorStop(0,rgba(tint.map(Math.round),.4));w.addColorStop(1,rgba(tint.map(Math.round),0));g.fillStyle=w;g.beginPath();g.arc(cx,cy,R+30,0,TAU);g.fill();
  g.lineCap='round';SE.forEach((o,i)=>{const on=within(hr,o),r=R-8-i*15;g.strokeStyle='rgba(255,255,255,.05)';g.lineWidth=9;g.beginPath();g.arc(cx,cy,r,0,TAU);g.stroke();g.strokeStyle=rgba(o.c,on?1:.36);g.lineWidth=on?11:9;g.beginPath();g.arc(cx,cy,r,A(o.a),A(o.a+len(o)));g.stroke()});g.lineCap='butt';
  for(let i=0;i<24;i++){const a=A(i),e=i%6?4:9;g.strokeStyle=rgba(I,i%6?.35:.9);g.lineWidth=1.5;g.beginPath();g.moveTo(cx+Math.cos(a)*(R+6),cy+Math.sin(a)*(R+6));g.lineTo(cx+Math.cos(a)*(R+6+e),cy+Math.sin(a)*(R+6+e));g.stroke()}
  const a=A(hr),x=Math.cos(a),y=Math.sin(a);g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(cx+x*(R-52),cy+y*(R-52));g.lineTo(cx+x*(R+6),cy+y*(R+6));g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(cx+x*(R+12),cy+y*(R+12),11,0,TAU);g.fill();
  text(g,clock(hr),cx,cy-4,'#fff',font(Math.round(R*.24),800),'center');text(g,RO?'ora României':'your time',cx,cy+R*.2,'#C3CADB',font(13,600),'center');return busy},{hit:knob});
const box=s=>({x0:4,x1:s.W-4,y0:34,y1:s.H-30});
const cs=flat(chart,(g,s)=>{const b=box(s),sp=(b.x1-b.x0)/96,X=h=>b.x0+h/24*(b.x1-b.x0),Y=v=>b.y0+14+(1-(v-lo)/(hi-lo))*(b.y1-b.y0-28);
  for(const o of SE){const on=within(hr,o),part=(a,z)=>{const w=g.createLinearGradient(0,b.y0,0,b.y1);w.addColorStop(0,rgba(o.c,on?.26:.1));w.addColorStop(1,rgba(o.c,0));g.fillStyle=w;g.fillRect(X(a),b.y0,X(z)-X(a),b.y1-b.y0);g.fillStyle=rgba(o.c,on?1:.45);g.fillRect(X(a),b.y0,X(z)-X(a),2)};if(o.a<o.b)part(o.a,o.b);else{part(o.a,24);part(0,o.b)}
    const mid=o.a<o.b?(o.a+o.b)/2:24-o.a>o.b?(o.a+24)/2:o.b/2;text(g,o.n,X(mid),b.y0-14,rgba(o.c,on?1:.75),font(s.W<520?12:14,800),'center')}
  DAY.forEach((d,i)=>{if(VOL(i/4))candle(g,d,b.x0+(i+.5)*sp,Math.max(2,sp*.62),Y,'#4FD1C5','#FF6B5A',i/4<=hr?1:.13)});
  for(let h=0;h<=24;h+=s.W<520?6:3)text(g,String(h%24).padStart(2,'0')+':00',cl(X(h),b.x0+17,b.x1-17),s.H-12,'#A9B1C7',font(12,600),'center');
  g.strokeStyle='#fff';g.lineWidth=1.5;g.beginPath();g.moveTo(X(hr),b.y0);g.lineTo(X(hr),b.y1);g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(X(hr),b.y0,4,0,TAU);g.fill();
  return hr!==to},{hit:chart});
function say(){const [h,p]=words(to);if(h+p!==said){said=h+p;$('dialName').textContent=h;$('dialText').textContent=p}knob.setAttribute('aria-valuenow',Math.round(to*60));knob.setAttribute('aria-valuetext',clock(to)+', '+h)}
function go(h){to=(h%24+24)%24;say();ks.poke();cs.poke()}
const angle=e=>{const b=knob.getBoundingClientRect();return (Math.atan2(e.clientY-b.top-b.height/2,e.clientX-b.left-b.width/2)+Math.PI/2)/TAU*24};
knob.addEventListener('pointerdown',e=>{drag=true;knob.setPointerCapture(e.pointerId);knob.classList.add('drag');go(angle(e))});knob.addEventListener('pointermove',e=>{if(drag)go(angle(e))});
for(const k of ['pointerup','pointercancel'])knob.addEventListener(k,()=>{drag=false;knob.classList.remove('drag')});
knob.addEventListener('keydown',e=>{const d={ArrowRight:.25,ArrowUp:.25,ArrowLeft:-.25,ArrowDown:-.25,PageUp:1,PageDown:-1}[e.key];if(d){e.preventDefault();go(to+d)}});
chart.addEventListener('pointermove',e=>{const b=chart.getBoundingClientRect();go(cl((e.clientX-b.left-4)/(b.width-8))*23.99)});
$('dialNow').addEventListener('click',()=>go(now()));say();
})();
