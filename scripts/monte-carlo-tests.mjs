// ZAFA Monte Carlo on strategies: history from a backtest, evaluation rules, known odds, uncertainty. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),ctx={};ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of ['strategy.js','monte-carlo.js'])vm.runInContext(readFileSync(resolve(root,f),'utf8'),ctx);
const S=ctx.ZafaStrategy,M=ctx.ZafaMonteCarlo;let n=0;const eq=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++},ok=(v,m)=>{assert.ok(v,m);n++},near=(a,b,d,m)=>ok(Math.abs(a-b)<=d,m+': '+a+' vs '+b);
const H=3600000,DAY=24*H,O={target:3000,loss:2000,days:30,trail:'eod',size:1};
const bars=(days,perDay=24)=>Array.from({length:days*perDay},(_,i)=>({t:i*DAY/perDay,day:Math.floor(i/perDay)}));
const T=(exitI,pnl,mae)=>({exitI,pnl,mae,open:false});

// ---------- worst point inside a trade (strategy.js) ----------
{const B=(o,h,l,c,buy=10,sell=10)=>({o,h,l,c,buy,sell,day:1}),rule={side:'long',conds:[{a:{kind:'delta'},op:'>',b:{kind:'value',v:10}}],exit:{sl:8,tp:8}};
 const go=(b,r=rule)=>S.backtest([B(100,100,100,100),B(100,100,100,100,50,0),...b,B(100,100,100,100)],r,{tick:.25,pv:2,commission:1}).trades[0];
 let t=go([B(100,101,98.5,100),B(100,102.5,99.5,102)]);eq([t.reason,t.pnl,t.mae],['TP',2,-5],'winner that was 1.5 points down first');
 t=go([B(100,100.5,97,97.5)]);eq([t.reason,t.pnl,t.mae],['SL',-6,-6],'a stopped trade is never worse than its exit');
 t=S.backtest([B(100,100,100,100),B(100,100,100,100,0,50),B(100,101.5,97.5,98),B(98,98,98,98)],{side:'short',conds:[{a:{kind:'delta'},op:'<',b:{kind:'value',v:-10}}],exit:{sl:8,tp:8}},{tick:.25,pv:2}).trades[0];eq([t.reason,t.mae],['TP',-3],'short: worst point is the high');}

// ---------- history ----------
{const h=M.history(bars(12),[T(5,100,-20),T(30,-50),T(31,80,-10),{exitI:40,pnl:999,open:true},...Array.from({length:9},(_,i)=>T(100+i,10))],DAY);
 eq([h.mode,h.days.length,h.cover],['days',12,12],'12 full days are drawn whole');eq(h.days[0],[[100,-20]],'trade goes to its exit day');eq(h.days[1],[[-50,-50],[80,-10]],'open trades are left out, missing worst point = result');eq(h.days[2],[],'a quiet day counts as a day');}
{const b=bars(3).slice(18,42),h=M.history(b,[T(2,10)],DAY);eq([h.mode,h.days.length,h.cover],['trades',2,1],'6 h + 18 h on two dates = one full day');}
{const b=bars(13).slice(20),h=M.history(b,Array.from({length:12},(_,i)=>T(50+i,5)),DAY);eq([h.mode,h.days.length],['days',12],'a short first day is not drawn as a whole day');}
{eq(M.history([],[],DAY).days,[],'no candles');eq(M.clean(null),null);eq(M.clean({mode:'days',days:[[[1,1]]],cover:1}),null,'too few trades');
 const c=M.clean({mode:'x',days:[Array(10).fill([5,9]),'bad',[['a',1],[1]]],cover:2});eq([c.mode,c.days.length,c.days[1],c.days[2],c.days[0][0]],['trades',3,[],[],[5,5]],'stored data is repaired');}
{const s=M.stats({mode:'trades',days:[[[100,0],[-50,-50]],[[100,0],[0,0]]],cover:2});eq([s.n,s.winRate,s.avgWin,s.avgLoss,s.mean,s.perDay],[4,.5,100,50,37.5,2]);}

