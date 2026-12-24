// Browser check of "Connect cTrader" on the public site: the real page and the real Worker (in workerd), with a fake cTrader. No real login.
// Needs miniflare, which the project does not install: ZAFA_MINIFLARE=<folder>/node_modules/miniflare/dist/src/index.js node scripts/ctrader-web-qa.mjs
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const {Miniflare,Response}=createRequire(import.meta.url)(process.env.ZAFA_MINIFLARE||'miniflare');
const root=new URL('../',import.meta.url).pathname,read=f=>readFileSync(root+f,'utf8'),SITE='https://zafaterminal.com';
const fake=`import {FakeCtWS} from './fake.mjs';
export default {async fetch(req){const u=new URL(req.url);if(u.hostname==='openapi.ctrader.com')return Response.json(u.searchParams.get('code')==='good'?{accessToken:'tok-1',refreshToken:'ref-1',expiresIn:2628000}:{errorCode:'ACCESS_DENIED'});
 const [a,b]=Object.values(new WebSocketPair());b.accept();const f=new FakeCtWS(u.hostname);f.onmessage=e=>{const m=JSON.parse(e.data);if(m.payloadType===2138)m.payload.trendbar=Array.from({length:300},(_,i)=>({low:107900+Math.round(60*Math.sin(i/9)),deltaOpen:20,deltaHigh:60,deltaClose:i%2?45:15,volume:100+i,utcTimestampInMinutes:Math.floor(Date.now()/60000)-300+i}));b.send(JSON.stringify(m))};
 let n=0;const t=setInterval(()=>{try{b.send(JSON.stringify({payloadType:2131,payload:{symbolId:1,bid:108000+(++n%7),ask:108012+(n%7),timestamp:Date.now()}}))}catch{clearInterval(t)}},200);
 b.addEventListener('message',e=>f.send(e.data));b.addEventListener('close',()=>clearInterval(t));return new Response(null,{status:101,webSocket:a})}}`;
// the consent page of cTrader: answers at once with yes or no
const front=`let consent='good';export default {async fetch(req,env){const u=new URL(req.url);if(u.pathname==='/__consent'){consent=u.searchParams.get('v');return new Response('ok')}
 if(u.pathname.startsWith('/my/settings/openapi/'))return new Response(null,{status:302,headers:{location:u.searchParams.get('redirect_uri')+(consent?'?code='+consent+'&state='+u.searchParams.get('state'):'?error=denied')}});return (u.pathname.startsWith('/api/')?env.API:env.PAGES).fetch(req)}}`;
