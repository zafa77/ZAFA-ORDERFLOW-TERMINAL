// zafa-book: records the public Hyperliquid order book and big trades of BTC and ETH, minute by minute, for the past of the heatmap. See README.md.
export const COINS={btc:'BTC',eth:'ETH'};
const MIN=60000,HOUR=3600000,EVERY=5000,PART=10000,KEEP=21*86400000,MOST=20;

// Same rule as bookSteps in flow-render.js: the wide book is one price figure coarser than the finest one.
export function wideStep(price){const e=Math.floor(Math.log10(price)+1e-9),figures=price<1e5?4:5;return {figures,step:Number((10**(e+1-figures)).toPrecision(6))}}
const num=x=>String(Number(x.toFixed(6))),short=x=>String(Number(x.toPrecision(3)));
// One side of the book as text: "index of the first level,size,size,..." with the index in steps; an empty size = no orders at that level.
function side(levels,step,dir){let out='',last=null;for(const l of levels){const i=Math.round(Number(l.px)/step),q=Number(l.sz);if(!(q>0))continue;if(last===null)out=i+','+short(q);else{const gap=(i-last)*dir;if(gap<1||gap>400)continue;out+=','.repeat(gap)+short(q)}last=i}return out}
// A minute: "step|samples|orders|traded". samples: "ms,last price/bids/asks" joined with ";" (bids go down in price, asks go up).
// orders: "ms,average price,size (below zero = sell),trades,low,high" joined with ";". traded: "index,bought,sold" joined with ";".
export function encode(x){return [num(x.step),x.samples.map(s=>s.dt+','+(s.p?num(s.p):'')+'/'+side(s.bids,x.step,-1)+'/'+side(s.asks,x.step,1)).join(';'),
  x.orders.map(o=>[o.dt,num(o.p),(o.side==='sell'?'-':'')+num(o.q),o.n,num(o.low),num(o.high)].join()).join(';'),[...x.traded].map(([i,v])=>i+','+short(v.buy)+','+short(v.sell)).join(';')].join('|')}
// Trades of one exchange transaction are one order; a zero hash (TWAP slices) says nothing, so those trades stay single.
export function bigOrders(trades,start){const by=new Map();for(const t of trades){const k=t.h?t.side+t.h:t.id+'',g=by.get(k);if(!g)by.set(k,{dt:t.t-start,side:t.side,q:t.q,pq:t.p*t.q,n:1,low:t.p,high:t.p});else{g.q+=t.q;g.pq+=t.p*t.q;g.n++;g.low=Math.min(g.low,t.p);g.high=Math.max(g.high,t.p)}}
  return [...by.values()].sort((a,b)=>b.q-a.q).slice(0,MOST).sort((a,b)=>a.dt-b.dt).map(g=>({...g,p:g.pq/g.q}))}