// ---------- known odds ----------
const flat=(a,cover)=>({mode:'trades',days:[a],cover}),coin=flat([...Array(5).fill([200,0]),...Array(5).fill([-200,-200])],2);
near(M.simulate(coin,{...O,days:400,trail:'fix'},4000,0,1).pass,.4,.03,'fair game passes loss / (loss + target)');
{const byDay={mode:'days',days:[[[200,0]],[[-200,-200]]],cover:2};near(M.simulate(byDay,{...O,days:2000,trail:'fix'},3000,0,3).pass,.4,.03,'same odds when whole days are drawn');}
{const a=M.simulate(coin,{...O,days:400,trail:'fix'},3000,0,1).pass,b=M.simulate(coin,{...O,days:400,trail:'eod'},3000,0,1).pass,c=M.simulate(coin,{...O,days:400,trail:'live'},3000,0,1).pass;ok(a>b&&b>=c-.01,'a limit that moves up is harder: '+[a,b,c]);}
{const win=flat(Array(10).fill([100,0]),10),r=M.simulate(win,{...O,days:120},500,2,1);eq([r.pass,r.fail],[1,0],'only winners always pass');near(r.days,30,3,'about 30 days at 1 trade a day');eq([r.runs.length,r.runs[0].p.at(-1),r.runs[0].p.length-1===r.runs[0].d],[2,3000,true],'one balance per day, ends at the target');
 eq(M.simulate(win,{...O,days:5},500,0,1).open,1,'out of time');near(M.simulate(win,{...O,days:120,size:3},500,0,1).days,10,2,'three times the size, a third of the time');}
{const dip=flat(Array(10).fill([100,-2500]),1);eq(M.simulate(dip,O,200,0,1).fail,1,'the loss limit can be hit inside a winning trade');}
eq(M.simulate(coin,O,500,0,9),JSON.parse(JSON.stringify(M.simulate(coin,O,500,0,9))),'same seed, same answer');
{const busy=flat(Array(100).fill([1,0]),1),r=M.simulate(busy,{...O,target:1e6,days:10},300,300,1);near(r.runs.reduce((s,x)=>s+x.p.at(-1),0)/300,1000,15,'trades per day are kept');}

// ---------- uncertainty ----------
{const mk=k=>flat([...Array(k*6).fill([300,0]),...Array(k*6).fill([-200,-200])],k*6),w=h=>{const r=M.range(h,{...O,days:60},5);return r.hi-r.lo},small=mk(1),big=mk(40),r=M.range(small,{...O,days:60},5),p=M.simulate(small,{...O,days:60},3000,0,5).pass;
 ok(r.lo<p&&p<r.hi,'the estimate is inside its range');ok(w(small)>2*w(big),'more trades, narrower range: '+w(small)+' vs '+w(big));}
// ---------- ready-made strategies side by side ----------
{const b=Array.from({length:960},(_,i)=>{const c=100+5*Math.sin(i/9)+i*.004,o=100+5*Math.sin((i-1)/9)+(i-1)*.004;return {t:i*H/2,day:Math.floor(i/48),o,c,h:Math.max(o,c)+.2,l:Math.min(o,c)-.2,buy:c>o?30:10,sell:c>o?10:30}});
 const f=M.fitExit(S.cleanRule(S.PRESETS.emaCross),b,.25);ok(f.exit.sl>=4&&f.exit.tp===2*f.exit.sl,'stop follows the candles, reward keeps its ratio');
 const none={...f,name:'never',conds:[{a:{kind:'close'},op:'>',b:{kind:'value',v:1e9}}]},r=M.rank(S,b,[none,f,S.cleanRule(S.PRESETS.breakdown)],O,{tick:.25,pv:20,dayMs:DAY,contract:true});
 eq([r.length,r.at(-1).rule.name,r.at(-1).pass],[3,'never',null],'too few trades goes last');ok(r[0].pass>=(r[1].pass??-1)&&Number.isInteger(r[0].size)&&r[0].size>=1,'best first, whole contracts');
 eq(M.sizes({avgLoss:100},2000,1,true),[1,2,3,4,5,6,8,10],'sizes follow the loss limit');}
console.log('ZAFA Monte Carlo on strategies: '+n+' tests passed');
