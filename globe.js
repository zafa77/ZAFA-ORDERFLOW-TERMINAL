// ZAFA session globe (Calendar page): which exchanges trade right now. Drag to turn it, hover to let it spin, click a
// city to fly there. Hours are the exchanges' usual ones; year-end holidays are marked, other holidays are not.
// Land outline: Natural Earth 110m (public domain), reduced to a 2-degree bitmap. No network requests.
(()=>{'use strict';
const F=window.ZafaFx,cv=document.getElementById('globe'),list=document.getElementById('globeCities'),info=document.getElementById('globeInfo');if(!F||!cv)return;
const {reduce,cl,mix,ap}=F,tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,g=cv.getContext('2d'),TAU=Math.PI*2,RAD=Math.PI/180;
const T=[79,209,197],C=[255,107,90],V=[180,140,255],G=[232,201,135],rgba=(c,a)=>'rgba('+c+','+a+')';
const LAND=atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf+Af/AAAAAAAAAAAAAAAAAAAAAAAA//////+AAAAAgAADgAAAAAAAAAAAAZf/P///4AB/AAAAAB8AAAAAAAAAAB1D34f///4AAYAAAEAAGgAAAAAAAAAAPi/wAf//wAAAAADgAf/4AHIAAAAAAH8338AP//gAAAAAMBD///8DAAAgBwADfy3/gP//gAAA4AMHf//////gAAf////7934H/+AAAP/gA//////////8P//////h+H/gAAAf/7///////////Mf//////n8D8A+AA+/f///////////Cf/////4A4D4AAAH5////////////+Af/////gHgA4AAAP5///////////PwAHgP///gH0AAAAAH4//////////2MAADAB///4H+AAAAGDx/////////4A8AAAAA////v/gAAAODr/////////wA4AAAAAf///v/wAAAbv///////////AwAAAAAP/////wAAAH////////////AAAAAAAH////8YAAAD///////////9AAAAAAAD////8IAAAB////v//////9AAAAAAAD////+AAAAB//7fP//////xAAAAAAAD////gAAAAP5vwPP//////jgAAAAAAD////gAAAAfif//n/////+CAAAAAAAD///+AAAAAfCLf/H/////MCAAAAAAAB///8AAAAAOeRP/n/////mOAAAAAAAB///8AAAAAH+AC///////E8AAAAAAAAf//wAAAAAf/gB///////hgAAAAAAAAP//wAAAAAf/7////////gAAAAAAAAAP/gwAAAAAf////f/////gAAAAAAAAAF/AQAAAAB///+/v/////AAAAAAAAAAC+AAAAAAD/////0/////AAAAAAAAAAAeAwAAAAD////f/D///8gAAAAAAAAAAeGGAAAAH////v/B/z/QAAAAAAAAAAAPMFwAAAD////v+A/h+gAAAAAAAAAAAD8AAAAAD////n8AeB/AgAAAAAAAAAAAPAAAAAH////3gAcAfAgAAAAAAAAAAADAAAAAH////+AAcAfggAAAAAAAAAAABD4AAAD////9wAMATAYAAAAAAAAAAAA//AAAB/////gAOAQAYAAAAAAAAAAAAH/gAAA/////gACAIAYAAAAAAAAAAAAH/8AAAfH///AAAAsGAAAAAAAAAAAAAH/+AAAAB///AAAA8OAAAAAAAAAAAAAP/+AAAAB//8AAAAc+yAAAAAAAAAAAAP//gAAAD//4AAAAMeggAAAAAAAAAAAP//8AAAB//wAAAAGdg+AAAAAAAAAAAf///AAAA//wAAAACAQPkAAAAAAAAAAP///gAAA//wAAAAB4AHwAAAAAAAAAAP///AAAA//wAAAAABoDYAAAAAAAAAAH///AAAAf/wAAAAAAAAAAAAAAAAAAAH//+AAAA//wgAAAAABxAAAAAAAAAAAD//+AAAA//xgAAAAAPxgAAAAAAAAAAA//+AAAA//zgAAAAAf/gABAAAAAAAAAf/8AAAA//DgAAAAAf/wAAAAAAAAAAAf/8AAAAf/DAAAAAD//4CAAAAAAAAAAf/4AAAAf/DAAAAAH//8AAAAAAAAAAAf/AAAAAf+CAAAAAH//8AAAAAAAAAAA//AAAAAf8AAAAAAH//+AAAAAAAAAAA/+AAAAAP8AAAAAAH//+AAAAAAAAAAA/+AAAAAH4AAAAAAD//+AAAAAAAAAAA/8AAAAAHwAAAAAAD4f8AAAAAAAAAAA/wAAAAAAAAAAAAACAH8AAAAAAAAAAB/wAAAAAAAAAAAAAAAD4AEAAAAAAAAB/AAAAAAAAAAAAAAAAAAAGAAAAAAAAB+AAAAAAAAAAAAAAAAAQAMAAAAAAAAB8AAAAAAAAAAAAAAAAAQAYAAAAAAAAB4AAAAAAAAAAAAAAAAAAAwAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAACAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAA/AB/////gAAAAAAAAAAAsAAAAAAADP/+H//////gAAAAAAAAAB+AAAAOf////8////////gAAAAAAPeB/AAAD///////////////gAAAf/////8AAAH//////////////+AABn//////AAAH///////////////8AAM//////8ABw////////////////+AAAf///////Hj////////////////4AAAf//////////////////////////A//////////////////////////////////////////////////////////////////////////////////////////');
const land=(la,lo)=>{const b=cl(Math.floor((90-la)/2),0,89)*180+Math.floor((lo+180)/2)%180;return LAND.charCodeAt(b>>3)>>(7-b%8)&1};
const v3=(la,lo)=>{const a=la*RAD,o=lo*RAD;return [Math.cos(a)*Math.sin(o),Math.sin(a),Math.cos(a)*Math.cos(o)]},dots=[];
for(let i=0;i<9000;i++){const y=1-2*(i+.5)/9000,la=Math.asin(y)/RAD,lo=(i*137.50776)%360-180;if(land(la,lo))dots.push(v3(la,lo))}
// minutes of the local day; closed = full holidays, odd = days with a shortened or special session (month-day)
const CITY=[
 {n:tr('Tokyo','Tokyo'),x:'TSE',la:35.7,lo:139.7,tz:'Asia/Tokyo',h:[[540,690],[750,930]],s:'09:00–11:30, 12:30–15:30',closed:['12-31','01-01','01-02','01-03'],odd:[]},
 {n:tr('London','Londra'),x:'LSE',la:51.5,lo:-.1,tz:'Europe/London',h:[[480,990]],s:'08:00–16:30',closed:['12-25','01-01','2026-12-28'],odd:['12-24','12-31']},
 {n:'New York',x:'NYSE',la:40.7,lo:-74,tz:'America/New_York',h:[[570,960]],s:'09:30–16:00',closed:['12-25','01-01'],odd:['12-24']},
 {n:'Chicago',x:'CME Globex',la:41.9,lo:-87.6,tz:'America/Chicago',globex:true,s:tr('Sun 17:00 – Fri 16:00, break 16:00–17:00','dum. 17:00 – vin. 16:00, pauză 16:00–17:00'),closed:[],odd:['12-24','12-25','12-31','01-01']}];
CITY.forEach(c=>{c.p=v3(c.la,c.lo);c.f=new Intl.DateTimeFormat('en-US',{timeZone:c.tz,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})});
function state(c,now=new Date()){const q={};for(const p of c.f.formatToParts(now))q[p.type]=p.value;const m=q.hour*60+ +q.minute,md=q.month+'-'+q.day,day=q.year+'-'+md,wd=q.weekday,is=a=>a.includes(md)||a.includes(day);c.time=q.hour+':'+q.minute;
  if(is(c.closed))return 'closed';
  const open=c.globex?(wd==='Sat'?false:wd==='Sun'?m>=1020:wd==='Fri'?m<960:m<960||m>=1020):wd!=='Sat'&&wd!=='Sun'&&c.h.some(([a,b])=>m>=a&&m<b);
  return is(c.odd)?'odd':open?'open':'closed'}
const WORD={open:tr('open','deschis'),closed:tr('closed','închis'),odd:tr('holiday hours','program de sărbători')};
let sel=2,yaw=0,pitch=.5,toYaw=0,toPitch=.5,free=false,drag=null,spin=0;
const face=i=>{const c=CITY[i];let y=-c.lo*RAD;y+=Math.round((toYaw-y)/TAU)*TAU;toYaw=y;toPitch=c.la*RAD*.75;free=false};
CITY.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.innerHTML='<i></i><b></b><span></span>';b.querySelector('b').textContent=c.n;b.addEventListener('click',()=>pick(i));list.append(b);c.b=b});
function text(){CITY.forEach((c,i)=>{c.st=state(c);c.b.dataset.st=c.st;c.b.querySelector('span').textContent=c.time;c.b.setAttribute('aria-pressed',String(i===sel))});const c=CITY[sel];
  info.textContent=`${c.n}, ${c.x}: ${WORD[c.st]}. ${tr('Usual hours','Program obișnuit')} ${c.s} (${tr('local time','ora locală')}).`}