// The minute that starts at `start`. The cron tick one minute earlier starts it, so every minute has exactly one owner.
export async function record(env,key,start,{open=connect,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  const coin=COINS[key],end=start+MIN,trades=[],seen=new Set(),samples=[];let ws=null,ready=0,drops=0,price=0,wide=null,asked=0;
  const take=list=>{for(const x of list){const t=Number(x.time),p=Number(x.px),q=Number(x.sz);if(x.coin!==coin||!(p>0&&q>0)||x.side!=='A'&&x.side!=='B')continue;if(t<end)price=p;if(t<start||t>=end||seen.has(x.tid))continue;seen.add(x.tid);trades.push({t,p,q,side:x.side==='B'?'buy':'sell',id:x.tid,h:/^0x0*$/.test(x.hash||'')?'':x.hash})}};
  const book=d=>{if(d?.coin!==coin||d.levels?.length!==2)return;if(!price)price=Number(d.levels[0][0]?.px)||0;if(!wide)return;const t=Number(d.time);if(t<start||t>=end||samples.length&&t-start<=samples.at(-1).dt)return;samples.push({dt:t-start,p:price,bids:d.levels[0],asks:d.levels[1]})};
  const ask=()=>{const w=price?wideStep(price):null;if(!wide&&w)wide=w;ws.send(JSON.stringify({method:'post',id:++asked,request:{type:'info',payload:{type:'l2Book',coin,...(wide?{nSigFigs:wide.figures}:{})}}}))};
  const dial=async()=>{const s=await open();s.addEventListener('message',e=>{if(typeof e.data!=='string')return;const isTrades=e.data.startsWith('{"channel":"trades"');if(!isTrades&&!e.data.startsWith('{"channel":"post"'))return;try{const d=JSON.parse(e.data).data;if(isTrades)take(d);else book(d.response?.payload?.data)}catch{}});
    const lost=()=>{if(ws===s){ws=null;if(now()<end)drops++}};s.addEventListener('close',lost);s.addEventListener('error',lost);s.send(JSON.stringify({method:'subscribe',subscription:{type:'trades',coin}}));ws=s;ready||=now()};
  // connect a few seconds early: what comes before the minute only costs processor time
  if(now()<start-7000)await sleep(start-7000-now());
  const save=async whole=>{const traded=new Map();for(const t of trades){const i=Math.floor(t.p/wide.step+1e-8),v=traded.get(i)||{buy:0,sell:0};v[t.side]+=t.q;traded.set(i,v)}
    await env.DB.prepare('INSERT OR REPLACE INTO book(c,m,whole,d) VALUES(?,?,?,?)').bind(key,start,whole,encode({step:wide.step,samples,orders:bigOrders(trades,start),traded})).run()};
  // the unfinished minute is written every 10 s too (whole = 0), so that a page opened now misses only a few seconds
  let next=start-3000,part=start+PART;while(now()<end+1500){
    if(!ws)try{await dial();if(!price)ask()}catch{ws=null;await sleep(1500);continue}
    const t=now();if(t>=next&&t<end){try{ask()}catch{ws=null;continue}next=t<start?start+150:start+150+(Math.floor((t-start-150)/EVERY)+1)*EVERY}
    if(t>=part&&t<end-3000&&samples.length){part+=PART;try{await save(0)}catch{}}
    await sleep(Math.max(50,Math.min(EVERY,(next<end?next:end+1500)-now())))}
  try{const s=ws;ws=null;s?.close(1000)}catch{}
  if(!wide||!samples.length&&!trades.length)return null;
  const whole=ready<=start&&!drops&&samples.length>=11?1:0;await save(whole);
  return {samples:samples.length,trades:trades.length,whole}}
async function connect(){const r=await fetch('https://api.hyperliquid.xyz/ws',{headers:{Upgrade:'websocket'}});if(!r.webSocket)throw Error('no socket '+r.status);r.webSocket.accept();return r.webSocket}

const text=(body,cache,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'}});
export default {
  // each market runs in its own call of this Worker (binding SELF), with its own processor allowance
  async scheduled(event,env){const start=Math.floor(event.scheduledTime/MIN)*MIN+MIN,calls=Object.keys(COINS).map(k=>env.SELF.fetch('https://self/record/'+k+'/'+start).then(r=>r.text()));
    // the free plan has no cron left for zafa-liq (server/liq), so this one starts it too; its failure must not touch the recording
    if(env.LIQ)calls.push(env.LIQ.fetch('https://self/run/'+start/MIN).then(r=>r.text()).catch(()=>''));await Promise.all(calls);
    if(start%HOUR===20*MIN)await env.DB.prepare('DELETE FROM book WHERE c IN (?,?) AND m<?').bind(...Object.keys(COINS),start-KEEP).run()},
  async fetch(request,env,ctx){const u=new URL(request.url),now=Date.now();if(request.method!=='GET')return text('GET only','no-store',405);
    // only the binding reaches this host name; the public route is zafaterminal.com/api/book/*
    if(u.hostname==='self'){const r=/^\/record\/(\w+)\/(\d+)$/.exec(u.pathname);return r&&Object.hasOwn(COINS,r[1])?text(JSON.stringify(await record(env,r[1],Number(r[2]))),'no-store'):text('Not found','no-store',404)}
    const h=/^\/api\/book\/(\w+)\/hour\/(\d{1,7})$/.exec(u.pathname);if(!h||!Object.hasOwn(COINS,h[1]))return text('Not found','no-store',404);
    const from=Number(h[2])*HOUR;if(from>now||from<now-KEEP-HOUR)return text('','public, max-age=300',404);
    // the cache key drops the query, so that nobody can force a new read
    const key=new Request(u.origin+u.pathname),hit=await caches.default.match(key);if(hit)return hit;
    let rows;try{rows=(await env.DB.prepare("SELECT m||'|'||whole||'|'||d x FROM book WHERE c=? AND m>=? AND m<? ORDER BY m").bind(h[1],from,from+HOUR).all()).results}catch{return text('Unavailable','no-store',503)}
    const res=text(rows.map(r=>r.x).join('\n'),from+HOUR+180000<now?'public, max-age=86400':'public, max-age=5');ctx.waitUntil(caches.default.put(key,res.clone()));return res}};
