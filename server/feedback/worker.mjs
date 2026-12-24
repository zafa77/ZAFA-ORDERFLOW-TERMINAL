// Cloudflare Worker for https://zafaterminal.com/api/feedback : private messages from the Community page.
// Stores only what the visitor typed. No name, email address, IP address or browser details.
const SITE='https://zafaterminal.com',PATH='/api/feedback';
export const MODULES=['Platform','ZAFA Academy','Economic Calendar','Home / Community','Other'];
const MAX_BODY=16384,DAY=86400000,DAILY=300,KEEP_DAYS=365;
const ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const text=(v,min,max)=>{if(typeof v!=='string')return null;v=v.trim();return v.length>=min&&v.length<=max?v:null};
export const reference=()=>{let s='';while(s.length<10)for(const b of crypto.getRandomValues(new Uint8Array(16)))if(b<248&&s.length<10)s+=ABC[b%31];return s};

export function check(d){
  if(!d||typeof d!=='object'||Array.isArray(d))return null;
  const title=text(d.title,5,120),message=text(d.message,15,3000),environment=text(d.environment??'',0,100);
  if((d.kind!=='idea'&&d.kind!=='bug')||!MODULES.includes(d.module)||title===null||message===null||environment===null)return null;
  return {kind:d.kind,module:d.module,title,message,environment,lang:d.lang==='ro'?'ro':'en'}}

// reads the body and stops as soon as it is too long, whatever Content-Length says
async function body(req){
  if(!req.body)return '';const reader=req.body.getReader(),parts=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BODY){await reader.cancel();return null}parts.push(value)}
  const all=new Uint8Array(size);let at=0;for(const p of parts){all.set(p,at);at+=p.length}return new TextDecoder().decode(all)}

export default {
  async fetch(req,env){
    try{
      if(new URL(req.url).pathname.replace(/\/$/,'')!==PATH)return json({error:'not found'},404);
      if(req.method!=='POST')return json({error:'method'},405);
      if(req.headers.get('Origin')!==SITE)return json({error:'origin'},403);
      if(!/^application\/json\b/i.test(req.headers.get('Content-Type')||''))return json({error:'type'},415);
      // the address is only the key of a one-minute counter, it is never stored
      if(!(await env.WRITES.limit({key:req.headers.get('CF-Connecting-IP')||'none'})).success)return json({error:'limit'},429);
      const raw=await body(req);if(raw===null)return json({error:'size'},413);
      let d;try{d=JSON.parse(raw)}catch{return json({error:'invalid'},400)}
      if(d?.trap)return json({error:'invalid'},400);
      const m=check(d);if(!m)return json({error:'invalid'},400);
      const now=Date.now(),today=await env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE created>?').bind(now-DAY).first();
      if(today.n>=DAILY)return json({error:'limit'},429);
      const ref=reference();
      await env.DB.prepare('INSERT INTO messages(ref,created,kind,module,title,message,environment,lang) VALUES(?,?,?,?,?,?,?,?)').bind(ref,now,m.kind,m.module,m.title,m.message,m.environment,m.lang).run();
      return json({ok:true,ref},201)
    }catch(e){console.log('feedback failed:',e.name);return json({error:'server'},500)}
  },
  // once a day: messages older than a year are deleted
  async scheduled(_event,env){await env.DB.prepare('DELETE FROM messages WHERE created<?').bind(Date.now()-KEEP_DAYS*DAY).run()}
};
