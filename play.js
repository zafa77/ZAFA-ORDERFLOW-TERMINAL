// ZAFA home page, two things to play with: a 20-second trading game and the colour workshop.
// The game price is random, never market data; for the leaderboard the server makes it (game-board.js). The workshop writes the platform's own theme key when the visitor asks.
(()=>{'use strict';
const F=window.ZafaFx,home=window.ZafaHome,$=id=>document.getElementById(id);if(!F||!$('gameCanvas'))return;
const {cl,mix,ap,reduce,draw:{T,C,V,I,tr,usd,rgba,font,text,flat,candles,candle}}=F,TAU=Math.PI*2;
// ---------------------------------------------------------------- beat the market
{const LEN=200,SEC=20,VAL=20,BEST='zafa-game-best-v1',LOG='zafa-game-history-v1',KEEP=50,cv=$('gameCanvas'),said=$('gameSaid'),B={'1':$('gameBuy'),'-1':$('gameSell'),'0':$('gameClose')};
 let P=[],n=0,on=false,done=false,side=0,entry=0,sum=0,marks=[],best=null,at=0,net=null,wait=false;try{const v=Number(localStorage.getItem(BEST));if(localStorage.getItem(BEST)!==null&&Number.isFinite(v))best=v}catch{}
 // the player's own rounds, in this browser only: totals since the first saved round and the last KEEP rounds as [time, result, buy and hold]
 const int=v=>Number.isSafeInteger(v)&&v>=0?v:0,load=()=>{try{const o=JSON.parse(localStorage.getItem(LOG))||{},r=(Array.isArray(o.rounds)?o.rounds:[]).filter(x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite)&&Math.abs(x[0])<864e13).slice(0,KEEP);const played=Math.max(int(o.played),r.length);return {played,beat:Math.min(played,int(o.beat)),rounds:r}}catch{return {played:0,beat:0,rounds:[]}}};
 const when=new Intl.DateTimeFormat(tr('en-GB','ro-RO'),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),el=(tag,cls,txt)=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt;return e};
 function showLog(){const o=load();$('gamePlayed').textContent=o.played;$('gameBeat').textContent=o.beat+(o.played?` (${Math.round(o.beat/o.played*100)}%)`:'');$('gameBest').textContent=best===null?'–':usd(best);$('gameWipe').hidden=!o.played&&best===null;$('gameNone').hidden=o.rounds.length>0;const list=$('gameRounds');list.hidden=!o.rounds.length;
  list.replaceChildren(...o.rounds.map(([t,a,b])=>{const li=el('li','',''),d=a-b;li.append(el('b',d>0?'up':d<0?'down':'',d>0?tr('Beat the market','Ai bătut piața'):d<0?tr('Market won','A câștigat piața'):tr('Level','Egalitate')),el('strong','',usd(a)),el('span','',tr('market ','piața ')+usd(b)),el('time','',when.format(t)));return li}))}
 function save(a,b){const o=load();o.played++;if(a>b)o.beat++;o.rounds=[[Date.now(),a,b],...o.rounds].slice(0,KEEP);try{localStorage.setItem(LOG,JSON.stringify(o))}catch{}showLog()}
 $('gameWipe').addEventListener('click',()=>{if(!confirm(tr('Delete your game history and best score from this browser?','Ștergi istoricul jocului și recordul din acest browser?')))return;try{localStorage.removeItem(LOG);localStorage.removeItem(BEST)}catch{}best=null;showLog()});
 addEventListener('storage',e=>{if(e.key===LOG||e.key===BEST||e.key===null){try{const v=localStorage.getItem(BEST);best=v!==null&&Number.isFinite(Number(v))?Number(v):null}catch{}showLog()}});showLog();
 const deal=()=>{P=[0];let v=0;for(let i=1;i<=LEN;i++){v=v*.86+(Math.random()-.5)*2.6;P.push(P[i-1]+v+(Math.random()-.5)*1.6)}};deal();
 const price=()=>{const i=Math.floor(n);return i>=P.length-1?P[P.length-1]:mix(P[i],P[i+1],n-i)},open=()=>side?(price()-entry)*side*VAL:0;
 const buttons=()=>{for(const k in B)if(k!=='0')B[k].setAttribute('aria-pressed',String(on&&Number(k)===side));B[0].textContent=done?tr('Play again','Încă o dată'):tr('Close','Închide');B[0].disabled=wait||!done&&!side;B['1'].disabled=B['-1'].disabled=wait};
 function finish(res,hold){sum=res;side=0;on=false;done=true;net=null;const top=best===null||sum>best;if(top){best=sum;try{localStorage.setItem(BEST,String(sum))}catch{}}buttons();save(sum,hold);
  said.textContent=(sum===hold?tr('Level with the market','La egalitate cu piața'):sum>hold?tr('You beat the market','Ai bătut piața'):tr('The market won this round','Piața a câștigat runda asta'))+tr(`: ${usd(sum)} against ${usd(hold)} for buying and holding.`,`: ${usd(sum)}, față de ${usd(hold)} dacă doar cumpărai și țineai.`)+(top?sum>0?tr(' Your best so far.',' E recordul tău.'):'':tr(` Your best is ${usd(best)}.`,` Recordul tău e ${usd(best)}.`))}
 const s=flat(cv,(g,s)=>{if(on){const now=performance.now();n=Math.min(LEN,n+Math.min(.5,(now-at)/1000)*LEN/SEC);at=now;if(net){const last=P.length-1;n=Math.min(last,last-n>4?last-2:n)}else if(n>=LEN)finish(Math.round(sum+open()),Math.round(P[LEN]*VAL))}
  const k=Math.floor(n),q=P.slice(0,k+1).concat(price()),lo=Math.min(-8,...q)-4,hi=Math.max(8,...q)+4,L=18,W=s.W-36,X=i=>L+i/LEN*W,Y=v=>70+(1-(v-lo)/(hi-lo))*(s.H-170);
  if(n<=0){for(const [x,c] of [[.12,T],[.5,V],[.88,C]]){const w=g.createRadialGradient(s.W*x,s.H,0,s.W*x,s.H,s.W*.42);w.addColorStop(0,rgba(c,.26));w.addColorStop(1,rgba(c,0));g.fillStyle=w;g.fillRect(0,0,s.W,s.H)}}
  else{const w=g.createLinearGradient(0,60,0,s.H),c=side>0?T:side<0?C:V;w.addColorStop(0,rgba(c,.34));w.addColorStop(1,rgba(c,0));const path=()=>{g.beginPath();for(let i=0;i<=k;i++)g[i?'lineTo':'moveTo'](X(i),Y(P[i]));g.lineTo(X(n),Y(price()))};
   path();g.lineTo(X(n),s.H);g.lineTo(X(0),s.H);g.fillStyle=w;g.fill();path();g.strokeStyle='#EEF1F8';g.lineWidth=2.5;g.lineJoin='round';g.stroke();
   if(side){g.setLineDash([5,5]);g.lineWidth=1.5;g.strokeStyle=rgba(side>0?T:C,.9);g.beginPath();g.moveTo(L,Y(entry));g.lineTo(L+W,Y(entry));g.stroke();g.setLineDash([])}
   for(const m of marks){g.fillStyle=rgba(m[2]>0?T:m[2]<0?C:I);g.beginPath();g.arc(X(m[0]),Y(m[1]),5.5,0,TAU);g.fill()}if(on){g.fillStyle='#fff';g.beginPath();g.arc(X(n),Y(price()),4,0,TAU);g.fill()}}
  const tot=sum+open(),big=s.W<520?22:30;
  if(!on&&!done){text(g,wait?tr('Connecting…','Se conectează…'):tr('Press Buy or Sell','Apasă Buy sau Sell'),s.W/2,s.H*.42,'#EEF1F8',font(big+2,800),'center');text(g,tr('The clock starts with your first order','Cronometrul pornește cu primul ordin'),s.W/2,s.H*.42+36,'#C3CADB',font(16,600),'center')}
  else{text(g,usd(tot),L,34,rgba(tot>=0?T:C),font(big,800));text(g,done?tr('Done','Gata'):Math.ceil(SEC-n/LEN*SEC)+' s',L+W,34,'#EEF1F8',font(big-6,800),'right')}
  return on},{always:()=>on});
 // with reduced motion the runner draws single frames, so the game keeps its own clock there
 const tick=()=>{if(on){s.poke();setTimeout(tick,50)}};
 // a leaderboard round: the server sends the price and says at what price each order was filled
 function join(d){P=[0];n=sum=side=0;marks=[];done=false;wait=true;said.textContent='';buttons();s.poke();
  net=ZafaBoard.round(d,{prices(i,list){for(const x of list)P[i++]=x;if(on)s.poke()},filled([i,p,dir,total]){if(!on){on=true;wait=false;at=performance.now();if(reduce)tick()}side=dir;entry=p;sum=total;marks.push([i,p,dir]);if(dir)home&&home.lean&&home.lean(dir*.5,.5);buttons();s.poke()},
   done(a,b){n=LEN;finish(a,b);s.poke()},lost(){net=null;wait=on=done=false;P=[0];n=sum=side=0;marks=[];buttons();s.poke();said.textContent=tr('The connection was lost, so this round does not count.','S-a pierdut conexiunea, runda nu se pune.')}})}
 function act(d){if(wait)return;if(net){net.then(r=>r.order(d));return}if(!on&&window.ZafaBoard&&ZafaBoard.ranked&&d){join(d);return}
  if(done){deal();n=sum=side=0;marks=[];done=false;said.textContent='';if(!d){buttons();s.poke();return}}
  if(!on&&!d)return;const first=!on;on=true;if(first)at=performance.now();if(d!==side){sum+=open();side=d;entry=price();marks.push([n,entry,d]);if(d)home&&home.lean&&home.lean(d*.5,.5)}buttons();s.poke();if(first&&reduce)tick()}
 for(const k in B)B[k].addEventListener('click',()=>act(Number(k)));buttons()}
