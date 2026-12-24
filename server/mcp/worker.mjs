// Cloudflare Worker for https://zafaterminal.com/api/mcp : lets a person's Claude app talk to the ZAFA page they have open.
// It only passes messages. Nothing is stored: no key, no robot, no result. The work is done in the page (ai-link.js).
// Claude -> POST /api/mcp (MCP, Streamable HTTP, no sessions) -> Durable Object of that key -> WebSocket -> the open page, and back.
import {TOOLS,GUIDE,INSTRUCTIONS} from './tools.mjs';
const SITE='https://zafaterminal.com',BASE='/api/mcp',MAX_BODY=300000,WAIT=100000;
const VERSIONS=['2025-11-25','2025-06-18','2025-03-26'];
const HEAD={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
const json=(body,status=200,more={})=>new Response(JSON.stringify(body),{status,headers:{...HEAD,...more}});
const KEY=/^zafa_[A-Za-z0-9_-]{43}$/;// 32 random bytes, made in the person's browser
const roomOf=async key=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const fail=(id,code,message,status=200)=>json({jsonrpc:'2.0',id:id??null,error:{code,message}},status);
const said=(text,isError=false)=>({content:[{type:'text',text}],isError});
const keyOf=req=>{const h=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'').trim()||(req.headers.get('x-api-key')||'').trim();return KEY.test(h)?h:null};

// reads the body and stops as soon as it is too long, whatever Content-Length says
async function body(req){if(!req.body)return '';const reader=req.body.getReader(),parts=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BODY){await reader.cancel();return null}parts.push(value)}
  const all=new Uint8Array(size);let at=0;for(const p of parts){all.set(p,at);at+=p.length}return new TextDecoder().decode(all)}

async function rpc(env,m,room){const {id,method,params:p={}}=m;
  const ok=result=>json({jsonrpc:'2.0',id,result});
  switch(method){
    case 'initialize':return ok({protocolVersion:VERSIONS.includes(p?.protocolVersion)?p.protocolVersion:VERSIONS[0],capabilities:{tools:{}},serverInfo:{name:'zafa-terminal',title:'ZAFA Terminal',version:'0.1.0'},instructions:INSTRUCTIONS});
    case 'ping':return ok({});
    case 'tools/list':return ok({tools:TOOLS});
    case 'tools/call':{const tool=TOOLS.find(t=>t.name===p?.name);if(!tool)return fail(id,-32602,'Unknown tool');
      if(tool.name==='robot_guide')return ok(said(GUIDE));
      const args=p.arguments&&typeof p.arguments==='object'&&!Array.isArray(p.arguments)?p.arguments:{};
      const r=await env.ROOM.get(env.ROOM.idFromName(room)).fetch('https://room/call',{method:'POST',body:JSON.stringify({tool:tool.name,args})}),a=await r.json();
      return ok(said(String(a.text),!!a.error))}
    default:return fail(id,-32601,'Method not found')}}

export default {async fetch(req,env){
  const path=new URL(req.url).pathname.replace(/\/$/,''),ip=req.headers.get('CF-Connecting-IP')||'none';
  try{
    if(path===BASE+'/ws'&&req.method==='GET'){
      if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'websocket expected'},426);
      if(req.headers.get('Origin')!==SITE)return json({error:'origin'},403);
      // the key travels as the second subprotocol: a WebSocket from a page cannot send other headers, and an address would end up in logs
      const key=(req.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(s=>s.trim())[1]||'';if(!KEY.test(key))return json({error:'key'},401);
      if(!(await env.PAGES.limit({key:ip})).success)return json({error:'busy'},429);
      return await env.ROOM.get(env.ROOM.idFromName(await roomOf(key))).fetch('https://room/ws',{headers:{Upgrade:'websocket'}})}
    if(path!==BASE)return json({error:'not found'},404);
    const key=keyOf(req);if(!key)return json({jsonrpc:'2.0',id:null,error:{code:-32001,message:'The ZAFA key is missing or wrong. Copy it from the Claude window in ZAFA.'}},401,{'WWW-Authenticate':'Bearer'});
    if(req.method!=='POST')return json({error:'method'},405,{Allow:'POST'});
    const room=await roomOf(key);if(!(await env.CALLS.limit({key:room})).success)return fail(null,-32002,'Too many requests. Wait a minute.',429);
    const v=req.headers.get('MCP-Protocol-Version');if(v&&!VERSIONS.includes(v))return fail(null,-32600,'Unsupported protocol version. Supported: '+VERSIONS.join(', '),400);
    const raw=await body(req);if(raw===null)return fail(null,-32600,'Too large',413);
    let m;try{m=JSON.parse(raw)}catch{return fail(null,-32700,'Parse error',400)}
    if(!m||typeof m!=='object'||Array.isArray(m)||m.jsonrpc!=='2.0')return fail(null,-32600,'Invalid request',400);
    if(typeof m.method!=='string'||m.id===undefined||m.id===null)return new Response(null,{status:202});// notifications and answers need no reply
    return await rpc(env,m,room)
  }catch(e){console.log('request failed:',e.name);return json({error:'server'},500)}
}};

// One object per key. It sleeps between messages while the page stays connected (hibernation), so an open page costs nothing.
export class AiRoom{
  constructor(ctx){this.ctx=ctx;this.wait=new Map();ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'))}
  page(){return this.ctx.getWebSockets().find(w=>w.readyState===1&&!w.deserializeAttachment()?.old)}
  async fetch(req){
    if(new URL(req.url).pathname==='/ws'){
      // the page opened last is the one Claude talks to
      for(const w of this.ctx.getWebSockets()){try{w.serializeAttachment({old:true});w.close(4001,'replaced')}catch{}}
      const [client,server]=Object.values(new WebSocketPair());this.ctx.acceptWebSocket(server);
      return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'zafa-ai'}})}
    const {tool,args}=await req.json(),w=this.page();
    if(!w)return json({error:true,text:'ZAFA is not open. Ask the person to open zafaterminal.com/terminal in the browser where they connected Claude, and to leave the page open.'});
    if(this.wait.size>=4)return json({error:true,text:'ZAFA is still working on earlier requests. Wait for them.'});
    const id=crypto.randomUUID();
    return json(await new Promise(done=>{const timer=setTimeout(()=>this.end(id,{error:true,text:'ZAFA did not answer in time. The page may be asleep: ask the person to bring it to the front.'}),WAIT);
      this.wait.set(id,{done,timer,w});try{w.send(JSON.stringify({id,tool,args}))}catch{this.end(id,{error:true,text:'The connection to ZAFA was lost. Try again.'})}}))}
  end(id,a){const x=this.wait.get(id);if(!x)return;this.wait.delete(id);clearTimeout(x.timer);x.done(a)}
  webSocketMessage(w,data){if(typeof data!=='string'||data.length>200000)return;let m;try{m=JSON.parse(data)}catch{return}if(this.wait.get(m?.id)?.w===w)this.end(m.id,{text:String(m.text),error:!!m.error})}
  gone(w){for(const [id,x] of this.wait)if(x.w===w)this.end(id,{error:true,text:'The ZAFA page was closed or reloaded. Try again when it is open.'})}
  webSocketClose(w,code){this.gone(w);try{w.close(code===1005||code===1006?1000:code)}catch{}}
  webSocketError(w){this.gone(w)}
}
