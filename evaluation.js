// ZAFA evaluation simulator: thousands of made-up accounts trade the visitor's numbers under example rules.
// Everything is computed here, in the browser. Trades are independent and each result varies by up to 30%.
(()=>{'use strict';
const F=window.ZafaFx,$=id=>document.getElementById(id);if(!F||!$('evalCanvas'))return;
const {cl,reduce,draw:{T,C,V,M,tr,num,usd,rgba,font,text}}=F,ease=t=>t*t*(3-2*t);
const N=3000,SHOW=240,DEF={w:45,r:1.5,k:250,t:3,target:3000,loss:2000,days:30,trail:'eod'};
const LIM={w:[20,80,1],r:[.5,4,.1],k:[25,1500,25],t:[1,10,1],target:[500,30000,100],loss:[500,20000,100],days:[5,120,1]};
const random=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
// outcome of one account: 0 passed, 1 failed, 2 out of time
function simulate(o,n,show,seed){const res=[0,0,0],runs=[],when=[],w=o.w/100;
  for(let i=0;i<n;i++){const rnd=random(seed+i*7919);let b=0,peak=0,floor=-o.loss,out=2,d=0;const keep=i<show,p=keep?[0]:null;
    days:for(;d<o.days;d++){for(let j=0;j<o.t;j++){const u=rnd(),v=.7+rnd()*.6;b+=(u<w?o.k*o.r:-o.k)*v;
        if(b<=floor){b=floor;out=1}else if(b>=o.target){b=o.target;out=0}
        if(keep)p.push(b);if(out<2)break days;
        if(o.trail==='live'){peak=Math.max(peak,b);floor=Math.min(0,Math.max(floor,peak-o.loss))}}
      if(o.trail==='eod')floor=Math.min(0,Math.max(floor,b-o.loss))}
    res[out]++;if(!out)when.push(d+1);if(keep)runs.push({p,k:out,d:Math.min(d+1,o.days)})}
  when.sort((a,b)=>a-b);return {pass:res[0]/n,fail:res[1]/n,open:res[2]/n,runs,days:when.length?when[when.length>>1]:0}}
window.ZafaEval={simulate};
// sg: the strategy sent by the platform's Strategy Builder, null while the visitor's own numbers are used
const MC=window.ZafaMonteCarlo;let sg=null,size=1,o={...DEF},seed=20261222,sim=null,t=1,cache=null,near=-1,anim=0;
const clean=(k,v)=>{v=Number(v);const [a,b,s]=LIM[k];return Number.isFinite(v)&&v>0?Number((Math.round(cl(v,a,b)/s)*s).toFixed(2)):DEF[k]};
try{const q=new URLSearchParams(location.hash.slice(1));for(const k in LIM)if(q.has(k))o[k]=clean(k,q.get(k));if(['eod','live','fix'].includes(q.get('trail')))o.trail=q.get('trail')}catch{}
// ---- chart
const steps=()=>sg?o.days:o.days*o.t,HUE=[T,C,V],box=s=>{const x0=6,x1=s.W-(s.W<520?74:104),lo=-o.loss*1.12,hi=o.target*1.1,n=steps();return {x0,x1,X:i=>x0+i/n*(x1-x0),Y:v=>10+(1-(v-lo)/(hi-lo))*(s.H-20)}};
function line(g,b,r,m){const k=Math.min(r.p.length-1,Math.floor(m));g.beginPath();g.moveTo(b.X(0),b.Y(0));for(let i=1;i<=k;i++)g.lineTo(b.X(i),b.Y(r.p[i]));g.stroke();return k}
function paths(g,s,b,m){g.lineWidth=1;for(const r of sim.runs){g.strokeStyle=rgba(HUE[r.k],.24);const k=line(g,b,r,m);if(k<r.p.length-1){g.fillStyle=rgba(HUE[r.k],.9);g.fillRect(b.X(k)-1.5,b.Y(r.p[k])-1.5,3,3)}}}
const cv=$('evalCanvas'),st=F.draw.flat(cv,(g,s,dt)=>{if(!sim)return false;t=reduce?1:Math.min(1,t+dt/1.5);const b=box(s),m=ease(t)*steps();
  for(const [v,c,l] of [[o.target,T,usd(o.target)],[0,M,'Start'],[-o.loss,C,usd(-o.loss)]]){g.strokeStyle=rgba(c,.55);g.lineWidth=1;g.setLineDash([5,5]);g.beginPath();g.moveTo(b.x0,b.Y(v));g.lineTo(b.x1,b.Y(v));g.stroke();g.setLineDash([]);text(g,l,b.x1+8,b.Y(v),rgba(c),font(s.W<520?12:14,800))}
  if(t<1){cache=null;paths(g,s,b,m);return true}
  // finished: the crowd is one picture, only the account under the pointer is drawn again
  if(!cache||cache.width!==cv.width||cache.height!==cv.height){cache=document.createElement('canvas');cache.width=cv.width;cache.height=cv.height;const h=cache.getContext('2d');h.scale(s.r,s.r);paths(h,s,b,1e9)}
  g.globalAlpha=near<0?1:.45;g.drawImage(cache,0,0,s.W,s.H);g.globalAlpha=1;
  const r=sim.runs[near];if(r){g.lineJoin='round';g.lineWidth=2.5;g.strokeStyle=rgba(HUE[r.k]);const k=line(g,b,r,1e9),x=b.X(k),y=b.Y(r.p[k]);g.fillStyle='#fff';g.beginPath();g.arc(x,y,4.5,0,7);g.fill();
    const l=[tr('Passed on day ','Trecut în ziua ')+r.d,tr('Failed on day ','Picat în ziua ')+r.d,tr('Out of time at ','Fără timp la ')+usd(r.p[k])][r.k];g.font=font(14,800);const w=g.measureText(l).width+20,lx=cl(x-w/2,4,b.x1-w),ly=cl(y+(y<60?26:-26),18,s.H-18);g.fillStyle='rgba(11,15,27,.94)';g.beginPath();g.roundRect(lx,ly-15,w,30,9);g.fill();text(g,l,lx+10,ly,rgba(HUE[r.k]),font(14,800))}
  return false},{hit:cv});
st.moved=()=>{if(!sim||t<1)return;const b=box(st),x=st.px*st.W,y=st.py*st.H,i=Math.round((x-b.x0)/(b.x1-b.x0)*steps());let best=30,k=-1;sim.runs.forEach((r,j)=>{const v=i<r.p.length&&i>=0?r.p[i]:null;if(v===null)return;const d=Math.abs(b.Y(v)-y);if(d<best){best=d;k=j}});if(k!==near){near=k;st.poke()}};
st.left=()=>{near=-1;st.poke()};
// ---- numbers and words
const pc=v=>Math.round(v*100)+'%',FMT={w:v=>v+'%',r:v=>num(v,1)+' : 1',k:v=>usd(v,false),t:v=>String(v)};
function count(to){cancelAnimationFrame(anim);const el=$('evalPass'),from=parseInt(el.textContent)||0,t0=performance.now(),go=now=>{const u=reduce?1:cl((now-t0)/900);el.textContent=Math.round(from+(to*100-from)*ease(u))+'%';if(u<1)anim=requestAnimationFrame(go)};go(t0)}
function sweep(){if(sg)return sweepSize();const box=$('evalSweep'),steps=[.025,.05,.075,.1,.125,.15,.2,.25,.3,.4,.5].map(x=>Math.max(25,Math.round(o.loss*x/25)*25)).filter((v,i,a)=>a.indexOf(v)===i);
  const all=steps.map(k=>({k,v:simulate({...o,k},1200,0,seed).pass})),hi=Math.max(.02,...all.map(a=>a.v)),best=all.reduce((a,b)=>b.v>a.v?b:a),e=o.w/100*o.r-(1-o.w/100),now=all.reduce((a,b)=>Math.abs(b.k-o.k)<Math.abs(a.k-o.k)?b:a);
  box.innerHTML='';for(const a of all){const b=document.createElement('button');b.type='button';b.style.setProperty('--h',(a.v/hi*100).toFixed(1)+'%');b.innerHTML='<b></b><i></i><span></span>';b.querySelector('b').textContent=pc(a.v);b.querySelector('span').textContent=usd(a.k,false);b.setAttribute('aria-pressed',String(a===now));b.classList.toggle('best',a===best&&e>0);b.setAttribute('aria-label',tr('Risk ','Risc ')+usd(a.k,false)+', '+pc(a.v)+tr(' pass',' trec'));b.onclick=()=>{o.k=clean('k',a.k);sync();run()};box.append(b)}
  $('evalAdvice').textContent=e>0?tr(`With this strategy, about ${usd(best.k,false)} per trade gives the best chance here: ${pc(best.v)}.`,`Cu strategia asta, cam ${usd(best.k,false)} pe tranzacție dă cea mai bună șansă aici: ${pc(best.v)}.`):tr('The average trade does not make money. A bigger risk only makes it more of a coin toss. The strategy has to change first.','Tranzacția medie nu câștigă bani. Un risc mai mare doar o face mai mult un pariu. Întâi trebuie schimbată strategia.')}
// ---- a strategy from the platform: its own backtest trades, the size is the only thing to choose
const cash=v=>v&&Math.abs(v)<10?tr('$'+num(v,2),num(v,2)+' $'):usd(v,false),many=q=>q.toLocaleString(tr('en-US','ro-RO'),{maximumFractionDigits:4});
const units=q=>many(q)+' '+(sg.unit==='contract'?q===1?'contract':tr('contracts',q<20?'contracte':'de contracte'):q===1?tr('unit','unitate'):tr('units',q<20?'unități':'de unități'));
const fit=q=>sg.unit==='contract'?Math.max(1,Math.round(q)):Number(q.toPrecision(q<1?1:2)),rules=q=>({target:o.target,loss:o.loss,days:o.days,trail:o.trail,size:q/sg.qty});
// very busy strategies get fewer accounts in the side calculations, so the page stays quick
const cheap=(n,sets)=>Math.max(100,Math.min(n,Math.floor(3e7/(sets*o.days*Math.max(1,sg.s.perDay)))));
function sweepSize(){const box=$('evalSweep'),s=sg.s,one=(s.avgLoss||s.avgWin||1)/sg.qty,list=[...new Set([.025,.05,.075,.1,.125,.15,.2,.25,.3,.4,.5].map(x=>fit(o.loss*x/one)))],n=cheap(1200,list.length);
  const all=list.map(k=>({k,v:MC.simulate(sg.h,rules(k),n,0,seed).pass})),hi=Math.max(.02,...all.map(a=>a.v)),best=all.reduce((a,b)=>b.v>a.v?b:a),now=all.find(a=>a.k===size);
  box.innerHTML='';for(const a of all){const b=document.createElement('button');b.type='button';b.style.setProperty('--h',(a.v/hi*100).toFixed(1)+'%');b.innerHTML='<b></b><i></i><span></span>';b.querySelector('b').textContent=pc(a.v);b.querySelector('span').textContent=many(a.k);b.setAttribute('aria-pressed',String(a===now));b.classList.toggle('best',a===best&&s.mean>0);b.setAttribute('aria-label',units(a.k)+', '+pc(a.v)+tr(' pass',' trec'));b.onclick=()=>{size=a.k;sync();run()};box.append(b)}
  $('evalAdvice').textContent=!s.avgLoss?tr('This test has no losing trade, so the answer is too good to be true. Test it on more candles.','Testul nu are nicio tranzacție pierzătoare, deci rezultatul e prea frumos ca să fie adevărat. Testează pe mai multe lumânări.'):s.mean>0?tr(`The best chance here is with about ${units(best.k)}: ${pc(best.v)}. Check that your margin allows it.`,`Cea mai bună șansă aici e cu cam ${units(best.k)}: ${pc(best.v)}. Verifică dacă îți ajunge marja.`):tr('In this test the average trade loses money. A bigger size does not fix that. The strategy has to change first.','În testul ăsta tranzacția medie pierde bani. O mărime mai mare nu repară asta. Întâi trebuie schimbată strategia.');
  const r=MC.range(sg.h,rules(size),seed,{n:cheap(300,60)}),lo=pc(Math.min(r.lo,sim.pass)),hi2=pc(Math.max(r.hi,sim.pass));const c=Math.max(1,Math.round(sg.h.cover));
  const brief=sg.h.mode==='days'?'':tr(`The test covers only ${c===1?'about one day':c+' days'}, too little to rely on. Load older candles and test again. `,`Testul acoperă doar ${c===1?'cam o zi':c+(c>19?' de':'')+' zile'}, prea puțin ca să te bazezi pe el. Încarcă lumânări mai vechi și testează din nou. `);
  $('evalRange').textContent=brief+(lo===hi2?'':tr(`With ${s.n} trades in the test, the real chance is likely between ${lo} and ${hi2}.`,`Cu ${s.n}${s.n%100>19||s.n%100===0?' de':''} tranzacții în test, șansa reală e probabil între ${lo} și ${hi2}.`))}
function runStrategy(){sim=MC.simulate(sg.h,rules(size),N,SHOW,seed);const e=sg.s.mean*size/sg.qty;show(e,cash,.005);history.replaceState(null,'',location.pathname+location.search+'#strategy')}
function useStrategy(d){sg=d;$('evalRange').textContent='';if(d){size=d.qty;const s=d.s,day=t=>new Date(t).toLocaleDateString(tr('en-GB','ro-RO'),{day:'numeric',month:'short'}),row=(a,b)=>{const x=document.createElement('dt'),y=document.createElement('dd');x.textContent=a;y.textContent=b;$('evalStNums').append(x,y)};
    $('evalStName').textContent=d.name;$('evalStFrom').textContent=[d.market,d.chart,day(d.from)+' \u2013 '+day(d.to)].filter(Boolean).join(' · ');$('evalStFrom').title=d.rule;$('evalStNums').textContent='';
    row(tr('Trades','Tranzacții'),num(s.n));row(tr('Win rate','Rată de câștig'),pc(s.winRate));row(tr('Average win','Câștig mediu'),cash(s.avgWin));row(tr('Average loss','Pierdere medie'),cash(s.avgLoss));row(tr('Trades per day','Tranzacții pe zi'),num(s.perDay,1));if(!d.cost)row(tr('Commission','Comision'),tr('not set','nepus'));
    $('evalUnit').textContent=d.unit==='contract'?tr('Contracts','Contracte'):tr('Units','Unități');$('ev_size').step=d.unit==='contract'?'1':'any'}
  $('evalOwn').hidden=!!d;$('evalStrat').hidden=!d;$('evalLinkRow').hidden=!!d;sync();run()}
let late=0;
// the big number and the words under it; e is what the average trade brings
function show(e,fmt=v=>usd(v,false),zero=.5){t=0;near=-1;cache=null;st.poke();count(sim.pass);
  $('evalText').textContent=tr(`of accounts pass. ${pc(sim.fail)} hit the loss limit and ${pc(sim.open)} run out of time.`,`din conturi trec. ${pc(sim.fail)} ating limita de pierdere, iar ${pc(sim.open)} rămân fără timp.`);
  $('evalMore').textContent=(sim.pass>0?tr(`Half of those who pass need ${sim.days===1?'one day':sim.days+' days or fewer'}. `,`Jumătate dintre cei care trec au nevoie de ${sim.days===1?'o singură zi':'cel mult '+sim.days+(sim.days>19?' de':'')+' zile'}. `):'')+(Math.abs(e)<zero?tr('The average trade breaks even.','Tranzacția medie iese pe zero.'):tr(`The average trade ${e>0?'makes':'loses'} ${fmt(Math.abs(e))}.`,`Tranzacția medie ${e>0?'câștigă':'pierde'} ${fmt(Math.abs(e))}.`));
  clearTimeout(late);late=setTimeout(sweep,120)}
function run(){if(sg)return runStrategy();sim=simulate(o,N,SHOW,seed);show((o.w/100*o.r-(1-o.w/100))*o.k);
  const q=new URLSearchParams();for(const k in LIM)if(o[k]!==DEF[k])q.set(k,o[k]);if(o.trail!==DEF.trail)q.set('trail',o.trail);history.replaceState(null,'',location.pathname+location.search+(String(q)?'#'+q:''))}
const F4=['w','r','k','t'],RULE=['target','loss','days'];
function sync(){if(sg)$('ev_size').value=size;for(const k of F4){$('ev_'+k).value=o[k];$('evo_'+k).textContent=FMT[k](o[k])}for(const k of RULE)$('ev_'+k).value=o[k];$('ev_trail').value=o.trail;document.querySelectorAll('[data-plan]').forEach(b=>{const [a,c]=b.dataset.plan.split(',').map(Number);b.setAttribute('aria-pressed',String(a===o.target&&c===o.loss))})}
for(const k of F4)$('ev_'+k).addEventListener('input',e=>{o[k]=clean(k,e.target.value);$('evo_'+k).textContent=FMT[k](o[k]);run()});
for(const k of RULE)$('ev_'+k).addEventListener('change',e=>{o[k]=clean(k,e.target.value);sync();run()});
$('ev_trail').addEventListener('change',e=>{o.trail=e.target.value;run()});
document.querySelectorAll('[data-plan]').forEach(b=>{b.textContent=b.dataset.plan.split(',').map(v=>num(Number(v))).join(' / ')});
document.querySelectorAll('[data-plan]').forEach(b=>b.addEventListener('click',()=>{const [a,c]=b.dataset.plan.split(',').map(Number);o.k=clean('k',o.k*c/o.loss);o.target=a;o.loss=c;sync();run()}));
for(const id of ['evalAgain','evalAgain2'])$(id).addEventListener('click',()=>{seed=Math.floor(Math.random()*1e9);run()});
$('evalLeave').addEventListener('click',()=>useStrategy(null));
$('ev_size').addEventListener('change',e=>{const v=Number(e.target.value);if(v>0&&v<1e9)size=sg.unit==='contract'?Math.max(1,Math.round(v)):v;sync();run()});
$('evalLink').addEventListener('click',async()=>{const el=$('evalLinkSaid');try{await navigator.clipboard.writeText(location.href);el.textContent=tr('Link copied.','Link copiat.')}catch{el.textContent=tr('Copy the address from the browser bar.','Copiază adresa din bara browserului.')}});
// ---- the visitor's own journal
{const b=$('evalMine'),said=$('evalMineSaid'),j=window.ZafaJournal,all=j?j.read():{live:[],paper:[]},use=all.live.length>=10?all.live:all.paper.length>=10?all.paper:null;
  if(!use){const n=Math.max(all.live.length,all.paper.length);b.disabled=true;said.textContent=tr(`Needs 10 finished trades in this browser's journal. You have ${n}.`,`E nevoie de 10 tranzacții încheiate în jurnalul din acest browser. Ai ${n}.`)}
  else{const s=j.stats(use);const fill=()=>{if(sg)useStrategy(null);o.w=clean('w',s.winRate*100);o.r=clean('r',s.ratio||DEF.r);o.k=clean('k',s.avgLoss||DEF.k);o.t=clean('t',s.n/Math.max(1,s.days));sync();run();said.textContent=tr(`From ${s.n} ${use===all.live?'live':'Paper'} trades. Values outside the sliders are capped.`,`Din ${s.n} tranzacții ${use===all.live?'live':'Paper'}. Valorile din afara cursoarelor sunt limitate.`)};b.addEventListener('click',fill);said.textContent=tr(`${s.n} trades found.`,`${s.n} tranzacții găsite.`);if(location.hash==='#journal')setTimeout(fill)}}
// ---- the strategy tested last in the platform
{const b=$('evalStUse'),said=$('evalStSaid');let d=null;try{const r=JSON.parse(localStorage.getItem(MC.KEY)||'null'),h=MC.clean(r);if(h){const str=(v,n)=>String(v??'').slice(0,n);d={h,s:MC.stats(h),name:str(r.name,60)||tr('My strategy','Strategia mea'),rule:str(r.rule,600),market:str(r.market,60),chart:str(r.chart,20),qty:Number(r.qty)>0?Number(r.qty):1,unit:r.unit==='contract'?'contract':'unit',cost:!!r.cost,from:Number(r.from)||0,to:Number(r.to)||0}}}catch{}
  if(!d){b.disabled=true;said.textContent=tr('Test one in the platform first: Indicators, Strategy Builder, then the button "Chance to pass an evaluation".','Testează întâi una în platformă: Indicators, Strategy Builder, apoi butonul „Chance to pass an evaluation”.')}
  else{said.textContent=tr(`${d.name}, ${d.s.n} trades.`,`${d.name}, ${d.s.n} tranzacții.`);b.addEventListener('click',()=>{useStrategy(d);$('evalStrat').scrollIntoView({block:'center',behavior:reduce?'auto':'smooth'})})}
  if(d&&location.hash==='#strategy')useStrategy(d);else{sync();run()}}
})();
