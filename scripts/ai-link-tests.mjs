// Claude link: the test of robot files on past candles, the text Claude gets, and the server that passes messages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {TOOLS,GUIDE} from '../server/mcp/tools.mjs';
const need=createRequire(import.meta.url),RT=need('../robot-test.js'),S=need('../strategy.js'),AI=need('../ai-link.js');
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++},ok=(v,m)=>{assert.ok(v,m);n++};
// the same prelude as the sandbox page, without the browser around it
const PRELUDE=vm.runInNewContext('`'+readFileSync(new URL('../robot-box.html',import.meta.url),'utf8').split('const PRELUDE=`')[1].split('`;')[0]+'`');
function box(code){let got;const ctx={Intl,postMessage:d=>{got=d}};ctx.self=ctx;vm.createContext(ctx);vm.runInContext(PRELUDE+'\n'+code+'\n;__go()',ctx);if(got.type==='error')throw Error(got.error);const meta=JSON.parse(got.meta);
  const ask=d=>{ctx.onmessage({data:structuredClone(d)});if(got.type==='error')throw Error(got.error);return {acts:structuredClone(got.acts),note:got.note,bad:got.bad}};
  return {meta,warm:async x=>ask({type:'warm',...x}),bar:async(bar,c)=>ask({type:'bar',bar,...c})}}
const M=60000,T0=Date.UTC(2026,11,1),mk=rows=>rows.map(([o,h,l,c],i)=>({t:T0+i*M,o,h,l,c,v:1}));
const flat=k=>Array.from({length:k},()=>[100,100,100,100]);
const run=(code,rows,o={})=>{const b=box(code);return RT.run({robot:b,bars:mk(rows),warm:2,tick:1,pv:1,maxQty:b.meta.maxQty||1,params:b.meta.params||{},stats:S.stats,through:false,...o})};
const once=x=>`let i=0;robot({name:'t',onBar(b,api){i++;if(i===4)${x}}})`;// i counts the 2 warm candles too: asks at the close of candle 3

// ---------- fills ----------
{const r=await run(once('api.buy({qty:1,stop:10,target:20})'),[...flat(4),[101,105,99,104],[104,125,103,120],...flat(2)]);
 eq(r.trades.map(t=>[t.side,t.entryI,t.entry,t.exitI,t.exit,t.reason,t.pnl]),[['long',4,101,5,121,'Target',20]],'enters at the next open, target');}
{const r=await run(once('api.buy({qty:1,stop:10,target:20})'),[...flat(4),[101,130,80,104],...flat(2)]);eq(r.trades.map(t=>[t.exit,t.reason,t.both]),[[91,'Stop',true]],'both inside one candle: the stop counts');eq(r.bothHit,1);}
{const r=await run(once('api.sell({qty:1,stop:10})'),[...flat(4),[100,101,99,100],[120,121,119,120],...flat(1)]);eq(r.trades.map(t=>[t.side,t.exit,t.pnl]),[['short',120,-20]],'a gap through the stop fills at the open');}
{const r=await run(once('api.buy({qty:1,stop:10,target:20})'),[...flat(4),[100,120,100,110],[110,111,109,110]],{through:true});eq([r.trades[0].open,r.stats.trades],[true,0],'price must trade through the target; an open trade is not counted');}
{const r=await run(`let i=0;robot({name:'t',onBar(b,api){i++;if(i===4)api.buy({qty:1,stop:50});if(i===6){api.exit();api.sell({qty:1,stop:50})}}})`,[...flat(4),[100,100,100,100],[110,110,110,110],[112,112,112,112],[100,100,100,100]]);
 eq(r.trades.map(t=>[t.side,t.entry,t.exit,t.reason]),[['long',100,112,'Exit'],['short',112,100,'End of test']],'reversal: both at the next open');}
{const r=await run(once('api.buy({qty:1,stop:10,target:20})'),[...flat(4),[100,125,100,120],...flat(1)],{fee:.1,slippage:1,pv:.1});const t=r.trades[0];eq([t.entry,t.exit],[101,121]);ok(Math.abs(t.fees-(101+121)*.1*.001)<.011&&t.pnl<2,'fees on both sides, slippage on entry');}
// ---------- what is refused ----------
{const r=await run(`robot({name:'t',maxQty:2,onBar(b,api){api.buy({qty:3,stop:5});api.buy({qty:1.5,stop:5});api.buy({qty:1});api.buy({qty:1,stop:-1})}})`,flat(6));eq([r.trades.length,r.skipped.qty>0,r.skipped.stop>0],[0,true,true],'no stop or a wrong size: no trade');}
{const seen=await run(`let live=0,late=0,last=0;robot({name:'t',onBar(b,api){if(b.t<=last)late++;last=b.t;if(api.live)live++;api.note(live+' '+late);api.buy({qty:1,stop:1000})}})`,flat(8));eq([seen.note,seen.trades[0].entryI],['6 0',3],'orders during history are ignored, candles come once and in order');}
await assert.rejects(run(`robot({name:'t',onBar(b,api){api.fail('no data')}})`,flat(5)),/no data/);n++;
await assert.rejects(run(once('0'),flat(5),{deadline:0}),/too long/);n++;
{const r=await run(once('api.buy({qty:1,stop:60})'),[...flat(4),[100,100,45,99],...flat(2)],{lossLimit:50});eq(r.lossAt,T0+4*M,'says when the loss limit would have stopped it');}

