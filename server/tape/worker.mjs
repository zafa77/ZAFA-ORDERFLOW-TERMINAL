// zafa-tape: records the public Hyperliquid trades of XYZ100 minute by minute and serves them to the terminal. See README.md.
const COIN='xyz:XYZ100',MIN=60000,BLOCK=6*3600000,KEEP=60*86400000,RELEASE='https://github.com/zafa77/ZAFA-ORDERFLOW-TERMINAL/releases/download/tape-xyz100/';

// One minute as text: "dt,dp,size[,count]" joined with ";". dt = ms since the row before (the first: since the minute start), dp = price change
// (the first: the price), size below zero = sell. Executions with the same ms, price and side are one row.
export function encode(rows,start){let t=start,p=0;const out=[];for(const r of merge(rows)){out.push((r.t-t)+','+num(r.p-p)+','+(r.side==='sell'?'-':'')+num(r.q)+(r.n>1?','+r.n:''));t=r.t;p=r.p}return out.join(';')}
const num=x=>String(Number(x.toFixed(6)));
function merge(rows){const out=[];for(const r of rows){const l=out.at(-1);if(l&&l.t===r.t&&l.p===r.p&&l.side===r.side){l.q+=r.q;l.n++}else out.push({...r,n:1})}return out}

// The trades of the whole minute that starts at `start`. Runs from the cron tick one minute earlier, so every minute has exactly one owner.
export async function record(env,start,{open=connect,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
  const seen=new Set(),rows=[],end=start+MIN;let ws=null,ready=0,drops=0;
  const take=d=>{for(const x of d){const t=Number(x.time);if(x.coin!==COIN||t<start||t>=end||seen.has(x.tid+':'+t))continue;const p=Number(x.px),q=Number(x.sz);if(!(p>0&&q>0)||x.side!=='A'&&x.side!=='B')continue;seen.add(x.tid+':'+t);rows.push({t,p,q,side:x.side==='B'?'buy':'sell'})}};
  const dial=async()=>{const s=await open();s.addEventListener('message',e=>{if(typeof e.data!=='string'||!e.data.startsWith('{"channel":"trades"'))return;try{take(JSON.parse(e.data).data)}catch{}});
    const lost=()=>{if(ws===s){ws=null;if(now()<end)drops++}};s.addEventListener('close',lost);s.addEventListener('error',lost);s.send(JSON.stringify({method:'subscribe',subscription:{type:'trades',coin:COIN}}));ws=s;ready||=now()};
  while(now()<end+2500){if(!ws)try{await dial()}catch{}else try{ws.send('{"method":"ping"}')}catch{ws=null}await sleep(Math.max(50,Math.min(ws?20000:1500,end+2500-now())))}
  try{const s=ws;ws=null;s?.close(1000)}catch{}
  if(!ready)return null;
  // sort keeps the order of arrival inside a millisecond
  rows.sort((a,b)=>a.t-b.t);const whole=ready<=start&&!drops?1:0;
  await env.DB.prepare('INSERT OR REPLACE INTO tape(m,n,whole,d) VALUES(?,?,?,?)').bind(start,rows.length,whole,encode(rows,start)).run();
  return {n:rows.length,whole}}
async function connect(){const r=await fetch('https://api.hyperliquid.xyz/ws',{headers:{Upgrade:'websocket'}});if(!r.webSocket)throw Error('no socket '+r.status);r.webSocket.accept();return r.webSocket}

const text=(body,cache,status=200)=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':'*'}});
// Six hours of recorded minutes, one line each: "minute start|whole|rows"
async function block(env,b){const {results}=await env.DB.prepare("SELECT group_concat(m||'|'||whole||'|'||d,char(10)) x FROM (SELECT m,whole,d FROM tape WHERE m>=? AND m<? ORDER BY m) GROUP BY m/3600000 ORDER BY m/3600000").bind(b*BLOCK,(b+1)*BLOCK).all();return results.map(r=>r.x).join('\n')}

export default {
  async scheduled(event,env,ctx){const start=Math.floor(event.scheduledTime/MIN)*MIN+MIN;await record(env,start);if(new Date(start).getUTCHours()===3&&new Date(start).getUTCMinutes()===20)await env.DB.prepare('DELETE FROM tape WHERE m<?').bind(start-KEEP).run()},
  async fetch(request,env,ctx){const u=new URL(request.url),path=u.pathname.replace(/^\/api\/tape\/xyz100\//,'');if(request.method!=='GET')return text('GET only','no-store',405);
    let make,cache;const now=Date.now(),b=/^block\/(\d{1,8})$/.exec(path),day=/^day\/(20\d\d-\d\d-\d\d)$/.exec(path);
    if(b){const n=Number(b[1]);if(n*BLOCK>now||n*BLOCK<now-KEEP-BLOCK)return text('','public, max-age=300',404);const done=(n+1)*BLOCK+180000<now;cache=done?'public, max-age=86400':'public, max-age=15';make=()=>block(env,n)}
    else if(day||path==='days'){cache=day?'public, max-age=86400':'public, max-age=900';make=async()=>{const r=await fetch(RELEASE+(day?day[1]+'.txt':'days.txt'),{headers:{'User-Agent':'zafa-tape'}});return r.ok?r.body:null}}
    else return text('Not found','no-store',404);
    // the cache key drops the query, so that nobody can force a new read
    const key=new Request(u.origin+u.pathname),hit=await caches.default.match(key);if(hit)return hit;
    let body;try{body=await make()}catch{return text('Unavailable','no-store',503)}if(body===null)return text('Not found','public, max-age=60',404);
    const res=text(body,cache);ctx.waitUntil(caches.default.put(key,res.clone()));return res}};
