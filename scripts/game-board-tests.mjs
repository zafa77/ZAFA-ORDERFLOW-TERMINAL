// Leaderboard of the home page game (server/game): nickname rules, the round that the server runs, signed results. No network.
import assert from 'node:assert/strict';
import {checkName} from '../server/game/names.mjs';
import {startRound,STEPS,STEP_MS,MAX_ORDERS} from '../server/game/round.mjs';
import {sign,verify,week} from '../server/game/worker.mjs';
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++};
for(const s of ['Andrei','Ștefan 77','popular','Futures_Fan','Cocktail','class-A','Dickens','Raluca','Nazir','scurt','Bull 2026','Zoë','Cumpăr mereu'])eq(checkName(s).error,undefined,s);
for(const s of ['fuck','FuuUck you','f_u_c_k','sh1t','p1zda','Pizdă','pula','pul4','p u l a','PULA69','MariusPula','muie_ro','m-u-i-e','N1gger','ZAFA','Zafa Support','adm1n','0744123456','Rithmic','cúrvă'])eq(checkName(s).error,'refused',s);
for(const s of ['ab','','   ','a'.repeat(17),'<b>hi</b>','a.ro/x','Иван','__x__','a\u202Ebcd','hi@me',null])eq(checkName(s).error,'shape',String(s));
eq([checkName('Ștefan_77').key,checkName('stefan 77').key],['stefan77','stefan77'],'the same name in another spelling');
// a round on a clock of its own
function run(script,{steps=STEPS,late=0}={}){let t=1000,q=[],r=.3;const out=[],res={};const round=startRound({send:m=>out.push({t,...m}),finish:x=>{res.end=x},stop:w=>{res.stop=w},now:()=>t,later:(f,ms)=>q.push([t+ms+late,f]),random:()=>(r=(r*9301+.49297)%1)});
 const acts=[...script];while(!res.end&&!res.stop&&t<1000+(steps+400)*STEP_MS){while(acts.length&&acts[0][0]<=t-1000)round.order(acts.shift()[1]);q.sort((a,b)=>a[0]-b[0]);if(q.length&&q[0][0]<=t)q.shift()[1]();else t+=5}return {out,...res,t,round}}
{const {out,end,t}=run([[0,'1']]);const p=out.filter(m=>m.p).flatMap(m=>m.p);eq(p.length,STEPS);eq(end.score,end.hold,'buying at the start and holding is level with the market');eq(end.hold,Math.round(p.at(-1)*20));assert.ok(t-1000>=STEPS*STEP_MS);n++;
 assert.ok(out.filter(m=>m.p).every(m=>m.t-1000>=(m.i+m.p.length-1)*STEP_MS),'no price is sent before its time');n++;}
{const {out,end}=run([[0,'1'],[5000,'-1'],[9000,'0'],[9100,'0'],[12000,'1']]);const f=out.filter(m=>m.f).map(m=>m.f),p=[0,...out.filter(m=>m.p).flatMap(m=>m.p)];eq(f.length,4,'closing twice does nothing');for(const [i,x] of f)eq(x,p[i],'filled at the last price sent');
 eq(end.score,Math.round(((f[1][1]-f[0][1])-(f[2][1]-f[1][1])+(p.at(-1)-f[3][1]))*20));}
{const {out}=run([[0,'1']],{late:350}),p=out.filter(m=>m.p).flatMap(m=>m.p);eq(p.length,STEPS,'a slow server still sends every step')}
eq(run([[0,'0'],[10,'1']]).out[0].f[2],1,'the clock starts with Buy or Sell');eq(run([[0,'1'],[10,'9999']]).stop,'orders');
eq(run(Array.from({length:MAX_ORDERS+2},(_,i)=>[i*20,i%2?'1':'-1'])).stop,'orders','too many orders end the round');
{const env={GAME_SECRET:'s'},r={o:'x',s:500,h:20,t:1},k=await sign(env,r);eq(await verify(env,k),r);eq(await verify({GAME_SECRET:'t'},k),null);const [b,s]=k.split('.');eq(await verify(env,btoa(JSON.stringify({...r,s:9999}))+'.'+s),null,'a changed score is refused');eq(await verify(env,b),null)}
eq([week(Date.UTC(2026,11,20,23,59)),week(Date.UTC(2026,11,21)),week(Date.UTC(2026,11,27,23))].map((x,_,a)=>x-a[0]),[0,1,1],'weeks start on Monday');
console.log(`Game leaderboard: ${n} checks passed.`);
