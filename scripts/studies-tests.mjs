// Classic studies and bars of any size (studies.js), on values worked out by hand or by a slow, plain second version.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const S=createRequire(import.meta.url)('../studies.js');
const near=(a,b,m,e=1e-9)=>assert.ok(a===null&&b===null||Math.abs(a-b)<e,(m||'')+': '+a+' / '+b);
let n=0;const t=(name,f)=>{f();n++};
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,walk=k=>{let p=100;return Array.from({length:k},()=>p+=(rnd()-.5)*2)};

t('averages',()=>{
  assert.deepEqual(S.sma([1,2,3,4],2),[null,1.5,2.5,3.5]);
  assert.deepEqual(S.ema([1,2,3,4,5],3),[null,null,2,3,4]);
  assert.deepEqual(S.ema([null,null,2,4],2),[null,null,null,3],'leading unknown values are skipped');
  assert.deepEqual(S.ema([1,2],3),[null,null],'too few bars give nothing');
});
t('Bollinger',()=>{const b=S.bollinger([2,4,4,4,5,5,7,9],8,2);near(b.mid[7],5);near(b.up[7],9);near(b.low[7],1);assert.equal(b.up[6],null)});
t('RSI',()=>{
  // Wilder's method written the slow way
  const v=walk(60),k=14,r=S.rsi(v,k),d=v.slice(1).map((x,i)=>x-v[i]);let g=0,l=0;
  for(let i=0;i<k;i++){g+=Math.max(d[i],0);l+=Math.max(-d[i],0)}g/=k;l/=k;near(r[k],100-100/(1+g/l),'first');
  for(let i=k;i<d.length;i++){g=(g*(k-1)+Math.max(d[i],0))/k;l=(l*(k-1)+Math.max(-d[i],0))/k;near(r[i+1],100-100/(1+g/l),'at '+i)}
  assert.equal(r[k-1],null);assert.equal(S.rsi([1,1,1,1],2)[3],50);near(S.rsi([1,2,3,4],2)[3],100);near(S.rsi([4,3,2,1],2)[3],0);
});
t('MACD',()=>{const v=walk(80),m=S.macd(v,12,26,9),a=S.ema(v,12),b=S.ema(v,26);assert.equal(m.line[24],null);near(m.line[25],a[25]-b[25]);assert.equal(m.signal[32],null);near(m.signal[33],m.line.slice(25,34).reduce((x,y)=>x+y)/9);near(m.hist[60],m.line[60]-m.signal[60])});
t('ATR',()=>{const r=[[10,8,9],[11,9,10],[15,12,14],[14,13,13]].map(([high,low,close])=>({high,low,close})),a=S.atr(r,2);assert.deepEqual(a.slice(0,2),[null,null]);near(a[2],3.5);near(a[3],2.25)});

