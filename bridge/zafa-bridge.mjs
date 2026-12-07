#!/usr/bin/env node
// ZAFA Bridge — local connector between the ZAFA terminal and Rithmic R|Protocol.
// Usage: node bridge/zafa-bridge.mjs --kit "<path to your R|Protocol kit>/proto" [--port 8770] [--gateway wss://...] [--log session.jsonl] [--approved]
// Binds 127.0.0.1 only. Credentials are typed in the local terminal, kept in memory for the login call only, never logged.
import http from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,existsSync,statSync,mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {resolve,dirname,extname,join,sep} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {loadProtoDir} from './proto.mjs';
import {checkSchema,listSystems,RithmicSession} from './rithmic.mjs';
import {FUTURES,LiveGuard,cleanLiveRules,rootOf} from './guard.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const TEST_GATEWAY='wss://rituz00100.rithmic.com:443';
// Systems usable before Rithmic approves the app. Anything else (e.g. LucidTrading) needs --approved.
export const TEST_SYSTEMS=/^Rithmic (Test|Paper Trading)$/i;

export function parseArgs(argv){
  const o={port:8770,gateway:TEST_GATEWAY,appName:'ZAFA Terminal',appVersion:'0.1.0',kit:process.env.ZAFA_RITHMIC_KIT||null,approved:false,log:null,logMd:false};
  for(let i=0;i<argv.length;i++){const k=argv[i],v=argv[i+1];
    if(k==='--kit'){o.kit=v;i++}else if(k==='--port'){o.port=Number(v);i++}else if(k==='--gateway'){o.gateway=v;i++}
    else if(k==='--app-name'){o.appName=v;i++}else if(k==='--app-version'){o.appVersion=v;i++}else if(k==='--log'){o.log=v;i++}else if(k==='--log-md')o.logMd=true;else if(k==='--approved')o.approved=true;else if(k==='--help'||k==='-h')o.help=true}
  if(!Number.isInteger(o.port)||o.port<1024||o.port>65535)throw Error('--port must be 1024-65535');
  if(!/^wss:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(o.gateway))throw Error('--gateway must be a wss:// address');
  return o;
}

// ---------------------------------------------------------------- static files with an injected token and CSP
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'};
const DENY=/^(bridge|scripts|supabase|node_modules|dist|qa-results)(\/|$)|(^|\/)\./;

export function transformHtml(html,{port,token}){
  const origin=`ws://127.0.0.1:${port}`;
  let out=html.replace(/(<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*?connect-src\s)/i,`$1${origin} `);
  if(out===html&&/Content-Security-Policy/i.test(html))out=html.replace(/(<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*?)(")/i,`$1; connect-src 'self' ${origin}$2`);
  return out.replace(/<head>/i,`<head><meta name="zafa-bridge" content="${token}" data-port="${port}">`);
}

export function resolveStatic(urlPath){
  let p;try{p=decodeURIComponent(urlPath.split('?')[0])}catch{return null}
  if(p==='/'||p==='')p='/terminal.html';
  const rel=p.replace(/^\/+/,'');if(!rel||DENY.test(rel)||rel.includes('\0'))return null;
  const full=resolve(ROOT,rel);if(!full.startsWith(ROOT+sep))return null;
  if(!TYPES[extname(full).toLowerCase()])return null;
  return full;
}

// ---------------------------------------------------------------- minimal WebSocket server (RFC 6455, text frames)
const GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
class Conn{
  constructor(sock,onText){this.sock=sock;this.onText=onText;this.buf=Buffer.alloc(0);this.parts=[];this.open=true;
    sock.on('data',d=>{this.buf=Buffer.concat([this.buf,d]);if(this.buf.length>2*1024*1024){this.close(1009);return}try{this.parse()}catch{this.close(1002)}});
    sock.on('close',()=>{this.open=false;this.onClose?.()});sock.on('error',()=>{this.open=false})}
  parse(){
    while(this.buf.length>=2){
      const b0=this.buf[0],b1=this.buf[1],fin=!!(b0&128),op=b0&15,masked=!!(b1&128);let len=b1&127,off=2;
      if(!masked){this.close(1002);return}
      if(len===126){if(this.buf.length<4)return;len=this.buf.readUInt16BE(2);off=4}else if(len===127){if(this.buf.length<10)return;const big=this.buf.readBigUInt64BE(2);if(big>1048576n){this.close(1009);return}len=Number(big);off=10}
      if(this.buf.length<off+4+len)return;
      const mask=this.buf.subarray(off,off+4),data=Buffer.from(this.buf.subarray(off+4,off+4+len));for(let i=0;i<data.length;i++)data[i]^=mask[i&3];
      this.buf=this.buf.subarray(off+4+len);
      if(op===8){this.close(1000);return}if(op===9){this.frame(10,data);continue}if(op===10)continue;
      if(op===1||op===0){this.parts.push(data);if(fin){const text=Buffer.concat(this.parts).toString('utf8');this.parts=[];this.onText(text)}}
      else{this.close(1003);return}
    }
  }
  frame(op,payload){if(!this.open)return;const n=payload.length;const head=n<126?Buffer.from([128|op,n]):n<65536?Buffer.from([128|op,126,n>>8,n&255]):(()=>{const h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2);return h})();this.sock.write(Buffer.concat([head,payload]))}
  send(obj){this.frame(1,Buffer.from(JSON.stringify(obj)))}
  close(code=1000){if(!this.open)return;try{const b=Buffer.alloc(2);b.writeUInt16BE(code);this.frame(8,b)}catch{}this.open=false;this.sock.end()}
}
const safeEq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)};

