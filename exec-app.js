/* ZAFA Execution v1 — simulated execution workspace: chart, DOM click trading, order ticket, risk guard, journal.
 * Public market data only (Binance Futures BTCUSDT, Hyperliquid HIP-3 xyz markets). No credentials, no broker orders.
 */
(function(){
'use strict';
const E=window.ZafaExec;if(!E)return;
const $=id=>document.getElementById(id),fin=Number.isFinite,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const STATE_KEY='zafa-exec-sim-v1',UI_KEY='zafa-exec-ui-v1';
const load=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const ui={sym:'xyz:XYZ100',tf:1,qty:1,group:{},bracket:false,tpT:40,slT:20,confirm:true,hot:false,spec:{},...(load(UI_KEY)||{})};
if(!E.MARKETS[ui.sym])ui.sym='xyz:XYZ100';if(![1,5,15].includes(ui.tf))ui.tf=1;
const broker=new E.SimBroker({state:load(STATE_KEY)});
for(const [s,k] of Object.entries(ui.spec||{}))broker.setSpec(s,k);
let sym=ui.sym,candles=[],book=null,vap=new Map(),lastTrade=null,feedLast=0,gen=0,sockets=[],retry=0,centerPx=null,chartDirty=true;
const M=()=>E.MARKETS[sym],tick=()=>M().tick,dec=()=>E.decimals(tick()),fpx=p=>fin(p)?p.toFixed(dec()):'—';
const money=v=>fin(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toLocaleString('ro-RO',{minimumFractionDigits:2,maximumFractionDigits:2})+' $':'—';
const plain=v=>fin(v)?v.toLocaleString('ro-RO',{minimumFractionDigits:2,maximumFractionDigits:2})+' $':'—';
const persistUI=()=>save(UI_KEY,ui);let saveT=null;const persist=()=>{clearTimeout(saveT);saveT=setTimeout(()=>{if(!save(STATE_KEY,broker.toJSON()))toast('Browserul nu permite salvarea locală; contul simulat se pierde la reîncărcare.',true)},300)};
// ---------------------------------------------------------------- toast / confirm
let toastT=null;function toast(msg,err){const t=$('toast');t.textContent=msg;t.className='toast'+(err?' err':'');t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,err?6000:3200)}
function ask(text,yes='Trimite (simulare)',danger=false){return new Promise(res=>{const d=$('confirm');$('confirmTxt').textContent=text;const y=$('confirmYes');y.textContent=yes;y.className=danger?'sell':'buy';
 const done=v=>{d.close();y.onclick=null;$('confirmNo').onclick=null;d.oncancel=null;res(v)};y.onclick=()=>done(true);$('confirmNo').onclick=()=>done(false);d.oncancel=e=>{e.preventDefault();done(false)};if(typeof d.showModal==='function')d.showModal();else res(window.confirm(text));y.focus()})}
// ---------------------------------------------------------------- header controls
const mSel=$('market');for(const [k,m] of Object.entries(E.MARKETS)){const o=document.createElement('option');o.value=k;o.textContent=m.name+' · '+m.venue;mSel.append(o)}
const bSel=$('broker');for(const a of E.ADAPTERS){const o=document.createElement('option');o.value=a.id;o.textContent=a.name+(a.available?'':' — indisponibil');o.disabled=!a.available;o.title=a.note;bSel.append(o)}bSel.value='sim';
function fillSpecs(){mSel.value=sym;const s=$('spec');s.replaceChildren();for(const [k,v] of Object.entries(M().specs)){const o=document.createElement('option');o.value=k;o.textContent=v.label;s.append(o)}s.value=broker.specOf(sym).key;
 $('proxyNote').textContent=sym==='BTCUSDT'?'Preț: BTCUSDT perpetual pe Binance Futures.':'Preț: '+M().name+' pe Hyperliquid HIP-3 — urmărește indicele/activul, nu este contractul CME.';
 const g=$('group');g.replaceChildren();for(const n of [1,5,10]){const b=document.createElement('button');b.type='button';b.textContent='×'+n;b.dataset.g=n;b.setAttribute('aria-pressed',String(groupN()===n));b.title='Grupare: '+fpx(tick()*n);g.append(b)}}
const groupN=()=>ui.group[sym]||(sym==='BTCUSDT'?5:1),step=()=>E.roundTick(tick()*groupN(),tick());
$('group').addEventListener('click',e=>{const n=Number(e.target.dataset.g);if(!n)return;ui.group[sym]=n;persistUI();fillSpecs();centerPx=null});
mSel.addEventListener('change',()=>{const next=mSel.value;if(broker.position(sym).qty||broker.working(sym).length){mSel.value=sym;toast('Închide poziția și anulează ordinele pe '+M().name+' înainte să schimbi piața.',true);return}sym=next;ui.sym=sym;persistUI();start()});
$('spec').addEventListener('change',e=>{if(!broker.setSpec(sym,e.target.value)){e.target.value=broker.specOf(sym).key;toast('Contractul nu se poate schimba cât ai poziție deschisă.',true);return}ui.spec[sym]=e.target.value;persistUI();ticket()});
$('tf').addEventListener('click',e=>{const n=Number(e.target.dataset.tf);if(!n||n===ui.tf)return;ui.tf=n;persistUI();syncTf();loadCandles(gen)});
const syncTf=()=>$('tf').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.tf)===ui.tf)));
// ---------------------------------------------------------------- data
async function getJSON(url,opts){const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),10000);try{const r=await fetch(url,{...opts,signal:ctl.signal,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(to)}}
async function loadCandles(g){const ms=ui.tf*60000,now=Date.now();try{let rows;
 if(sym==='BTCUSDT')rows=(await getJSON('https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval='+ui.tf+'m&limit=500')).map(k=>({t:k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]}));
 else rows=(await getJSON('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin:sym,interval:ui.tf+'m',startTime:now-500*ms,endTime:now}})})).map(k=>({t:k.t,o:+k.o,h:+k.h,l:+k.l,c:+k.c,v:+k.v}));
 if(g!==gen)return;candles=rows.filter(c=>[c.t,c.o,c.h,c.l,c.c].every(fin)&&c.h>=c.l).sort((a,b)=>a.t-b.t);chartDirty=true}catch{if(g===gen){candles=[];toast('Istoricul de lumânări nu a putut fi încărcat; graficul se construiește din tranzacțiile live.',true)}}}
function onTrade(p,q,t){if(!(p>0))return;const now=Date.now();feedLast=now;lastTrade={p,q,t};const ms=ui.tf*60000,b=Math.floor(t/ms)*ms,c=candles.at(-1);
 if(!c||b>c.t)candles.push({t:b,o:p,h:p,l:p,c:p,v:q||0});else if(b===c.t){c.h=Math.max(c.h,p);c.l=Math.min(c.l,p);c.c=p;c.v+=q||0}if(candles.length>1500)candles.splice(0,300);
 const k=E.roundTick(Math.round(p/step())*step(),tick());vap.set(k,(vap.get(k)||0)+(q||0));broker.trade(sym,{p,t:now});chartDirty=true}
function onBook(bids,asks){const b=bids.map(x=>[+x[0],+x[1]]).filter(x=>x[0]>0&&x[1]>=0),a=asks.map(x=>[+x[0],+x[1]]).filter(x=>x[0]>0&&x[1]>=0);if(!b.length||!a.length||b[0][0]>=a[0][0])return;book={bids:b,asks:a};feedLast=Date.now();broker.quote(sym,{bid:b[0][0],ask:a[0][0],last:lastTrade?.p||(b[0][0]+a[0][0])/2,t:feedLast})}
function closeSockets(){for(const s of sockets){s.onclose=null;try{s.close()}catch{}}sockets=[]}
function connect(g){closeSockets();const reconnect=()=>{if(g!==gen)return;const d=Math.min(30000,1000*2**retry++);setTimeout(()=>{if(g===gen)connect(g)},d)};
 const open=(url,onmsg,onopen)=>{const ws=new WebSocket(url);ws.onmessage=e=>{if(g!==gen)return;retry=0;let d;try{d=JSON.parse(e.data)}catch{return}onmsg(d,ws)};ws.onopen=()=>onopen?.(ws);ws.onclose=()=>{if(g===gen){closeSockets();reconnect()}};ws.onerror=()=>{};sockets.push(ws);return ws};
 if(sym==='BTCUSDT'){open('wss://fstream.binance.com/market/stream?streams=btcusdt@aggTrade',d=>{const x=d.data;if(x?.e==='aggTrade')onTrade(+x.p,+x.q,x.T)});open('wss://fstream.binance.com/public/ws/btcusdt@depth20@100ms',d=>{if(d?.e==='depthUpdate'&&Array.isArray(d.b)&&Array.isArray(d.a))onBook(d.b,d.a)})}
 else{const ws=open('wss://api.hyperliquid.xyz/ws',d=>{if(d.channel==='trades'&&Array.isArray(d.data)){for(const x of d.data.slice().sort((a,b)=>a.time-b.time))if(x.coin===sym)onTrade(+x.px,+x.sz,x.time)}else if(d.channel==='l2Book'&&d.data?.coin===sym&&Array.isArray(d.data.levels))onBook(d.data.levels[0].map(l=>[l.px,l.sz]),d.data.levels[1].map(l=>[l.px,l.sz]))},w=>{for(const type of ['trades','l2Book'])w.send(JSON.stringify({method:'subscribe',subscription:{type,coin:sym}}))});
  const ping=setInterval(()=>{if(g!==gen||ws.readyState>1){clearInterval(ping);return}if(ws.readyState===1)ws.send('{"method":"ping"}')},45000)}}
function start(){gen++;const g=gen;candles=[];book=null;vap=new Map();lastTrade=null;feedLast=0;centerPx=null;retry=0;view.off=0;fillSpecs();syncTf();ticket();loadCandles(g);connect(g);renderAll()}
// ---------------------------------------------------------------- order entry
const qty=()=>{const n=Math.floor(Number($('qty').value));return n>=1?n:1};
function refPrice(side,type,price){const mk=broker.market[sym]||{};return type==='market'?(side==='buy'?(mk.ask||mk.last):(mk.bid||mk.last)):price}
async function submit(side,type,price,src){const q=qty(),spec=broker.specOf(sym),o={sym,side,type,qty:q};if(type!=='market'){if(!(price>0)){toast('Introdu un preț pentru ordinul '+type+'.',true);return}o.price=price}
 if(ui.bracket){const ref=refPrice(side,type,price),s=side==='buy'?1:-1;if(ref>0){o.tp=ref+s*ui.tpT*tick();o.sl=ref-s*ui.slT*tick()}}
 const label=(side==='buy'?'BUY ':'SELL ')+q+' '+spec.key+' '+type.toUpperCase()+(type==='market'?'':' @ '+fpx(o.price))+(o.tp?' · TP '+fpx(o.tp)+' · SL '+fpx(o.sl):'');
 if(ui.confirm&&!(await ask(label+' pe '+M().name+'. Este un ordin SIMULAT, nu ajunge la niciun broker.')))return;
 const r=broker.place(o);if(r.ok)toast((r.marketable?'Executat imediat (limit marketable): ':r.order.status==='filled'?'Executat: ':'Ordin activ: ')+label);else toast('Respins: '+r.error,true)}
$('buyBtn').onclick=()=>submit('buy',$('otype').value,Number($('oprice').value));
$('sellBtn').onclick=()=>submit('sell',$('otype').value,Number($('oprice').value));
$('otype').onchange=()=>{const t=$('otype').value,inp=$('oprice');inp.disabled=t==='market';if(t!=='market'&&!(Number(inp.value)>0)){const p=broker.mark(sym);if(p)inp.value=fpx(E.roundTick(p,tick()))}inp.step=String(tick());ticket()};
$('qtyBtns').addEventListener('click',e=>{const n=Number(e.target.dataset.q);if(n){$('qty').value=n;ui.qty=n;persistUI();ticket()}});
$('qty').oninput=()=>{ui.qty=qty();persistUI();ticket()};
for(const id of ['tpT','slT'])$(id).oninput=()=>{ui[id]=Math.max(1,Math.floor(Number($(id).value))||1);persistUI();ticket()};
$('bracket').onchange=()=>{ui.bracket=$('bracket').checked;persistUI();ticket()};
$('confirmChk').onchange=()=>{ui.confirm=$('confirmChk').checked;persistUI()};
$('hotChk').onchange=()=>{ui.hot=$('hotChk').checked;persistUI();if(ui.hot)toast('Taste rapide active: B / S / F / C. Ordinele respectă tipul din bilet.')};
$('flatBtn').onclick=async()=>{if(!broker.position(sym).qty&&!broker.working(sym).length){toast('Nimic de închis pe '+M().name+'.');return}if(ui.confirm&&!(await ask('Închizi poziția și anulezi ordinele pe '+M().name+'?','Flatten',true)))return;broker.flatten(sym);toast('Flatten executat (simulare).')};
$('cancelBtn').onclick=()=>{const n=broker.cancelAll(sym);toast(n?n+' ordine anulate.':'Niciun ordin activ.')};
$('revBtn').onclick=async()=>{const p=broker.position(sym);if(!p.qty){toast('Nu ai poziție de inversat.');return}if(ui.confirm&&!(await ask('Inversezi poziția ('+(p.qty>0?'LONG ':'SHORT ')+Math.abs(p.qty)+') în '+(p.qty>0?'SHORT':'LONG')+' '+Math.abs(p.qty)+'?','Reverse',true)))return;
 broker.cancelAll(sym);const r=broker.place({sym,side:p.qty>0?'sell':'buy',type:'market',qty:Math.abs(p.qty)*2});toast(r.ok?'Poziție inversată.':'Respins: '+r.error,!r.ok)};
$('killBtn').onclick=async()=>{if(!(await ask('STOP TOTAL: închide toate pozițiile, anulează toate ordinele și blochează tranzacționarea până la următoarea zi de tranzacționare (18:00 New York). Continui?','Oprește tot',true)))return;broker.kill('Stop total apăsat');toast('Totul închis și blocat (simulare).',true)};
$('unlockBtn').onclick=async()=>{if(await ask('Deblochezi tranzacționarea simulată? Blocarea pentru drawdown nu se poate ridica fără reset.','Deblochează'))broker.unlock()};
document.addEventListener('keydown',e=>{if(!ui.hot||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;const t=e.target;if(t&&/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName)&&t.type!=='checkbox')return;if($('confirm').open)return;const k=e.key.toLowerCase();
 if(k==='b'){e.preventDefault();$('buyBtn').click()}else if(k==='s'){e.preventDefault();$('sellBtn').click()}else if(k==='f'){e.preventDefault();$('flatBtn').click()}else if(k==='c'){e.preventDefault();$('cancelBtn').click()}});
function ticket(){$('qty').value=ui.qty;$('bracket').checked=ui.bracket;$('tpT').value=ui.tpT;$('slT').value=ui.slT;$('confirmChk').checked=ui.confirm;$('hotChk').checked=ui.hot;$('tpT').disabled=$('slT').disabled=!ui.bracket;
 const sp=broker.specOf(sym),risk=ui.slT*tick()*sp.pointValue*qty(),rew=ui.tpT*tick()*sp.pointValue*qty();$('riskNote').textContent='1 tick = '+fpx(tick())+' puncte = '+plain(tick()*sp.pointValue)+' / contract'+(ui.bracket?' · risc SL '+plain(risk)+' · țintă TP '+plain(rew):'');
 const mk=broker.market[sym]||{};$('buyPx').textContent=fpx(mk.ask||mk.last);$('sellPx').textContent=fpx(mk.bid||mk.last)}
// ---------------------------------------------------------------- chart
const cv=$('chart'),view={bars:120,off:0};let geo=null,drag=null,hover=null,lineHits=[];
function fit(){const r=cv.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,r.width),h=Math.max(1,r.height);if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return {c,w,h}}
function drawChart(){const {c,w,h}=fit(),axis=74,timeH=22,pw=w-axis,ph=h-timeH,volH=ph*.14;c.clearRect(0,0,w,h);
 const n=candles.length,end=Math.max(0,n-view.off),beg=Math.max(0,end-view.bars),vis=candles.slice(beg,end);if(!vis.length){c.fillStyle='#9baec8';c.font='13px system-ui';c.textAlign='center';c.fillText(feedLast?'Se construiește graficul…':'Se conectează la '+M().venue+'…',pw/2,ph/2);geo=null;return}
 let lo=Math.min(...vis.map(x=>x.l)),hi=Math.max(...vis.map(x=>x.h));if(drag?.kind==='order'){lo=Math.min(lo,drag.price);hi=Math.max(hi,drag.price)}const pad=(hi-lo||tick()*10)*.08;lo-=pad;hi+=pad;
 const cw=pw/view.bars,Y=p=>8+(hi-p)/(hi-lo)*(ph-volH-16),P=y=>hi-(y-8)/(ph-volH-16)*(hi-lo),X=i=>pw-(end-beg-i-.5)*cw;geo={Y,P,cw,pw,ph,beg,end};
 // grid + axis
 c.font='10.5px system-ui';c.textAlign='left';const span=hi-lo,raw=span/8,mag=10**Math.floor(Math.log10(raw)),stepG=[1,2,2.5,5,10].map(k=>k*mag).find(k=>k>=raw);
 for(let p=Math.ceil(lo/stepG)*stepG;p<=hi;p+=stepG){const y=Y(p);c.strokeStyle='#14243a';c.beginPath();c.moveTo(0,y);c.lineTo(pw,y);c.stroke();c.fillStyle='#7f93ad';c.fillText(fpx(p),pw+6,y+3)}
 const vmax=Math.max(...vis.map(x=>x.v))||1;vis.forEach((k,i)=>{const x=X(i),up=k.c>=k.o;c.fillStyle=up?'#22c55e33':'#ff526733';const vh=k.v/vmax*volH;c.fillRect(x-cw*.35,ph-vh,cw*.7,vh);
  c.strokeStyle=c.fillStyle=up?'#22c55e':'#ff5267';c.beginPath();c.moveTo(x,Y(k.h));c.lineTo(x,Y(k.l));c.stroke();const y1=Y(Math.max(k.o,k.c)),y2=Y(Math.min(k.o,k.c));c.fillRect(x-cw*.35,y1,Math.max(1,cw*.7),Math.max(1,y2-y1))});
 // time labels
 c.fillStyle='#7f93ad';c.textAlign='center';const every=Math.max(1,Math.round(90/cw));const tf=new Intl.DateTimeFormat('ro-RO',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Bucharest'});vis.forEach((k,i)=>{if((beg+i)%every===0)c.fillText(tf.format(k.t),X(i),h-7)});
 // last price
 const last=lastTrade?.p??vis.at(-1).c,ly=Y(last);c.setLineDash([3,3]);c.strokeStyle='#e5bc77';c.beginPath();c.moveTo(0,ly);c.lineTo(pw,ly);c.stroke();c.setLineDash([]);c.fillStyle='#e5bc77';c.fillRect(pw,ly-9,axis,18);c.fillStyle='#1b1405';c.textAlign='left';c.font='600 11px system-ui';c.fillText(fpx(last),pw+6,ly+4);
 // position and orders
 lineHits=[];const pos=broker.position(sym),labels=[];const label=(y,text,col,id)=>{labels.push({y,ly:y,text,col,id});return 0};const drawLabel=({y:ly0,ly:y,text,col,id})=>{c.font='600 11px system-ui';const tw=c.measureText(text).width+14,x0=pw-tw-(id?24:4);if(Math.abs(y-ly0)>1){c.strokeStyle=col;c.beginPath();c.moveTo(x0-6,ly0);c.lineTo(x0,y);c.stroke()}c.fillStyle='#0c1828';c.fillRect(x0,y-10,tw,20);c.strokeStyle=col;c.strokeRect(x0+.5,y-9.5,tw-1,19);c.fillStyle=col;c.textAlign='left';c.fillText(text,x0+7,y+4);
  if(id){c.fillStyle='#0c1828';c.fillRect(pw-22,y-10,18,20);c.strokeRect(pw-21.5,y-9.5,17,19);c.fillStyle=col;c.textAlign='center';c.fillText('✕',pw-13,y+4);lineHits.push({id,y:ly0,ly:y,x0})}};
 if(pos.qty){const y=Y(pos.avg),col=pos.qty>0?'#22c55e':'#ff5267';c.strokeStyle=col;c.lineWidth=1.5;c.beginPath();c.moveTo(0,y);c.lineTo(pw,y);c.stroke();c.lineWidth=1;label(y,(pos.qty>0?'LONG ':'SHORT ')+Math.abs(pos.qty)+' '+pos.spec+' @ '+fpx(pos.avg)+' · '+money(broker.unrealized(sym)),col)}
 for(const o of broker.working(sym)){const px=drag?.kind==='order'&&drag.id===o.id?drag.price:o.price,y=Y(px);if(y<-10||y>ph+10)continue;const col=o.reason==='TP'?'#41d8ab':o.reason==='SL'?'#ff8a3d':o.side==='buy'?'#4ea3ff':'#ff7188';
  c.strokeStyle=col;c.setLineDash(o.type==='stop'?[6,4]:[]);c.beginPath();c.moveTo(0,y);c.lineTo(pw,y);c.stroke();c.setLineDash([]);
  label(y,(o.reason==='TP'||o.reason==='SL'?o.reason+' ':'')+(o.side==='buy'?'BUY ':'SELL ')+(o.type==='stop'?'STP ':'LMT ')+o.qty+' @ '+fpx(px),col,o.id)}
 labels.sort((a,b)=>a.y-b.y);for(let i=1;i<labels.length;i++)if(labels[i].ly-labels[i-1].ly<22)labels[i].ly=labels[i-1].ly+22;labels.forEach(drawLabel);
 // crosshair
 if(hover&&!drag?.pan&&hover.x<pw&&hover.y<ph){c.strokeStyle='#ffffff30';c.beginPath();c.moveTo(hover.x,0);c.lineTo(hover.x,ph);c.moveTo(0,hover.y);c.lineTo(pw,hover.y);c.stroke();const p=P(hover.y);c.fillStyle='#27384f';c.fillRect(pw,hover.y-9,axis,18);c.fillStyle='#f3eadc';c.textAlign='left';c.font='11px system-ui';c.fillText(fpx(E.roundTick(p,tick())),pw+6,hover.y+4)}
 const k=vis.at(-1);$('info').innerHTML='';const b=document.createElement('b');b.textContent=M().name+' · '+ui.tf+'m';$('info').append(b,document.createTextNode('  O '+fpx(k.o)+'  H '+fpx(k.h)+'  L '+fpx(k.l)+'  C '+fpx(k.c)+' · '+M().venue))}
const pt=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
cv.addEventListener('pointerdown',e=>{if(e.button!==0||!geo)return;$('menu').hidden=true;const p=pt(e);const hit=lineHits.find(h=>Math.abs(h.ly-p.y)<=10&&p.x>=h.x0)||lineHits.find(h=>Math.abs(h.y-p.y)<=6);
 if(hit&&p.x>=geo.pw-22&&Math.abs(hit.ly-p.y)<=10){broker.cancel(hit.id);toast('Ordin anulat.');return}
 if(hit){const o=broker.working(sym).find(x=>x.id===hit.id);if(o){drag={kind:'order',id:o.id,price:o.price,orig:o.price};cv.setPointerCapture(e.pointerId);return}}
 if(p.x<geo.pw){drag={pan:true,x:p.x,off:view.off};cv.setPointerCapture(e.pointerId)}});
cv.addEventListener('pointermove',e=>{const p=pt(e);hover=p;if(drag?.kind==='order'&&geo){drag.price=E.roundTick(geo.P(p.y),tick())}else if(drag?.pan&&geo){view.off=clamp(Math.round(drag.off+(p.x-drag.x)/geo.cw),0,Math.max(0,candles.length-10))}else if(geo){cv.style.cursor=lineHits.some(h=>Math.abs(h.ly-p.y)<=10&&p.x>=geo.pw-22)?'pointer':lineHits.some(h=>Math.abs(h.y-p.y)<=6||Math.abs(h.ly-p.y)<=10&&p.x>=h.x0)?'ns-resize':'crosshair'}chartDirty=true});
cv.addEventListener('pointerleave',()=>{hover=null;chartDirty=true});
cv.addEventListener('pointerup',()=>{if(drag?.kind==='order'&&drag.price!==drag.orig){const r=broker.modify(drag.id,drag.price);toast(r.ok?'Ordin mutat la '+fpx(r.order.price)+'.':'Nu s-a mutat: '+r.error,!r.ok)}drag=null;chartDirty=true});
cv.addEventListener('wheel',e=>{e.preventDefault();view.bars=clamp(Math.round(view.bars*(e.deltaY>0?1.12:.89)),20,500);chartDirty=true},{passive:false});
cv.addEventListener('dblclick',()=>{view.off=0;view.bars=120;chartDirty=true});
cv.addEventListener('contextmenu',e=>{e.preventDefault();if(!geo)return;const p=pt(e);if(p.x>geo.pw)return;const price=E.roundTick(geo.P(p.y),tick()),mk=broker.market[sym]||{},q=qty(),menu=$('menu');menu.replaceChildren();
 const add=(text,fn)=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=text;b.onclick=()=>{menu.hidden=true;fn()};menu.append(b)};
 const ask_=mk.ask||mk.last,bid=mk.bid||mk.last;if(!ask_){toast('Așteaptă primele prețuri live.',true);return}
 if(price<ask_)add('Buy limit '+q+' @ '+fpx(price),()=>submit('buy','limit',price));else if(price>mk.last)add('Buy stop '+q+' @ '+fpx(price),()=>submit('buy','stop',price));
 if(price>bid)add('Sell limit '+q+' @ '+fpx(price),()=>submit('sell','limit',price));else if(price<mk.last)add('Sell stop '+q+' @ '+fpx(price),()=>submit('sell','stop',price));
 add('Anulează',()=>{});menu.style.left=Math.min(p.x,geo.pw-220)+'px';menu.style.top=Math.min(p.y,geo.ph-120)+'px';menu.hidden=false;menu.querySelector('button')?.focus()});
document.addEventListener('pointerdown',e=>{if(!$('menu').contains(e.target)&&e.target!==cv)$('menu').hidden=true});
// ---------------------------------------------------------------- DOM ladder
const lad=$('ladder');let rows=[];
function buildRows(){const n=Math.max(11,Math.floor(lad.clientHeight/19))|1;if(rows.length===n)return;lad.replaceChildren();rows=[];for(let i=0;i<n;i++){const r=document.createElement('div');r.className='row';r.setAttribute('role','row');r.innerHTML='<span class="mb"></span><span class="bid"><i class="bar"></i><em></em></span><span class="px"></span><span class="ask"><i class="bar"></i><em></em></span><span class="ms"></span><span class="vol"></span>';lad.append(r);rows.push(r)}}
function drawLadder(){buildRows();const st=step(),mk=broker.market[sym]||{},last=lastTrade?.p??mk.last;if(!last){rows.forEach(r=>{r.dataset.p='';r.children[2].textContent=''});return}
 const half=(rows.length-1)/2,snap=p=>E.roundTick(Math.round(p/st)*st,tick());if(centerPx===null||Math.abs(last-centerPx)>st*half*.6)centerPx=snap(last);
 const bids=new Map(),asks=new Map();if(book){for(const [p,q] of book.bids){const k=E.roundTick(Math.floor(p/st+1e-9)*st,tick());bids.set(k,(bids.get(k)||0)+q)}for(const [p,q] of book.asks){const k=E.roundTick(Math.ceil(p/st-1e-9)*st,tick());asks.set(k,(asks.get(k)||0)+q)}}
 const maxQ=Math.max(1e-9,...bids.values(),...asks.values()),maxV=Math.max(1e-9,...vap.values()),pos=broker.position(sym),mine=new Map();for(const o of broker.working(sym)){const k=snap(o.price),m=mine.get(k)||{b:0,s:0};m[o.side==='buy'?'b':'s']+=o.qty;mine.set(k,m)}
 const bb=book?E.roundTick(Math.floor(book.bids[0][0]/st+1e-9)*st,tick()):null,ba=book?E.roundTick(Math.ceil(book.asks[0][0]/st-1e-9)*st,tick()):null,lastK=snap(last),avgK=pos.qty?snap(pos.avg):null;
 rows.forEach((r,i)=>{const p=E.roundTick(centerPx+(half-i)*st,tick()),[mb,bid,px,ask,ms,vol]=r.children,bq=bids.get(p),aq=asks.get(p),m=mine.get(p),v=vap.get(p);r.dataset.p=p;
  px.textContent=fpx(p);bid.lastChild.textContent=bq?fmtQ(bq):'';ask.lastChild.textContent=aq?fmtQ(aq):'';bid.firstChild.style.width=bq?(bq/maxQ*100)+'%':'0';ask.firstChild.style.width=aq?(aq/maxQ*100)+'%':'0';
  mb.textContent=m?.b?String(m.b):'';ms.textContent=m?.s?String(m.s):'';vol.textContent=v?fmtQ(v):'';vol.style.background=v?'rgba(229,188,119,'+(v/maxV*.25).toFixed(3)+')':'';
  r.className='row'+(p===lastK?' last':'')+(p===avgK?' avg':'')+(p===bb?' bb':'')+(p===ba?' ba':'')})}
const fmtQ=q=>q>=1000?(q/1000).toFixed(1)+'k':q>=100?q.toFixed(0):q>=1?q.toFixed(2):q.toFixed(3);
lad.addEventListener('click',e=>{const span=e.target.closest('span'),row=e.target.closest('.row');if(!span||!row||!row.dataset.p)return;const p=Number(row.dataset.p),mk=broker.market[sym]||{},cls=span.className;
 if(!mk.last){toast('Așteaptă primele prețuri live.',true);return}
 if(cls==='mb'||cls==='ms'){const side=cls==='mb'?'buy':'sell',st=step();let n=0;for(const o of broker.working(sym))if(o.side===side&&Math.abs(o.price-p)<st/2+1e-9){broker.cancel(o.id);n++}if(n)toast(n+' ordin(e) anulat(e) la '+fpx(p)+'.');return}
 if(cls==='bid'){const ask_=mk.ask||mk.last;submit('buy',p<ask_?'limit':'stop',p)}else if(cls==='ask'){const bid=mk.bid||mk.last;submit('sell',p>bid?'limit':'stop',p)}});
$('center').onclick=()=>{centerPx=null};
// ---------------------------------------------------------------- account, rules and tables
function account(){const eq=broker.equity(),r=broker.rules,day=broker.dayPnL(),th=broker.threshold();
 $('kBal').textContent=plain(broker.s.balance);$('kEq').textContent=plain(eq);const op=broker.openPnL();$('kOpen').textContent=money(op);$('kOpen').className=op>0?'up':op<0?'dn':'';$('kDay').textContent=money(day);$('kDay').className=day>0?'up':day<0?'dn':'';
 const used=r.dailyLossLimit>0?clamp(-day/r.dailyLossLimit,0,1):0;$('dayTxt').textContent=r.dailyLossLimit>0?'· folosit '+plain(Math.max(0,-day))+' din '+plain(r.dailyLossLimit):'· dezactivată';const dm=$('dayMeter');dm.firstChild.style.width=(used*100)+'%';dm.className='meter'+(used>.8?' bad':used>.5?' warn':'');
 const room=th===null?null:eq-th,frac=th===null?1:clamp(room/r.maxDrawdown,0,1);$('ddTxt').textContent=th===null?'· dezactivat':'· prag '+plain(th)+' · mai ai '+plain(Math.max(0,room));const ddm=$('ddMeter');ddm.firstChild.style.width=(frac*100)+'%';ddm.className='meter'+(frac<.2?' bad':frac<.5?' warn':'');
 const lk=broker.s.lock;$('lock').hidden=!lk;$('lockTop').hidden=!lk;$('lockTop').textContent=lk?'🔒 TRANZACȚIONARE BLOCATĂ · '+lk.reason:'';$('lock').textContent=lk?'🔒 '+lk.reason:'';$('unlockBtn').hidden=!lk||lk.kind==='drawdown';for(const id of ['buyBtn','sellBtn','revBtn'])$(id).disabled=!!lk;ticket()}
function rulesForm(){const r=broker.rules;$('rStart').value=r.startBalance;$('rDaily').value=r.dailyLossLimit;$('rDD').value=r.maxDrawdown;$('rTrail').value=r.trailing;$('rLock').checked=r.lockAtStart;$('rMax').value=r.maxContracts;$('rRisk').value=r.maxRiskPerTrade;$('rFee').value=r.commission;$('rSlip').value=r.slippageTicks;$('rSL').checked=r.requireSL;$('rThrough').checked=r.tradeThrough}
$('rSave').onclick=()=>{const v=id=>Number($(id).value);const next={dailyLossLimit:v('rDaily'),maxDrawdown:v('rDD'),trailing:$('rTrail').value,lockAtStart:$('rLock').checked,maxContracts:v('rMax'),maxRiskPerTrade:v('rRisk'),commission:v('rFee'),slippageTicks:v('rSlip'),requireSL:$('rSL').checked,tradeThrough:$('rThrough').checked};
 const start=v('rStart');broker.setRules(next);if(start>0&&start!==broker.rules.startBalance)toast('Regulile au fost salvate. Soldul inițial nou se aplică după „Resetează contul”.');else toast('Regulile au fost salvate.');persist();rulesForm();account()};
$('rReset').onclick=async()=>{if(!(await ask('Resetezi contul simulat? Se șterg pozițiile, ordinele și jurnalul din acest browser.','Resetează',true)))return;const start=Number($('rStart').value);broker.reset({...broker.rules,startBalance:start>0?start:broker.rules.startBalance});persist();rulesForm();renderAll();toast('Cont simulat resetat.')};
let tab='pos',panelHover=false;$('panel').addEventListener('pointerenter',()=>panelHover=true);$('panel').addEventListener('pointerleave',()=>panelHover=false);$('panel').parentElement.querySelector('.tabs').addEventListener('click',e=>{const t=e.target.dataset.tab;if(!t)return;tab=t;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===t)));tables()});
const timeF=new Intl.DateTimeFormat('ro-RO',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Bucharest'});
function table(head,rowsData){if(!rowsData.length){const d=document.createElement('div');d.className='empty';d.textContent='Nimic de afișat.';return d}const t=document.createElement('table');t.className='tbl';const h=t.createTHead().insertRow();for(const x of head){const th=document.createElement('th');th.textContent=x;h.append(th)}const b=t.createTBody();
 for(const r of rowsData){const tr=b.insertRow();for(const cell of r){const td=tr.insertCell();if(cell instanceof Node)td.append(cell);else if(cell&&typeof cell==='object'){td.textContent=cell.t;if(cell.c)td.className=cell.c}else td.textContent=cell??''}}return t}
const btn=(t,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.onclick=fn;return b};
function tables(){const P=$('panel');P.replaceChildren();const pd=s=>E.decimals(E.MARKETS[s]?.tick||1),fp=(s,p)=>fin(p)?p.toFixed(pd(s)):'—',nm=s=>E.MARKETS[s]?.name||s;
 if(tab==='pos'){const data=Object.entries(broker.s.positions).filter(([,p])=>p.qty||p.realized).map(([s,p])=>{const u=broker.unrealized(s);return [nm(s),p.spec,{t:p.qty?(p.qty>0?'LONG ':'SHORT ')+Math.abs(p.qty):'plat',c:p.qty>0?'up':p.qty<0?'dn':''},p.qty?fp(s,p.avg):'—',{t:money(u),c:u>0?'up':u<0?'dn':''},{t:money(p.realized),c:p.realized>0?'up':p.realized<0?'dn':''},p.qty&&s===sym?btn('Închide',()=>$('flatBtn').click()):(p.qty?'schimbă piața':'')]});P.append(table(['Piață','Contract','Poziție','Preț mediu','P&L deschis','P&L realizat',''],data))}
 else if(tab==='ord'){const data=broker.working().map(o=>[timeF.format(o.t),nm(o.sym),o.spec,{t:o.side==='buy'?'BUY':'SELL',c:o.side==='buy'?'up':'dn'},(o.reason==='TP'||o.reason==='SL'?o.reason+' · ':'')+o.type.toUpperCase(),o.qty,fp(o.sym,o.price),btn('Anulează',()=>{broker.cancel(o.id)})]);P.append(table(['Ora','Piață','Contract','Direcție','Tip','Cant.','Preț',''],data))}
 else if(tab==='fills'){const data=broker.s.fills.slice(-150).reverse().map(f=>[timeF.format(f.t),nm(f.sym),f.spec,{t:f.side==='buy'?'BUY':'SELL',c:f.side==='buy'?'up':'dn'},f.qty,fp(f.sym,f.price),{t:f.pnl?money(f.pnl):'—',c:f.pnl>0?'up':f.pnl<0?'dn':''},f.fee?plain(f.fee):'—',f.reason]);P.append(table(['Ora','Piață','Contract','Direcție','Cant.','Preț','P&L','Comision','Motiv'],data))}
 else{const s=broker.stats(),g=document.createElement('div');g.className='stats';const it=(k,v,c)=>{const d=document.createElement('div'),sm=document.createElement('small'),b=document.createElement('b');sm.textContent=k;b.textContent=v;if(c)b.className=c;d.append(sm,b);g.append(d)};
  it('Tranzacții închise',String(s.trades));it('Rată de câștig',s.winRate===null?'—':(s.winRate*100).toFixed(1)+'%');it('Câștig mediu',s.avgWin===null?'—':money(s.avgWin),'up');it('Pierdere medie',s.avgLoss===null?'—':money(s.avgLoss),'dn');it('Profit factor',s.profitFactor===null?'—':s.profitFactor.toFixed(2));it('Net',money(s.net),s.net>0?'up':s.net<0?'dn':'');it('Comisioane',plain(s.fees));it('Drawdown maxim (închis)',plain(s.maxDD));
  const c=document.createElement('canvas');c.id='curve';c.setAttribute('role','img');c.setAttribute('aria-label','Curba soldului simulat');P.append(g,c);requestAnimationFrame(()=>curve(c))}}
function curve(c){const r=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);c.width=r.width*dpr;c.height=r.height*dpr;const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);const pts=[[0,broker.rules.startBalance],...broker.s.curve.map(([,b],i)=>[i+1,b])];if(pts.length<2){x.fillStyle='#9baec8';x.font='12px system-ui';x.fillText('Curba apare după prima execuție.',10,20);return}
 const lo=Math.min(...pts.map(p=>p[1])),hi=Math.max(...pts.map(p=>p[1])),W=r.width,H=r.height,X=i=>10+i/(pts.length-1)*(W-20),Y=v=>H-10-(v-lo)/((hi-lo)||1)*(H-20);x.strokeStyle='#e5bc77';x.lineWidth=1.5;x.beginPath();pts.forEach(([i,v],k)=>k?x.lineTo(X(i),Y(v)):x.moveTo(X(i),Y(v)));x.stroke();
 x.setLineDash([4,4]);x.strokeStyle='#9baec855';x.beginPath();x.moveTo(10,Y(broker.rules.startBalance));x.lineTo(W-10,Y(broker.rules.startBalance));x.stroke()}