const s=F.stage(cv,()=>(st,dt)=>{
  if(!drag){if(free&&st.over&&!reduce)spin=ap(spin,.22,2,dt);else spin=ap(spin,0,3,dt);if(free){toYaw+=spin*dt}yaw=ap(yaw,toYaw,free?14:4.5,dt);pitch=ap(pitch,toPitch,4.5,dt)}
  const R=Math.min(st.W,st.H)*.41,cx=st.W/2,cy=st.H/2,c=Math.cos(yaw),q=Math.sin(yaw),e=Math.cos(pitch),f=Math.sin(pitch),t=st.clock;
  const pj=(p,k=1)=>{const x=p[0]*c+p[2]*q,z=-p[0]*q+p[2]*c;return [cx+x*R*k,cy-(p[1]*e-z*f)*R*k,p[1]*f+z*e]};
  g.setTransform(st.r,0,0,st.r,0,0);g.clearRect(0,0,st.W,st.H);
  let w=g.createRadialGradient(cx,cy,R*.8,cx,cy,R*1.22);w.addColorStop(0,rgba(V,.34));w.addColorStop(.5,rgba(C,.1));w.addColorStop(1,rgba(C,0));g.fillStyle=w;g.fillRect(0,0,st.W,st.H);
  w=g.createRadialGradient(cx-R*.4,cy-R*.5,0,cx,cy,R);w.addColorStop(0,'#232b4e');w.addColorStop(1,'#0b0f1d');g.fillStyle=w;g.beginPath();g.arc(cx,cy,R,0,TAU);g.fill();
  for(const p of dots){const o=pj(p);if(o[2]<0)continue;const u=cl((o[0]-cx)/R*.5+.5),k=u<.5?T.map((v,i)=>mix(v,V[i],u*2)|0):V.map((v,i)=>mix(v,C[i],u*2-1)|0),z=1.1+o[2]*1.1;g.fillStyle=rgba(k,(.25+.75*o[2]).toFixed(2));g.fillRect(o[0],o[1],z,z)}
  // flow towards the futures market in Chicago
  const B=CITY[3].p;CITY.slice(0,3).forEach((n,i)=>{const A=n.p,a0=Math.acos(cl(A[0]*B[0]+A[1]*B[1]+A[2]*B[2],-1,1)),at=u=>{const a=Math.sin((1-u)*a0)/Math.sin(a0),b=Math.sin(u*a0)/Math.sin(a0);return pj(A.map((v,j)=>v*a+B[j]*b),1+Math.sin(u*Math.PI)*a0*.14)},on=n.st==='open';
    for(let u=0;u<.999;u+=.02){const a=at(u),b=at(u+.02);if(a[2]<-.1)continue;const hd=((t*.5+i*.3)%1-u+1)%1;g.strokeStyle=rgba(G,(on?.4:.16)+(on?Math.max(0,1-hd*4):0)*.6);g.lineWidth=on?2:1;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}});
  g.font='700 13px Manrope,"Segoe UI",sans-serif';CITY.forEach((n,i)=>{const o=pj(n.p);n.at=o[2]>.08?o:null;if(!n.at)return;const col=n.st==='open'?T:n.st==='odd'?G:[169,177,199],me=i===sel;
    if(n.st==='open'&&st.e>0){g.strokeStyle=rgba(T,(1-(t%1.6)/1.6)*st.e);g.lineWidth=2;g.beginPath();g.arc(o[0],o[1],4+(t%1.6)*11,0,TAU);g.stroke()}
    g.fillStyle=rgba(col,1);g.beginPath();g.arc(o[0],o[1],me?6:4,0,TAU);g.fill();const lf=i===3,tw=g.measureText(n.n).width;g.fillStyle='rgba(9,12,23,.78)';g.fillRect(lf?o[0]-tw-18:o[0]+9,o[1]-10,tw+9,20);g.fillStyle=me?'#FFFFFF':'#C3CADB';g.fillText(n.n,lf?o[0]-tw-13:o[0]+13,o[1]+5)});
  return !!drag||Math.abs(yaw-toYaw)>.002||Math.abs(pitch-toPitch)>.002||spin>.004});
function pick(i){sel=i;face(i);text();s.kick(2.6)}
cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,yaw,pitch,far:false};cv.setPointerCapture(e.pointerId);cv.style.cursor='grabbing'});
cv.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)drag.far=true;if(!drag.far)return;free=true;yaw=toYaw=drag.yaw+dx*.007;pitch=toPitch=cl(drag.pitch+dy*.006,-1.1,1.2);s.poke()});
const up=e=>{if(!drag)return;const d=drag;drag=null;cv.style.cursor='';if(!d.far&&e.type==='pointerup'){const b=cv.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;const i=CITY.findIndex(c=>c.at&&Math.hypot(c.at[0]-x,c.at[1]-y)<26);if(i>=0)pick(i);else{free=true;s.poke()}}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
face(sel);yaw=toYaw;pitch=toPitch;text();setInterval(()=>{text();s.poke()},20000);
window.ZafaSessions={state:(i,d)=>state(CITY[i],d)};
})();