// ---------------------------------------------------------------- bridge
export function createBridge(opts,{schema,Session=RithmicSession,systems=listSystems,stateFile=join(homedir(),'.zafa-bridge','guard.json'),now=()=>Date.now(),log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)}={}){
  const token=opts.token||randomBytes(24).toString('hex');
  const hosts=new Set([`127.0.0.1:${opts.port}`,`localhost:${opts.port}`]),origins=new Set([`http://127.0.0.1:${opts.port}`,`http://localhost:${opts.port}`]);
  const clients=new Set();const last=new Map();let session=null;
  // guard state per account (no secrets: rules, peak, lock)
  let stored={rules:null,accounts:{}};try{if(stateFile&&existsSync(stateFile))stored=JSON.parse(readFileSync(stateFile,'utf8'))||stored}catch{}
  const guards=new Map();
  const guard=acct=>{if(!guards.has(acct))guards.set(acct,new LiveGuard({rules:stored.rules,state:stored.accounts?.[acct],now}));return guards.get(acct)};
  const persist=()=>{if(!stateFile)return;try{mkdirSync(dirname(stateFile),{recursive:true});const accounts={};for(const [k,g] of guards)accounts[k]=g.s;stored={rules:[...guards.values()][0]?.rules||stored.rules,accounts:{...stored.accounts,...accounts}};writeFileSync(stateFile,JSON.stringify(stored,null,1))}catch(e){log('guard state not saved:',e.message)}};
  const broadcast=(ev,data)=>{for(const c of clients)if(c.open)c.send({ev,data})};
  // session log for Rithmic support / conformance: every request and response, with user and password redacted
  const MD=new Set(['LastTrade','BestBidOffer','OrderBook']),SECRET=new Set(['password','user']);
  const trace=(plant,dir,name,msg)=>{if(!opts.log||(!opts.logMd&&MD.has(name)))return;
    try{const f={};for(const [k,v] of Object.entries(msg||{}))f[k]=SECRET.has(k)?'***':typeof v==='bigint'?v.toString():v;
      appendFileSync(opts.log,JSON.stringify({t:new Date(now()).toISOString(),plant,dir,msg:name,...f})+'\n')}catch(e){log('session log not written:',e.message)}};

  function wire(s){
    s.on('trade',t=>{last.set(t.symbol,{p:t.p,t:now()});broadcast('trade',t)});
    s.on('bbo',b=>{const l=last.get(b.symbol);if(l)l.t=now();else if(b.bid>0&&b.ask>0)last.set(b.symbol,{p:(b.bid+b.ask)/2,t:now()});broadcast('bbo',b)});
    s.on('book',b=>{const l=last.get(b.symbol);if(l)l.t=now();broadcast('book',b)});
    s.on('order',o=>broadcast('order',o));s.on('fill',f=>{log('fill',f.side,f.qty,f.symbol,'@',f.price);broadcast('fill',f)});
    s.on('reject',r=>{log('reject',r.symbol,r.text);broadcast('reject',r)});
    s.on('position',p=>broadcast('position',p));
    s.on('pnl',p=>{broadcast('pnl',p);const g=guard(p.account),lk=g.observe(p);if(lk){log('RISK LOCK',p.account,lk.reason);persist();flattenAll(p.account,'risk lock').catch(e=>log('flatten failed:',e.message));broadcast('lock',{account:p.account,lock:lk})}});
    s.on('accounts',a=>broadcast('accounts',a));s.on('status',st=>{log('status',st.state,st.plant||'',st.attempt?'attempt '+st.attempt:'');broadcast('status',st);if(session===s&&['logged-out','lost','forced-logout'].includes(st.state))session=null});
    s.on('log',m=>log(m));s.on('trace',trace);
  }
  async function flattenAll(account,why){
    if(!session)return;log('flatten all',account,why);
    await session.cancelAll({account}).catch(e=>log('cancel all failed:',e.message));
    for(const p of session.positions.values())if(p.account===account&&p.qty)await session.exitPosition({account,symbol:p.symbol,exchange:p.exchange}).catch(e=>log('exit failed:',e.message));
  }
  const need=()=>{if(!session?.connected)throw Error('Nu ești conectat la Rithmic.');return session};
  const positionOf=(account,symbol)=>{for(const p of session.positions.values())if(p.account===account&&p.symbol===symbol)return p.qty;return 0};
  const workingQty=(account,symbol,side)=>{let n=0;for(const o of session.orders.values())if(o.working&&o.account===account&&o.symbol===symbol&&o.side===side)n+=Math.max(0,(o.qty||0)-(o.filled||0));return n};
  const guardView=a=>{const g=guard(a);return {account:a,rules:g.rules,lock:g.s.lock,threshold:Number.isFinite(g.threshold())?g.threshold():null,peak:g.s.peak}};

  const ops={
    async hello(){return {gateway:opts.gateway,app:opts.appName,approved:!!opts.approved,reconnecting:!!session?.reconnecting,contracts:Object.entries(FUTURES).map(([root,f])=>({root,...f})),connected:!!session?.connected,snapshot:session?.connected?{...session.snapshot(),guards:session.accounts.map(a=>guardView(a.id))}:null}},
    async systems(){return await systems(schema,opts.gateway)},
    async login(m){
      const user=String(m.user||''),system=String(m.system||''),keep=m.keep===true;let password=String(m.password||'');m.password=null;
      if(!opts.approved&&!TEST_SYSTEMS.test(system)){password=null;throw Error('Production systems ('+system+') need Rithmic approval first. After approval, start the bridge with --approved, the approved --app-name and the --gateway Rithmic gives you.')}
      if(session?.connected||session?.reconnecting){password=null;throw Error('Ești deja conectat.')}
      const s=new Session({schema,url:opts.gateway,appName:opts.appName,appVersion:opts.appVersion});wire(s);
      try{log('login',system,keep?'(auto-reconnect on; credentials kept in memory only, never logged)':'(credentials not logged)');const snap=await s.login({user,password,system,keep});session=s;broadcast('status',{state:'logged-in',system,autoReconnect:keep});
        return {...snap,guards:snap.accounts.map(a=>guardView(a.id))}}
      catch(e){s.removeAllListeners();const msg=String(e.message);throw Error(password?msg.split(password).join('***'):msg)}
      finally{password=null}
    },
    async logout(){if(session){const s=session;session=null;await s.logout()}return true},
    async subscribe(m){const s=need(),root=rootOf(m.root);if(!root)throw Error('Contract necunoscut.');const f=FUTURES[root];const c=await s.resolveContract(root,f.exchange,f.months);await s.subscribe(c.symbol,c.exchange);return {...c,root,tick:f.tick,pv:f.pv,name:f.name}},
    async unsubscribe(m){await need().unsubscribe(String(m.symbol),String(m.exchange));return true},
    async bars(m){const s=need(),min=Math.max(1,Math.min(1440,Math.floor(Number(m.minutes)||1))),to=Math.floor(Number(m.to)||now()/1000),from=Math.floor(Number(m.from)||to-min*60*600);return await s.bars(String(m.symbol),String(m.exchange),min,from,to)},
    async rules(m){const a=String(m.account);const g=guard(a);if(g.s.lock)throw Error('Regulile nu pot fi schimbate cât timp contul e blocat.');g.setRules(cleanLiveRules({...g.rules,...m.rules}));for(const x of guards.values())if(x!==g&&!x.s.lock)x.setRules(g.rules);persist();return guardView(a)},
    async guard(m){return guardView(String(m.account))},
    async unlock(m){const g=guard(String(m.account));const okk=g.unlock();persist();if(!okk)throw Error('Blocajul rămâne până la următoarea zi de tranzacționare (18:00 New York), iar cel de drawdown nu se ridică.');return guardView(String(m.account))},
    async order(m){
      const s=need(),account=String(m.account),symbol=String(m.symbol),exchange=String(m.exchange);
      const o={symbol,side:m.side,type:m.type,qty:Number(m.qty),price:m.price!=null?Number(m.price):undefined,sl:m.sl!=null?Number(m.sl):undefined,tp:m.tp!=null?Number(m.tp):undefined};
      if(o.type==='market')delete o.price;
      const g=guard(account),err=g.check(o,{last:last.get(symbol),position:positionOf(account,symbol),working:workingQty(account,symbol,o.side),acct:s.pnl.get(account)});
      if(err){log('blocked by guard:',err);throw Error(err)}
      const ref=o.type==='market'?last.get(symbol).p:o.price;
      log('order',o.side,o.qty,symbol,o.type,o.price??'',o.sl?'SL '+o.sl:'',o.tp?'TP '+o.tp:'');
      if(o.sl!=null||o.tp!=null)return await s.bracketOrder({account,symbol,exchange,side:o.side,type:o.type,qty:o.qty,price:o.price,stopTicks:o.sl!=null?g.ticks(symbol,ref,o.sl):0,targetTicks:o.tp!=null?g.ticks(symbol,ref,o.tp):0,tag:'zafa'});
      return await s.newOrder({account,symbol,exchange,side:o.side,type:o.type,qty:o.qty,price:o.price,tag:'zafa'});
    },
    async modify(m){const s=need(),account=String(m.account),o=s.orders.get(String(m.basket));if(!o)throw Error('Ordin necunoscut.');const price=Number(m.price),spec=FUTURES[rootOf(o.symbol)],l=last.get(o.symbol);
      if(!(price>0)||!spec||Math.abs(price/spec.tick-Math.round(price/spec.tick))>1e-6)throw Error('Preț invalid pentru tick-ul contractului.');
      if(!l||Math.abs(price-l.p)/l.p*100>guard(account).rules.maxDeviationPct)throw Error('Preț prea departe de piață.');
      log('modify',o.basket,price);await s.modify({account,basket:o.basket,price});return true},
    async cancel(m){log('cancel',m.basket);await need().cancel({account:String(m.account),basket:String(m.basket)});return true},
    async cancelAll(m){log('cancel all');await need().cancelAll({account:String(m.account)});return true},
    async flatten(m){const s=need(),account=String(m.account);if(m.symbol){log('flatten',m.symbol);await s.cancelAll({account}).catch(()=>{});await s.exitPosition({account,symbol:String(m.symbol),exchange:String(m.exchange)})}else await flattenAll(account,'manual');return true},
    async kill(m){const account=String(m.account);const lk=guard(account).lock('kill','STOP TOTAL · reia la 18:00 New York');persist();await flattenAll(account,'STOP TOTAL');broadcast('lock',{account,lock:lk});return guardView(account)}
  };

  async function handle(conn,text){
    let m;try{m=JSON.parse(text)}catch{return}
    if(!m||typeof m!=='object'||typeof m.op!=='string'||!Object.hasOwn(ops,m.op)){conn.send({id:m?.id,ok:false,error:'unknown op'});return}
    try{const result=await ops[m.op](m);conn.send({id:m.id,ok:true,result})}
    catch(e){conn.send({id:m.id,ok:false,error:String(e?.message||e).slice(0,300)})}
  }

  const server=http.createServer((req,res)=>{
    const sec={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'};
    if(!hosts.has(req.headers.host||'')){res.writeHead(421,sec);res.end('wrong host');return}
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,sec);res.end();return}
    const file=resolveStatic(req.url||'/');
    if(!file||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404,sec);res.end('not found');return}
    const ext=extname(file).toLowerCase();let body=readFileSync(file);
    if(ext==='.html')body=Buffer.from(transformHtml(body.toString('utf8'),{port:opts.port,token}));
    res.writeHead(200,{...sec,'Content-Type':TYPES[ext]});res.end(req.method==='HEAD'?undefined:body);
  });
  server.on('upgrade',(req,sock)=>{
    const deny=code=>{sock.end(`HTTP/1.1 ${code} Forbidden\r\nConnection: close\r\n\r\n`)};
    if(!hosts.has(req.headers.host||'')||!origins.has(req.headers.origin||'')||(req.url||'').split('?')[0]!=='/bridge')return deny(403);
    const protos=String(req.headers['sec-websocket-protocol']||'').split(',').map(x=>x.trim());
    const tok=protos.find(p=>p.startsWith('tok.'));if(!protos.includes('zafa.v1')||!tok||!safeEq(tok.slice(4),token))return deny(403);
    const key=req.headers['sec-websocket-key'];if(!key)return deny(400);
    const accept=createHash('sha1').update(key+GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: zafa.v1\r\n\r\n`);
    const conn=new Conn(sock,t=>handle(conn,t));clients.add(conn);conn.onClose=()=>clients.delete(conn);
  });
  return {server,token,ops,clients,get session(){return session},guard,last,
    listen(){return new Promise(r=>server.listen(opts.port,'127.0.0.1',()=>r(this)))},
    async close(){for(const c of clients)c.close();if(session)await session.logout().catch(()=>{});await new Promise(r=>server.close(r))}};
}

// ---------------------------------------------------------------- CLI
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let opts;try{opts=parseArgs(process.argv.slice(2))}catch(e){console.error(e.message);process.exit(2)}
  if(opts.help||!opts.kit){console.log('ZAFA Bridge\n  node bridge/zafa-bridge.mjs --kit "<R|Protocol kit>/proto" [--port 8770] [--gateway wss://rituz00100.rithmic.com:443] [--app-name "ZAFA Terminal"]\n    [--log session.jsonl]  write every Rithmic request/response (user and password redacted); add --log-md for market data too\n    [--approved]           allow production systems, only after Rithmic has approved the app\n  The kit stays on your computer; it is not part of this repository.');process.exit(opts.help?0:2)}
  let schema;try{schema=loadProtoDir(resolve(opts.kit));checkSchema(schema)}catch(e){console.error('Kit error:',e.message);process.exit(2)}
  const b=createBridge(opts,{schema});await b.listen();
  console.log(`\nZAFA Bridge started · gateway ${opts.gateway} · app "${opts.appName}" ${opts.appVersion}${opts.approved?' · production allowed':' · test systems only'}${opts.log?' · session log '+opts.log:''}\nOpen the local terminal: http://127.0.0.1:${opts.port}/terminal.html\n(This computer only. Ctrl+C stops the bridge and logs out.)\n`);
  const stop=async()=>{console.log('\nstopping…');await b.close();process.exit(0)};process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
