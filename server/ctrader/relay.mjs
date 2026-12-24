// ZAFA cTrader relay: one connection to cTrader per signed-in browser, shared by all its tabs and chart panes.
// Read only by design: the page can ask for symbols, quotes and bars. There is no operation that reads balances or sends an order,
// and the OAuth scope is "accounts" (view only), so cTrader refuses orders as well.
// This file has no Cloudflare code, so the Node tests run it as it is. Tokens and the Client Secret are never sent to a page or logged.

const PT={HEARTBEAT:51,ERROR:50,APP_AUTH_REQ:2100,ACC_AUTH_REQ:2102,SYMBOLS_REQ:2114,SYMBOL_BY_ID_REQ:2116,SUB_SPOTS_REQ:2127,UNSUB_SPOTS_REQ:2129,SPOT:2131,ORDER_ERROR:2132,TRENDBARS_REQ:2137,OA_ERROR:2142,TOKEN_INVALIDATED:2147,CLIENT_DISCONNECT:2148,ACCOUNTS_BY_TOKEN_REQ:2149,ACC_DISCONNECT:2164};
const PERIOD={1:1,5:5,15:7,30:8,60:9,240:10,1440:12};
export const LIMITS={clientsPerSession:8,sessions:400,subsPerClient:12,messagesPerSecond:30,messageBytes:2048,barsGapMs:220,requestGapMs:25,graceMs:15000,heartbeatMs:10000,timeoutMs:15000};

// codes a page can act on; anything else from cTrader is passed as its short error code only
export class RelayError extends Error{constructor(code,detail){super(detail||code);this.code=code}}
const codeOf=e=>{const c=String(e?.code||'');if(/ACCESS_TOKEN|OAUTH/.test(c))return 'auth';if(/^CH_CLIENT_(AUTH|NOT)/.test(c))return 'config';return /^[A-Za-z_]{2,60}$/.test(c)?c:'unavailable'};
const int=(v,lo,hi)=>{v=Number(v);if(!Number.isInteger(v)||v<lo||v>hi)throw new RelayError('bad_request');return v};

