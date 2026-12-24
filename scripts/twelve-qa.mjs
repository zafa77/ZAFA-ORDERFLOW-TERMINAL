// Browser check of Twelve Data on the public page with a fake Twelve Data: no network, no real key. node scripts/twelve-qa.mjs
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL('../',import.meta.url).pathname,SITE='https://zafaterminal.com',KEY='0123456789abcdef0123456789abcdef',shots=root+'qa-results/';mkdirSync(shots,{recursive:true});
const TYPE={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',json:'application/json'},policy=/Content-Security-Policy: (.*)/.exec(readFileSync(root+'_headers','utf8'))[1];
const STEP={'1min':1,'5min':5,'15min':15,'30min':30,'1day':1440},BASE={'EUR/USD':[1.17,5,.0004],'USD/JPY':[156,3,.05],'XAU/USD':[4400,2,3],QQQ:[620,2,.6]};
const asked=[],foreign=[],errors=[];let stream=true;
const px=(s,t)=>{const [b,,a]=BASE[s]||[100,2,.2];return b+a*(6*Math.sin(t/4e6)+3*Math.sin(t/9e5)+Math.sin(t/13e4))};
const browser=await chromium.launch();
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,locale:'ro-RO',serviceWorkers:'block'});
 // Tuesday, US session open
 const at=Date.UTC(2026,11,22,16,0,20);await ctx.clock.install({time:at});await ctx.addInitScript(()=>localStorage.setItem('zafa-lang','ro'));
 await ctx.route('**/*',async r=>{const u=new URL(r.request().url());
  if(u.hostname==='zafaterminal.com'){if(u.pathname.startsWith('/api/'))return r.fulfill({json:{configured:false,connected:false}});let f=root+u.pathname.slice(1);if(!existsSync(f)||u.pathname==='/')f+='.html';return existsSync(f)?r.fulfill({body:readFileSync(f),headers:{'content-type':TYPE[f.split('.').pop()]||'text/plain',...(f.endsWith('terminal.html')?{'content-security-policy':policy}:{})}}):r.fulfill({status:404,body:''})}
  if(u.hostname==='api.twelvedata.com'){asked.push(u);const q=u.searchParams,s=q.get('symbol'),cors={'access-control-allow-origin':'*'};if(q.get('apikey')!==KEY)return r.fulfill({status:401,headers:cors,json:{code:401,status:'error',message:'apikey parameter is incorrect'}});
   if(s==='TSLA')return r.fulfill({status:403,headers:cors,json:{code:403,status:'error',message:'This symbol is available starting with the Grow plan'}});
   const step=STEP[q.get('interval')]*6e4,now=await r.request().frame().evaluate(()=>Date.now()).catch(()=>at),end=q.get('end_date')?Date.parse(q.get('end_date')+'Z'):now,values=[],stock=!s.includes('/'),d=(BASE[s]||[0,2])[1];
   for(let t=Math.floor(end/step)*step;values.length<Math.min(+q.get('outputsize'),1500)&&t>end-90*864e5;t-=step){const day=new Date(t).getUTCDay(),m=(t/6e4)%1440;if(day===0||day===6||stock&&step<864e5&&(m<870||m>=1260))continue;const o=px(s,t),c=px(s,Math.min(now,t+step)),w=(BASE[s]||[0,0,.2])[2]*.5;values.push({datetime:new Date(t).toISOString().slice(0,step<864e5?19:10).replace('T',' '),open:o.toFixed(d),high:(Math.max(o,c)+w).toFixed(d),low:(Math.min(o,c)-w).toFixed(d),close:c.toFixed(d),...(stock?{volume:'12000'}:{})})}
   return r.fulfill({headers:cors,json:{meta:{symbol:s},values,status:'ok'}})}
  if(!u.hostname.endsWith('hyperliquid.xyz'))foreign.push(u.href);return r.abort()});
 await ctx.routeWebSocket(/.*/,ws=>{const u=new URL(ws.url());if(u.hostname!=='ws.twelvedata.com')return;ws.onMessage(m=>{const d=JSON.parse(m);if(d.action!=='subscribe')return;const s=d.params.symbols;ws.send(JSON.stringify(stream?{event:'subscribe-status',status:'ok',success:[{symbol:s}],fails:[]}:{event:'subscribe-status',status:'error',success:null,fails:[{symbol:s}]}));if(stream){let n=0;const t=setInterval(()=>{try{ws.send(JSON.stringify({event:'price',symbol:s,price:px(s,at)+(++n%5)*(BASE[s]?.[2]||.1)*.1}))}catch{clearInterval(t)}},300);ws.onClose(()=>clearInterval(t))}})});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(/Content Security Policy/i.test(m.text()))errors.push(m.text())});
 const sym=()=>page.evaluate(()=>ZafaTerminal.symbol),state=()=>page.evaluate(()=>document.getElementById('connection').textContent),ready=s=>page.waitForFunction(s=>window.ZafaTerminal?.symbol===s&&ZafaTerminal.barCount>200,s);
 await page.goto(SITE+'/terminal');await page.locator('#cwOpen').click();await page.locator('#cwTdKey').waitFor();await page.waitForTimeout(500);await page.screenshot({path:shots+'twelve-1-connect.png'});
 await page.fill('#cwTdKey','scurta');await page.click('#cwTdGo');assert.match(await page.textContent('#cwTdNote'),/incompletă/);
 await page.fill('#cwTdKey','f'.repeat(32));await page.click('#cwTdGo');await page.locator('#cwTdNote',{hasText:'a refuzat cheia'}).waitFor();
 await page.fill('#cwTdKey',KEY);await page.click('#cwTdGo');await ready('td:EUR/USD');await page.waitForFunction(()=>document.getElementById('connection').textContent==='LIVE · TWELVE DATA');await page.waitForTimeout(1500);
 assert.equal(await page.evaluate(()=>ZafaTerminal.digits),5);assert.ok(await page.locator('#twelveBar a[href="https://twelvedata.com"]').isVisible(),'attribution');
 assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes(KEY),'not remembered unless asked');await page.screenshot({path:shots+'twelve-2-eurusd.png'});
 // Paper works on these prices
 await page.evaluate(()=>ZafaTrade.open(true));await page.waitForFunction(()=>!document.getElementById('ztSubmit').disabled);await page.screenshot({path:shots+'twelve-3-paper.png'});await page.evaluate(()=>ZafaTrade.open(false));
 // market list, a share, higher timeframes, chart without Paper
 await page.click('#zenMarket');await page.waitForTimeout(400);await page.screenshot({path:shots+'twelve-4-list.png'});await page.locator('[data-go="td:QQQ"]').click();await ready('td:QQQ');
 await page.evaluate(()=>document.querySelector('#tfGroup [data-tf="60"]').click());await page.waitForFunction(()=>ZafaTerminal.barCount>50);await page.waitForTimeout(800);await page.screenshot({path:shots+'twelve-5-qqq-1h.png'});
 await page.evaluate(()=>ZafaTerminal.switchMarket('td:USD/JPY'));await page.waitForFunction(()=>ZafaTerminal.symbol==='td:USD/JPY'&&ZafaTerminal.barCount>50);await page.evaluate(()=>ZafaTrade.open(true));await page.waitForTimeout(500);await page.evaluate(()=>ZafaTrade.open(false));
 // no stream on the plan: once a minute
 stream=false;await page.evaluate(()=>ZafaTerminal.switchMarket('td:XAU/USD'));await page.waitForFunction(()=>ZafaTerminal.symbol==='td:XAU/USD'&&/^EVERY MINUTE/.test(document.getElementById('connection').textContent));
 const before=asked.length;await ctx.clock.runFor(130000);await page.waitForTimeout(500);const polls=asked.length-before;assert.ok(polls>=1&&polls<=3,'about one request a minute, got '+polls);
 // a market outside the plan says so
 await page.evaluate(()=>ZafaTerminal.switchMarket('td:TSLA'));await page.waitForFunction(()=>/PLANUL/.test(document.getElementById('connection').textContent));await ctx.clock.runFor(4000);await page.waitForTimeout(300);await page.screenshot({path:shots+'twelve-6-plan.png'});
 // delete the key
 await page.locator('#twelveBar button').click();await page.locator('#cwTdLeave').click();assert.ok(!(await sym()).startsWith('td:'));assert.ok(await page.evaluate(()=>!sessionStorage.getItem('zafa-twelve-key-v1')&&document.querySelector('optgroup[data-td]').disabled));
 await page.locator('#cwClose').click();await page.selectOption('#marketSelect','connect:twelve');await page.locator('#cwTdKey').waitFor();
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:shots+'twelve-7-phone.png'});
 // remembered: reload, replay and multi-chart
 stream=true;await page.fill('#cwTdKey',KEY);await page.check('#cwTdKeep');await page.click('#cwTdGo');await ready('td:EUR/USD');await page.waitForTimeout(1200);await page.screenshot({path:shots+'twelve-8-phone-chart.png'});await page.evaluate(()=>dispatchEvent(new Event('pagehide')));await page.reload();await ready('td:EUR/USD');
 assert.deepEqual(foreign,[],'nothing sent elsewhere');assert.ok(asked.every(u=>u.hostname==='api.twelvedata.com'));assert.deepEqual(errors,[]);console.log('PASS Twelve Data in the browser · '+asked.length+' requests');
}catch(e){console.log('errors:',errors,'asked:',asked.length,asked.slice(-3).map(u=>u.search.replace(KEY,'KEY')));try{for(const p of browser.contexts()[0].pages()){console.log(await p.evaluate(()=>[document.getElementById('connection').textContent,ZafaTerminal.symbol,ZafaTerminal.barCount,document.getElementById('historyState').textContent]));await p.screenshot({path:shots+'twelve-fail.png'})}}catch{}throw e}finally{await browser.close()}
