// The Community messages Worker (server/feedback) on an in-memory SQLite database. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker,{check,reference,MODULES} from '../server/feedback/worker.mjs';
let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++},ok=(v,m)=>{assert.ok(v,m);n++};
const rows=[];
const DB={prepare(sql){let a=[];const s={bind(...v){a=v;return s},
  async first(){assert.match(sql,/^SELECT COUNT/);return {n:rows.filter(r=>r.created>a[0]).length}},
  async run(){if(/^INSERT/.test(sql)){const k=sql.match(/\((.*?)\)/)[1].split(',');eq(k.length,a.length);rows.push(Object.fromEntries(k.map((x,i)=>[x,a[i]])))}else{assert.match(sql,/^DELETE FROM messages WHERE created<\?/);for(let i=rows.length;i--;)if(rows[i].created<a[0])rows.splice(i,1)}}};return s}};
let allow=true;const env={DB,WRITES:{limit:async()=>({success:allow})}};
const good={kind:'bug',module:'Platform',title:'Chart zoom',message:'Zoom jumps back after I let go.',environment:'Chrome',lang:'ro'};
const send=(body,o={})=>worker.fetch(new Request('https://zafaterminal.com'+(o.path||'/api/feedback'),{method:o.method||'POST',headers:{Origin:o.origin??'https://zafaterminal.com','Content-Type':o.type||'application/json','CF-Connecting-IP':'203.0.113.9'},body:o.method==='GET'?undefined:typeof body==='string'?body:JSON.stringify(body)}),env);
{const r=await send(good),d=await r.json();eq(r.status,201);ok(/^[A-Z2-9]{10}$/.test(d.ref));eq(rows.length,1);const {ref,created,...rest}=rows[0];eq(rest,good);eq(ref,d.ref);
 ok(!JSON.stringify(rows).includes('203.0.113.9'),'the address is not stored')}
await send({...good,email:'a@example.com',extra:1});ok(!JSON.stringify(rows).includes('a@example.com'),'unknown fields are dropped');
eq((await send(good,{method:'GET'})).status,405);eq((await send(good,{origin:'https://evil.example'})).status,403);eq((await send(good,{type:'text/plain'})).status,415);eq((await send(good,{path:'/api/feedback/list'})).status,404);
eq((await send('{')).status,400);eq((await send('null')).status,400);eq((await send({...good,trap:'x'})).status,400);eq((await send({...good,message:'x'.repeat(20000)})).status,413);
for(const bad of [{kind:'x'},{module:'x'},{title:'abc'},{title:'x'.repeat(121)},{message:'short'},{message:'x'.repeat(3001)},{message:5},{environment:'x'.repeat(101)}])eq(check({...good,...bad}),null,JSON.stringify(bad).slice(0,40));
allow=false;eq((await send(good)).status,429);allow=true;eq(rows.length,2);
while(rows.length<300)rows.push({created:Date.now()});eq((await send(good)).status,429,'daily limit');
rows.length=0;rows.push({created:Date.now()-366*864e5},{created:Date.now()});await worker.scheduled({},env);eq(rows.length,1,'a year at most');
eq(new Set(Array.from({length:500},reference)).size,500);
const page=readFileSync(new URL('../community.html',import.meta.url),'utf8');for(const m of MODULES)eq(page.split('<option value="'+m+'"').length,3,'both forms offer '+m);
ok(!/type="email"/.test(page));
console.log('Community messages tests passed: '+n+' checks. No network used.');
