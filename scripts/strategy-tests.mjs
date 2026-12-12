// ZAFA Strategy Builder: operands, conditions, signals on closed bars, backtest fills and statistics. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const ctx={Math,Number,Object,Array,Set,Map,String,Date,JSON};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(readFileSync(resolve(root,'strategy.js'),'utf8'),ctx);
const S=ctx.ZafaStrategy;let n=0;const plain=v=>v===undefined?v:JSON.parse(JSON.stringify(v)),eq=(a,b,m)=>{assert.deepEqual(plain(a),plain(b),m);n++},ok=(v,m)=>{assert.ok(v,m);n++};
// bar helper: o,h,l,c with buy/sell volume, all on one session day unless given
const B=(o,h,l,c,buy=10,sell=10,day=1)=>({o,h,l,c,buy,sell,day});

// ---------- operands ----------
{const bars=[B(10,11,9,10,10,0),B(10,12,10,12,30,10),B(12,13,11,11,5,25,1),B(20,21,19,20,10,10,2)];
 eq(S.series(bars,{kind:'delta'}),[10,20,-20,0],'bar delta');
 eq(S.series(bars,{kind:'cvd'}),[10,30,10,0],'CVD resets each session day');
 eq(S.series(bars,{kind:'deltapct'}).map(v=>Math.round(v)),[100,50,-67,0],'delta % of volume');
 const vw=S.series(bars,{kind:'vwap'});eq(vw[0],10,'VWAP first bar = typical price');eq(Math.round(vw[1]*1000)/1000,Math.round((10*10+(34/3)*40)/50*1000)/1000,'VWAP volume weighted');eq(vw[3],20,'VWAP resets on a new day');
 eq(S.series(bars,{kind:'range'},.25),[8,8,8,8],'range in ticks');eq(S.series(bars,{kind:'body'},.5),[0,4,-2,0],'signed body in ticks');
 eq(plain(S.series(bars,{kind:'highest',n:2})).slice(2),[12,13],'highest high of the PREVIOUS N bars');ok(Number.isNaN(S.series(bars,{kind:'highest',n:2})[1]),'not enough history: no value');
 eq(plain(S.series(bars,{kind:'sma',n:2})).slice(1),[11,11.5,15.5],'SMA');eq(plain(S.series(bars,{kind:'avgvol',n:2})).slice(2),[25,35],'average volume of previous bars');
 const e=S.series([B(1,1,1,1),B(1,1,1,1),B(4,4,4,4)],{kind:'ema',n:2});eq(e[2],3,'EMA (k=2/3)');}

// ---------- rule cleaning ----------
{const r=S.cleanRule({side:'x',conds:[{a:{kind:'evil'},op:'drop',b:{kind:'ema',n:99999}}],exit:{sl:-5,tp:'40'}});
 eq([r.side,r.conds[0].a.kind,r.conds[0].op,r.conds[0].b.n,r.exit.sl,r.exit.tp],['long','close','>',500,0,40],'unknown values replaced, limits applied');
 eq(S.cleanRule({conds:new Array(9).fill({a:{kind:'close'},op:'>',b:{kind:'value',v:1}})}).conds.length,5,'at most 5 conditions');
 ok(/BUY when Close crosses above Session VWAP AND Bar delta \(buy − sell\) is above 0/.test(S.describe(S.PRESETS.vwapReclaim)),'plain-language description');
 for(const [k,p] of Object.entries(S.PRESETS))eq(S.cleanRule(p).conds.length,p.conds.length,'preset '+k+' is valid');}

// ---------- signals: crosses, AND, the forming bar is ignored ----------
{const bars=[B(10,10,10,10),B(10,10,10,9),B(9,12,9,12),B(12,12,12,13),B(13,13,8,8),B(8,15,8,15)];
 const rule={conds:[{a:{kind:'close'},op:'crossAbove',b:{kind:'value',v:11}}]};
 eq(S.signals(bars,rule,{tick:1}),[2],'cross above fires once, not while staying above; last bar is still forming');
 eq(S.signals(bars,rule,{tick:1,closedAll:true}),[2,5],'with every bar closed the last cross counts');
 eq(S.signals(bars,{conds:[{a:{kind:'close'},op:'>',b:{kind:'value',v:11}},{a:{kind:'delta'},op:'>',b:{kind:'value',v:0}}]},{tick:1}),[],'AND: delta 0 blocks');
 eq(S.signals(bars,{conds:[{a:{kind:'close'},op:'crossBelow',b:{kind:'value',v:9},}]},{tick:1}),[4],'cross below');
 eq(S.signals([B(1,1,1,1),{...B(2,2,2,2),empty:true},B(3,3,3,3)],{conds:[{a:{kind:'close'},op:'>',b:{kind:'value',v:0}}]},{tick:1}),[0],'empty bars never signal');
 eq(S.signals([B(1,1,1,1,40,0),B(1,1,1,1,10,0),B(1,1,1,1,10,0),B(1,1,1,1,30,0),B(1,1,1,1)],{conds:[{a:{kind:'volume'},op:'>',b:{kind:'avgvol',n:2,mult:1.4}}]},{tick:1}),[3],'multiplier on the right side (30 > 1.4 × 10)');}

