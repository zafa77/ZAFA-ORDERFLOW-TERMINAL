// Cloudflare Worker for https://zafaterminal.com/api/game/* : leaderboard rounds of the home page game and the leaderboard itself.
// Bindings: DB (D1 database, schema.sql), GAME_SECRET (random, signs results), ROUNDS and WRITES (rate limits per visitor), TABLE (Durable Object GameTable, runs the rounds).
import {startRound} from './round.mjs';
import {checkName} from './names.mjs';
const SITE='https://zafaterminal.com',BASE='/api/game',DAY=864e5,TOKEN_MS=15*60e3,KEEP_MS=365*DAY,TOP=10,CACHE=SITE+BASE+'/board';
const HEAD={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:HEAD});
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const HEX64=/^[0-9a-f]{64}$/;
export const week=t=>Math.floor((t/DAY+3)/7); // weeks start on Monday, 00:00 UTC
const ownerOf=async key=>hex(await crypto.subtle.digest('SHA-256',enc.encode(key)));
const hmac=(env,use)=>crypto.subtle.importKey('raw',enc.encode(env.GAME_SECRET),{name:'HMAC',hash:'SHA-256'},false,[use]);
// a signed result belongs to one player key, so it cannot be sent under several names
export async function sign(env,r){const body=btoa(JSON.stringify(r));return body+'.'+hex(await crypto.subtle.sign('HMAC',await hmac(env,'sign'),enc.encode(body)))}
export async function verify(env,token){const [body,sig]=String(token).split('.');if(!body||!HEX64.test(sig||''))return null;
  if(!await crypto.subtle.verify('HMAC',await hmac(env,'verify'),Uint8Array.from(sig.match(/../g),x=>parseInt(x,16)),enc.encode(body)))return null;try{return JSON.parse(atob(body))}catch{return null}}

async function readBoard(env){
  const [w,a]=await env.DB.batch([
    env.DB.prepare('SELECT name n,wbest s,whold h FROM players WHERE week=? AND hidden=0 ORDER BY wbest DESC,wat LIMIT ?').bind(week(Date.now()),TOP),
    env.DB.prepare('SELECT name n,best s,hold h FROM players WHERE hidden=0 ORDER BY best DESC,at LIMIT ?').bind(TOP)]);
  return {week:w.results,all:a.results}}
async function board(env,fresh){const c=caches.default;if(!fresh){const hit=await c.match(CACHE);if(hit)return json(await hit.json())}
  const b=await readBoard(env);await c.put(CACHE,new Response(JSON.stringify(b),{headers:{'Content-Type':'application/json','Cache-Control':'max-age=30'}}));return json(b)}

async function submit(env,o){
  const r=await verify(env,o.token),key=String(o.key||''),now=Date.now();
  if(!r||!HEX64.test(key)||r.o!==await ownerOf(key))return json({error:'result'},400);
  if(now-r.t>TOKEN_MS)return json({error:'late'},400);
  if(r.s<=0)return json({error:'profit'},400);
  const n=checkName(o.name);if(n.error)return json({error:n.error},400);
  const taken=await env.DB.prepare('SELECT owner FROM players WHERE name_key=?').bind(n.key).first();if(taken&&taken.owner!==r.o)return json({error:'taken'},409);
  try{await env.DB.batch([
    env.DB.prepare('DELETE FROM players WHERE seen<?').bind(now-KEEP_MS),
    env.DB.prepare(`INSERT INTO players(owner,name,name_key,best,hold,at,week,wbest,whold,wat,seen) VALUES(?1,?2,?3,?4,?5,?6,?7,?4,?5,?6,?8)
      ON CONFLICT(owner) DO UPDATE SET name=excluded.name,name_key=excluded.name_key,seen=excluded.seen,
      hold=iif(excluded.best>best,excluded.hold,hold),at=iif(excluded.best>best,excluded.at,at),best=max(best,excluded.best),
      whold=iif(excluded.week>week OR(excluded.week=week AND excluded.wbest>wbest),excluded.whold,whold),wat=iif(excluded.week>week OR(excluded.week=week AND excluded.wbest>wbest),excluded.wat,wat),
      wbest=iif(excluded.week>week,excluded.wbest,iif(excluded.week=week,max(wbest,excluded.wbest),wbest)),week=max(week,excluded.week)`).bind(r.o,n.name,n.key,r.s,r.h,r.t,week(r.t),now)])}
  catch(e){if(/UNIQUE/i.test(e.message))return json({error:'taken'},409);throw e}
  const b=await (await board(env,true)).json();return json({ok:true,name:n.name,board:b})}

