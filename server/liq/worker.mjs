// zafa-liq: where followed Hyperliquid traders would be liquidated and where their stops and targets wait, BTC and ETH, summed per price. See README.md.
export const COINS={btc:{coin:'BTC',step:20},eth:{coin:'ETH',step:1}};
const LIST='https://raw.githubusercontent.com/zafa77/ZAFA-ORDERFLOW-TERMINAL/main/server/liq/traders.txt';
export const PER=100,ORDERS=30,TOP=200;const MIN=60000,KEEP=86400000,OPEN=50,BIG=400000,names=Object.values(COINS).map(c=>c.coin);
const num=x=>String(Number(Number(x).toPrecision(6)));

// First line: when the list was made; then one address per line, largest BTC and ETH positions first (scripts/update-liq.py).
export function readList(text){const [head,...rest]=text.trim().split('\n');return {v:Number(head)||0,users:rest.filter(a=>/^0x[0-9a-f]{40}$/.test(a))}}
// Which part of the list a minute reads: positions in turn; orders of the largest traders every other minute, the rest between them.
export function plan(n,minute){const parts=Math.max(1,Math.ceil(n/PER)),p=minute%parts,top=Math.ceil(Math.min(n,TOP)/ORDERS),rest=Math.ceil(Math.max(0,n-TOP)/ORDERS),half=Math.floor(minute/2),far=minute%2===1&&rest>0,o=far?top+half%rest:half%Math.max(1,top),from=far?TOP+(half%rest)*ORDERS:o*ORDERS;
  return {parts,part:p,positions:[p*PER,Math.min(n,(p+1)*PER)],oparts:top+rest,opart:o,orders:[from,Math.min(n,far?from+ORDERS:Math.min(TOP,from+ORDERS))]}}
export function positions(state){const out=[];for(const a of state?.assetPositions||[]){const p=a.position,q=Number(p?.szi);if(names.includes(p?.coin)&&q)out.push({coin:p.coin,q,liq:Number(p.liquidationPx)||0})}return out}
// Stops and targets of one trader. A stop "for the whole position" has size 0: the position's own size counts. Trailing stops have no price yet.
export function triggers(orders,held){const out=[];for(const o of orders||[]){if(!o.isTrigger||!names.includes(o.coin))continue;const px=Number(o.triggerPx),type=/^Stop/.test(o.orderType)?'s':/^Take Profit/.test(o.orderType)?'t':'';if(!type||!(px>0))continue;const own=held.find(h=>h.coin===o.coin),q=Number(o.sz)||(o.isPositionTpsl&&own?Math.abs(own.q):0);if(q>0)out.push({coin:o.coin,type,q:o.side==='B'?q:-q,px})}return out}

const connect=async()=>{const r=await fetch('https://api.hyperliquid.xyz/ws',{headers:{Upgrade:'websocket'}});if(!r.webSocket)throw Error('no socket '+r.status);r.webSocket.accept();return r.webSocket};
// Asks many small questions on one socket, at most OPEN at a time; an answer that never comes, or is refused, stays undefined.
export async function ask(ws,list,{limit=40000}={}){const out=new Array(list.length),market={};let sent=0,done=0,refused=0,finish;const all=new Promise(r=>finish=r),timer=setTimeout(()=>finish(),limit);
  const more=()=>{while(sent<list.length&&sent-done<OPEN){ws.send(JSON.stringify({method:'post',id:sent+1,request:{type:'info',payload:list[sent]}}));sent++}if(done>=list.length)finish()};
  ws.addEventListener('message',e=>{const s=e.data;if(typeof s!=='string')return;
    if(s.startsWith('{"channel":"activeAssetCtx"')){const d=JSON.parse(s).data;market[d.coin]=[Number(d.ctx.openInterest),Number(d.ctx.markPx)];return}
    if(!s.startsWith('{"channel":"post"'))return;const id=Number(/"id":(\d+)/.exec(s.slice(0,80))?.[1]);if(!(id>0&&id<=list.length))return;done++;
    if(s.length<BIG)try{const r=JSON.parse(s).data.response;if(r.type==='info')out[id-1]=r.payload.data;else refused++}catch{refused++}more()});
  ws.addEventListener('close',()=>finish());ws.addEventListener('error',()=>finish());
  for(const coin of names)ws.send(JSON.stringify({method:'subscribe',subscription:{type:'activeAssetCtx',coin}}));more();await all;clearTimeout(timer);return {out,market,refused,missing:list.length-done}}