// ---------- the example Claude is given works, and the result does not depend on later candles ----------
let x=7;const rnd=()=>(x=(x*48271)%2147483647)/2147483647;let p=100000;const walk=Array.from({length:3000},()=>{const o=p,c=o+Math.round((rnd()-.5)*300);p=c;return [o,Math.max(o,c)+Math.round(rnd()*80),Math.min(o,c)-Math.round(rnd()*80),c]});
const example=GUIDE.split('## Example\n')[1].split('\n## Then')[0],all=await run(example,walk,{warm:480,tick:1,pv:.1,fee:.045}),cut=await run(example,walk.slice(0,2000),{warm:480,tick:1,pv:.1,fee:.045});
ok(all.stats.trades>20,'the example trades');const same=cut.trades.filter(t=>!t.open);eq(all.trades.slice(0,same.length),same,'no look into the future');
eq(Math.round((all.half1.net+all.half2.net)*100),Math.round(all.stats.net*100),'halves add up');
const text=AI.report({name:'EMA cross',minutes:15,maxQty:9},all,{pv:.1,fee:.045,slip:1,paperFee:0,paperMax:5});ok(/Net after fees: -?\$\d/.test(text)&&/above the Paper limit/.test(text)&&/Past prices only/.test(text)&&text.length<4000,'report');
{const none=await run('robot({name:"t",onBar(){}})',flat(6));ok(/Only 0 closed trades/.test(AI.report({name:'t',minutes:1,maxQty:1},none,{pv:1,fee:0,slip:0,paperFee:0,paperMax:5})))}
eq(AI.candles([{t:M,o:'1',h:'2',l:'1',c:'2',v:'3'},{t:0,o:'1',h:'2',l:'1',c:'2',v:'3'},{t:2*M,o:'1',h:'2',l:'1',c:'2',v:'3'},{t:3,o:0,h:0,l:0,c:0}],1,2.5*M).map(k=>k.t),[0,M],'closed candles only, in order');

// ---------- the server ----------
globalThis.WebSocketRequestResponsePair??=class{};
const {default:W}=await import('../server/mcp/worker.mjs'),KEY='zafa_'+'a'.repeat(43);let sent=[],allow=true;
const env={CALLS:{limit:async()=>({success:allow})},PAGES:{limit:async()=>({success:true})},ROOM:{idFromName:s=>s,get:id=>({fetch:async(u,o)=>{sent.push([id,JSON.parse(o.body)]);return Response.json({text:'hi',error:id==='x'})}})}};
const post=(b,h={})=>W.fetch(new Request('https://zafaterminal.com/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+KEY,...h},body:typeof b==='string'?b:JSON.stringify(b)}),env),call=(method,params,id=1)=>post({jsonrpc:'2.0',id,method,params});
eq((await post({},{Authorization:'Bearer nope'})).status,401);eq((await post({jsonrpc:'2.0',id:1,method:'ping'},{Authorization:'','x-api-key':KEY})).status,200,'either header');
{const r=(await (await call('initialize',{protocolVersion:'2025-06-18'})).json()).result;eq([r.protocolVersion,!!r.capabilities.tools],['2025-06-18',true]);}
eq((await (await call('initialize',{protocolVersion:'1999-01-01'})).json()).result.protocolVersion,'2025-11-25');
eq((await post({jsonrpc:'2.0',method:'notifications/initialized'})).status,202);eq((await post('{')).status,400);eq((await post('"'+'a'.repeat(300001)+'"')).status,413);
eq((await (await call('tools/list')).json()).result.tools.length,TOOLS.length);
ok((await (await call('tools/call',{name:'robot_guide'})).json()).result.content[0].text===GUIDE&&!sent.length,'the guide works with ZAFA closed');
eq((await (await call('tools/call',{name:'zafa_status',arguments:{}})).json()).result,{content:[{type:'text',text:'hi'}],isError:false});ok(sent[0][0].length===64&&!JSON.stringify(sent).includes(KEY),'the room is a hash, the key goes no further');
eq((await (await call('tools/call',{name:'constructor'})).json()).error.code,-32602);eq((await (await call('nope')).json()).error.code,-32601);
allow=false;eq((await call('ping')).status,429);
eq((await W.fetch(new Request('https://zafaterminal.com/api/mcp',{headers:{Authorization:'Bearer '+KEY}}),env)).status,405);
eq((await W.fetch(new Request('https://zafaterminal.com/api/mcp/ws',{headers:{Upgrade:'websocket',Origin:'https://evil.example','Sec-WebSocket-Protocol':'zafa-ai, '+KEY}}),env)).status,403,'only the ZAFA page');
ok(TOOLS.every(t=>!/order|start|buy|sell/.test(t.name)),'no tool trades');
console.log('Claude link: '+n+' checks passed.');
