// Browser check of the game leaderboard: the real page and the real Worker (in workerd) with an empty local database.
// Needs miniflare, which the project does not install: ZAFA_MINIFLARE=<folder>/node_modules/miniflare/dist/src/index.js node scripts/game-board-qa.mjs
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
// a proxy from the environment would take the browser to the real site
for(const k of Object.keys(process.env))if(/^(https?|all)_proxy$/i.test(k))delete process.env[k];
const {Miniflare,Response}=createRequire(import.meta.url)(process.env.ZAFA_MINIFLARE||'miniflare');
const root=new URL('../',import.meta.url).pathname,read=f=>readFileSync(root+f,'utf8'),SITE='https://zafaterminal.com';
const TYPE={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml'},CSP=read('_headers').match(/Content-Security-Policy: (.*)/)[1];
const pages=async req=>{let p=new URL(req.url).pathname;if(p==='/')p='/index';let f=root+p.slice(1);if(!existsSync(f))f+='.html';return existsSync(f)?new Response(readFileSync(f),{headers:{'content-type':TYPE[f.split('.').pop()]||'text/plain','content-security-policy':CSP}}):new Response('',{status:404})};
const mf=new Miniflare({https:true,host:'127.0.0.1',port:0,workers:[
 {name:'front',compatibilityDate:'2026-06-01',modules:true,script:`export default {fetch:(req,env)=>(new URL(req.url).pathname.startsWith('/api/')?env.API:env.PAGES).fetch(req)}`,serviceBindings:{API:'api',PAGES:pages}},
 {name:'api',compatibilityDate:'2026-06-01',modules:['worker.mjs','round.mjs','names.mjs'].map(p=>({type:'ESModule',path:p,contents:read('server/game/'+p)})),bindings:{GAME_SECRET:'test'},d1Databases:{DB:'game'},durableObjects:{TABLE:{className:'GameTable',useSQLite:true}},ratelimits:{ROUNDS:{namespace_id:'7301',simple:{limit:30,period:60}},WRITES:{namespace_id:'7302',simple:{limit:40,period:60}}}}]});
const port=(await mf.ready).port,db=await mf.getD1Database('DB','api');
for(const q of read('server/game/schema.sql').replace(/--.*/g,'').split(';').map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean))await db.exec(q);
const browser=await chromium.launch({args:["--disable-3d-apis","--no-proxy-server",`--host-resolver-rules=MAP zafaterminal.com 127.0.0.1:${port}`]}),errors=[],shots=root+'qa-results/';mkdirSync(shots,{recursive:true});
const post=(path,body,origin=SITE)=>mf.dispatchFetch(SITE+'/api/game/'+path,{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)}).then(async r=>[r.status,(await r.json()).error||'ok']);
async function open(width,lang){const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:900},reducedMotion:'reduce'});const page=await ctx.newPage();page.setDefaultTimeout(30000);page.on('dialog',d=>d.accept());
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});await page.goto(SITE+'/?lang='+lang);await page.locator('#board').scrollIntoViewIfNeeded();return page}
// follows the last price the page has drawn; a round that still ends in a loss is played again
async function win(page,tokens){page.on('websocket',ws=>{let last=0,side=1;ws.on('framereceived',f=>{const m=JSON.parse(f.payload);if(m.end)tokens.push(m.end);if(m.p){const d=m.p.at(-1)-last;last=m.p.at(-1);if(Math.abs(d)>1&&Math.sign(d)!==side&&m.i<190){side=Math.sign(d);page.click(d>0?'#gameBuy':'#gameSell',{force:true,noWaitAfter:true}).catch(()=>{})}}})});
 await page.click('#modeBoard');for(let i=0;i<4;i++){const had=tokens.length;await page.click('#gameBuy');for(let t=0;t<300&&tokens.length===had;t++)await page.waitForTimeout(100);await page.waitForTimeout(200);if(tokens.at(-1)?.s>0)return tokens.at(-1)}throw Error('no winning round')}
