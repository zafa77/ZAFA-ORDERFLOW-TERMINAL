#!/usr/bin/env node
// ZAFA Bridge — local connector between the ZAFA terminal and Rithmic R|Protocol.
// Usage: node bridge/zafa-bridge.mjs --kit "<path to your R|Protocol kit>/proto" [--port 8770] [--gateway wss://...] [--log session.jsonl] [--approved] [--ctrader-live]
//        cTrader only (CFDs, no Rithmic kit): node bridge/zafa-bridge.mjs --ctrader
// Binds 127.0.0.1 only. Credentials are typed in the local terminal, kept in memory for the login call only, never logged.
import http from 'node:http';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,existsSync,statSync,mkdirSync,writeFileSync,appendFileSync} from 'node:fs';
import {resolve,dirname,extname,join,sep} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {loadProtoDir} from './proto.mjs';
import {checkSchema,missingFields,listSystems,RithmicSession} from './rithmic.mjs';
import {FUTURES,LiveGuard,cleanLiveRules,rootOf} from './guard.mjs';
import {CTraderSession} from './ctrader.mjs';
import {createIcebergDetector} from './iceberg.mjs';
import {createVault,defaultPath} from './vault.mjs';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const TEST_GATEWAY='wss://rituz00100.rithmic.com:443';
// Systems usable before Rithmic approves the app. Anything else (e.g. LucidTrading) needs --approved.
export const TEST_SYSTEMS=/^Rithmic (Test|Paper Trading)$/i;

export function parseArgs(argv){
  const o={port:8770,gateway:TEST_GATEWAY,appName:'anza:ZAFA Terminal',appVersion:'0.1.0',kit:process.env.ZAFA_RITHMIC_KIT||null,approved:false,log:null,logMd:false,ctrader:false,ctraderLive:false};
  for(let i=0;i<argv.length;i++){const k=argv[i],v=argv[i+1];
    if(k==='--kit'){o.kit=v;i++}else if(k==='--port'){o.port=Number(v);i++}else if(k==='--gateway'){o.gateway=v;i++}
    else if(k==='--app-name'){o.appName=v;i++}else if(k==='--app-version'){o.appVersion=v;i++}else if(k==='--log'){o.log=v;i++}else if(k==='--log-md')o.logMd=true;else if(k==='--approved')o.approved=true;else if(k==='--ctrader')o.ctrader=true;else if(k==='--ctrader-live'){o.ctrader=true;o.ctraderLive=true}else if(k==='--help'||k==='-h')o.help=true}
  if(!Number.isInteger(o.port)||o.port<1024||o.port>65535)throw Error('--port must be 1024-65535');
  if(!/^wss:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(o.gateway))throw Error('--gateway must be a wss:// address');
  return o;
}

// ---------------------------------------------------------------- static files with an injected token and CSP
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'};
const DENY=/^(bridge|scripts|supabase|node_modules|dist|qa-results)(\/|$)|(^|\/)\./;

export function cleanCopier(c){c=c&&typeof c==='object'?c:{};const n=(v,lo,hi,d)=>{v=Number(v);return Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):d};const seen=new Set(),leader=typeof c.leader==='string'&&c.leader?c.leader.slice(0,64):null;
  const followers=(Array.isArray(c.followers)?c.followers:[]).filter(f=>f&&typeof f.account==='string'&&f.account&&f.account!==leader&&!seen.has(f.account)&&seen.add(f.account)).slice(0,20).map(f=>{const mode=f.mode==='fixed'?'fixed':'ratio';return {account:f.account.slice(0,64),on:!!f.on,mode,value:mode==='fixed'?Math.round(n(f.value,1,100,1)):Math.round(n(f.value,.1,10,1)*100)/100,max:Math.round(n(f.max,1,100,5))}});
  return {on:!!c.on&&!!leader&&followers.some(f=>f.on),leader,followers}}

