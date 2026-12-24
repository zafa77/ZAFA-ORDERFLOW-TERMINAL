// Browser check of the local terminal on the demo bridge (fake Rithmic gateway, invented prices, no broker).
// It covers what the static checks in browser-qa.mjs cannot: the trade ticket while contracts load and when the bridge stops.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const port=Number(process.env.ZAFA_TEST_PORT||8797),demo=spawn(process.execPath,['scripts/bridge-demo.mjs',String(port)],{stdio:['ignore','pipe','inherit']});
await new Promise((ok,fail)=>{demo.stdout.once('data',ok);demo.once('exit',()=>fail(Error('demo bridge did not start')))});
const browser=await chromium.launch(),errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${port}/terminal.html#trade`);await page.locator('#ztBuy').waitFor({state:'visible'});
 assert.ok(await page.locator('#ztSubmit').isDisabled(),'no orders on a Rithmic market before the login');
 const login=async()=>{await page.locator('#ztConnSum').click();if(!await page.locator('#ztUser').isVisible())await page.locator('#ztRtBox summary').click();await page.fill('#ztUser','demo');await page.fill('#ztPass','good-pass');await page.locator('#ztLoginBtn').click()};
 const see=()=>page.evaluate(()=>({contract:ZafaTerminal.rtContract?.symbol||null,ticket:document.getElementById('ztSym').textContent,quote:document.getElementById('ztQuote').textContent,off:document.getElementById('ztSubmit').disabled}));
 const market=async(root,ready=true)=>{await page.selectOption('#marketSelect','rt:'+root);if(ready)await page.waitForFunction(r=>ZafaTerminal.rtContract?.symbol?.startsWith(r)&&!document.getElementById('ztSubmit').disabled&&/Last/.test(document.getElementById('ztQuote').textContent),root)};
 await login();await page.waitForFunction(()=>ZafaTerminal.rtContract);await market('ES');assert.match((await see()).ticket,/^ES[FGHJKMNQUVXZ]\d/);
 // the next contract answers late: the ticket must show nothing of ES, and nothing can be sent, on Paper or on the broker account
 await page.evaluate(()=>{const b=ZafaTrade.bridge,req=b.req.bind(b);window.sentOrders=[];window.slow=1500;b.req=(op,d)=>{if(op==='order')sentOrders.push(d);return op==='subscribe'&&slow?new Promise(r=>setTimeout(r,slow)).then(()=>req(op,d)):req(op,d)}});
 for(const account of ['paper','ACC1']){
  const value=await page.locator('#ztAccount option').evaluateAll((os,a)=>os.find(o=>o.value.includes(a))?.value,account);assert.ok(value,'account '+account);await page.selectOption('#ztAccount',value);
  await page.selectOption('#marketSelect','rt:MNQ');const s=await see();assert.equal(s.contract,null);assert.match(s.ticket,/^MNQ · /);assert.equal(s.quote,'—');assert.ok(s.off,account+': submit is off while the contract loads');
  await page.evaluate(()=>document.getElementById('ztSubmit').onclick?.());assert.equal(await page.evaluate(()=>sentOrders.length),0);
  await page.waitForFunction(()=>ZafaTerminal.rtContract?.symbol?.startsWith('MNQ')&&!document.getElementById('ztSubmit').disabled);await market('ES')}
 // a confirmation left open does not follow the user to another market
 await page.evaluate(()=>{slow=0;const c=document.getElementById('ztConfirm');c.checked=true;c.dispatchEvent(new Event('change'))});await page.locator('#ztSubmit').click();await page.locator('#ztAsk2').waitFor({state:'visible'});
 await market('MNQ');await page.locator('#ztAskYes').click();await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>sentOrders.length),0,'the order prepared for ES is dropped');
 // the market menu shows live prices for the favourite contracts, also those that are not on the chart; a new favourite gets one too
 await page.locator('#zenMarket').click();const px=v=>page.waitForFunction(v=>/\d/.test(document.querySelector('[data-go="rt:'+v+'"] .mk-q b')?.textContent||''),v);await px('NQ');await px('GC');
 assert.equal(await page.locator('[data-go="rt:MCL"] .mk-q b').textContent(),'');await page.locator('[data-star="rt:MCL"]').click();await px('MCL');await page.locator('[data-star="rt:MCL"]').click();await page.keyboard.press('Escape');
 // the bridge stops: old prices leave the ticket and orders are off, on this market and on the next one
 demo.kill('SIGKILL');await page.waitForFunction(()=>document.getElementById('ztSubmit').disabled);assert.match(await page.locator('#ztWhy').textContent(),/No connection to Rithmic/);
 await page.selectOption('#marketSelect','rt:NQ');const s=await see();assert.equal(s.contract,null);assert.equal(s.quote,'—');assert.ok(s.off);
 assert.deepEqual(errors,[]);console.log('PASS trade ticket on the demo bridge');
}finally{await browser.close();demo.kill('SIGKILL')}