$('csvBtn').onclick=()=>{const blob=new Blob([broker.csv()],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='zafa-executii-simulate.csv';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
// ---------------------------------------------------------------- status + loop
function status(){const el=$('feed'),age=feedLast?Date.now()-feedLast:Infinity,cls=age<5000?'live':age<15000?'stale':'off';el.className='pill '+cls;el.lastChild.textContent=cls==='live'?'LIVE · '+M().venue:cls==='stale'?'ÎNTÂRZIAT '+Math.round(age/1000)+'s':feedLast?'DECONECTAT · reconectare':'Conectare…'}
let evT=null;broker.on((type,d)=>{persist();if(type==='reject')return;if(type==='lock'&&d)toast(d.reason,true);if(type==='fill'&&d.reason&&['TP','SL','kill','drawdown','daily-loss'].includes(d.reason))toast(d.reason+' executat: '+(d.side==='buy'?'BUY ':'SELL ')+d.qty+' @ '+d.price+(d.pnl?' · '+money(d.pnl):''),d.pnl<0);chartDirty=true;clearTimeout(evT);evT=setTimeout(()=>{account();tables()},60)});
function renderAll(){account();rulesForm();tables()}
let lastLadder=0,lastSlow=0;function loop(t){if(chartDirty){chartDirty=false;try{drawChart()}catch(err){console.error(err)}}if(t-lastLadder>120){lastLadder=t;drawLadder()}if(t-lastSlow>1000){lastSlow=t;status();account();if(tab==='pos'&&!panelHover)tables()}requestAnimationFrame(loop)}
addEventListener('resize',()=>{rows=[];chartDirty=true});
start();requestAnimationFrame(loop);
window.ZafaExecApp={broker,get sym(){return sym},submit,drawLadder,get candles(){return candles}};
})();