try{
 const A=[],B=[],[a,b]=await Promise.all([open(1280,'ro'),open(390,'en')]);
 assert.match(await a.textContent('#boardNone'),/nu e nimeni/);
 const [ra,rb]=await Promise.all([win(a,A),win(b,B)]);
 assert.equal(await a.evaluate(()=>localStorage.getItem('zafa-game-player-v1')),null,'nothing is kept before Send');assert.equal((await db.prepare('SELECT count(*) c FROM players').first()).c,0,'nothing is stored before Send');
 assert.equal(JSON.parse(await a.evaluate(()=>localStorage.getItem('zafa-game-history-v1'))).rounds[0][1],ra.s,'the round is in the personal history too');
 await a.locator('#game').screenshot({path:shots+'board-form.png'});
 await a.fill('#boardName','pula mea');await a.click('#boardSend');await a.locator('#boardSaid').filter({hasText:/altă poreclă/}).waitFor();
 await a.fill('#boardName','Ștefan 77');await a.click('#boardSend');await a.locator('#boardSaid').filter({hasText:/Trimis/}).waitFor();assert.match(await a.textContent('#boardList .me'),/Ștefan 77/);
 await b.fill('#boardName','stefan_77');await b.click('#boardSend');await b.locator('#boardSaid').filter({hasText:/taken/}).waitFor();
 await b.fill('#boardName','Bull Rider');await b.click('#boardSend');await b.locator('#boardSaid').filter({hasText:/Sent/}).waitFor();assert.equal(await b.locator('#boardList li').count(),2);await b.click('[data-tab=all]');assert.equal(await b.locator('#boardList li').count(),2);
 assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),390);await b.locator('#game').screenshot({path:shots+'board-phone.png'});await a.reload();await a.locator('#board').scrollIntoViewIfNeeded();await a.locator('#boardList').waitFor();await a.locator('#game').screenshot({path:shots+'board-desktop.png'});
 // straight at the server; the table wrote down the time it was awake
 const key=await a.evaluate(()=>JSON.parse(localStorage.getItem('zafa-game-player-v1')).key),other='ab'.repeat(32),fake=btoa(JSON.stringify({o:'x',s:99999,h:0,t:Date.now()}))+'.'+'0'.repeat(64);
 assert.deepEqual(await post('submit',{token:fake,name:'Cheater',key}),[400,'result']);assert.deepEqual(await post('submit',{token:ra.token,name:'Second name',key:other}),[400,'result'],'a result cannot move to another key');
 assert.deepEqual(await post('submit',{token:ra.token,name:'Ștefan 77',key},'https://evil.example'),[403,'origin']);assert.deepEqual(await post('remove',{key:other}),[200,'ok']);assert.equal((await db.prepare('SELECT count(*) c FROM players').first()).c,2,'a wrong key removes nothing');
 const board=await (await mf.dispatchFetch(SITE+'/api/game/board')).text();assert.ok(!/owner|[0-9a-f]{64}/.test(board),'keys never leave the server');
 // an old week, then a new round
 await db.prepare("UPDATE players SET week=week-1,wbest=999999,best=1 WHERE name='Ștefan 77'").run();assert.deepEqual(await post('submit',{token:ra.token,name:'Stefan 77',key}),[200,'ok']);const row=await db.prepare("SELECT name,best,wbest FROM players WHERE name_key='stefan77'").first();assert.deepEqual(row,{name:'Stefan 77',best:ra.s,wbest:ra.s});
 await b.click('#boardLeave');await b.locator('#boardSaid').filter({hasText:/removed/}).waitFor();assert.equal((await db.prepare('SELECT count(*) c FROM players').first()).c,1);
 // deleting the browser data on the Privacy page takes the entry along
 await a.goto(SITE+'/privacy');await a.check('#confirmErase');await a.click('#erase');await a.waitForFunction(()=>/ștears|șterse/.test(document.getElementById('status').textContent));assert.equal((await db.prepare('SELECT count(*) c FROM players').first()).c,0);assert.equal(await a.evaluate(()=>localStorage.getItem('zafa-game-player-v1')),null);
 assert.deepEqual(errors,[]);console.log('Game leaderboard in the browser: passed. Results',ra.s,rb.s);
}finally{await browser.close();await mf.dispose()}
