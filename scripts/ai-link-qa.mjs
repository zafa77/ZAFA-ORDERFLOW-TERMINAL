// Browser check of the Claude link: the real page, the real Worker (in workerd) and the official MCP client in place of the Claude app.
// Needs packages the project does not install (miniflare 4, @modelcontextprotocol/sdk, @modelcontextprotocol/client):
//   ZAFA_QA_MODULES=<folder>/node_modules node scripts/ai-link-qa.mjs     prices come live from Hyperliquid
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
process.env.NODE_TLS_REJECT_UNAUTHORIZED='0';// only the local copy of the site is called from Node
const need=createRequire(process.env.ZAFA_QA_MODULES+'/x.js'),{Miniflare,Response}=need('miniflare');
const {Client}=need('@modelcontextprotocol/sdk/client/index.js'),{StreamableHTTPClientTransport}=need('@modelcontextprotocol/sdk/client/streamableHttp.js');
const {GUIDE}=await import('../server/mcp/tools.mjs'),example=GUIDE.split('## Example\n')[1].split('\n## Then')[0];
const root=new URL('../',import.meta.url).pathname,read=f=>readFileSync(root+f,'utf8'),SITE='https://zafaterminal.com';
const TYPE={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',json:'application/json'};
const csp=read('_headers').match(/Content-Security-Policy: (.*)/)[1],boxCsp=read('_headers').split('/robot-box.html')[1].match(/\n  Content-Security-Policy: (.*)/)[1];
const pages=async req=>{const p=new URL(req.url).pathname;if(p.endsWith('.html'))return new Response(null,{status:308,headers:{location:p.slice(0,-5)}});let f=root+p.slice(1);if(!existsSync(f))f+='.html';return existsSync(f)?new Response(readFileSync(f),{headers:{'content-type':TYPE[f.split('.').pop()]||'text/plain','content-security-policy':p==='/robot-box'?boxCsp:csp}}):new Response('',{status:404})};
const mf=new Miniflare({https:true,host:'127.0.0.1',port:0,workers:[
 {name:'front',compatibilityDate:'2026-06-01',modules:true,script:`export default {fetch(req,env){return (new URL(req.url).pathname.startsWith('/api/mcp')?env.API:env.PAGES).fetch(req)}}`,serviceBindings:{API:'api',PAGES:pages}},
 {name:'api',compatibilityDate:'2026-06-01',modules:['worker.mjs','tools.mjs'].map(path=>({type:'ESModule',path,contents:read('server/mcp/'+path)})),durableObjects:{ROOM:{className:'AiRoom',useSQLite:true}},ratelimits:{CALLS:{namespace_id:'1',simple:{limit:60,period:60}},PAGES:{namespace_id:'2',simple:{limit:20,period:60}}}}]});
// the browser reaches only the local copy: this small proxy sends zafaterminal.com there, lets Hyperliquid through and refuses every other address
const url=await mf.ready,gate=http.createServer((q,a)=>{a.statusCode=403;a.end()});gate.on('connect',(q,sock)=>{sock.on('error',()=>{});if(q.url==='api.hyperliquid.xyz:443'){const via=process.env.HTTPS_PROXY?new URL(process.env.HTTPS_PROXY):null,out=net.connect(via?Number(via.port):443,via?via.hostname:'api.hyperliquid.xyz',()=>{if(via)out.write('CONNECT '+q.url+' HTTP/1.1\r\nHost: '+q.url+'\r\n\r\n');else sock.write('HTTP/1.1 200 OK\r\n\r\n');out.pipe(sock).pipe(out)});out.on('error',()=>sock.destroy());return}
 if(q.url!=='zafaterminal.com:443'){sock.end('HTTP/1.1 403 Forbidden\r\n\r\n');return}
 const up=net.connect(url.port,'127.0.0.1',()=>{sock.write('HTTP/1.1 200 OK\r\n\r\n');up.pipe(sock).pipe(up)});up.on('error',()=>sock.destroy())});await new Promise(r=>gate.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({args:['--ignore-certificate-errors'],proxy:{server:'http://127.0.0.1:'+gate.address().port}}),errors=[],shots=root+'qa-results/';mkdirSync(shots,{recursive:true});
const connect=async key=>{const c=new Client({name:'qa',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL(url.origin+'/api/mcp'),{requestInit:{headers:{Authorization:'Bearer '+key}}}));return c};
const text=r=>r.content[0].text;
try{
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ro-RO',permissions:['clipboard-read','clipboard-write']});
 const page=await ctx.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>{try{localStorage.setItem('zafa-lang','ro')}catch{}});
 // a visitor sees nothing of the trial
 await page.goto(SITE+'/terminal');await page.waitForFunction(()=>window.ZafaTerminal?.barCount>100);assert.equal(await page.locator('#aiOpen').count(),0);assert.equal(await page.evaluate(()=>ZafaAi.state),'off');assert.equal(await page.evaluate(()=>localStorage.getItem('zafa-ai-key-v1')),null);
 await page.goto(SITE+'/terminal#ai');
 const state=page.locator('#aiLink .ai-state');await page.locator('#aiLink .ai-state[data-s=on]').waitFor();
 const key=await page.evaluate(()=>localStorage.getItem('zafa-ai-key-v1'));await page.locator('#aiLink ol button').nth(1).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),key);
 await page.screenshot({path:shots+'ai-1-connect.png'});
 const claude=await connect(key);assert.equal((await claude.listTools()).tools.length,5);
 // the newer client library too, in its default mode
 {const {Client:C2,StreamableHTTPClientTransport:T2}=await import(process.env.ZAFA_QA_MODULES+'/@modelcontextprotocol/client/dist/index.mjs'),c=new C2({name:'qa2',version:'1'});await c.connect(new T2(new URL(url.origin+'/api/mcp'),{requestInit:{headers:{Authorization:'Bearer '+key}}}));assert.equal((await c.listTools()).tools.length,5);await c.close()}
 const tool=(name,args={})=>claude.callTool({name,arguments:args});
 console.log(text(await tool('zafa_status')));assert.match(text(await tool('read_candles',{minutes:60,count:3})),/^time_utc.*(\n[^\n]+){3}$/);
 const t0=Date.now(),res=await tool('test_robot',{code:example});assert.ok(!res.isError,text(res));console.log(text(res),'\n('+(Date.now()-t0)+' ms)');
 const again=await tool('test_robot',{name:'EMA cross',params:{stopPercent:2}});assert.ok(!again.isError);assert.notEqual(text(again),text(res));
 for(const [a,re] of [[{code:'robot({'},/./],[{code:'robot({name:"x",onBar(){for(;;){}}})'},/did not answer|nu a răspuns/],[{code:example,params:{nope:1}},/no setting/],[{name:'missing'},/No robot/],[{code:example.replace('minutes: 15','minutes: 7')},/minutes must be/]]){const r=await tool('test_robot',a);assert.ok(r.isError);assert.match(text(r),re)}
 const shown=await tool('show_robot',{name:'EMA cross'});assert.ok(!shown.isError,text(shown));assert.deepEqual(await page.evaluate(()=>[ZafaTerminal.symbol,ZafaTerminal.period]),['BTC',15]);
 await page.waitForTimeout(4000);await page.locator('#aiLink').screenshot({path:shots+'ai-2-window.png'});await page.locator('#aiLink .window-head button').click();await page.screenshot({path:shots+'ai-3-chart.png'});
 // the person's own robot file is never touched by a test; it changes only from the button
 assert.equal(await page.evaluate(()=>localStorage.getItem('zafa-robot-file-v1')),null);
 await page.evaluate(()=>ZafaAi.open());await page.locator('.ai-act button').nth(1).click();await page.locator('#rbSrc').waitFor();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('zafa-robot-file-v1')||'{}').meta?.name==='EMA cross');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('zafa-robot-file-v1')).params.stopPercent),2,'with the settings that were tested');await page.waitForTimeout(500);await page.screenshot({path:shots+'ai-4-robot.png'});
 // a second tab takes over, the first one says so
 const two=await ctx.newPage();await two.goto(SITE+'/terminal');await two.waitForFunction(()=>window.ZafaAi?.state==='on');await page.waitForFunction(()=>ZafaAi.state==='moved');assert.ok(!(await tool('zafa_status')).isError);
 await two.close();await page.waitForTimeout(500);const gone=await tool('zafa_status');assert.ok(gone.isError);assert.match(text(gone),/not open/);
 await assert.rejects(connect('zafa_'+'x'.repeat(42)));const other=await connect('zafa_'+'x'.repeat(43));assert.ok((await other.callTool({name:'zafa_status',arguments:{}})).isError,'another key reaches nobody');
 const phone=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,storageState:await ctx.storageState()}),p2=await phone.newPage();await p2.goto(SITE+'/terminal#ai');await p2.locator('#aiLink .ai-state[data-s=on]').waitFor();await p2.waitForTimeout(800);await p2.screenshot({path:shots+'ai-5-phone.png'});
 assert.deepEqual(errors,[]);console.log('Claude link in the browser: all checks passed.')
}catch(e){console.log('page errors:',errors);throw e}finally{await browser.close();gate.close();await mf.dispose()}
