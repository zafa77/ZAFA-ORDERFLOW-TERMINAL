// Past trades: the recorder (server/tape), its text format, the page's reader (tape.js) and the Python importer's format. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import worker,{encode,record} from '../server/tape/worker.mjs';
const window={};new Function('window',readFileSync(new URL('../tape.js',import.meta.url),'utf8'))(window);const T=window.ZafaTape,M=60000,DAY=86400000;
const S=Date.UTC(2026,11,24,12),row=(t,p,q,side)=>({t,p,q,side});
// format
{const rows=[row(S+5,27950,.5,'buy'),row(S+5,27950,.25,'buy'),row(S+5,27951.5,.1,'sell'),row(S+59999,27940,2,'sell')],text=encode(rows,S);
 assert.equal(text,'5,27950,0.75,2;0,1.5,-0.1;59994,-11.5,-2');const m=T.decode(S+'|1|'+text+'\n'+(S+M)+'|1|\nbroken|1|x\n'+(S+2*M)+'|1|5,abc,1');
 assert.deepEqual([...m.keys()],[S,S+M],'an empty minute counts as recorded, a broken line does not');assert.deepEqual(m.get(S),[{t:S+5,p:27950,q:.75,side:'buy',count:2},{t:S+5,p:27951.5,q:.1,side:'sell',count:1},{t:S+59999,p:27940,q:2,side:'sell',count:1}])
 const py=spawnSync('python3',['-B','-c',`import importlib.util as u,json,sys
s=u.spec_from_file_location('t',sys.argv[1]);t=u.module_from_spec(s);s.loader.exec_module(t);print(t.encode(json.loads(sys.argv[2])))`,new URL('./update-tape.py',import.meta.url).pathname,JSON.stringify(rows.map(r=>[r.t,r.p,r.q,r.side]))],{encoding:'utf8'});if(!py.error)assert.equal(py.stdout.trim(),S+'|1|'+text,'the importer writes the same text: '+py.stderr)}
// recorder: one minute, a dropped connection, repeated trades
function sim(script){let clock=S-55000;const saved=[],socks=[];const env={DB:{prepare:()=>({bind:(...a)=>({run:async()=>{saved.push(a)}})})}};
 const open=async()=>{const on={},s={addEventListener:(k,f)=>{on[k]=f},send(){},close(){},on};socks.push(s);return s};
 const sleep=async ms=>{const to=clock+ms;for(const e of script)if(!e.done&&e.at<=to){e.done=true;clock=e.at;e.run(socks.at(-1).on)}clock=to};return {go:()=>record(env,S,{open,now:()=>clock,sleep}),saved,socks}}
const msg=(...x)=>({data:'{"channel":"trades","data":'+JSON.stringify(x.map(([t,px,sz,side,tid])=>({coin:'xyz:XYZ100',time:t,px:String(px),sz:String(sz),side,tid})))+'}'});
{const s=sim([{at:S-30000,run:o=>o.message(msg([S-30000,1,1,'A',1]))},{at:S+100,run:o=>o.message(msg([S+90,27950,1,'B',2],[S+90,27950,1,'B',2]))},{at:S+61000,run:o=>o.message(msg([S+59000,27949,2,'A',3],[S+60000,5,5,'A',4]))}]);
 assert.deepEqual(await s.go(),{n:2,whole:1});assert.deepEqual(s.saved[0],[S,2,1,'90,27950,1;58910,-1,-2'],'only this minute, each trade once')}
{const s=sim([{at:S+20000,run:o=>o.close()}]);assert.deepEqual(await s.go(),{n:0,whole:0},'a dropped connection marks the minute');assert.equal(s.socks.length,2)}
// joining: holes, days without a trade in some minutes
{const m=new Map([[S,[row(S+1,1,1,'buy')]],[S+M,[]],[S+5*M,[]]]);const j=T.join(m,[S-2*DAY]);assert.deepEqual(j.holes,[[S-DAY,S],[S+2*M,S+5*M]]);assert.equal(j.end,S+6*M);assert.equal(j.start,S-2*DAY)}
// loading: recorder first, then the archive days that the recorder lacks
{const B=6*3600000,now=S+3*M,b=Math.floor(now/B),asked=[],files={['xyz100/block/'+b]:S+'|1|5,100,1\n'+(S+M)+'|1|5,101,1','xyz100/days':'2026-12-19\n2026-12-20\n','xyz100/day/2026-12-20':Date.UTC(2026,11,20)+'|1|7,90,1','xyz100/day/2026-12-19':Date.UTC(2026,11,19)+'|1|7,80,1'},read=async p=>{asked.push(p);return files[p]||''};
 const r=await T.load('xyz:XYZ100',{now,read});assert.deepEqual(r.rows.map(x=>x.p),[80,90,100,101]);assert.deepEqual(r.holes,[[Date.UTC(2026,11,21),S]]);assert.ok(r.reservoir);assert.equal(r.end,S+2*M);
 const few=await T.load('xyz:XYZ100',{now,read,max:2});assert.equal(few.rows.length,2);assert.ok(!few.reservoir);assert.equal(await T.load('BTC',{read}),null);
 const s=await T.since('xyz:XYZ100',S+M,{now,read});assert.deepEqual(s.rows.map(x=>x.p),[101])}
// the Worker's answers
{const store=new Map();globalThis.caches={default:{match:async k=>store.get(k.url)?.clone(),put:async(k,v)=>{store.set(k.url,v)}}};let sql=0;const env={DB:{prepare:()=>({bind:()=>({all:async()=>{sql++;return {results:[{x:'a'},{x:'b'}]}}})})}},ctx={waitUntil(){}};
 const ask=(p,method='GET')=>worker.fetch(new Request('https://zafaterminal.com/api/tape/xyz100/'+p,{method}),env,ctx),cur=Math.floor(Date.now()/21600000);
 const a=await ask('block/'+cur+'?x=1');assert.equal(await a.text(),'a\nb');assert.match(a.headers.get('cache-control'),/max-age=15/);await ask('block/'+cur+'?x=2');assert.equal(sql,1,'a query does not force a new read');assert.match((await ask('block/'+(cur-2))).headers.get('cache-control'),/86400/);
 assert.equal((await ask('block/'+(cur+1))).status,404);assert.equal((await ask('block/1')).status,404);assert.equal((await ask('day/../../x')).status,404);assert.equal((await ask('days','POST')).status,405)}
console.log('Past trades (recorder, format, reader) tests passed');