export async function run(env,minute,{open=connect,load=()=>fetch(LIST,{cf:{cacheTtl:600,cacheEverything:true}}).then(r=>r.ok?r.text():''),now=Date.now}={}){
  const {v,users}=readList(await load());if(!users.length)return {users:0};const w=plan(users.length,minute),a=users.slice(...w.positions),b=users.slice(...w.orders);
  const ws=await open();let r;try{r=await ask(ws,[...a.map(user=>({type:'clearinghouseState',user})),...b.map(user=>({type:'clearinghouseState',user})),...b.map(user=>({type:'frontendOpenOrders',user}))])}finally{try{ws.close(1000)}catch{}}
  const seen=a.map((_,i)=>r.out[i]).filter(Boolean),got=seen.flatMap(positions),marks=names.map(c=>(r.market[c]||[0,0]).map(num).join()).join();
  const orders=[];let read=0;for(let i=0;i<b.length;i++){const held=r.out[a.length+i],o=r.out[a.length+b.length+i];if(!held||!o)continue;read++;orders.push(...triggers(o,positions(held)))}
  const put=env.DB.prepare('INSERT OR REPLACE INTO liq(k,v,i,n,t,users,m,d) VALUES(?,?,?,?,?,?,?,?)'),t=now(),save=[];
  // a part that was mostly refused must not replace a good one
  if(seen.length>=a.length*.8)save.push(put.bind('p',v,w.part,w.parts,t,seen.length,marks,got.map(p=>[p.coin,num(p.q),p.liq?num(p.liq):''].join()).join(';')));
  if(b.length&&read>=b.length*.8)save.push(put.bind('o',v,w.opart,w.oparts,t,read,'',orders.map(o=>[o.coin,o.type,num(o.q),num(o.px)].join()).join(';')));
  if(minute%60===7)save.push(env.DB.prepare('DELETE FROM liq WHERE t<?').bind(t-KEEP));
  if(save.length)await env.DB.batch(save);
  return {users:users.length,positions:seen.length,orders:read,refused:r.refused,missing:r.missing,saved:save.length}}

// The newest list whose every part was read; until there is one, the list with the most parts.
export function newest(rows,k){const by=new Map();for(const r of rows)if(r.k===k){const g=by.get(r.v)||[];g.push(r);by.set(r.v,g)}const all=[...by.entries()].sort((a,b)=>b[0]-a[0]);return (all.find(([,g])=>g.length>=g[0].n)||all.sort((a,b)=>b[1].length-a[1].length)[0]||[0,[]])[1]}
// Text: "oldest,newest,traders,step,mark,open interest,longs seen,shorts seen,part of the stops read (0-1)", then a line per price row:
// "index,longs liquidated,shorts liquidated,stop sells,stop buys,target sells,target buys". Only sums, never who.
export function sum(rows,{coin,step}){const ps=newest(rows,'p'),os=newest(rows,'o');if(!ps.length)return '';const last=ps.reduce((a,b)=>b.t>a.t?b:a),m=last.m.split(',').map(Number),at=names.indexOf(coin)*2,mark=m[at+1]||0,bins=new Map();let long=0,short=0,users=0;
  const add=(px,k,q)=>{if(!(px>0)||mark&&(px<mark*.2||px>mark*3))return;const i=Math.floor(px/step+1e-8),v=bins.get(i)||[0,0,0,0,0,0];v[k]+=q;bins.set(i,v)};
  for(const r of ps){users+=r.users;for(const x of r.d.split(';')){const [c,q,liq]=x.split(',');if(c!==coin)continue;const n=Number(q);if(n>0)long+=n;else short-=n;if(liq)add(Number(liq),n>0?0:1,Math.abs(n))}}
  for(const r of os)for(const x of r.d.split(';')){const [c,type,q,px]=x.split(',');if(c===coin)add(Number(px),(type==='s'?2:4)+(Number(q)>0?1:0),Math.abs(Number(q)))}
  const all=[...ps,...os],head=[Math.min(...all.map(r=>r.t)),Math.max(...all.map(r=>r.t)),users,step,mark,m[at]||0,num(long),num(short),os.length?num(os.length/os[0].n):0].join();
  return [head,...[...bins].sort((a,b)=>a[0]-b[0]).map(([i,v])=>[i,...v.map(q=>q?num(q):'')].join())].join('\n')}

const text=(body,cache,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'}});
export default {async fetch(request,env,ctx){const u=new URL(request.url);if(request.method!=='GET')return text('GET only','no-store',405);
  // only the binding from zafa-book reaches this host name (its cron runs every minute); the public route is zafaterminal.com/api/liq/*
  if(u.hostname==='self'){const r=/^\/run\/(\d+)$/.exec(u.pathname);return r?text(JSON.stringify(await run(env,Number(r[1]))),'no-store'):text('Not found','no-store',404)}
  const c=/^\/api\/liq\/(\w+)$/.exec(u.pathname)?.[1];if(!c||!Object.hasOwn(COINS,c))return text('Not found','no-store',404);
  const key=new Request(u.origin+u.pathname),hit=await caches.default.match(key);if(hit)return hit;
  let rows;try{rows=(await env.DB.prepare('SELECT k,v,i,n,t,users,m,d FROM liq').all()).results}catch{return text('Unavailable','no-store',503)}
  const res=text(sum(rows,COINS[c]),'public, max-age=60');ctx.waitUntil(caches.default.put(key,res.clone()));return res}};