// ---------- backtest ----------
const sig=(i,len)=>Array.from({length:len},(_,k)=>k===i?B(100,100,100,101,50,0):B(100,100,100,100,10,10));// bar i has positive delta
const longRule=(sl,tp,maxBars=0)=>({side:'long',conds:[{a:{kind:'delta'},op:'>',b:{kind:'value',v:10}}],exit:{sl,tp,maxBars}});
{// entry at the next open, TP hit
 const bars=sig(1,6);bars[2]=B(100,101,99.5,100.5);bars[3]=B(100.5,102.5,100,102);
 const r=S.backtest(bars,longRule(4,8),{tick:.25,pv:2,qty:1});
 eq(r.trades.length,1);const t=r.trades[0];eq([t.signal,t.entryI,t.entry,t.exitI,t.exit,t.reason,t.ticks,t.pnl],[1,2,100,3,102,'TP',8,4],'TP: 8 ticks × 0.25 × $2');
 eq([r.stats.trades,r.stats.wins,r.stats.winRate,r.stats.net],[1,1,100,4],'stats');}
{// SL and TP inside one bar: SL assumed first
 const bars=sig(1,5);bars[2]=B(100,103,98,100);const t=S.backtest(bars,longRule(4,8),{tick:.25,pv:2}).trades[0];
 eq([t.reason,t.exit,t.both,t.pnl],['SL',99,true,-2],'ambiguous bar resolved as SL (conservative)');}
{// gap through the stop fills at the open, not at the stop
 const bars=sig(1,5);bars[2]=B(100,100.5,99.5,100);bars[3]=B(97,98,96,97);const t=S.backtest(bars,longRule(4,8),{tick:.25,pv:2}).trades[0];
 eq([t.exit,t.reason],[97,'SL'],'gap: filled at the worse open');}
{// short side, slippage and commission
 const bars=sig(1,6).map((b,i)=>i===1?B(100,100,100,99,0,50):b);bars[3]=B(100,100,97.5,98);
 const r=S.backtest(bars,{side:'short',conds:[{a:{kind:'delta'},op:'<',b:{kind:'value',v:-10}}],exit:{sl:8,tp:8}},{tick:.25,pv:5,qty:2,commission:1.5,slippage:1});
 const t=r.trades[0];eq([t.entry,t.exit,t.reason,t.ticks],[99.75,97.75,'TP',8],'short: entry 1 tick worse, TP 8 ticks below');eq(t.pnl,2*5*2-2*1.5*2,'P&L = 2 pts × $5 × 2 − commission both sides');}
{// time exit and one position at a time
 const bars=Array.from({length:10},(_,i)=>B(100,100.5,99.5,100,i===1||i===2?50:10,i===1||i===2?0:10));
 const r=S.backtest(bars,longRule(8,8,3),{tick:.25,pv:1});
 eq(r.signals,[1,2],'two signals');eq(r.trades.length,1,'second signal ignored while in a trade');eq([r.trades[0].entryI,r.trades[0].exitI,r.trades[0].reason],[2,4,'Time'],'out at the close of the 3rd bar');}
{// a trade still running at the end is reported but kept out of the statistics
 const bars=sig(1,4);const r=S.backtest(bars,longRule(40,40),{tick:.25});eq(r.trades.length,1);eq(r.trades[0].open,true,'open trade');eq(r.stats.trades,0,'not counted');}
{// session end exit
 const bars=[B(100,100,100,100),B(100,100,100,101,50,0),B(100,100.5,99.5,100.25),B(100.25,100.5,100,100.5),B(101,101,101,101,10,10,2),B(101,101,101,101,10,10,2)];
 const r=S.backtest(bars,{side:'long',conds:[{a:{kind:'delta'},op:'>',b:{kind:'value',v:10}}],exit:{sl:20,tp:20,sessionEnd:true}},{tick:.25,pv:2});
 eq([r.trades[0].exitI,r.trades[0].exit,r.trades[0].reason],[3,100.5,'Session end'],'flat before the next session');}
{// statistics: profit factor, drawdown, streaks
 const st=S.stats([{pnl:10},{pnl:-5},{pnl:-5},{pnl:20},{pnl:-4}]);
 eq([st.trades,st.wins,st.losses,st.net,st.grossWin,st.grossLoss,st.profitFactor,st.maxDrawdown,st.maxLosingStreak,st.expectancy],[5,2,3,16,30,14,2.14,10,2,3.2]);
 eq(st.curve,[10,5,0,20,16],'equity curve');eq(S.stats([]).profitFactor,0,'no trades');}

console.log('ZAFA strategy builder: '+n+' tests passed');