async function remove(env,o){const key=String(o.key||'');if(!HEX64.test(key))return json({error:'key'},400);
  await env.DB.prepare('DELETE FROM players WHERE owner=?').bind(await ownerOf(key)).run();return json({ok:true,board:await (await board(env,true)).json()})}

// a refusal the page can read: a failed upgrade would not tell it why
function refuse(code,why){const [client,ws]=Object.values(new WebSocketPair());ws.accept();ws.close(code,why);return new Response(null,{status:101,webSocket:client})}

function play(env,owner,over){
  const [client,ws]=Object.values(new WebSocketPair());ws.accept();let open=true;const left=()=>{if(open){open=false;over()}};
  const shut=(code,why)=>{try{ws.close(code,why)}catch{}left()},send=o=>{try{ws.send(JSON.stringify(o))}catch{round.end();left()}};
  const round=startRound({send,stop:why=>shut(1008,why),
    finish:async({score,hold})=>{try{send({end:{s:score,h:hold,token:await sign(env,{o:owner,s:score,h:hold,t:Date.now()})}});shut(1000,'done')}catch{shut(1011,'server')}}});
  setTimeout(()=>{if(!round.started){round.end();shut(1008,'idle')}},10000);
  ws.addEventListener('message',e=>round.order(e.data));ws.addEventListener('close',()=>{round.end();shut(1000,'')});ws.addEventListener('error',()=>{round.end();left()});
  return new Response(null,{status:101,webSocket:client})}

export default {async fetch(req,env){
  const url=new URL(req.url),path=url.pathname,ip=req.headers.get('CF-Connecting-IP')||'?';
  try{
    if(path===BASE+'/board'&&req.method==='GET')return await board(env);
    if(req.headers.get('Origin')!==SITE)return json({error:'origin'},403);
    if(path===BASE+'/round'&&req.method==='GET'){
      if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'websocket expected'},426);
      const owner=url.searchParams.get('o')||'';if(!HEX64.test(owner))return json({error:'key'},400);
      if(!(await env.ROUNDS.limit({key:ip})).success)return refuse(4029,'busy');
      return await env.TABLE.get(env.TABLE.idFromName('main')).fetch('https://table/?o='+owner,{headers:{Upgrade:'websocket'}})}
    if(req.method==='POST'&&(path===BASE+'/submit'||path===BASE+'/remove')){
      if(!(await env.WRITES.limit({key:ip})).success)return json({error:'busy'},429);
      const text=await req.text();if(text.length>2000)return json({error:'size'},413);let o;try{o=JSON.parse(text)}catch{}if(!o||typeof o!=='object')return json({error:'json'},400);
      return await (path===BASE+'/submit'?submit:remove)(env,o)}
    return json({error:'not found'},404)
  }catch(e){console.log('request failed:',path,e.name);return json({error:'server'},500)}
}};

// One Durable Object runs every round. A round of 200 timed messages needs more than the 10 ms of processor time that a plain Worker gets on the
// free plan. An object is charged for the time it is awake, the same for 1 round or 40 at once, out of a daily allowance shared with the cTrader
// relay: the game stops at BUDGET_S awake seconds a day (0.128 GB x 12,000 s = 1,500 of 13,000 GB-s).
const BUDGET_S=12000,SEATS=40,TAIL_S=10;
export class GameTable{
  constructor(ctx,env){this.ctx=ctx;this.env=env;this.busy=0;this.since=0}
  async fetch(req){const day='day:'+Math.floor(Date.now()/DAY),used=await this.ctx.storage.get(day)||0,now=Date.now();
    if(this.busy>=SEATS||used+(this.busy?(now-this.since)/1000:0)>=BUDGET_S)return refuse(4003,'full');
    if(!this.busy++)this.since=now;
    return play(this.env,new URL(req.url).searchParams.get('o'),()=>{if(--this.busy)return;const spent=(Date.now()-this.since)/1000+TAIL_S;
      this.ctx.waitUntil((async()=>{const had=await this.ctx.storage.get(day);if(had===undefined)await this.ctx.storage.deleteAll();await this.ctx.storage.put(day,(had||0)+spent)})())})}
}