export function transformHtml(html,{port,token}){
  const origin=`ws://127.0.0.1:${port}`;
  let out=html.replace(/(<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*?connect-src\s)/i,`$1${origin} http://127.0.0.1:${port} `);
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
export function createBridge(opts,{schema,Session=RithmicSession,CTSession=CTraderSession,vault=createVault(defaultPath('ctrader.vault')),systems=listSystems,stateFile=join(homedir(),'.zafa-bridge','guard.json'),now=()=>Date.now(),log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)}={}){
  const token=opts.token||randomBytes(24).toString('hex');
  const hosts=new Set([`127.0.0.1:${opts.port}`,`localhost:${opts.port}`]),origins=new Set([`http://127.0.0.1:${opts.port}`,`http://localhost:${opts.port}`]);
  const clients=new Set();const last=new Map();let session=null,ct=null;
  // several pages (for example the charts of the multi-chart view) can watch one market: stop a feed only when no page still needs it
  const holds={md:new Map(),mbo:new Map(),ct:new Map()};
  const hold=(kind,key,who)=>{let h=holds[kind].get(key);if(!h)holds[kind].set(key,h=new Set());h.add(who??'local')};
  const release=(kind,key,who)=>{const h=holds[kind].get(key);if(!h)return true;h.delete(who??'local');if(h.size)return false;holds[kind].delete(key);return true};
  function releaseAll(who){for(const [kind,map] of Object.entries(holds))for(const key of [...map.keys()]){if(!map.get(key).has(who)||!release(kind,key,who))continue;const [sym,ex]=key.split('|');
    if(kind==='md'&&session)session.unsubscribe(sym,ex).catch(()=>{});else if(kind==='mbo'&&session)session.unsubscribeMbo?.(sym,ex)?.catch?.(()=>{});else if(kind==='ct'&&ct)ct.unsubscribe(sym).catch(()=>{})}}
  // cTrader: small local guard for CFDs (no prop-firm rules): max lots per order, fat-finger distance, fresh quote, kill switch until restart
  const ctRules={maxLots:5,maxDeviationPct:2,staleMs:30000};const ctKilled=new Set();
  // exact SL/TP: Rithmic brackets are tick offsets from the fill, so once the bracket legs are working they are moved to the exact prices the trader chose
  const wanted=new Map();// parent basket -> {account,sl,tp,done:Set}
  const attached=new Set();// baskets of SL/TP orders added to an open position (cancelled when the position goes flat)
  // guard state per account (no secrets: rules, peak, lock)
  let stored={rules:null,accounts:{}};try{if(stateFile&&existsSync(stateFile))stored=JSON.parse(readFileSync(stateFile,'utf8'))||stored}catch{}
  const guards=new Map();
  // Copier: orders placed through ZAFA on the leader account are repeated on the follower accounts (Rithmic only).
  // Each copy goes through the follower's own guard (prop rules), so a locked or over-limit follower is skipped and reported.
  let copier=cleanCopier(stored.copier);const links=new Map();// leader basket -> [{account,basket}]
  const guard=acct=>{if(!guards.has(acct))guards.set(acct,new LiveGuard({rules:stored.rules,state:stored.accounts?.[acct],now}));return guards.get(acct)};
  const persist=()=>{if(!stateFile)return;try{mkdirSync(dirname(stateFile),{recursive:true});const accounts={};for(const [k,g] of guards)accounts[k]=g.s;stored={rules:[...guards.values()][0]?.rules||stored.rules,accounts:{...stored.accounts,...accounts},copier};writeFileSync(stateFile,JSON.stringify(stored,null,1))}catch(e){log('guard state not saved:',e.message)}};
  const broadcast=(ev,data)=>{for(const c of clients)if(c.open)c.send({ev,data})};
  // session log for Rithmic support / conformance: every request and response, with user and password redacted
  const MD=new Set(['LastTrade','BestBidOffer','OrderBook','DepthByOrder']),SECRET=new Set(['password','user','user_id','first_name','last_name','email_address','phone_number','address_street_1','address_street_2','city','state','postal_code','country_code']);
  const trace=(plant,dir,name,msg)=>{if(!opts.log||(!opts.logMd&&MD.has(name)))return;
    try{const f={};for(const [k,v] of Object.entries(msg||{}))f[k]=SECRET.has(k)?'***':typeof v==='bigint'?v.toString():v;
      appendFileSync(opts.log,JSON.stringify({t:new Date(now()).toISOString(),plant,dir,msg:name,...f})+'\n')}catch(e){log('session log not written:',e.message)}};

  const icebergLog=[];
  const ice=createIcebergDetector({onDetect:d=>{icebergLog.push(d);if(icebergLog.length>200)icebergLog.shift();broadcast('iceberg',d);log('iceberg',d.side==='sell'?'seller':'buyer',d.symbol,'@',d.price,'executed',d.executed,'shown',d.shown,'('+d.evidence+')')}});
  const mboStat=new Map();
  function wire(s){
    s.on('trade',t=>ice.trade(t));s.on('bbo',b=>ice.bbo(b));
    s.on('mbo',m=>{ice.mbo(m.symbol,m.rows,m.t);const st=mboStat.get(m.symbol)||{rows:0};st.rows+=m.rows.length;st.t=now();mboStat.set(m.symbol,st)});
    s.on('trade',t=>{last.set(t.symbol,{p:t.p,t:now()});broadcast('trade',t)});
    s.on('bbo',b=>{const l=last.get(b.symbol);if(l)l.t=now();else if(b.bid>0&&b.ask>0)last.set(b.symbol,{p:(b.bid+b.ask)/2,t:now()});broadcast('bbo',b)});
    s.on('book',b=>{const l=last.get(b.symbol);if(l)l.t=now();broadcast('book',b)});
    s.on('order',o=>{broadcast('order',withExits(o));snapBracket(s,o)});s.on('fill',f=>{log('fill',f.side,f.qty,f.symbol,'@',f.price);broadcast('fill',f)});
    s.on('reject',r=>{log('reject',r.symbol,r.text);broadcast('reject',r)});
    s.on('position',p=>{broadcast('position',p);if(!p.qty)cleanupFlat(s,p)});
    s.on('pnl',p=>{broadcast('pnl',p);const g=guard(p.account),lk=g.observe(p);if(lk){log('RISK LOCK',p.account,lk.reason);persist();flattenAll(p.account,'risk lock').catch(e=>log('flatten failed:',e.message));broadcast('lock',{account:p.account,lock:lk})}});
    s.on('accounts',a=>broadcast('accounts',a));s.on('status',st=>{log('status',st.state,st.plant||'',st.attempt?'attempt '+st.attempt:'');broadcast('status',st);if(session===s&&['logged-out','lost','forced-logout'].includes(st.state))session=null});
    s.on('log',m=>log(m));s.on('trace',trace);
  }
  async function ctConnect({env,clientId,clientSecret,accessToken},how){
    try{if(env==='live'&&!opts.ctraderLive)throw Error('Live cTrader accounts are off. Start the bridge with --ctrader-live to allow them.');
      if(ct?.connected)throw Error('Already connected to cTrader.');
      const s=new CTSession({env,clientId,clientSecret});wireCt(s);
      s.on('bbo',b=>{const sym=s.byName.get(String(b.symbol).replace(/^ct:/,'').toUpperCase());const q=sym&&s.spots.get(sym.id);if(q)q.seen=now()});
      log('cTrader login',env+how,'(credentials kept in memory only, never logged)');
      try{const snap=await s.login({accessToken});ct=s;broadcast('ct.status',{state:'logged-in',env});return snap}
      catch(e){s.removeAllListeners();let msg=String(e.message);for(const x of [clientSecret,accessToken])if(x)msg=msg.split(x).join('***');throw Error(msg)}}
    finally{clientSecret=null;accessToken=null}}
  function wireCt(s){
    for(const e of ['trade','bbo','order','position','pnl'])s.on(e,d=>broadcast(e,d));
    s.on('fill',f=>{log('cTrader fill',f.side,f.qty,f.symbol,'@',f.price);broadcast('fill',f)});
    s.on('reject',r=>{log('cTrader reject',r.text);broadcast('reject',r)});
    s.on('log',m=>log('cTrader',m));
    s.on('status',st=>{log('cTrader status',st.state,st.reason||'');broadcast('ct.status',st);if(ct===s&&['logged-out','lost'].includes(st.state))ct=null});
  }
  const needCt=()=>{if(!ct?.connected)throw Error('Not connected to cTrader.');return ct};
  const isCt=m=>String(m.account||'').startsWith('ct:');
  const ctCheck=(s,m)=>{const account=String(m.account);if(ctKilled.has(account))throw Error('STOP TOTAL is on for this account until the bridge restarts.');
    const lots=Number(m.qty);if(!(lots>0))throw Error('Invalid volume.');if(lots>ctRules.maxLots)throw Error(`Max ${ctRules.maxLots} lots per order (local guard).`);
    const name=String(m.symbol).replace(/^ct:/,''),sym=s.byName.get(name.toUpperCase());if(!sym)throw Error('Unknown cTrader symbol.');
    const q=s.spots.get(sym.id);if(!q||!(q.bid>0&&q.ask>0)||now()-(q.seen||0)>ctRules.staleMs)throw Error('No fresh cTrader price for '+name+'.');
    const mid=(q.bid+q.ask)/2;for(const k of ['price','sl','tp'])if(m[k]!=null&&Math.abs(Number(m[k])-mid)/mid*100>ctRules.maxDeviationPct*(k==='price'?1:2.5))throw Error(`${k==='price'?'Price':k.toUpperCase()} too far from the market (fat-finger guard).`);
    if(m.type==='market'&&m.sl!=null&&(m.side==='buy'?Number(m.sl)>=q.bid:Number(m.sl)<=q.ask))throw Error('The SL is on the wrong side of the market.');
    return {name,lots}};
  const ctOps={
    async ctLogin(m){const env=m.env==='live'?'live':'demo',clientId=String(m.clientId||''),clientSecret=String(m.clientSecret||''),accessToken=String(m.accessToken||'');m.clientSecret=null;m.accessToken=null;
      const snap=await ctConnect({env,clientId,clientSecret,accessToken},'');
      // opt-in: keep the login on this computer, encrypted for the Windows user (bridge/vault.mjs); unticked = forget it
      let remembered=false,rememberError=null;if(m.remember===true){try{await vault.save({env,clientId,clientSecret,accessToken});remembered=true;log('cTrader login saved on this computer (encrypted for this Windows user)')}catch(e){rememberError=e.message}}else if(m.remember===false)vault.forget();
      return {...snap,remembered,rememberError}},
    async ctForget(){vault.forget();log('cTrader saved login removed');return true},
    async ctLogout(){if(ct){const s=ct;ct=null;await s.logout()}return true},
    async ctSearch(m){return needCt().search(m.q)},
    async ctSubscribe(m,who){const r=await needCt().subscribe(String(m.name));hold('ct',String(m.name),who);return r},
    async ctUnsubscribe(m,who){if(release('ct',String(m.name),who))await needCt().unsubscribe(String(m.name));return true},
    async ctDeals(m){return await needCt().deals(String(m.account),Number(m.days)||7)},
    async ctBars(m){const s=needCt(),min=Math.max(1,Math.min(1440,Math.floor(Number(m.minutes)||1))),to=Math.floor(Number(m.to)||now()/1000),from=Math.floor(Number(m.from)||to-min*60*600);return await s.bars(String(m.name),min,from,to)},
    async ctOrder(m){const s=needCt(),{name,lots}=ctCheck(s,m),o={account:String(m.account),symbol:name,side:m.side==='sell'?'sell':'buy',type:String(m.type),lots,price:m.price!=null?Number(m.price):undefined,sl:m.sl!=null?Number(m.sl):undefined,tp:m.tp!=null?Number(m.tp):undefined};
      log('cTrader order',o.side,o.lots,name,o.type,o.price??'',o.sl!=null?'SL '+o.sl:'',o.tp!=null?'TP '+o.tp:'');await s.newOrder(o);return true},
    async ctModify(m){const s=needCt(),price=Number(m.price);if(!(price>0))throw Error('Invalid price.');log('cTrader modify',m.basket,price);await s.modify({account:String(m.account),basket:String(m.basket),price});return true},
    async ctCancel(m){log('cTrader cancel',m.basket);await needCt().cancel({account:String(m.account),basket:String(m.basket)});return true},
    async ctFlatten(m){const s=needCt(),account=String(m.account);log('cTrader flatten',m.symbol||'all');await s.cancelAll({account,symbol:m.symbol}).catch(()=>{});await s.flatten({account,symbol:m.symbol});return true},
    async ctKill(m){const account=String(m.account);ctKilled.add(account);if(ct?.connected){await ct.cancelAll({account}).catch(e=>log('cancel all failed:',e.message));await ct.flatten({account}).catch(e=>log('flatten failed:',e.message))}const lk={kind:'kill',reason:'STOP TOTAL · until the bridge restarts'};broadcast('lock',{account,lock:lk});return {account,lock:lk}}
  };
  // an entry that is still waiting carries the SL/TP it will get after the fill, so the chart can draw them
  const withExits=o=>{const w=wanted.get(o.basket);return w&&o.working&&!o.filled?{...o,sl:w.sl,tp:w.tp}:o};
  const snapshotOf=s=>{const v=s.snapshot();return {...v,orders:v.orders.map(withExits)}};
  // moves an order; the SL/TP of a waiting entry keep their distance (Rithmic measures them from the fill, the exact prices here must follow)
  async function moveOrder(s,account,basket,price){const o=s.orders.get(basket),from=o?.price,w=wanted.get(basket);await s.modify({account,basket,price});
    if(!w||!(from>0)||wanted.get(basket)!==w)return;const tick=FUTURES[rootOf(o.symbol)]?.tick;if(!tick)return;
    for(const k of ['sl','tp'])if(w[k]!=null)w[k]=Math.round((w[k]+price-from)/tick)*tick;const cur=s.orders.get(basket);if(cur)broadcast('order',withExits(cur))}
  function snapBracket(s,o){
    const w=o.parent&&wanted.get(o.parent);if(!w||!o.working||!/^(open|trigger pending)$/i.test(String(o.status||''))||o.price==null)return;
    const k=o.type==='stop'?'sl':o.type==='limit'?'tp':null;if(!k||w[k]==null||w.done.has(k))return;w.done.add(k);if(w.done.size>=(w.sl!=null)+(w.tp!=null))wanted.delete(o.parent);
    const spec=FUTURES[rootOf(o.symbol)],target=w[k];if(!spec||Math.abs(o.price-target)<spec.tick/2)return;
    const l=last.get(o.symbol)?.p;// never move a leg through the market: a buy stop must stay above, a sell stop below (mirror for targets)
    if(l&&(k==='sl'?(o.side==='buy'?target<=l:target>=l):(o.side==='buy'?target>=l:target<=l))){log('bracket',k.toUpperCase(),'kept at',o.price,'(market already past',target+')');broadcast('reject',{account:o.account,symbol:o.symbol,text:k.toUpperCase()+' '+target+' is already past the market; it stays at '+o.price+'.'});return}
    log('bracket',k.toUpperCase(),o.price,'→',target,'(exact price)');s.modify({account:o.account,basket:o.basket,price:target}).catch(e=>{log('bracket snap failed:',e.message);broadcast('reject',{account:o.account,symbol:o.symbol,text:'Could not move '+k.toUpperCase()+' to '+target+': '+e.message})})}
  function cleanupFlat(s,p){// flat: SL/TP legs that no longer protect anything are cancelled, so they cannot open a new position
    for(const o of s.orders.values())if(o.working&&o.account===p.account&&o.symbol===p.symbol&&(o.parent||attached.has(o.basket))){attached.delete(o.basket);log('flat · cancel leftover',o.basket);s.cancel({account:o.account,basket:o.basket}).catch(()=>{})}}
  async function flattenAll(account,why){
    if(!session)return;log('flatten all',account,why);
    await session.cancelAll({account}).catch(e=>log('cancel all failed:',e.message));
    for(const p of session.positions.values())if(p.account===account&&p.qty)await session.exitPosition({account,symbol:p.symbol,exchange:p.exchange}).catch(e=>log('exit failed:',e.message));
  }
  const need=()=>{if(!schema)throw Error('This bridge was started without the Rithmic kit (cTrader only).');if(!session?.connected)throw Error('Nu ești conectat la Rithmic.');return session};
  const positionOf=(account,symbol)=>{for(const p of session.positions.values())if(p.account===account&&p.symbol===symbol)return p.qty;return 0};
  const workingQty=(account,symbol,side)=>{let n=0;for(const o of session.orders.values())if(o.working&&o.account===account&&o.symbol===symbol&&o.side===side)n+=Math.max(0,(o.qty||0)-(o.filled||0));return n};
  const guardView=a=>{const g=guard(a);return {account:a,rules:g.rules,lock:g.s.lock,threshold:Number.isFinite(g.threshold())?g.threshold():null,peak:g.s.peak}};

  // checks one order against the account's guard now (throws if refused) and returns the function that sends it
  function prepOrder(account,m){
    const s=need(),symbol=String(m.symbol),exchange=String(m.exchange);
    const o={symbol,side:m.side,type:m.type,qty:Number(m.qty),price:m.price!=null?Number(m.price):undefined,sl:m.sl!=null?Number(m.sl):undefined,tp:m.tp!=null?Number(m.tp):undefined};
    if(o.type==='market')delete o.price;
    const g=guard(account),err=g.check(o,{last:last.get(symbol),position:positionOf(account,symbol),working:workingQty(account,symbol,o.side),acct:s.pnl.get(account),test:/test/i.test(s.system||'')&&!/^(LucidTrading|Rithmic 01)$/i.test(s.system||'')});
    if(err){log('blocked by guard ('+account+'):',err);throw Error(err)}
    const ref=o.type==='market'?last.get(symbol).p:o.price;
    return async()=>{
      log('order',account,o.side,o.qty,symbol,o.type,o.price??'',o.sl?'SL '+o.sl:'',o.tp?'TP '+o.tp:'');
      if(o.sl!=null||o.tp!=null){const st=o.sl!=null?Math.max(1,g.ticks(symbol,ref,o.sl)):0,tt=o.tp!=null?Math.max(1,g.ticks(symbol,ref,o.tp)):0;
        const r=await s.bracketOrder({account,symbol,exchange,side:o.side,type:o.type,qty:o.qty,price:o.price,stopTicks:st,targetTicks:tt,tag:'zafa'});
        if(r?.basket){wanted.set(r.basket,{account,sl:o.sl??null,tp:o.tp??null,done:new Set()});for(const x of s.orders.values())if(x.parent===r.basket)snapBracket(s,x);const e=s.orders.get(r.basket);if(e?.working)broadcast('order',withExits(e))}return r}
      return await s.newOrder({account,symbol,exchange,side:o.side,type:o.type,qty:o.qty,price:o.price,tag:'zafa'})}}
  const copyQty=(f,q)=>{const n=f.mode==='fixed'?f.value:Math.floor(q*f.value+1e-9);return Math.max(0,Math.min(f.max,n))};
  const copyNote=(account,symbol,text)=>{log('copier skipped',account+':',text);broadcast('reject',{account,symbol:String(symbol||''),text:'Copier: '+text})};
  const following=account=>copier.on&&copier.leader===account?copier.followers.filter(f=>f.on&&f.account!==account).map(f=>f.account):[];
  // the follower orders that match a leader order: the copy itself, a bracket leg of the copy, or the follower's own SL/TP on that market
  function counterparts(o){const s=session;if(!s||!o)return [];const out=[];
    if(links.has(o.basket))return links.get(o.basket);
    if(o.parent&&links.has(o.parent)){for(const c of links.get(o.parent))for(const x of s.orders.values())if(x.working&&x.account===c.account&&x.parent===c.basket&&x.type===o.type)out.push({account:c.account,basket:x.basket});return out}
    if(attached.has(o.basket))for(const a of following(o.account))for(const x of s.orders.values())if(x.working&&x.account===a&&x.symbol===o.symbol&&x.side===o.side&&x.type===o.type&&attached.has(x.basket))out.push({account:a,basket:x.basket});
    return out}
  const ops={
    async hello(){return {gateway:opts.gateway,app:opts.appName,approved:!!opts.approved,reconnecting:!!session?.reconnecting,contracts:Object.entries(FUTURES).map(([root,f])=>({root,...f})),ctrader:{enabled:true,remembered:vault.has(),rememberSupported:!!vault.enabled,live:!!opts.ctraderLive,connected:!!ct?.connected,snapshot:ct?.connected?ct.snapshot():null},rithmic:!!schema,connected:!!session?.connected,snapshot:session?.connected?{...snapshotOf(session),guards:session.accounts.map(a=>guardView(a.id)),copier}:null}},
    async systems(){if(!schema)return [];return await systems(schema,opts.gateway)},
    ...ctOps,
    async login(m){
      if(!schema){m.password=null;throw Error('This bridge was started without the Rithmic kit (cTrader only).')}
      const user=String(m.user||''),system=String(m.system||''),keep=m.keep===true;let password=String(m.password||'');m.password=null;
      if(!opts.approved&&!TEST_SYSTEMS.test(system)){password=null;throw Error('Production systems ('+system+') need Rithmic approval first. After approval, start the bridge with --approved, the approved --app-name and the --gateway Rithmic gives you.')}
      if(session?.connected||session?.reconnecting){password=null;throw Error('Ești deja conectat.')}
      const s=new Session({schema,url:opts.gateway,appName:opts.appName,appVersion:opts.appVersion});wire(s);
      try{log('login',system,keep?'(auto-reconnect on; credentials kept in memory only, never logged)':'(credentials not logged)');trace('bridge','note','UserLogin',{system,auto_reconnect:keep});const snap=await s.login({user,password,system,keep});session=s;broadcast('status',{state:'logged-in',system,autoReconnect:keep});
        return {...snap,orders:(snap.orders||[]).map(withExits),guards:snap.accounts.map(a=>guardView(a.id))}}
      catch(e){s.removeAllListeners();const msg=String(e.message);throw Error(password?msg.split(password).join('***'):msg)}
      finally{password=null}
    },
    async logout(){if(session){const s=session;session=null;await s.logout()}return true},
    async subscribe(m,who){const s=need(),root=rootOf(m.root);if(!root)throw Error('Contract necunoscut.');const f=FUTURES[root];const c=await s.resolveContract(root,f.exchange,f.months);await s.subscribe(c.symbol,c.exchange);hold('md',c.symbol+'|'+c.exchange,who);return {...c,root,tick:f.tick,pv:f.pv,name:f.name}},
    async unsubscribe(m,who){const s=need(),sym=String(m.symbol),ex=String(m.exchange),key=sym+'|'+ex;if(release('md',key,who))await s.unsubscribe(sym,ex);if(holds.mbo.get(key)?.has(who??'local')&&release('mbo',key,who))await s.unsubscribeMbo?.(sym,ex);return true},
    // order-by-order depth for the iceberg detector; refused cleanly when the Rithmic user has no MBO permission
    async mbo(m,who){const s=need(),sym=String(m.symbol||''),ex=String(m.exchange||'');if(!sym||!ex)throw Error('symbol and exchange needed');
      if(m.on===false){if(release('mbo',sym+'|'+ex,who))await s.unsubscribeMbo(sym,ex);return {on:false}}hold('mbo',sym+'|'+ex,who);
      try{const r=await s.subscribeMbo(sym,ex);log('order-by-order depth on for',sym,'('+r.rows+' resting orders)');return {on:true,rows:r.rows}}
      catch(e){log('order-by-order depth not available for',sym+':',e.message);return {on:false,error:e.message}}},
    async bars(m){const s=need(),min=Math.max(1,Math.min(1440,Math.floor(Number(m.minutes)||1))),to=Math.floor(Number(m.to)||now()/1000),from=Math.floor(Number(m.from)||to-min*60*600);const rows=await s.bars(String(m.symbol),String(m.exchange),min,from,to);if(!rows.length)log('no candles from Rithmic for',String(m.symbol),min+'m');return rows},
    // trade-by-trade history for footprint and range/tick/volume/renko charts (max 24 h, max 10 000 prints)
    async ticks(m){const s=need(),to=Math.floor(Number(m.to)||now()/1000),from=Math.max(to-86400,Math.floor(Number(m.from)||to-14400));return await s.ticks(String(m.symbol),String(m.exchange),from,to,10000)},
    async rules(m){if(isCt(m))throw Error('The cTrader guard is fixed: max '+ctRules.maxLots+' lots per order, '+ctRules.maxDeviationPct+'% fat-finger distance, fresh quote.');const a=String(m.account);const g=guard(a);if(g.s.lock)throw Error('Regulile nu pot fi schimbate cât timp contul e blocat.');g.setRules(cleanLiveRules({...g.rules,...m.rules}));for(const x of guards.values())if(x!==g&&!x.s.lock)x.setRules(g.rules);persist();return guardView(a)},
    async guard(m){return guardView(String(m.account))},
    async unlock(m){const g=guard(String(m.account));const okk=g.unlock();persist();if(!okk)throw Error('Blocajul rămâne până la următoarea zi de tranzacționare (18:00 New York), iar cel de drawdown nu se ridică.');return guardView(String(m.account))},
    async order(m){
      if(isCt(m))return await ctOps.ctOrder(m);
      const account=String(m.account),lead=prepOrder(account,m);// throws when the leader's guard refuses: then nothing is copied
      const fol=copier.on&&copier.leader===account&&!m.noCopy?copier.followers.filter(f=>f.on&&f.account!==account).map(f=>{const qty=copyQty(f,Number(m.qty));if(!qty){copyNote(f.account,m.symbol,'quantity rounds to 0 at ×'+f.value);return null}try{return {f,run:prepOrder(f.account,{...m,qty})}}catch(e){copyNote(f.account,m.symbol,e.message);return null}}).filter(Boolean):[];
      const [r,...rs]=await Promise.allSettled([lead(),...fol.map(x=>x.run())]);
      const copies=[];rs.forEach((x,i)=>{if(x.status==='fulfilled'&&x.value?.basket)copies.push({account:fol[i].f.account,basket:x.value.basket});else if(x.status==='rejected')copyNote(fol[i].f.account,m.symbol,x.reason?.message||String(x.reason))});
      if(r.status==='rejected')throw r.reason;if(r.value?.basket&&copies.length){links.set(r.value.basket,copies);log('copier',copies.length,'cop'+(copies.length===1?'y':'ies'),'of',r.value.basket)}
      return r.value;
    },
    async modify(m){if(isCt(m))return await ctOps.ctModify(m);const s=need(),account=String(m.account),o=s.orders.get(String(m.basket));if(!o)throw Error('Ordin necunoscut.');const price=Number(m.price),spec=FUTURES[rootOf(o.symbol)],l=last.get(o.symbol);
      if(!(price>0)||!spec||Math.abs(price/spec.tick-Math.round(price/spec.tick))>1e-6)throw Error('Preț invalid pentru tick-ul contractului.');
      if(!l||Math.abs(price-l.p)/l.p*100>guard(account).rules.maxDeviationPct)throw Error('Preț prea departe de piață.');
      log('modify',o.basket,price);await moveOrder(s,account,o.basket,price);if(account===copier.leader&&copier.on)for(const c of counterparts(o)){log('copier modify',c.account,c.basket,price);moveOrder(s,c.account,c.basket,price).catch(e=>copyNote(c.account,o.symbol,'could not move the copy: '+e.message))}return true},
    // add a SL or TP to an open position (no bracket): a closing stop/limit for the whole position
    async attach(m){const kind=m.kind==='tp'?'tp':'sl',price=Number(m.price);if(!(price>0))throw Error('Invalid price.');if(!isCt(m)&&!m.noCopy&&String(m.account)===copier.leader&&copier.on){const r=await ops._attachOne(m);for(const a of following(String(m.account)))if(session&&positionOf(a,String(m.symbol)))ops._attachOne({...m,account:a}).catch(e=>copyNote(a,m.symbol,'could not add the '+kind.toUpperCase()+': '+e.message));return r}return await ops._attachOne(m)},
    async _attachOne(m){const kind=m.kind==='tp'?'tp':'sl',price=Number(m.price);if(!(price>0))throw Error('Invalid price.');
      if(isCt(m)){const s=needCt(),account=String(m.account),name=String(m.symbol).replace(/^ct:/,''),sym=s.byName.get(name.toUpperCase());if(!sym)throw Error('Unknown cTrader symbol.');const raw=account.slice(3);
        const ps=[...s.positions.values()].filter(p=>p.raw===raw&&p.symbolId===sym.id);if(!ps.length)throw Error('No open position on '+name+'.');const q=s.spots.get(sym.id);
        for(const p of ps){if(q&&(kind==='sl'?(p.side==='buy'?price>=q.bid:price<=q.ask):(p.side==='buy'?price<=q.bid:price>=q.ask)))throw Error((kind==='sl'?'SL':'TP')+' is on the wrong side of the market.')}
        log('cTrader attach',kind,price);for(const p of ps)await s.modify({account,basket:kind+':'+p.positionId,price});return true}
      const s=need(),account=String(m.account),symbol=String(m.symbol),exchange=String(m.exchange),pq=positionOf(account,symbol);if(!pq)throw Error('No open position on '+symbol+'.');
      const side=pq>0?'sell':'buy',type=kind==='sl'?'stop':'limit',qty=Math.abs(pq),spec=FUTURES[rootOf(symbol)];
      if(!spec||Math.abs(price/spec.tick-Math.round(price/spec.tick))>1e-6)throw Error('Preț invalid pentru tick-ul contractului.');
      for(const o of s.orders.values())if(o.working&&o.account===account&&o.symbol===symbol&&o.side===side&&o.type===type)throw Error((kind==='sl'?'The position already has a SL':'The position already has a TP')+' · drag it instead.');
      const l=last.get(symbol);if(!l||now()-l.t>10000)throw Error('No fresh price for '+symbol+'.');
      if(kind==='sl'?(side==='sell'?price>=l.p:price<=l.p):(side==='sell'?price<=l.p:price>=l.p))throw Error((kind==='sl'?'SL':'TP')+' is on the wrong side of the market.');
      if(Math.abs(price-l.p)/l.p*100>guard(account).rules.maxDeviationPct)throw Error('Preț prea departe de piață.');
      log('attach',kind.toUpperCase(),side,qty,symbol,'@',price);const r=await s.newOrder({account,symbol,exchange,side,type,qty,price,tag:'zafa-'+kind});if(r?.basket)attached.add(r.basket);return true},
    async cancel(m){if(isCt(m))return await ctOps.ctCancel(m);log('cancel',m.basket);const s=need(),account=String(m.account),o=s.orders.get(String(m.basket)),cs=account===copier.leader&&copier.on?counterparts(o):[];await s.cancel({account,basket:String(m.basket)});for(const c of cs)s.cancel({account:c.account,basket:c.basket}).catch(e=>copyNote(c.account,o?.symbol,'could not cancel the copy: '+e.message));return true},
    async cancelAll(m){if(isCt(m)){await needCt().cancelAll({account:String(m.account)});return true}log('cancel all');const account=String(m.account);await need().cancelAll({account});for(const a of following(account))need().cancelAll({account:a}).catch(e=>copyNote(a,'','cancel all failed: '+e.message));return true},
    async flatten(m){if(isCt(m))return await ctOps.ctFlatten(m);const s=need(),account=String(m.account);const one=async a=>{if(m.symbol){log('flatten',a,m.symbol);await s.cancelAll({account:a}).catch(()=>{});if(positionOf(a,String(m.symbol)))await s.exitPosition({account:a,symbol:String(m.symbol),exchange:String(m.exchange)})}else await flattenAll(a,'manual')};const fl=following(account);await one(account);for(const a of fl)one(a).catch(e=>copyNote(a,m.symbol,'flatten failed: '+e.message));return true},
    async kill(m){if(isCt(m))return await ctOps.ctKill(m);const account=String(m.account);const lk=guard(account).lock('kill','STOP TOTAL · reia la 18:00 New York');persist();await flattenAll(account,'STOP TOTAL');for(const a of following(account))flattenAll(a,'STOP TOTAL on the copier leader').catch(()=>{});broadcast('lock',{account,lock:lk});return guardView(account)},
    async copier(m){if(m&&m.set){const s=need(),ids=new Set(s.accounts.map(a=>a.id)),c=cleanCopier(m.set);if(c.leader&&!ids.has(c.leader))throw Error('Unknown leader account.');for(const f of c.followers)if(!ids.has(f.account))throw Error('Unknown account '+f.account+'.');if(m.set.on&&!c.leader)throw Error('Choose the leader account.');if(m.set.on&&!c.followers.some(f=>f.on))throw Error('Turn on at least one follower account.');copier=c;persist();log('copier',c.on?'ON':'off',c.leader||'',c.followers.filter(f=>f.on).map(f=>f.account+(f.mode==='fixed'?' '+f.value+' ct':' ×'+f.value)+' max '+f.max).join(', '));broadcast('copier',copier)}return copier}
  };

  async function handle(conn,text){
    let m;try{m=JSON.parse(text)}catch{return}
    if(!m||typeof m!=='object'||typeof m.op!=='string'||m.op.startsWith('_')||!Object.hasOwn(ops,m.op)){conn.send({id:m?.id,ok:false,error:'unknown op'});return}
    try{const result=await ops[m.op](m,conn);conn.send({id:m.id,ok:true,result})}
    catch(e){conn.send({id:m.id,ok:false,error:String(e?.message||e).slice(0,300)})}
  }

  const server=http.createServer((req,res)=>{
    const sec={'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"frame-ancestors 'self'",'Referrer-Policy':'no-referrer','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'};
    if(!hosts.has(req.headers.host||'')){res.writeHead(421,sec);res.end('wrong host');return}
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,sec);res.end();return}
    const file=resolveStatic(req.url||'/');
    if(!file||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404,sec);res.end('not found');return}
    const ext=extname(file).toLowerCase();let body=readFileSync(file);
    if(ext==='.html')body=Buffer.from(transformHtml(body.toString('utf8'),{port:opts.port,token}));
    res.writeHead(200,{...sec,'Content-Type':TYPES[ext]});res.end(req.method==='HEAD'?undefined:body);
  });
  server.on('upgrade',(req,sock)=>{
    sock.on('error',()=>{});// a refused client that resets the connection must not end the bridge
    const deny=code=>{sock.end(`HTTP/1.1 ${code} Forbidden\r\nConnection: close\r\n\r\n`)};
    if(!hosts.has(req.headers.host||'')||!origins.has(req.headers.origin||'')||(req.url||'').split('?')[0]!=='/bridge')return deny(403);
    const protos=String(req.headers['sec-websocket-protocol']||'').split(',').map(x=>x.trim());
    const tok=protos.find(p=>p.startsWith('tok.'));if(!protos.includes('zafa.v1')||!tok||!safeEq(tok.slice(4),token))return deny(403);
    const key=req.headers['sec-websocket-key'];if(!key)return deny(400);
    const accept=createHash('sha1').update(key+GUID).digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: zafa.v1\r\n\r\n`);
    const conn=new Conn(sock,t=>handle(conn,t));clients.add(conn);conn.onClose=()=>{clients.delete(conn);releaseAll(conn)};
  });
  return {server,token,ops,clients,holds,releaseAll,icebergLog,get session(){return session},get ct(){return ct},guard,last,
    listen(){return new Promise(r=>server.listen(opts.port,'127.0.0.1',()=>r(this)))},
    async autoCtLogin(){if(!vault.has())return false;let saved=null;try{saved=await vault.load();await ctConnect({...saved,env:saved.env==='live'?'live':'demo'},' · saved login');return true}
      catch(e){log('Saved cTrader login did not work ('+e.message+'). Log in again from the Trade panel.');return false}finally{saved=null}},
    async close(){for(const c of clients)c.close();if(ct)await ct.logout().catch(()=>{});if(session)await session.logout().catch(()=>{});await new Promise(r=>server.close(r))}};
}

// ---------------------------------------------------------------- CLI
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  let opts;try{opts=parseArgs(process.argv.slice(2))}catch(e){console.error(e.message);process.exit(2)}
  if(opts.help||(!opts.kit&&!opts.ctrader)){console.log('ZAFA Bridge\n  node bridge/zafa-bridge.mjs --kit "<R|Protocol kit>/proto" [--port 8770] [--gateway wss://rituz00100.rithmic.com:443] [--app-name "ZAFA Terminal"]\n    [--log session.jsonl]  write every Rithmic request/response (user and password redacted); add --log-md for market data too\n    [--approved]           allow production systems, only after Rithmic has approved the app\n    [--ctrader-live]       allow live cTrader accounts (cTrader demo accounts are always allowed)\n  cTrader only, without the Rithmic kit: node bridge/zafa-bridge.mjs --ctrader\n  The kit stays on your computer; it is not part of this repository.');process.exit(opts.help?0:2)}
  let schema=null;if(opts.kit){try{schema=loadProtoDir(resolve(opts.kit));checkSchema(schema);const miss=missingFields(schema);if(miss.length)console.error('Warning: this kit names some fields differently, the chart may stay empty: '+miss.join(', '))}catch(e){console.error('Kit error:',e.message);process.exit(2)}}
  const b=createBridge(opts,{schema});await b.listen();
  console.log(`\nZAFA Bridge started · ${schema?'Rithmic gateway '+opts.gateway:'Rithmic off (no kit)'}${opts.ctrader||!schema?' · cTrader '+(opts.ctraderLive?'demo + live':'demo'):''} · app "${opts.appName}" ${opts.appVersion}${opts.approved?' · production allowed':' · test systems only'}${opts.log?' · session log '+opts.log:''}\nOpen the local terminal: http://127.0.0.1:${opts.port}/terminal.html\n(This computer only. Ctrl+C stops the bridge and logs out.)\n`);
  b.autoCtLogin();
  // a fault nobody foresaw: say it in the window and keep it in a file (no credentials in it). A failed background request is only
  // reported; after a real crash the state cannot be trusted, so the bridge logs out and stops. Orders and SL/TP stay at the broker.
  const report=(kind,e)=>{const text=new Date().toISOString()+' '+kind+' '+String(e?.stack||e);console.error('\n'+text);try{const f=join(homedir(),'.zafa-bridge','crash.log');mkdirSync(dirname(f),{recursive:true});appendFileSync(f,text+'\n');console.error('Saved in '+f)}catch{}};
  process.on('unhandledRejection',e=>report('background error (the bridge keeps running)',e));
  process.on('uncaughtException',e=>{report('ZAFA Bridge stopped because of an error',e);console.error('Start it again with the same command, then reload the page (F5) and log in.');setTimeout(()=>process.exit(1),1500);b.close().catch(()=>{}).finally(()=>process.exit(1))});
  const stop=async()=>{console.log('\nstopping…');await b.close();process.exit(0)};process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
