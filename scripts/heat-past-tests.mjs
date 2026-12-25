// Heatmap history: the recorder (server/book), its text format and the page's reader (heat-past.js). No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{encode,bigOrders,record,wideStep} from '../server/book/worker.mjs';
const window={};new Function('window',readFileSync(new URL('../heat-past.js',import.meta.url),'utf8'))(window);const H=window.ZafaHeatPast,M=60000;
const box={};new Function('globalThis',readFileSync(new URL('../flow-render.js',import.meta.url),'utf8'))(box);const F=box.ZafaFlowRender;
const S=Date.UTC(2026,11,26,10),lv=(...a)=>a.map(([px,sz])=>({px:String(px),sz:String(sz)}));
// the recorder and the page agree on the step, and the rows are those the live heatmap uses
for(const p of [49893,100500,1599.3,9.87]){const a=wideStep(p),b=F.bookSteps(p);assert.equal(a.step,b.step);assert.equal(a.figures,b.figures)}
{const bids=lv([49890,28.21],[49880,1.5],[49860,3]),asks=lv([49900,1.36],[49910,250.4]),line=S+'|1|'+encode({step:10,samples:[{dt:4620,p:49893,bids,asks}],orders:[],traded:new Map()});
 assert.equal(line,S+'|1|10|4620,49893/4989,28.2,1.5,,3/4990,1.36,250||');const [m]=H.decode(line+'\nbroken|1|x\n'+(S+1)+'|1|10|||');assert.equal(m.samples.length,1);assert.equal(m.samples[0].p,49893);
 const live=F.wideBins(bids,asks,10,10);assert.deepEqual([...m.samples[0].bins.keys()].sort(),[...live.keys()].sort());assert.deepEqual(m.samples[0].bins.get(4989),{buy:28.2,sell:1.36})}
// whole orders by transaction, a zero hash stays single, only the 20 largest are kept
{const t=(dt,p,q,side,h,id)=>({t:S+dt,p,q,side,h,id}),o=bigOrders([t(5,10,1,'buy','a',1),t(5,11,3,'buy','a',2),t(6,9,2,'sell','',3),t(6,9,2,'sell','',4)],S);assert.deepEqual(o.map(x=>[x.dt,x.p,x.q,x.n,x.side]),[[5,10.75,4,2,'buy'],[6,9,2,1,'sell'],[6,9,2,1,'sell']]);
 assert.equal(bigOrders(Array.from({length:50},(_,i)=>t(i,10,i+1,'buy','h'+i,i)),S).length,20);
 const [m]=H.decode(S+'|1|'+encode({step:1,samples:[],orders:o,traded:new Map([[10,{buy:4,sell:0}],[9,{buy:0,sell:4}]])}));assert.deepEqual(m.orders[0],{start:S+5,p:10.75,q:4,side:'buy',n:2,low:10,high:11});assert.equal(m.orders[1].side,'sell');assert.deepEqual(m.traded.get(9),{buy:0,sell:4})}
// thinning keeps every sixth sample
{const one=dt=>({dt,p:10,bids:lv([10,1]),asks:lv([11,1])}),x=encode({step:1,samples:Array.from({length:12},(_,i)=>one(i*5000)),orders:[],traded:new Map()});assert.deepEqual(H.decode(S+'|1|'+x,6)[0].samples.map(s=>s.t-S),[0,30000])}
// own samples win; recorded ones only fill what is missing
assert.deepEqual(H.merge([{t:1000},{t:6000},{t:11000},{t:30000}],[{t:10500},{t:11500}]).map(s=>s.t),[1000,6000,10500,11500,30000]);assert.equal(H.merge([],[1]).length,1);
// one minute of the recorder on a simulated clock: samples every 5 s, trades only inside the minute, a drop marks it
async function run(script=[]){let clock=S-55000;const saved=[];let on={},sent=[];const env={DB:{prepare:()=>({bind:(...a)=>({run:async()=>{saved.push(a)}})})}};
 const open=async()=>{on={};const mine=on;return {addEventListener:(k,f)=>{mine[k]=f},close(){},send(d){const x=JSON.parse(d);if(x.method!=='post')return;sent.push([clock,x.request.payload]);mine.message({data:JSON.stringify({channel:'post',data:{id:x.id,response:{type:'info',payload:{type:'l2Book',data:{coin:'BTC',time:clock+20,levels:[lv([49890,1]),lv([49900,2])]}}}}})})}}};
 const sleep=async ms=>{const to=clock+ms;for(const e of script)if(!e.done&&e.at<=to){e.done=true;clock=Math.max(clock,e.at);e.run(on)}clock=to};const r=await record(env,'btc',S,{open,now:()=>clock,sleep});return {r,saved,sent}}
const tr=(...x)=>({data:'{"channel":"trades","data":'+JSON.stringify(x.map(([time,px,sz,side,tid,hash])=>({coin:'BTC',time,px:String(px),sz:String(sz),side,tid,hash})))+'}'});
{const a=await run([{at:S-3500,run:o=>o.message(tr([S-3500,49895,1,'B',1,'0x1']))},{at:S+100,run:o=>o.message(tr([S+90,49896,1,'B',2,'0x2'],[S+90,49897,1,'B',3,'0x2'],[S+90,49897,1,'B',3,'0x2']))},{at:S+60500,run:o=>o.message(tr([S+59900,49880,2,'A',4,'0x3'],[S+60001,49880,9,'A',5,'0x4']))}]);
 assert.deepEqual(a.r,{samples:12,trades:3,whole:1});const z=a.saved.at(-1);assert.equal(z[0],'btc');assert.deepEqual(a.saved.map(s=>s[2]),[0,0,0,0,0,1],'the unfinished minute every 10 s, then the whole one');const [m]=H.decode(z.slice(1).join('|')),[early]=H.decode(a.saved[0].slice(1).join('|'));assert.ok(!early.whole&&m.whole&&early.samples.length===3);assert.deepEqual(m.orders.map(o=>[o.start-S,o.q,o.n,o.side]),[[90,2,2,'buy'],[59900,2,1,'sell']]);assert.equal(m.samples.length,12);assert.ok(a.sent.at(-1)[1].nSigFigs===4)}
{const a=await run([{at:S+20000,run:o=>o.close()}]);assert.equal(a.r.whole,0)}
// the Worker's answers
{const store=new Map();globalThis.caches={default:{match:async k=>store.get(k.url)?.clone(),put:async(k,v)=>{store.set(k.url,v)}}};let sql=0;const env={DB:{prepare:()=>({bind:()=>({all:async()=>{sql++;return {results:[{x:'a'},{x:'b'}]}}})})}},ctx={waitUntil(){}},h=Math.floor(Date.now()/3600000),ask=(p,o)=>worker.fetch(new Request('https://zafaterminal.com'+p,o),env,ctx);
 const r=await ask('/api/book/btc/hour/'+h);assert.equal(await r.text(),'a\nb');assert.equal(r.headers.get('Cache-Control'),'public, max-age=5');await ask('/api/book/btc/hour/'+h+'?x=1');assert.equal(sql,1,'the query cannot force a read');
 assert.equal((await ask('/api/book/btc/hour/'+(h-2))).headers.get('Cache-Control'),'public, max-age=86400');for(const p of ['/api/book/sol/hour/'+h,'/api/book/btc/hour/1','/record/btc/'+S,'/api/book/constructor/hour/'+h])assert.equal((await ask(p)).status,404);assert.equal((await ask('/api/book/btc/hour/'+h,{method:'POST'})).status,405)}
console.log('Heatmap history (recorder, format, reader) tests passed');
