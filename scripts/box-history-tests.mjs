// Range and Renko bars estimated from 1 minute candles (boxHistory in market-data.js).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const window={};new Function('window',readFileSync(new URL('../market-data.js',import.meta.url),'utf8'))(window);
const {boxHistory}=window.ZafaMarketData,T=1.8e12,M=60000,k=(i,o,h,l,c)=>({t:T+i*M,o,h,l,c});
const size=b=>+(b.h-b.l).toFixed(9);
{const {bars}=boxHistory([k(0,100,135,100,135)],{box:10,tick:1});
 assert.deepEqual(bars.map(b=>[b.o,b.c]),[[100,110],[111,121],[122,132],[133,135]]);
 assert.ok(bars.every((b,i)=>!i||b.t>bars[i-1].t&&bars[i-1].end===b.t),'times rise and each bar ends where the next starts');assert.equal(bars.at(-1).end,null)}
{const {bars}=boxHistory([k(0,100,104,98,103),k(1,103,105,97,98)],{box:40,tick:1});assert.equal(bars.length,1,'a quiet market stays in one bar');assert.deepEqual([bars[0].o,bars[0].h,bars[0].l,bars[0].c],[100,105,97,98])}
{const {bars}=boxHistory([k(0,100,100,100,100),k(900,200,200,200,200)],{box:10,tick:1});assert.equal(bars.length,2,'a gap between candles is not filled with invented bars')}
let seed=7,p=28000;const rnd=()=>(seed=seed*16807%2147483647)/2147483647-.5,rows=[];
for(let i=0;i<5000;i++){const o=p,c=o+Math.round(rnd()*30),h=Math.max(o,c)+Math.round(Math.abs(rnd())*10),l=Math.min(o,c)-Math.round(Math.abs(rnd())*10);rows.push(k(i,o,h,l,c));p=c}
{const {bars}=boxHistory(rows,{box:40,tick:1});assert.ok(bars.length>50);assert.ok(bars.every(b=>size(b)<=40&&b.o>=b.l&&b.o<=b.h&&b.c>=b.l&&b.c<=b.h));assert.ok(bars.slice(0,-1).filter(b=>size(b)===40).length>=bars.length*.95);assert.equal(bars.at(-1).c,p);assert.ok(bars.every((b,i)=>!i||b.t>=bars[i-1].t))}
{const a=boxHistory(rows.slice(0,4990),{box:1,tick:1}).bars,b=boxHistory(rows.slice(0,4991),{box:1,tick:1}).bars;assert.ok(a.length<8000,'small boxes are capped');assert.equal(a[0].t%3600000,b[0].t%3600000);assert.equal(a[0].t,b[0].t,'a new minute does not shift the bars')}
{const {bars,top,bot}=boxHistory([k(0,100,131,100,131),k(1,131,131,109,109)],{kind:'renko',box:10});assert.deepEqual(bars.slice(0,-1).map(b=>[b.o,b.c]),[[100,110],[110,120],[120,130],[120,110]],'a reversal needs two bricks');assert.deepEqual([top,bot],[120,110])}
assert.deepEqual(boxHistory([],{box:10}).bars,[]);assert.deepEqual(boxHistory(rows,{box:0}).bars,[]);
console.log('Range and Renko history tests passed');
