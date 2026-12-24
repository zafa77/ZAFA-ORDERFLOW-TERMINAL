// Cloudflare Worker for https://zafaterminal.com/api/ctrader/* : cTrader sign-in (OAuth) and the quotes relay.
// Settings of the Worker "zafa-ctrader": CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET (both as secrets). Nothing is stored on the server:
// the cTrader tokens live in one encrypted, HttpOnly cookie in the visitor's browser that page scripts cannot read.
import {Relay} from './relay.mjs';

export const SITE='https://zafaterminal.com';
const BASE='/api/ctrader',CALLBACK=SITE+BASE+'/callback';
const AUTH_URL='https://id.ctrader.com/my/settings/openapi/grantingaccess/',TOKEN_URL='https://openapi.ctrader.com/apps/token';
const HOSTS={demo:'demo.ctraderapi.com',live:'live.ctraderapi.com'};
const SESSION='__Secure-zafa_ct',STATE='__Secure-zafa_ct_state';
const DAY=86400,REFRESH_BEFORE=7*DAY,COOKIE_DAYS=60;

const enc=new TextEncoder(),dec=new TextDecoder();
const b64=u8=>btoa(String.fromCharCode(...u8)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const ready=env=>!!(env.CTRADER_CLIENT_ID&&env.CTRADER_CLIENT_SECRET);

// the cookie key comes from the Client Secret, so changing the secret signs everybody out
async function keyOf(env){const base=await crypto.subtle.importKey('raw',enc.encode(env.CTRADER_CLIENT_SECRET),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('zafa-ctrader'),info:enc.encode('session-cookie-v1')},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
export async function seal(env,data){const iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyOf(env),enc.encode(JSON.stringify(data))));return b64(iv)+'.'+b64(ct)}
export async function unseal(env,text){try{const [iv,ct]=String(text).split('.');return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv)},await keyOf(env),unb64(ct))))}catch{return null}}

const cookies=req=>Object.fromEntries((req.headers.get('Cookie')||'').split(/;\s*/).filter(Boolean).map(c=>{const i=c.indexOf('=');return [c.slice(0,i),c.slice(i+1)]}));
const cookie=(name,value,maxAge,site)=>`${name}=${value}; Path=${BASE}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${site}`;
const HEAD={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json=(body,status=200,set=[])=>{const h=new Headers({...HEAD,'Content-Type':'application/json; charset=utf-8'});for(const c of set)h.append('Set-Cookie',c);return new Response(JSON.stringify(body),{status,headers:h})};
const go=(url,set=[])=>{const h=new Headers({...HEAD,Location:url});for(const c of set)h.append('Set-Cookie',c);return new Response(null,{status:302,headers:h})};
const back=(result,set)=>go(SITE+'/terminal?ct='+result,set);
const clear=()=>cookie(SESSION,'',0,'Strict');

async function token(env,params){
  const u=new URL(TOKEN_URL);for(const [k,v] of Object.entries({...params,client_id:env.CTRADER_CLIENT_ID,client_secret:env.CTRADER_CLIENT_SECRET}))u.searchParams.set(k,v);
  const r=await fetch(u,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)}),d=await r.json().catch(()=>({}));
  const access=d.accessToken||d.access_token,refresh=d.refreshToken||d.refresh_token,life=Number(d.expiresIn||d.expires_in)||30*DAY;
  if(!access)throw Object.assign(Error('token refused'),{code:/^[A-Z_]{2,60}$/.test(d.errorCode)?d.errorCode:'HTTP_'+r.status,definite:r.ok||r.status<500});
  return {a:access,r:refresh||'',e:Math.floor(Date.now()/1000)+life}}
const sessionCookie=async(env,s)=>cookie(SESSION,await seal(env,s),COOKIE_DAYS*DAY,'Strict');
async function sessionOf(req,env){const raw=cookies(req)[SESSION];return raw?await unseal(env,raw):null}
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};

