// Two-finger zoom on the chart, on a phone-sized touch screen with invented prices: node scripts/pinch-qa.mjs
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdirSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {installSyntheticBinance} from './ui-audit-market.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL('../',import.meta.url).pathname,shots=root+'qa-results/';mkdirSync(shots,{recursive:true});
const TYPE={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',json:'application/json'};
const server=createServer((q,r)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname),f=root+p.slice(1);if(p.includes('..')||p==='/'||!existsSync(f)){r.writeHead(404);r.end();return}
 let body=readFileSync(f);if(p==='/sources.js')body=String(body).replace('binance:false','binance:true');r.writeHead(200,{'content-type':TYPE[p.split('.').pop()]||'text/plain'});r.end(body)});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port+'/',browser=await chromium.launch(),errors=[];
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());await ctx.routeWebSocket('**/*',ws=>ws.close({code:1000,reason:'offline'}));await installSyntheticBinance(ctx);
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'terminal.html');
 await page.waitForFunction(()=>window.ZafaTerminal?.barCount>100&&ZafaTerminal.geometry()).catch(async e=>{await page.screenshot({path:shots+'pinch-fail.png'});throw e});await page.waitForTimeout(2500);
 const cdp=await ctx.newCDPSession(page),box=await page.locator('#chart').boundingBox();
 const send=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id],i)=>({x:box.x+x,y:box.y+y,id:id??i}))});
 const geo=()=>page.evaluate(()=>{const g=ZafaTerminal.geometry(),s=ZafaTerminal;return {cw:g.cw,rh:g.rh,xc:g.xc,anchor:g.anchor,cam:g.cam,mid:g.mid,right:g.right,top:g.top,bottom:g.bottom,follow:document.getElementById('follow')?.checked}});
 const settle=()=>page.waitForTimeout(500),index=(g,x)=>g.xc+(x-g.anchor)/g.cw,price=(g,y)=>g.cam+(g.mid-y)/g.rh;
 // Chrome's test touch cannot lift one finger of two, so that event is made by hand
 await page.evaluate(()=>addEventListener('pointerdown',e=>{if(e.isPrimary)window.firstFinger=e.pointerId},true));
 // from two points to two others; keep: leave the second finger down
 async function pinch(a,b,A,B,{keep=false,steps=12}={}){await send('touchStart',[a]);await send('touchStart',[a,b]);for(let i=1;i<=steps;i++){const m=(p,q)=>[p[0]+(q[0]-p[0])*i/steps,p[1]+(q[1]-p[1])*i/steps];await send('touchMove',[m(a,A),m(b,B)]);await page.waitForTimeout(16)}if(keep){await page.evaluate(([x,y])=>document.getElementById('chart').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',pointerId:window.firstFinger,isPrimary:true,clientX:x,clientY:y})),[box.x+B[0],box.y+B[1]]);return}await send('touchEnd',[]);await settle()}
 let g0=await geo();const cy=Math.round((g0.top+g0.bottom)/2),cx=Math.round(g0.right/2);await page.screenshot({path:shots+'pinch-0.png'});
 await pinch([cx-30,cy],[cx+30,cy+20],[cx-90,cy-20],[cx+90,cy+40]);let g1=await geo();await page.screenshot({path:shots+'pinch-1-in.png'});
 console.log('in ',(g1.cw/g0.cw).toFixed(2),'follow',g0.follow,g1.follow);assert.ok(g1.cw/g0.cw>1.8,'fingers apart: wider candles');assert.ok(Math.abs(index(g1,cx)-index(g0,cx))<1.5,'the candle between the fingers stays there');
 await pinch([cx-100,cy],[cx+100,cy],[cx-25,cy],[cx+25,cy]);let g2=await geo();await page.screenshot({path:shots+'pinch-2-out.png'});console.log('out',(g2.cw/g1.cw).toFixed(2));assert.ok(g2.cw/g1.cw<.5,'fingers together: narrower candles');
 // one finger above the other: the price scale
 await pinch([cx,cy-30],[cx+6,cy+30],[cx,cy-80],[cx+6,cy+80]);let g3=await geo();console.log('price',(g3.rh/g2.rh).toFixed(2));assert.ok(g3.rh/g2.rh>1.6);assert.ok(Math.abs(g3.cw/g2.cw-1)<.01);assert.ok(Math.abs(price(g3,cy)-price(g2,cy))*g3.rh<6,'the price between the fingers stays there');
 // lifting one finger: the other one goes on moving the chart, without a jump
 await pinch([cx-40,cy],[cx+40,cy],[cx-60,cy],[cx+60,cy],{keep:true});await page.waitForTimeout(100);g0=await geo();await page.waitForTimeout(100);g1=await geo();assert.ok(Math.abs(g1.xc-g0.xc)<.5,'no jump');
 for(let i=1;i<=10;i++){await send('touchMove',[[cx+60+i*6,cy,1]]);await page.waitForTimeout(16)}await send('touchEnd',[]);await settle();g2=await geo();console.log('pan',((g0.xc-g2.xc)*g2.cw).toFixed(0)+'px');assert.ok(Math.abs((g0.xc-g2.xc)*g2.cw-60)<8);assert.ok(Math.abs(g2.cw/g0.cw-1)<.01);
 // one finger still moves the chart and a tap still works after a pinch
 await send('touchStart',[[cx,cy]]);for(let i=1;i<=10;i++)await send('touchMove',[[cx-i*5,cy]]);await send('touchEnd',[]);await settle();g3=await geo();assert.ok(g3.xc>g2.xc);
 // a drawing tool: the first finger of a pinch leaves no point behind
 const drawn=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('zafa-drawings-v2')||'{}').BTCUSDT?.length||0);
 await page.evaluate(()=>document.querySelector('[data-tool="horizontal"]').click());await pinch([cx-40,cy],[cx+40,cy],[cx-70,cy],[cx+70,cy]);assert.equal(await drawn(),0,'no line left by a pinch');
 await send('touchStart',[[cx,cy]]);await send('touchEnd',[]);await settle();assert.equal(await drawn(),1,'the tool is still on after a pinch');
 // a waiting Paper order under the first finger: zoom, never a changed price
 await page.evaluate(()=>{ZafaTrade.open(true)});await settle();
 const placed=await page.evaluate(async()=>{const p=ZafaTerminal.last().p;const r=await ZafaTrade.paper.place({sym:ZafaTerminal.symbol,side:'buy',type:'limit',qty:1,price:Math.round(p-20)});return JSON.stringify(r)});console.log('order',placed);
 await page.evaluate(()=>{ZafaTrade.open(false);ZafaTerminal.redraw()});await page.evaluate(()=>document.getElementById('fit')?.click());await page.waitForTimeout(1200);
 const hits=await page.evaluate(()=>ZafaTrade._chart.hits);console.log('hits',JSON.stringify(hits));const h=hits.find(v=>/^\d+$/.test(String(v.id)));assert.ok(h,'the order is on the chart');
 const orderPrice=()=>page.evaluate(()=>JSON.stringify(ZafaTrade.levels())),before=await orderPrice(),ox=(h.x0+h.x1)/2;g0=await geo();
 await send('touchStart',[[ox,h.y]]);await send('touchMove',[[ox,h.y+12]]);await send('touchStart',[[ox,h.y+12],[ox-90,h.y+12]]);for(let i=1;i<=10;i++){await send('touchMove',[[ox+i*3,h.y+12],[ox-90-i*5,h.y+12]]);await page.waitForTimeout(16)}await send('touchEnd',[]);await settle();
 assert.equal(await orderPrice(),before,'the order kept its price');g1=await geo();assert.ok(g1.cw>g0.cw*1.2,'and the chart zoomed');
 assert.deepEqual(errors,[]);console.log('PASS two-finger zoom');
}finally{await browser.close();server.close()}