// ---------------------------------------------------------------- colour workshop
{const KEY='zafa-zen-theme-v1',INIT='zafa-zen-init-v1',ZAFA={accent:'#FF6B5A',bg:'#0E1220',up:'#4FD1C5',down:'#FF6B5A'},H0=186;
 // OKLCH keeps every hue equally bright; chroma is lowered until the colour exists on a screen
 const hex=(l,c,h)=>{for(;;c-=.005){const a=c*Math.cos(h*Math.PI/180),b=c*Math.sin(h*Math.PI/180),L=(l+.3963377774*a+.2158037573*b)**3,M=(l-.1055613458*a-.0638541728*b)**3,S=(l-.0894841775*a-1.291485548*b)**3,
   v=[4.0767416621*L-3.3077115913*M+.2309699292*S,-1.2684380046*L+2.6097574011*M-.3413193965*S,-.0041960863*L-.7034186147*M+1.707614701*S];if(c<=0||v.every(x=>x>=-.001&&x<=1.001))return '#'+v.map(x=>Math.round(255*(x<=.0031308?12.92*cl(x):1.055*cl(x)**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('').toUpperCase()}};
 // the default hue gives exactly the ZAFA theme; the second colour always sits opposite the first
 const theme=h=>h===H0?ZAFA:{up:hex(.79,.125,h),down:hex(.71,.175,h+202),accent:hex(.71,.175,h+202),bg:hex(.185,.026,h)};
 let kept=H0,show=H0,now=theme(H0);const ring=$('shopRing'),open=$('shopOpen'),back=$('shopBack'),D=candles(46,23),lo=Math.min(...D.map(d=>d.l)),hi=Math.max(...D.map(d=>d.h));
 const rgb=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
 const pre=flat($('shopView'),(g,s)=>{const c=now,W=s.W,H=s.H,ax=58,X=(W-ax)/D.length,Y=v=>58+(1-(v-lo)/(hi-lo))*(H-150);g.fillStyle=c.bg;g.fillRect(0,0,W,H);g.strokeStyle='rgba(255,255,255,.06)';g.lineWidth=1;for(let i=1;i<6;i++){g.beginPath();g.moveTo(0,H*i/6);g.lineTo(W-ax,H*i/6);g.stroke()}
  D.forEach((d,i)=>candle(g,d,(i+.5)*X,X*.64,Y,c.up,c.down));const p=D[D.length-1].c,y=Y(p);g.strokeStyle=c.accent;g.setLineDash([4,4]);g.beginPath();g.moveTo(0,y);g.lineTo(W-ax,y);g.stroke();g.setLineDash([]);g.fillStyle=c.accent;g.beginPath();g.roundRect(W-ax+2,y-11,ax-6,22,6);g.fill();text(g,(Math.round((21480+p)*4)/4).toFixed(2),W-ax/2-1,y,'#0B0F1B',font(11,800),'center');
  text(g,'MNQ',18,28,'#EEF1F8',font(16,800));text(g,'5m',62,28,'#A9B1C7',font(14,700));g.fillStyle='rgba(255,255,255,.07)';g.beginPath();g.roundRect(W/2-116,H-62,232,46,15);g.fill();
  for(let i=0;i<5;i++){const x=W/2-88+i*44;if(i===2){g.fillStyle=c.accent;g.beginPath();g.roundRect(x-16,H-55,32,32,10);g.fill()}g.strokeStyle=i===2?'#0B0F1B':'rgba(255,255,255,.7)';g.lineWidth=1.8;g.beginPath();if(i===2){g.moveTo(x-5,H-34);g.lineTo(x-5,H-46);g.moveTo(x+5,H-46);g.lineTo(x+5,H-34)}else g.arc(x,H-39,6,0,TAU*(.5+i*.13));g.stroke()}
  return false},{hit:$('shopView')});
 let ang=H0;const rs=flat(ring,(g,s,dt)=>{let d=((show-ang)%360+540)%360-180;ang=Math.abs(d)<.3||reduce?show:ang+d*(1-Math.exp(-14*dt));const cx=s.W/2,cy=s.H/2,R=Math.min(cx,cy)-18,A=h=>(h-90)*Math.PI/180;
  for(let h=0;h<360;h+=3){g.strokeStyle=hex(.76,.13,h);g.lineWidth=22;g.beginPath();g.arc(cx,cy,R,A(h-.3),A(h+3.6));g.stroke()}
  for(const [h,c,r] of [[ang,now.up,13],[ang+202,now.down,9]]){const x=cx+Math.cos(A(h))*R,y=cy+Math.sin(A(h))*R;g.fillStyle='#fff';g.beginPath();g.arc(x,y,r,0,TAU);g.fill();g.fillStyle=c;g.beginPath();g.arc(x,y,r-3,0,TAU);g.fill()}
  const w=R*.24;candle(g,{o:0,c:4,h:5.4,l:-1.6},cx-w*.95,w,v=>cy+R*.2-v*R*.13,now.up,now.down);candle(g,{o:4,c:0,h:5,l:-1},cx+w*.95,w,v=>cy+R*.2-v*R*.13,now.up,now.down);return ang!==show},{hit:ring});
 const set=(h,keep)=>{show=(Math.round(h)%360+360)%360;if(keep)kept=show;now=theme(show);ring.setAttribute('aria-valuenow',show);ring.setAttribute('aria-valuetext',tr('up ','creștere ')+now.up+tr(', down ',', scădere ')+now.down);
  $('shopUp').textContent=now.up;$('shopDown').textContent=now.down;$('shopBg').textContent=now.bg;for(const [i,v] of [['shopUp',now.up],['shopDown',now.down],['shopBg',now.bg]])$(i).style.setProperty('--c',v);
  open.style.setProperty('background',now.accent,'important');const [a,b,c]=rgb(now.accent);open.style.boxShadow=`0 10px 40px rgba(${a},${b},${c},.35)`;back.disabled=kept===H0;pre.poke();rs.poke()};
 const at=e=>{const b=ring.getBoundingClientRect();return Math.atan2(e.clientY-b.top-b.height/2,e.clientX-b.left-b.width/2)*180/Math.PI+90};let down=false;
 ring.addEventListener('pointermove',e=>set(at(e),down));ring.addEventListener('pointerdown',e=>{down=true;ring.setPointerCapture(e.pointerId);set(at(e),true)});for(const k of ['pointerup','pointercancel'])ring.addEventListener(k,()=>{down=false});ring.addEventListener('pointerleave',()=>{if(!down)set(kept)});
 ring.addEventListener('keydown',e=>{const d={ArrowRight:5,ArrowUp:5,ArrowLeft:-5,ArrowDown:-5,PageUp:30,PageDown:-30}[e.key];if(d){e.preventDefault();set(kept+d,true)}else if(e.key==='Home'){e.preventDefault();set(H0,true)}});
 back.addEventListener('click',()=>set(H0,true));
 // removing the "first run" mark makes the platform apply the theme to its chart too, once
 open.addEventListener('click',()=>{try{localStorage.setItem(KEY,JSON.stringify(theme(kept)));localStorage.removeItem(INIT)}catch{}});
 set(H0,true)}
})();