const TYPE={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml'};
const pages=async req=>{const p=new URL(req.url).pathname;let f=root+p.slice(1);if(!existsSync(f))f+='.html';return existsSync(f)?new Response(readFileSync(f),{headers:{'content-type':TYPE[f.split('.').pop()]||'text/plain'}}):new Response('',{status:404})};
const mf=new Miniflare({https:true,host:'127.0.0.1',port:0,workers:[
 {name:'front',compatibilityDate:'2026-06-01',modules:true,script:front,serviceBindings:{API:'api',PAGES:pages}},
 {name:'api',compatibilityDate:'2026-06-01',modules:[{type:'ESModule',path:'worker.mjs',contents:read('server/ctrader/worker.mjs')},{type:'ESModule',path:'cookie.mjs',contents:read('server/ctrader/cookie.mjs')},{type:'ESModule',path:'relay.mjs',contents:read('server/ctrader/relay.mjs')}],bindings:{CTRADER_CLIENT_ID:'cid',CTRADER_CLIENT_SECRET:'good-secret'},durableObjects:{RELAY:{className:'CTraderRelay',useSQLite:true}},outboundService:'fake'},
 {name:'fake',compatibilityDate:'2026-06-01',modules:[{type:'ESModule',path:'index.mjs',contents:fake},{type:'ESModule',path:'fake.mjs',contents:read('scripts/fake-ctrader.mjs')}]}]});
const port=(await mf.ready).port,browser=await chromium.launch({args:[`--host-resolver-rules=MAP zafaterminal.com 127.0.0.1:${port},MAP id.ctrader.com 127.0.0.1:${port}`]}),errors=[],shots=root+'qa-results/';mkdirSync(shots,{recursive:true});
try{
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'en-US'});
 const consent=v=>mf.dispatchFetch('https://id.ctrader.com/__consent?v='+v);
 const page=await ctx.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});
 await page.goto(SITE+'/terminal');await page.locator('#cwOpen').click();await page.locator('#cwGo[aria-disabled=false]').waitFor();await page.screenshot({path:shots+'ctrader-1-connect.png'});
 await consent('');await page.locator('#cwGo').click();await page.waitForURL(/\/terminal$/);await page.locator('#cwNote').filter({hasText:/not connected/}).waitFor();
 await consent('good');await page.locator('#cwGo[aria-disabled=false]').click();await page.waitForURL(/\/terminal$/);
 await page.waitForFunction(()=>window.ZafaTerminal?.symbol==='ct:EURUSD'&&ZafaTerminal.ctContract&&ZafaTerminal.barCount>200);await page.waitForTimeout(1500);await page.screenshot({path:shots+'ctrader-2-chart.png'});
 const seen=await page.evaluate(()=>({cookie:document.cookie,store:JSON.stringify(localStorage),accounts:[...document.querySelectorAll('#ztAccount option')].map(o=>o.value),status:document.getElementById('connection').textContent}));
 assert.equal(seen.cookie,'');assert.ok(!/tok-1|ref-1/.test(seen.store));assert.deepEqual(seen.accounts.filter(v=>v.startsWith('live:')),[],'no broker account to trade on');assert.match(seen.status,/LIVE/);
 await assert.rejects(page.evaluate(()=>ZafaTrade.bridge.req('ctOrder',{account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:1})));
 // Paper works on the broker's prices
 await page.evaluate(()=>ZafaTrade.open(true));await page.waitForFunction(()=>!document.getElementById('ztSubmit').disabled&&document.getElementById('ztBid').textContent.startsWith('1.08'));await page.screenshot({path:shots+'ctrader-3-paper.png'});
 // search, choose, reload: the same market comes back
 await page.locator('#cwOpen').click();await page.fill('#cwFind','xau');await page.locator('#cwList button').first().click();await page.waitForFunction(()=>ZafaTerminal.symbol==='ct:XAUUSD'&&ZafaTerminal.ctContract);
 await page.reload();await page.waitForFunction(()=>window.ZafaTerminal?.symbol==='ct:XAUUSD'&&ZafaTerminal.ctContract);
 // multi-chart panes share the sign-in
 const multi=await ctx.newPage();await multi.goto(SITE+'/multi');await multi.waitForTimeout(4000);const lists=await Promise.all(multi.frames().slice(1).map(f=>f.evaluate(()=>!!document.querySelector('#marketSelect optgroup[data-ct]'))));assert.ok(lists.length&&lists.every(Boolean),'cTrader markets in every pane');await multi.close();
 // disconnect
 await page.locator('#cwOpen').click();await page.locator('#cwLeave').click();await page.waitForFunction(()=>!ZafaTerminal.symbol.startsWith('ct:'));assert.equal((await ctx.cookies()).filter(c=>c.name.includes('zafa_ct')).length,0);await page.locator('#cwOut').waitFor();
 // market list entry, Rithmic card, phone
 await page.locator('#cwClose').click();await page.selectOption('#marketSelect','connect:ctrader');await page.locator('#cwDialog[open]').waitFor();await page.locator('#cwClose').click();
 await page.selectOption('#marketSelect','rt:MNQ');await page.evaluate(()=>ZafaTrade.open(false));await page.locator('#zenConnect').waitFor();await page.waitForTimeout(1200);await page.screenshot({path:shots+'ctrader-4-rithmic.png'});
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.locator('#zenConnect').click();await page.screenshot({path:shots+'ctrader-5-phone.png'});
 assert.deepEqual(errors,[]);console.log('PASS cTrader on the public site');
}catch(e){console.log('page errors:',errors);throw e}finally{await browser.close();await mf.dispose()}
