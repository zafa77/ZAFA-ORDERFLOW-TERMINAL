// ZAFA trader card (Community): a holographic card made from the visitor's own journal in this browser.
// It shows percentages and R (1R = the average losing trade), never dollar amounts. With too few trades it is a marked example.
(()=>{'use strict';
const F=window.ZafaFx,J=window.ZafaJournal,$=id=>document.getElementById(id),card=$('traderCard');if(!F||!card)return;
const {ap,reduce,draw:{T,C,V,G,I,tr,num,rgba,font,text,seed}}=F,W=720,H=1000,MIN=5,TAU=Math.PI*2;
// ---- data
function example(){const r=seed(12),c=[0];for(let i=0;i<89;i++)c.push(c[i]+(r()<.58?1.4:-1)*(.6+r()*.8));return {n:89,winRate:.58,ratio:1.4,days:31,green:.65,even:.86,control:.62,worstR:1.6,netR:c[89],curve:c,sym:'NQ',hour:16,hold:14,longs:.5}}
const all=J?J.read():{live:[],paper:[]},since=Date.now()-90*864e5,src=[];
for(const k of ['live','paper']){const t=all[k].filter(x=>x.t0>=since);if(t.length>=MIN)src.push({k,s:J.stats(t)})}
if(!src.length)src.push({k:'example',s:example()});
const NAME={live:'LIVE',paper:'PAPER',example:tr('EXAMPLE','EXEMPLU')};let cur=src[0],who='';
const style=s=>(s.hold<10?'Scalper':s.hold<390?tr('Day trader','Day trader'):'Swing trader');
const lean=s=>s.longs>.65?tr('mostly long','mai mult long'):s.longs<.35?tr('mostly short','mai mult short'):tr('both sides','long și short');
// ---- faces
const back=g=>{const w=g.createLinearGradient(0,0,W,H);w.addColorStop(0,'#1c3b48');w.addColorStop(.45,'#2b2350');w.addColorStop(1,'#5a2630');g.fillStyle=w;g.fillRect(0,0,W,H)};
const mark=(g,x,y,k)=>{g.save();g.translate(x-50*k,y-50*k);g.scale(k,k);g.fillStyle=rgba(T);g.fill(new Path2D('M15 16H85V32.8L20.8 60.4 51 36H15Z'));g.fillStyle=rgba(C);g.fill(new Path2D('M85 84H15V67.2L79.2 39.6 49 64H85Z'));g.restore()};
function fit(g,t,max,px,w){while(px>20){g.font=font(px,w);if(g.measureText(t).width<=max)break;px-=2}return font(px,w)}
function front(g){const s=cur.s;back(g);mark(g,82,98,.72);text(g,'ZAFA',124,98,'#fff',font(40,800));text(g,NAME[cur.k],W-56,98,rgba(cur.k==='live'?T:I,cur.k==='live'?1:.75),font(26,800),'right');
  const ax=[[tr('Win rate','Câștigate'),s.winRate],[tr('Payoff','Raport'),Math.min(1,(s.ratio||0)/3)],[tr('Green days','Zile verzi'),s.green],[tr('Steady','Constanță'),s.even],[tr('Loss control','Pierderi ținute'),s.control]],cx=W/2,cy=430,q=205,P=(i,r)=>{const a=i/5*TAU-Math.PI/2;return [cx+Math.cos(a)*q*r,cy+Math.sin(a)*q*r]},ringAt=r=>{g.beginPath();for(let i=0;i<=5;i++)g[i?'lineTo':'moveTo'](...P(i%5,r))};
  for(const r of [.33,.66,1]){g.strokeStyle=rgba(I,.22);g.lineWidth=2;ringAt(r);g.stroke()}for(let i=0;i<5;i++){g.beginPath();g.moveTo(cx,cy);g.lineTo(...P(i,1));g.stroke()}
  const w=g.createLinearGradient(150,220,570,640);w.addColorStop(0,rgba(T,.85));w.addColorStop(.5,rgba(V,.8));w.addColorStop(1,rgba(C,.85));g.fillStyle=w;g.beginPath();ax.forEach((a,i)=>g[i?'lineTo':'moveTo'](...P(i,Math.max(.06,Math.min(1,a[1])))));g.closePath();g.fill();
  ax.forEach(([l],i)=>{const [x,y]=P(i,1.17);text(g,l,i===0?x:i<3?Math.min(W-40,x+60):Math.max(40,x-60),i===1||i===4?y-30:y,'#fff',font(26,700),i===0?'center':i<3?'right':'left')});
  text(g,who||style(s),56,752,'#fff',fit(g,who||style(s),W-112,54,800));text(g,(who?style(s)+' · ':'')+s.sym+' · '+lean(s),56,806,rgba(I,.85),font(27,600));
  [[Math.round(s.winRate*100)+'%',tr('win rate','câștigate')],[s.ratio===null?'∞':num(s.ratio,1),tr('win / loss','câștig / pierdere')],[String(s.n),tr('trades','tranzacții')]].forEach(([a,b],i)=>{text(g,a,56+i*216,888,rgba(G),font(54,800));text(g,b,56+i*216,936,rgba(I,.85),font(24,600))})}
function rear(g){const s=cur.s,c=s.curve,n=c.length-1,lo=Math.min(...c),hi=Math.max(...c,lo+1),X=i=>56+i/n*(W-112),Y=v=>560-(v-lo)/(hi-lo)*350;back(g);text(g,tr('Last 90 days','Ultimele 90 de zile'),56,98,'#fff',font(40,800));const r=(s.netR<0?'\u2212':'+')+num(Math.abs(s.netR),1)+'R';text(g,r,W-56,98,rgba(s.netR<0?C:T),font(40,800),'right');
  g.strokeStyle=rgba(I,.3);g.lineWidth=2;g.setLineDash([8,8]);g.beginPath();g.moveTo(56,Y(0));g.lineTo(W-56,Y(0));g.stroke();g.setLineDash([]);
  const p=()=>{g.beginPath();c.forEach((v,i)=>g[i?'lineTo':'moveTo'](X(i),Y(v)))};p();g.lineTo(X(n),600);g.lineTo(X(0),600);const k=s.netR<0?C:T,w=g.createLinearGradient(0,200,0,600);w.addColorStop(0,rgba(k,.5));w.addColorStop(1,rgba(k,0));g.fillStyle=w;g.fill();p();g.strokeStyle='#fff';g.lineWidth=5;g.lineJoin='round';g.stroke();
  const hh=x=>String(x%24).padStart(2,'0')+':00';[[tr('Most traded','Cel mai des'),s.sym],[tr('Best hour','Cea mai bună oră'),hh(s.hour)+'–'+hh(s.hour+1)],[tr('Biggest loss','Cea mai mare pierdere'),'\u2212'+num(s.worstR,1)+'R'],[tr('Green days','Zile verzi'),Math.round(s.green*100)+'% '+tr('of ','din ')+s.days]].forEach(([a,b],i)=>{text(g,a,56,680+i*66,rgba(I,.85),font(28,600));text(g,b,W-56,680+i*66,'#fff',font(30,800),'right')});
  text(g,tr('1R = the average losing trade','1R = pierderea medie pe tranzacție'),56,940,rgba(I,.7),font(23,600))}
const A=$('cardFront'),B=$('cardBack');for(const c of [A,B]){c.width=W;c.height=H}
const paint=()=>{front(A.getContext('2d'));rear(B.getContext('2d'))};paint();
// ---- tilt and flip
let flip=0,ang=0;const hit=$('cardStage'),s=F.stage(card,()=>(s,dt)=>{ang=ap(ang,flip*180,6,dt);const x=s.x-.5,y=s.y-.5;card.style.transform=`rotateX(${(-y*22).toFixed(2)}deg) rotateY(${(x*28+ang).toFixed(2)}deg)`;card.style.setProperty('--fx',(s.x*100).toFixed(1)+'%');card.style.setProperty('--fy',(s.y*100).toFixed(1)+'%');card.style.setProperty('--fo',(.2+.6*s.e).toFixed(2));return ang!==flip*180},{hit});
const turn=()=>{flip++;s.kick(1.4);card.setAttribute('aria-pressed',String(flip%2===1));describe()};card.addEventListener('click',turn);
function describe(){const d=cur.s;$('cardSaid').textContent=flip%2?tr(`Back: ${num(d.netR,1)}R over ${d.days} trading days.`,`Spate: ${num(d.netR,1)}R în ${d.days} zile de tranzacționare.`):tr(`Front: ${Math.round(d.winRate*100)}% win rate, ${d.n} trades.`,`Față: ${Math.round(d.winRate*100)}% câștigate, ${d.n} tranzacții.`)}
// ---- words and controls
$('cardNote').textContent=cur.k==='example'?tr(`This one is an example. Finish ${MIN} trades in the platform, in Paper or live, and open this page in the same browser to see yours.`,`Acesta e un exemplu. Încheie ${MIN} tranzacții în platformă, în Paper sau live, și deschide pagina în același browser ca să îl vezi pe al tău.`):tr('Made from the journal in this browser. It holds no dollar amounts and nothing leaves your computer.','Făcut din jurnalul din acest browser. Nu conține sume în dolari și nimic nu pleacă de pe calculatorul tău.');
$('cardName').addEventListener('input',e=>{who=e.target.value.trim().slice(0,20);paint()});
{const p=$('cardPick');if(src.length>1)for(const o of src){const b=document.createElement('button');b.type='button';b.textContent=o.k==='live'?'Live':'Paper';b.setAttribute('aria-pressed',String(o===cur));b.addEventListener('click',()=>{cur=o;for(const x of p.children)x.setAttribute('aria-pressed',String(x===b));paint();s.kick(1);describe()});p.append(b)}else p.hidden=true}
$('cardSave').addEventListener('click',()=>{const c=document.createElement('canvas'),m=60;c.width=W*2+m*3;c.height=H+m*2;const g=c.getContext('2d');g.fillStyle='#0E1220';g.fillRect(0,0,c.width,c.height);[A,B].forEach((f,i)=>{const x=m+i*(W+m);g.save();g.beginPath();g.roundRect(x,m,W,H,44);g.clip();g.drawImage(f,x,m);g.restore();g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=2;g.beginPath();g.roundRect(x,m,W,H,44);g.stroke()});
  c.toBlob(b=>{if(!b)return;const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='zafa-card.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);$('cardDone').textContent=tr('Image saved.','Imagine salvată.')},'image/png')});
})();