class Upstream{
  constructor(relay,key,token,wanted){this.relay=relay;this.key=key;this.token=token;this.wanted=wanted;this.clients=new Set();this.subs=new Map();this.spots=new Map();this.details=new Map();this.symbols=null;
    this.pending=new Map();this.seq=0;this.ws=null;this.closed=false;this.nextAt={bars:0,other:0};this.ready=this.login();this.ready.catch(()=>{})}
  // ---------------------------------------------------------------- transport
  async connect(env){const ws=await this.relay.connect(env);if(this.closed){try{ws.close()}catch{}throw new RelayError('closed')}this.ws=ws;
    ws.addEventListener('message',e=>{if(this.ws!==ws)return;let m;try{m=JSON.parse(typeof e.data==='string'?e.data:new TextDecoder().decode(e.data))}catch{return}this.receive(m)});
    const gone=()=>{if(this.ws===ws)this.fail('lost')};ws.addEventListener('close',gone);ws.addEventListener('error',gone);
    clearInterval(this.beat);this.beat=setInterval(()=>this.raw(PT.HEARTBEAT,{}),this.relay.limits.heartbeatMs)}
  drop(){clearInterval(this.beat);const ws=this.ws;this.ws=null;try{ws?.close(1000,'done')}catch{}}
  raw(payloadType,payload,clientMsgId){try{this.ws?.send(JSON.stringify({payloadType,payload,...(clientMsgId?{clientMsgId}:{})}))}catch{}}
  // cTrader allows about 50 requests a second, and 5 a second for history: requests are spaced instead of refused
  async req(payloadType,payload){const L=this.relay.limits,lane=payloadType===PT.TRENDBARS_REQ?'bars':'other',now=Date.now(),at=Math.max(now,this.nextAt[lane]);this.nextAt[lane]=at+(lane==='bars'?L.barsGapMs:L.requestGapMs);
    if(at-now>L.timeoutMs)throw new RelayError('busy');if(at>now)await new Promise(r=>setTimeout(r,at-now));
    if(!this.ws)throw new RelayError('lost');
    return new Promise((res,rej)=>{const id='z'+(++this.seq),timer=setTimeout(()=>{this.pending.delete(id);rej(new RelayError('timeout'))},L.timeoutMs);this.pending.set(id,{res,rej,timer});this.raw(payloadType,payload,id)})}
  receive(m){const t=m.payloadType,d=m.payload||{},p=m.clientMsgId&&this.pending.get(m.clientMsgId);
    if(p){this.pending.delete(m.clientMsgId);clearTimeout(p.timer);if([PT.ERROR,PT.OA_ERROR,PT.ORDER_ERROR].includes(t))p.rej(new RelayError(String(d.errorCode||'unavailable')));else p.res(d);return}
    if(t===PT.SPOT){const s=Number(d.symbolId),q=this.spots.get(s)||{};if(d.bid!=null)q.b=Number(d.bid);if(d.ask!=null)q.a=Number(d.ask);q.t=Number(d.timestamp)||Date.now();this.spots.set(s,q);
      const text=JSON.stringify({ev:'spot',s,b:q.b,a:q.a,t:q.t,bid:d.bid!=null});for(const c of this.subs.get(s)||[])c.send(text);return}
    if(t===PT.TOKEN_INVALIDATED)this.fail('auth');else if(t===PT.CLIENT_DISCONNECT||t===PT.ACC_DISCONNECT)this.fail('lost')}
  // ---------------------------------------------------------------- login
  async login(){
    try{
      await this.connect('demo');await this.app();
      const list=(await this.req(PT.ACCOUNTS_BY_TOKEN_REQ,{accessToken:this.token})).ctidTraderAccount||[];
      this.accounts=list.map(a=>({id:String(a.ctidTraderAccountId),login:String(a.traderLogin??''),broker:String(a.brokerTitleShort||'cTrader').slice(0,40),live:!!a.isLive}));
      const pick=this.accounts.find(a=>a.id===this.wanted)||this.accounts.find(a=>!a.live)||this.accounts[0];if(!pick)throw new RelayError('no_accounts');
      if(pick.live){this.drop();await this.connect('live');await this.app()}
      this.account=pick;await this.req(PT.ACC_AUTH_REQ,{ctidTraderAccountId:Number(pick.id),accessToken:this.token});
      return {account:pick.id,env:pick.live?'live':'demo',accounts:this.accounts}
    }catch(e){const err=new RelayError(codeOf(e));this.end();throw err}}
  app(){return this.req(PT.APP_AUTH_REQ,{clientId:this.relay.clientId,clientSecret:this.relay.clientSecret})}
  ask(t,p){return this.req(t,{ctidTraderAccountId:Number(this.account.id),...p})}
  // ---------------------------------------------------------------- what a page may ask for
  async op(c,m){
    switch(m.op){
      case 'symbols':this.symbols||=this.ask(PT.SYMBOLS_REQ,{}).then(r=>(r.symbol||[]).filter(s=>s.enabled!==false&&s.symbolName).map(s=>[Number(s.symbolId),String(s.symbolName),String(s.description||'')]));try{return await this.symbols}catch(e){this.symbols=null;throw e}
      case 'detail':{const s=int(m.s,1,1e9);if(!this.details.has(s)){const p=this.ask(PT.SYMBOL_BY_ID_REQ,{symbolId:[s]}).then(r=>{const x=(r.symbol||[])[0];if(!x)throw new RelayError('unknown_symbol');return {digits:Number(x.digits??5),lotSize:Number(x.lotSize??1e7),min:x.minVolume!=null?Number(x.minVolume):null,step:x.stepVolume!=null?Number(x.stepVolume):null,max:x.maxVolume!=null?Number(x.maxVolume):null}});this.details.set(s,p);p.catch(()=>this.details.delete(s))}return await this.details.get(s)}
      case 'sub':{const s=int(m.s,1,1e9);if(c.subs.has(s))return true;if(c.subs.size>=this.relay.limits.subsPerClient)throw new RelayError('too_many_markets');c.subs.add(s);
        let set=this.subs.get(s);if(set){set.add(c);const q=this.spots.get(s);if(q)c.send(JSON.stringify({ev:'spot',s,b:q.b,a:q.a,t:q.t,bid:true}));return true}
        this.subs.set(s,set=new Set([c]));try{await this.ask(PT.SUB_SPOTS_REQ,{symbolId:[s],subscribeToSpotTimestamp:true})}catch(e){if(!/ALREADY_SUBSCRIBED/.test(e.code)){this.subs.delete(s);for(const x of set)x.subs.delete(s);throw e}}return true}
      case 'unsub':this.release(c,int(m.s,1,1e9));return true;
      case 'bars':{const s=int(m.s,1,1e9),period=PERIOD[int(m.minutes,1,1440)],from=int(m.from,0,4e12),to=int(m.to,0,4e12);if(!period||to<=from)throw new RelayError('bad_request');
        const r=await this.ask(PT.TRENDBARS_REQ,{symbolId:s,period,fromTimestamp:from,toTimestamp:to,count:1500});
        return (r.trendbar||[]).map(b=>{const l=Number(b.low||0);return [Number(b.utcTimestampInMinutes),l+Number(b.deltaOpen||0),l+Number(b.deltaHigh||0),l,l+Number(b.deltaClose||0),Number(b.volume||0)]})}
      default:throw new RelayError('bad_request')}}
  release(c,s){if(!c.subs.delete(s))return;const set=this.subs.get(s);if(!set)return;set.delete(c);if(!set.size){this.subs.delete(s);this.spots.delete(s);if(this.ws&&this.account)this.ask(PT.UNSUB_SPOTS_REQ,{symbolId:[s]}).catch(()=>{})}}
  leave(c){for(const s of [...c.subs])this.release(c,s);this.clients.delete(c);if(!this.clients.size&&!this.closed){clearTimeout(this.idle);this.idle=setTimeout(()=>{if(!this.clients.size)this.end()},this.relay.limits.graceMs)}}
  fail(code){if(this.closed)return;const list=[...this.clients];this.end();for(const c of list)c.bye(code)}
  end(){if(this.closed)return;this.closed=true;clearTimeout(this.idle);this.drop();for(const p of this.pending.values()){clearTimeout(p.timer);p.rej(new RelayError('lost'))}this.pending.clear();this.clients.clear();this.subs.clear();this.token='';if(this.relay.sessions.get(this.key)===this)this.relay.sessions.delete(this.key)}
}