export default {async fetch(req,env){
  const url=new URL(req.url),path=url.pathname.replace(/\/$/,'');
  try{
    if(path===BASE+'/status'&&req.method==='GET'){
      if(!ready(env))return json({configured:false,connected:false});
      const s=await sessionOf(req,env);if(!s)return json({configured:true,connected:false});
      const left=s.e-Date.now()/1000;if(left>REFRESH_BEFORE||!s.r)return left>0?json({configured:true,connected:true}):json({configured:true,connected:false},200,[clear()]);
      try{return json({configured:true,connected:true},200,[await sessionCookie(env,await token(env,{grant_type:'refresh_token',refresh_token:s.r}))])}
      catch(e){return left>0?json({configured:true,connected:true}):json({configured:true,connected:false},200,e.definite?[clear()]:[])}}
    if(path===BASE+'/login'&&req.method==='GET'){
      if(!ready(env))return back('config');const state=b64(crypto.getRandomValues(new Uint8Array(24))),u=new URL(AUTH_URL);
      for(const [k,v] of Object.entries({client_id:env.CTRADER_CLIENT_ID,redirect_uri:CALLBACK,scope:'accounts',product:'web',state}))u.searchParams.set(k,v);
      return go(u.href,[cookie(STATE,state,600,'Lax')])}
    if(path===BASE+'/callback'&&req.method==='GET'){
      const done=cookie(STATE,'',0,'Lax'),want=cookies(req)[STATE],state=url.searchParams.get('state'),code=url.searchParams.get('code');
      if(!ready(env))return back('config',[done]);if(!code)return back('cancelled',[done]);
      // cTrader's documentation does not promise to send "state" back: when it does it must match; without it a sign-in started here in the last 10 minutes is required
      if(!want||(state!==null&&!same(state,want)))return back('expired',[done]);
      try{return back('connected',[done,await sessionCookie(env,await token(env,{grant_type:'authorization_code',code,redirect_uri:CALLBACK}))])}
      catch(e){console.log('cTrader token exchange failed:',e.code||e.name);return back('refused',[done])}}
    if(path===BASE+'/logout'&&req.method==='POST'){if(req.headers.get('Origin')!==SITE)return json({error:'origin'},403);return json({ok:true},200,[clear()])}
    if(path===BASE+'/ws'&&req.method==='GET'){
      if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'websocket expected'},426);
      if(req.headers.get('Origin')!==SITE)return json({error:'origin'},403);
      if(!ready(env))return json({error:'config'},503);
      const s=await sessionOf(req,env);if(!s||s.e<=Date.now()/1000)return json({error:'auth'},401);
      const account=url.searchParams.get('account')||'',key=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s.a))));
      const h=new Headers({Upgrade:'websocket','x-zafa-key':key,'x-zafa-token':s.a,'x-zafa-account':/^\d{1,18}$/.test(account)?account:''});
      return await env.RELAY.get(env.RELAY.idFromName('main')).fetch('https://relay/ws',{headers:h})}
    return json({error:'not found'},404)
  }catch(e){console.log('request failed:',path,e.name);return json({error:'server'},500)}
}};

// One Durable Object holds every relay connection. While it is in use it costs the same for 1 visitor or 100, which keeps the site inside
// Cloudflare's free daily allowance; above a few hundred visitors at once, spread the keys over several names in idFromName().
export class CTraderRelay{
  constructor(ctx,env){this.relay=new Relay({clientId:env.CTRADER_CLIENT_ID,clientSecret:env.CTRADER_CLIENT_SECRET,
    connect:async kind=>{const r=await fetch(`https://${env.CTRADER_TEST_HOST||HOSTS[kind]+':5036'}/`,{headers:{Upgrade:'websocket'}});if(!r.webSocket)throw Error('cTrader refused the connection');r.webSocket.accept();return r.webSocket}})}
  async fetch(req){const [client,server]=Object.values(new WebSocketPair());server.accept();const h=req.headers;
    this.relay.attach(server,{key:h.get('x-zafa-key'),token:h.get('x-zafa-token'),account:h.get('x-zafa-account')||''});
    return new Response(null,{status:101,webSocket:client})}
}