t('timeframes',()=>{
  for(const p of [1,2,3,10,45,90,120,180,480,720,1440,2880,10080])assert.ok(S.validTf(p),p);
  for(const p of [0,7,13,1.5,100,1000,5760,20160,NaN,-5])assert.ok(!S.validTf(p),p);
  assert.deepEqual(S.nearTf(7),[6,8]);assert.deepEqual(S.nearTf(45),[45]);assert.deepEqual(S.nearTf(99999),[10080]);assert.deepEqual(S.nearTf(0),[1]);
  assert.deepEqual([2,10,45,90,120,360,480,2880,10080,60].map(S.sourceTf),[1,5,15,30,60,60,240,1440,1440,60]);
  for(let p=1;p<=1440;p++)if(S.validTf(p)){assert.equal(p%S.sourceTf(p),0);assert.equal(S.barStart(Date.UTC(2026,11,24),p),Date.UTC(2026,11,24),'every day starts on a new bar: '+p)}
  assert.deepEqual([45,90,120,2880,10080].map(S.tfName),['45m','90m','2h','2d','1w']);
  assert.equal(new Date(S.barStart(Date.UTC(2026,11,24,15),10080)).toISOString(),'2026-12-21T00:00:00.000Z','weeks start on Monday');
});
const MIN=60000,candle=(t,p,closed=true)=>({t,o:p,h:p+2,l:p-1,c:p+1,vol:3,quote:NaN,buy:NaN,n:1,closed,event:t+1});
t('bigger candles',()=>{
  const d=Date.UTC(2026,11,24),rows=Array.from({length:7},(_,i)=>candle(d+i*15*MIN,100+i,i<6)),a=S.aggregate(rows.slice().reverse(),45);
  assert.equal(a.length,3);assert.deepEqual([a[0].t,a[0].o,a[0].h,a[0].l,a[0].c,a[0].vol,a[0].n,a[0].closed],[d,100,104,99,103,9,3,true]);
  assert.equal(a[2].closed,false,'the last one is still open');assert.equal(S.aggregate(rows.slice(1),45).length,2,'a first bar without its beginning is dropped');
  // Sunday evening's daily forex candle belongs to the new week
  const w=S.aggregate([candle(Date.UTC(2026,11,20,22),1),candle(Date.UTC(2026,11,21,22),2)],10080);assert.equal(w.length,1);assert.equal(w[0].t,Date.UTC(2026,11,21));
});
t('live bigger candles',()=>{
  const d=Date.UTC(2026,11,24),m=new Map();for(let i=0;i<20;i++)m.set(d+i*15*MIN,candle(d+i*15*MIN,100+i,i<19));
  const b=new S.Bigger(45),same=now=>assert.deepEqual([...b.read(m,now).values()],S.aggregate(m.values(),45));
  same(0);m.get(d+19*15*MIN).h=500;same(1);m.set(d+20*15*MIN,candle(d+20*15*MIN,130,false));same(2);
  // the store is full: the oldest leaves when a new one comes, so its size does not change
  m.delete(d);m.set(d+21*15*MIN,candle(d+21*15*MIN,140,false));same(3);m.clear();assert.equal(b.read(m,4).size,0);
});
t('samples to bars',()=>{const s=[[10,1],[25,2],[95,3]],st=[0,20,40,60,80],e=i=>st[i]+20;assert.deepEqual(S.sampled(s,st,e),[1,2,null,null,3]);assert.deepEqual(S.sampled(s,st,e,20),[1,2,2,null,3])});
t('panes fit',()=>{assert.deepEqual(S.fitPanes([100,100],1000,.5),[100,100]);assert.deepEqual(S.fitPanes([300,100],400,.5),[150,50]);assert.deepEqual(S.fitPanes([],400,.5),[])});
t('painting',()=>{
  const calls=[],ctx=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='measureText'?s=>({width:s.length*6}):(...a)=>{calls.push([k,...a]);for(const v of a)if(typeof v==='number')assert.ok(Number.isFinite(v),k+' got '+v)},set:(o,k,v)=>(o[k]=v,true)});
  const base={ctx,x:i=>i*10,cw:10,y0:0,y1:100,width:260,right:200,begin:0,end:3,theme:{bg:'#000',text:'#fff',hgrid:'#111'},title:'X',format:v=>v.toFixed(1),read:i=>[{text:'v'+i}]};
  S.paint({...base,lines:[{v:[null,1,2,3],color:'#fff'}],bars:{v:[null,-1,1,2],color:()=>'#0f0'},zero:true});assert.ok(calls.some(c=>c[0]==='fillText'&&c[1]==='v3'));
  calls.length=0;S.paint({...base,lines:[{v:[null,null,null,null],color:'#fff'}],empty:'nothing yet'});assert.ok(calls.some(c=>c[1]==='nothing yet'));assert.ok(!calls.some(c=>c[1]==='v3'));
  S.paint({...base,lines:[{v:[5,5,5,5],color:'#fff'}]});
});
console.log('Studies tests passed: '+n+' groups');
