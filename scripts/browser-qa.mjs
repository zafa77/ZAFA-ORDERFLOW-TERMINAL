import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const live=process.env.ZAFA_TEST_LIVE==='1',root=resolve('dist'),shots=resolve('qa-results');
await mkdir(shots,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css'};
let server,base;
if(live)base='https://zafa77.github.io/ZAFA-ORDERFLOW-TERMINAL/';
else{
 server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data)}catch{res.writeHead(404);res.end()}});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});base='http://127.0.0.1:'+server.address().port+'/';
}
let browser;
try{
 browser=await chromium.launch({headless:true});
 const issues=[];
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const suffix=viewport.width<500?'mobile':'desktop',context=await browser.newContext({viewport});
  // Offline browser checks intentionally isolate public feeds. Live checks do not mock them.
  if(!live){await context.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());await context.routeWebSocket('**/*',ws=>ws.close({code:1000,reason:'offline QA'}))}
  const page=await context.newPage();page.setDefaultTimeout(10000);let current='';
  page.on('pageerror',err=>issues.push(current+' '+suffix+': '+err.message));
  page.on('console',msg=>{if(msg.type()==='error'&&/content security policy|violates.*directive/i.test(msg.text()))issues.push(current+' CSP: '+msg.text())});
  async function visit(name){current=name;const response=await page.goto(base+name,{waitUntil:'domcontentloaded',timeout:30000});assert.ok(response?.ok(),name+' HTTP failure')}
  async function shot(name){await page.screenshot({path:resolve(shots,name+'-'+suffix+'.png'),animations:'disabled'})}
  async function visible(selector){await page.locator(selector).waitFor({state:'visible'})}
  try{
   await visit('index.html');await visible('#scene');await visible('h1');assert.match(await page.locator('h1').textContent(),/decide/);await page.locator('.znav [data-lang-switch="ro"]').click();await page.waitForFunction(()=>/decizi/.test(document.querySelector('h1')?.textContent||''),{},{timeout:10000});await page.locator('.znav [data-lang-switch="en"]').click();await page.waitForFunction(()=>/decide/.test(document.querySelector('h1')?.textContent||''),{},{timeout:10000});await page.locator('[data-push="1"]').click();await page.locator('#insideCanvas').scrollIntoViewIfNeeded();for(const n of ['1','2','3']){await page.locator('#inNext').click();await page.waitForFunction(v=>document.getElementById('inside').dataset.step===v,n)}await page.locator('[data-side="sell"]').click();await page.waitForFunction(()=>/1R/.test(document.querySelector('#insideResult')?.textContent||''),{},{timeout:10000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'home overflows sideways');await shot('home-inside');await page.locator('#xpToggle').click();assert.equal(await page.locator('#xpToggle').getAttribute('aria-pressed'),'true','layers open on click');await page.locator('.herd-stage').click();await page.waitForFunction(()=>/Bear/.test(document.getElementById('herdName').textContent));await page.locator('#platform').scrollIntoViewIfNeeded();await visible('#miniChart');assert.equal(await page.locator('a[href*="liquidity"]').count(),0,'no heatmap links');await shot('home');
   for(const name of ['academy.html','privacy.html','terms.html','community.html','calendar.html']){await visit(name);assert.ok((await page.title()).length>0);await page.locator('body').waitFor({state:'visible'});if(name==='calendar.html'){await page.locator('#globeCities button').nth(3).click();assert.match(await page.locator('#globeInfo').textContent(),/CME Globex/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'calendar overflows sideways')}if(name==='academy.html')await shot(name.replace('.html',''))}
   await visit('terminal.html');await visible('#chart');await visible('#zenDock');await visible('#zenTop');if(!live){assert.equal(await page.evaluate(()=>window.ZafaTerminal.symbol),'BTCUSDT','public site opens on crypto');assert.ok(await page.locator('#zenOffline').isHidden(),'no bridge card on crypto');await page.selectOption('#marketSelect','rt:MNQ');await visible('#zenOffline')}assert.equal(await page.locator('#marketSelect option').first().getAttribute('value'),'rt:NQ');
   if(live){await page.waitForFunction(()=>/LIVE/.test(document.getElementById('charttitle')?.textContent||'')||/OHLC:\s*[\d,.]+\s*\//.test(document.getElementById('historyState')?.textContent||''),{},{timeout:45000}).catch(()=>{throw Error('Live feed / candle history unavailable from runner; check network and provider region')})}
   await shot('terminal');
   await page.locator('#zenDock button[title="Indicators"]').click();await visible('#indicatorCatalog');await page.locator('#indicatorSearch').fill('CVD Divergence');await visible('[data-indicator="divergence"]');await page.locator('#indAdd-divergence').click();await page.locator('#indSettings-divergence').click();await visible('#divergenceSettings');assert.equal(await page.locator('#advdivergenceMode').inputValue(),'full');await page.locator('[data-window-close="divergenceSettings"]').click();await page.locator('#indicatorSearch').fill('Liquidity');await page.locator('#indAdd-zones').click();await page.locator('[data-window-close="indicatorCatalog"]').click();await visible('#advZoneSummary');await visible('#zenChips .zen-chip[data-ind="divergence"]');await page.locator('#zenChips [data-ind="divergence"] [data-a="eye"]').click();await visible('#zenChips .zen-chip.off[data-ind="divergence"]');assert.equal(await page.locator('[data-indicator="divergence"]').getAttribute('data-active'),'false');await page.locator('#zenChips [data-ind="divergence"] [data-a="eye"]').click();await visible('#zenChips .zen-chip:not(.off)[data-ind="divergence"]');await shot('advanced-flow');
   await visit('trade.html');await page.waitForURL(/terminal.html/,{timeout:15000});await visible('#widget-trade');await visible('#ztBuy');assert.equal(await page.locator('#ztMode').textContent(),'PAPER');assert.equal(await page.locator('#ztLiveBox').isHidden(),true,'public site has no live login');
   if(!live){await page.locator('[data-zt-type="market"]').click();await page.locator('#ztBuy').click();assert.equal(await page.locator('#ztBuy').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#ztConfirm').isChecked(),false,'orders go without confirmation by default');await page.evaluate(()=>{const c=document.getElementById('ztConfirm');c.checked=true;c.dispatchEvent(new Event('change'))});await page.locator('#ztSubmit').click();await visible('#ztAsk2');assert.match(await page.locator('#ztAskText').textContent(),/Paper/);await page.locator('#ztAskYes').click();await page.locator('#ztToast.show').waitFor();assert.match(await page.locator('#ztToast').textContent(),/stale|proaspăt/i,'offline order must be rejected, never filled');
    await page.locator('#ztMore summary').click();await page.locator('#ztKill').click();await page.locator('#ztAskYes').click();await visible('#ztLock');assert.ok(await page.locator('#ztSubmit').isDisabled(),'kill switch disables entries')}
   else{await page.waitForFunction(()=>/Last/.test(document.getElementById('ztQuote')?.textContent||''),{},{timeout:45000})}
   await shot('execution');
   console.log('PASS '+suffix+' browser controls ('+(live?'live':'offline')+')');
  }catch(err){issues.push(current+' '+suffix+': '+err.message);await shot('failure').catch(()=>{})}finally{await context.close()}
 }
 assert.equal(issues.length,0,issues.join('\n'));console.log('PASS browser smoke tests. Screenshots: qa-results/');
}finally{await browser?.close();if(server)await new Promise(ok=>server.close(ok))}