export class Relay{
  constructor({clientId,clientSecret,connect,limits}){this.clientId=clientId;this.clientSecret=clientSecret;this.connect=connect;this.limits={...LIMITS,...limits};this.sessions=new Map()}
  // ws: an accepted server-side socket; key: identifies the browser session; token: its cTrader access token
  attach(ws,{key,token,account=''}){
    const c={subs:new Set(),open:true,send(text){if(this.open)try{ws.send(text)}catch{}},bye(code){if(!this.open)return;this.send(JSON.stringify({ev:'bye',code}));this.open=false;try{ws.close(1000,code)}catch{}}};
    const id=key+'|'+account;let up=this.sessions.get(id);
    if(!up){if(this.sessions.size>=this.limits.sessions){c.bye('busy');return}up=new Upstream(this,id,token,account);this.sessions.set(id,up)}
    if(up.clients.size>=this.limits.clientsPerSession){c.bye('too_many_tabs');return}
    clearTimeout(up.idle);up.clients.add(c);
    let windowAt=0,count=0;
    ws.addEventListener('message',async e=>{if(!c.open)return;const now=Date.now();if(now-windowAt>1000){windowAt=now;count=0}
      if(++count>this.limits.messagesPerSecond||typeof e.data!=='string'||e.data.length>this.limits.messageBytes){up.leave(c);c.bye('too_fast');return}
      let m;try{m=JSON.parse(e.data)}catch{return}if(!m||typeof m!=='object'||!Number.isInteger(m.id))return;
      try{await up.ready;c.send(JSON.stringify({id:m.id,ok:true,result:await up.op(c,m)}))}catch(err){c.send(JSON.stringify({id:m.id,ok:false,error:codeOf(err)}))}});
    const gone=()=>{if(c.open){c.open=false;try{ws.close(1000)}catch{}}up.leave(c)};ws.addEventListener('close',gone);ws.addEventListener('error',gone);
    up.ready.then(info=>c.send(JSON.stringify({ev:'ready',...info})),err=>c.bye(err.code));
  }
}
