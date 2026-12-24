// ZAFA Bridge: R|Protocol client (WebSocket + protobuf). Runs only on the owner's computer.
// Credentials are passed in once for login and are never stored, logged or returned.
import {EventEmitter} from 'node:events';
import {encode,decode,peekTemplate} from './proto.mjs';

export const TEMPLATES={10:'RequestLogin',11:'ResponseLogin',12:'RequestLogout',13:'ResponseLogout',16:'RequestRithmicSystemInfo',17:'ResponseRithmicSystemInfo',
  18:'RequestHeartbeat',19:'ResponseHeartbeat',75:'Reject',76:'UserAccountUpdate',77:'ForcedLogout',
  100:'RequestMarketDataUpdate',101:'ResponseMarketDataUpdate',113:'RequestFrontMonthContract',114:'ResponseFrontMonthContract',115:'RequestDepthByOrderSnapshot',116:'ResponseDepthByOrderSnapshot',117:'RequestDepthByOrderUpdates',118:'ResponseDepthByOrderUpdates',150:'LastTrade',151:'BestBidOffer',156:'OrderBook',160:'DepthByOrder',
  202:'RequestTimeBarReplay',203:'ResponseTimeBarReplay',206:'RequestTickBarReplay',207:'ResponseTickBarReplay',
  300:'RequestLoginInfo',301:'ResponseLoginInfo',302:'RequestAccountList',303:'ResponseAccountList',308:'RequestSubscribeForOrderUpdates',309:'ResponseSubscribeForOrderUpdates',
  310:'RequestTradeRoutes',311:'ResponseTradeRoutes',312:'RequestNewOrder',313:'ResponseNewOrder',314:'RequestModifyOrder',315:'ResponseModifyOrder',316:'RequestCancelOrder',317:'ResponseCancelOrder',
  320:'RequestShowOrders',321:'ResponseShowOrders',330:'RequestBracketOrder',331:'ResponseBracketOrder',346:'RequestCancelAllOrders',347:'ResponseCancelAllOrders',
  350:'TradeRoute',351:'RithmicOrderNotification',352:'ExchangeOrderNotification',3504:'RequestExitPosition',3505:'ResponseExitPosition',
  400:'RequestPnLPositionUpdates',401:'ResponsePnLPositionUpdates',402:'RequestPnLPositionSnapshot',403:'ResponsePnLPositionSnapshot',450:'InstrumentPnLPositionUpdate',451:'AccountPnLPositionUpdate'};
export const TID=Object.fromEntries(Object.entries(TEMPLATES).map(([k,v])=>[v,+k]));
export const INFRA={ticker:'TICKER_PLANT',order:'ORDER_PLANT',history:'HISTORY_PLANT',pnl:'PNL_PLANT'};

/** Every template the bridge uses must exist in the owner's kit, otherwise refuse to start. */
export function checkSchema(schema){
  const missing=Object.values(TEMPLATES).filter(n=>!schema[n]);
  if(missing.length)throw Error('kit is missing messages: '+missing.join(', '));
  return true;
}

// Fields the chart is drawn from. A newer kit that renames one would otherwise give an empty chart without a word.
const CHART_FIELDS={ResponseTimeBarReplay:['marker','open_price','high_price','low_price','close_price','volume'],LastTrade:['symbol','trade_price','aggressor','ssboe'],BestBidOffer:['symbol','bid_price','ask_price'],RequestTimeBarReplay:['symbol','exchange','bar_type','bar_type_period','start_index','finish_index'],RequestMarketDataUpdate:['symbol','exchange','request','update_bits']};
export const missingFields=schema=>Object.entries(CHART_FIELDS).flatMap(([n,fs])=>fs.filter(f=>!schema[n]?.fields[f]).map(f=>n+'.'+f));

const ok=m=>Array.isArray(m.rp_code)&&m.rp_code[0]==='0';
const rpText=m=>(m.rp_code||[]).join(' ')||'no response code';

export class Plant extends EventEmitter{
  constructor(schema,url,name,{timeout=15000,WS=globalThis.WebSocket}={}){super();Object.assign(this,{schema,url,name,timeout,WS});this.seq=0;this.pending=new Map();this.hb=null;this.ws=null;this.closed=false;this.on('error',()=>{})}// an 'error' nobody listens to would end the whole bridge
  open(){
    return new Promise((resolve,reject)=>{
      const ws=new this.WS(this.url);ws.binaryType='arraybuffer';this.ws=ws;
      const to=setTimeout(()=>{reject(Error(this.name+': connect timeout'));try{ws.close()}catch{}},this.timeout);
      ws.onopen=()=>{clearTimeout(to);resolve(this)};
      ws.onerror=e=>{clearTimeout(to);reject(Error(this.name+': connection error'+(e?.message?' · '+e.message:'')))};
      ws.onclose=()=>{this.stopHeartbeat();for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error(this.name+': connection closed'))}this.pending.clear();if(!this.closed)this.emit('closed')};
      // one message this version cannot handle is reported and skipped; it must never end the bridge (Node turns a throw in here into a crash)
      ws.onmessage=e=>{try{this.receive(new Uint8Array(e.data))}catch(err){this.emit('error',Error(this.name+': message skipped · '+(err?.message||err)))}};
    });
  }
  frame(type,obj={}){const tid=TID[type];if(!tid)throw Error('no template for '+type);return encode(this.schema,type,{template_id:tid,...obj})}
  send(type,obj){if(this.ws?.readyState!==1)throw Error(this.name+': not connected');this.ws.send(this.frame(type,obj));this.emit('trace','out',type,obj)}
  /** Send a request and collect every response row until the one carrying rp_code. */
  request(type,obj={}){
    const key=this.name[0]+(++this.seq),respType=TEMPLATES[TID[type]+1];
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(key);reject(Error(`${this.name}: ${type} timeout`))},this.timeout);
      this.pending.set(key,{resolve,reject,timer,rows:[],respType});
      try{this.send(type,{...obj,user_msg:[key]})}catch(e){clearTimeout(timer);this.pending.delete(key);reject(e)}
    });
  }
  receive(buf){
    let tid,name,msg;
    try{tid=peekTemplate(buf);name=TEMPLATES[tid];if(!name){this.emit('unknown',tid);return}msg=decode(this.schema,name,buf)}catch(e){this.emit('error',Error(this.name+': decode failed · '+e.message));return}
    this.emit('trace','in',name,msg);
    const key=msg.user_msg?.[0];let p=key&&this.pending.get(key);
    if(!p&&(msg.rp_code||msg.rq_handler_rp_code))for(const v of this.pending.values())if(v.respType===name){p=v;break}
    if(p&&(name===p.respType||name==='Reject')){
      if(msg.rp_code){
        clearTimeout(p.timer);for(const [k,v] of this.pending)if(v===p)this.pending.delete(k);
        if(ok(msg))p.resolve({last:msg,rows:p.rows});
        else{const err=Error(`${this.name}: ${name} · ${rpText(msg)}`);err.rp=msg.rp_code;p.reject(err)}
      }else p.rows.push(msg);
      return;
    }
    if(name==='ResponseHeartbeat')return;
    this.emit('message',name,msg);
  }
  startHeartbeat(seconds){this.stopHeartbeat();const ms=Math.max(5,Number(seconds)||60)*1000*.8;this.hb=setInterval(()=>{try{this.send('RequestHeartbeat',{})}catch{}},ms);this.hb.unref?.()}
  stopHeartbeat(){if(this.hb)clearInterval(this.hb);this.hb=null}
  async close(){this.closed=true;this.stopHeartbeat();try{if(this.ws?.readyState===1){this.send('RequestLogout',{user_msg:['bye']});await new Promise(r=>setTimeout(r,150))}}catch{}try{this.ws?.close()}catch{}}
}

/** List the Rithmic systems available on a gateway (no credentials involved). */
export async function listSystems(schema,url,opts){
  const p=new Plant(schema,url,'system',opts);await p.open();
  try{const r=await p.request('RequestRithmicSystemInfo',{});return r.last.system_name||[]}
  finally{p.closed=true;try{p.ws.close()}catch{}}
}

const num=v=>{const n=Number(v);return Number.isFinite(n)?n:null};
const isWorking=o=>!/complete|cancelled|rejected/i.test(String(o.status||''));

// Front contract of a quarterly equity index future: the nearest H/M/U/Z month whose roll date (3rd Friday minus 8 days) has not passed.
export function indexFront(root,now=new Date()){
  for(let i=0;i<15;i++){const y=now.getUTCFullYear(),m=now.getUTCMonth()+i,d=new Date(Date.UTC(y,m,1)),code='FGHJKMNQUVXZ'[d.getUTCMonth()];if(!'HMUZ'.includes(code))continue;
    const fri=1+((5-d.getUTCDay()+7)%7)+14,roll=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),fri-8);if(now.getTime()<roll)return root+code+(d.getUTCFullYear()%10)}
  throw Error('no contract');
}
export class RithmicSession extends EventEmitter{
  #cred=null;
  constructor({schema,url,appName,appVersion,WS,retryDelays=[1000,2000,5000,10000,20000,30000,30000,30000]}={}){super();Object.assign(this,{schema,url,appName,appVersion,WS,retryDelays});this.plants={};this.accounts=[];this.routes=[];this.orders=new Map();this.positions=new Map();this.pnl=new Map();this.md=new Map();this.user=null;this.fcm=null;this.ib=null;this.userType=3;this.system=null;this.kinds=null;this.reconnecting=false}
  get connected(){return !!this.plants.order}
  /** keep:true holds the credentials in this process's memory only, so a dropped connection can log in again; logout or a forced logout clears them. */
  async login({user,password,system,plants=['ticker','order','pnl','history'],keep=false}){
    if(this.connected||this.reconnecting)throw Error('already logged in');
    if(!user||!password||!system)throw Error('user, password and system are required');
    await this.openPlants(user,password,system,plants);
    this.system=system;this.kinds=plants;if(keep){const c=Object.freeze({user,password});this.#cred=()=>c}else this.#cred=null;
    await this.loadAccounts();
    return this.snapshot();
  }
  get autoReconnect(){return !!this.#cred}
  async openPlants(user,password,system,plants){
    const opened=[];
    try{
      const results=await Promise.all(plants.map(async kind=>{
        const p=new Plant(this.schema,this.url,kind,{WS:this.WS});p.on('trace',(dir,n,m)=>this.emit('trace',kind,dir,n,m));await p.open();opened.push(p);
        const r=await p.request('RequestLogin',{template_version:'5.55',user,password,app_name:this.appName,app_version:this.appVersion,system_name:system,infra_type:INFRA[kind]});
        p.startHeartbeat(r.last.heartbeat_interval);
        p.on('message',(n,m)=>this.route(kind,n,m));
        p.on('closed',()=>this.lost(kind));
        p.on('error',e=>this.emit('log',e.message));
        return [kind,p,r.last];
      }));
      for(const [kind,p] of results)this.plants[kind]=p;
      const order=results.find(r=>r[0]==='order')?.[2];
      this.user=user;this.system=system;this.fcm=order?.fcm_id;this.ib=order?.ib_id;
    }catch(e){for(const p of opened){p.closed=true;try{p.ws.close()}catch{}}this.plants={};throw e}
  }
  async loadAccounts(){
    const op=this.plants.order;
    const info=await op.request('RequestLoginInfo',{});
    this.fcm=info.last.fcm_id??this.fcm;this.ib=info.last.ib_id??this.ib;
    const ut=info.last.user_type;this.userType=typeof ut==='string'?ut:(ut??'USER_TYPE_TRADER');
    const acc=await op.request('RequestAccountList',{fcm_id:this.fcm,ib_id:this.ib,user_type:this.userType});
    this.accounts=acc.rows.filter(a=>a.account_id).map(a=>({id:a.account_id,name:a.account_name||a.account_id,fcm:a.fcm_id,ib:a.ib_id,currency:a.account_currency||'USD',lossLimit:num(a.loss_limit),autoLiq:a.account_auto_liquidate||null}));
    const tr=await op.request('RequestTradeRoutes',{subscribe_for_updates:true});
    this.routes=tr.rows.filter(r=>r.trade_route).map(r=>({fcm:r.fcm_id,ib:r.ib_id,exchange:r.exchange,route:r.trade_route,status:r.status,isDefault:!!r.is_default}));
    for(const a of this.accounts){
      await op.request('RequestSubscribeForOrderUpdates',{fcm_id:a.fcm,ib_id:a.ib,account_id:a.id}).catch(e=>this.emit('log',e.message));
      if(this.plants.pnl){
        await this.plants.pnl.request('RequestPnLPositionUpdates',{request:'SUBSCRIBE',fcm_id:a.fcm,ib_id:a.ib,account_id:a.id}).catch(e=>this.emit('log',e.message));
        await this.plants.pnl.request('RequestPnLPositionSnapshot',{fcm_id:a.fcm,ib_id:a.ib,account_id:a.id}).catch(e=>this.emit('log',e.message));
      }
      await op.request('RequestShowOrders',{fcm_id:a.fcm,ib_id:a.ib,account_id:a.id}).catch(e=>this.emit('log',e.message));
    }
    this.emit('accounts',this.snapshot());
  }
  snapshot(){return {user:this.user,system:this.system,accounts:this.accounts,routes:this.routes.map(({exchange,route,status,isDefault})=>({exchange,route,status,isDefault})),orders:[...this.orders.values()],positions:[...this.positions.values()],pnl:[...this.pnl.values()]}}
  lost(kind){if(this.reconnecting)return;if(this.#cred){this.reconnect(kind);return}this.emit('status',{state:'lost',plant:kind});this.logout().catch(()=>{})}
  /** A plant dropped: close the others, log in again with backoff, then restore accounts, order/P&L updates and market data. */
  async reconnect(kind){
    this.reconnecting=true;const subs=[...this.md.values()],ps=Object.values(this.plants);this.plants={};this.md.clear();
    for(const p of ps){p.closed=true;p.stopHeartbeat();try{p.ws?.close()}catch{}}
    for(let i=0;i<this.retryDelays.length&&this.#cred;i++){
      this.emit('status',{state:'reconnecting',plant:kind,attempt:i+1});await new Promise(r=>setTimeout(r,this.retryDelays[i]));if(!this.#cred)break;
      try{const c=this.#cred();await this.openPlants(c.user,c.password,this.system,this.kinds);await this.loadAccounts();
        for(const x of subs)await this.subscribe(x.symbol,x.exchange).catch(e=>this.emit('log','resubscribe failed: '+e.message));
        this.reconnecting=false;this.emit('status',{state:'reconnected',attempt:i+1});return true}
      catch(e){for(const p of Object.values(this.plants)){p.closed=true;try{p.ws?.close()}catch{}}this.plants={};this.emit('log','reconnect attempt '+(i+1)+' failed: '+e.message)}}
    this.reconnecting=false;const gaveUp=!!this.#cred;this.#cred=null;if(gaveUp){this.emit('status',{state:'lost',plant:kind});await this.logout().catch(()=>{})}return false}
  async logout(){this.#cred=null;const ps=Object.values(this.plants);this.plants={};this.md.clear();await Promise.all(ps.map(p=>p.close()));this.user=null;this.emit('status',{state:'logged-out'})}
  account(id){const a=this.accounts.find(x=>x.id===id);if(!a)throw Error('unknown account');return a}
  routeFor(a,exchange){const rs=this.routes.filter(r=>r.exchange===exchange&&(!r.fcm||r.fcm===a.fcm)&&(!r.ib||r.ib===a.ib));const r=rs.find(x=>x.isDefault)||rs[0];if(!r)throw Error('no trade route for '+exchange);return r.route}

  // ---------- market data ----------
  async frontMonth(root,exchange){const r=await this.plants.ticker.request('RequestFrontMonthContract',{symbol:root,exchange,need_updates:false});return {symbol:r.last.trading_symbol||r.last.symbol,exchange:r.last.trading_exchange||exchange}}
  /** Front month from Rithmic; when the system has no front-month data (e.g. Rithmic Test answers "7 no data"),
   *  try the next listed contracts by calendar and keep the one that trades most in a short probe. */
  async resolveContract(root,exchange,months,{probeMs=6000,now=new Date()}={}){
    try{return await this.frontMonth(root,exchange)}catch(e){if(!/no data/i.test(e.message)||!months)throw e}
    // equity index futures (HMUZ): CME rolls 8 days before the 3rd-Friday expiry, the same contract charts call NQ1!/ES1!
    if(months==='HMUZ')return {symbol:indexFront(root,now),exchange};
    const cands=[];for(let i=0;cands.length<2&&i<14;i++){const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+i,1)),code='FGHJKMNQUVXZ'[d.getUTCMonth()];if(months.includes(code))cands.push(root+code+(d.getUTCFullYear()%10))}
    const seen=new Map(),tr=t=>{if(cands.includes(t.symbol))seen.set(t.symbol,(seen.get(t.symbol)||0)+(t.q||1))},bb=b=>{if(cands.includes(b.symbol)&&!seen.has(b.symbol))seen.set(b.symbol,0)};
    this.on('trade',tr);this.on('bbo',bb);
    try{for(const s of cands)await this.plants.ticker.request('RequestMarketDataUpdate',{symbol:s,exchange,request:'SUBSCRIBE',update_bits:1|2}).catch(()=>{});await new Promise(r=>setTimeout(r,probeMs))}
    finally{this.off('trade',tr);this.off('bbo',bb);for(const s of cands)if(!this.md.has(s+'.'+exchange))await this.plants.ticker.request('RequestMarketDataUpdate',{symbol:s,exchange,request:'UNSUBSCRIBE',update_bits:1|2}).catch(()=>{})}
    // nearest listed contract with data is the front month; move to the next one only when it clearly trades more (roll week)
    const [c0,c1]=cands,v0=seen.get(c0),v1=seen.get(c1);let pick=v0!=null?c0:v1!=null?c1:null;if(v0!=null&&v1!=null&&v1>=10&&v1>2*v0)pick=c1;
    // a quiet market (or the test system) may send nothing during the probe: pick by the calendar, skipping the contract of the
    // current month, which is in delivery or already expired (GC in December -> GCG7, CL in December -> CLF7)
    if(!pick)pick=c0&&'FGHJKMNQUVXZ'.indexOf(c0[c0.length-2])===now.getUTCMonth()&&c1?c1:c0;
    if(!pick)throw Error('Rithmic sends no data for '+root);
    return {symbol:pick,exchange};
  }
  async subscribe(symbol,exchange){const k=symbol+'.'+exchange;if(this.md.has(k))return;await this.plants.ticker.request('RequestMarketDataUpdate',{symbol,exchange,request:'SUBSCRIBE',update_bits:1|2|4});this.md.set(k,{symbol,exchange})}
  /** Order-by-order depth (MBO): snapshot, then live updates. Needs the market-by-order permission on the Rithmic user. */
  async subscribeMbo(symbol,exchange){const k=symbol+'.'+exchange;this.mbo=this.mbo||new Set();if(this.mbo.has(k))return {rows:0};
    const r=await this.plants.ticker.request('RequestDepthByOrderSnapshot',{symbol,exchange});let n=0;const rows=[];
    for(const x of r.rows||[]){const side=x.depth_side==='BUY'?'buy':x.depth_side==='SELL'?'sell':null,sz=x.depth_size_64||x.depth_size||[];(x.exchange_order_id||[]).forEach((id,i)=>{rows.push({update:'NEW',side,price:x.depth_price,size:Number(sz[i]||0),prio:x.depth_order_priority?.[i]!=null?String(x.depth_order_priority[i]):null,id});n++})}
    if(rows.length)this.emit('mbo',{symbol,exchange,snapshot:true,rows,t:Date.now()});
    await this.plants.ticker.request('RequestDepthByOrderUpdates',{symbol,exchange,request:'SUBSCRIBE'});this.mbo.add(k);return {rows:n}}
  async unsubscribeMbo(symbol,exchange){const k=symbol+'.'+exchange;if(!this.mbo?.has(k))return;this.mbo.delete(k);await this.plants.ticker.request('RequestDepthByOrderUpdates',{symbol,exchange,request:'UNSUBSCRIBE'}).catch(()=>{})}
  async unsubscribe(symbol,exchange){const k=symbol+'.'+exchange;if(!this.md.has(k))return;this.md.delete(k);await this.plants.ticker.request('RequestMarketDataUpdate',{symbol,exchange,request:'UNSUBSCRIBE',update_bits:1|2|4}).catch(()=>{})}
  async bars(symbol,exchange,minutes,fromSec,toSec){
    if(!this.plants.history)throw Error('history plant not connected');
    const r=await this.plants.history.request('RequestTimeBarReplay',{symbol,exchange,bar_type:minutes>=1440?'DAILY_BAR':'MINUTE_BAR',bar_type_period:minutes>=1440?1:minutes,start_index:fromSec,finish_index:toSec,direction:'LAST',time_order:'FORWARDS',user_max_count:2000}).catch(e=>{if(e.rp?.[0]==='7')return {rows:[]};throw e});// 7 = no data: an empty answer, not a failure
    const good=r.rows.filter(b=>b.marker&&b.close_price>0);if(r.rows.length&&!good.length)throw Error('Rithmic sent '+r.rows.length+' candles this version cannot read');
    return good.map(b=>({t:b.marker*1000,o:b.open_price,h:b.high_price,l:b.low_price,c:b.close_price,v:Number(b.volume||0),buy:Number(b.ask_volume||0),sell:Number(b.bid_volume||0),n:Number(b.num_trades||0)}));
  }

  // Trade-by-trade history: Rithmic 1-tick bars. Each one is a single print; the volume at the ask was bought, at the bid sold.
  async ticks(symbol,exchange,fromSec,toSec,max=10000){
    if(!this.plants.history)throw Error('history plant not connected');
    const r=await this.plants.history.request('RequestTickBarReplay',{symbol,exchange,bar_type:'TICK_BAR',bar_sub_type:'REGULAR',bar_type_specifier:'1',start_index:fromSec,finish_index:toSec,direction:'LAST',time_order:'FORWARDS',user_max_count:max});
    const out=[];
    for(const b of r.rows){const s=Number(b.data_bar_ssboe?.[0]),us=Number(b.data_bar_usecs?.[0]||0),p=Number(b.close_price);if(!(s>0)||!(p>0))continue;
      const t=s*1000+Math.floor(us/1000),buy=Number(b.ask_volume||0),sell=Number(b.bid_volume||0);if(buy>0)out.push({t,p,q:buy,side:'buy'});if(sell>0)out.push({t,p,q:sell,side:'sell'})}
    return out;
  }

  // ---------- orders (the risk guard runs before any of these is called) ----------
  base(accountId){const a=this.account(accountId);return {a,f:{fcm_id:a.fcm,ib_id:a.ib,account_id:a.id}}}
  priceFields(type,price){if(type==='market')return {price_type:'MARKET'};if(type==='limit')return {price_type:'LIMIT',price};if(type==='stop')return {price_type:'STOP_MARKET',trigger_price:price};throw Error('bad order type')}
  async newOrder({account,symbol,exchange,side,type,qty,price,tag}){
    const {a,f}=this.base(account);
    const r=await this.plants.order.request('RequestNewOrder',{...f,user_tag:tag,symbol,exchange,quantity_64:qty,transaction_type:side==='buy'?'BUY':'SELL',duration:'DAY',...this.priceFields(type,price),trade_route:this.routeFor(a,exchange),manual_or_auto:'MANUAL'});
    return {basket:r.last.basket_id||r.rows.find(x=>x.basket_id)?.basket_id||null};
  }
  async bracketOrder({account,symbol,exchange,side,type,qty,price,targetTicks,stopTicks,tag}){
    const {a,f}=this.base(account);
    const bt=targetTicks&&stopTicks?'TARGET_AND_STOP':targetTicks?'TARGET_ONLY':'STOP_ONLY';
    const r=await this.plants.order.request('RequestBracketOrder',{...f,user_tag:tag,symbol,exchange,quantity_64:qty,transaction_type:side==='buy'?'BUY':'SELL',duration:'DAY',...this.priceFields(type,price),trade_route:this.routeFor(a,exchange),manual_or_auto:'MANUAL',user_type:this.userType,bracket_type:bt,
      ...(targetTicks?{target_ticks:targetTicks,target_quantity_64:qty}:{}),...(stopTicks?{stop_ticks:stopTicks,stop_quantity_64:qty}:{})});
    return {basket:r.last.basket_id||r.rows.find(x=>x.basket_id)?.basket_id||null};
  }
  async modify({account,basket,price,qty}){
    const {f}=this.base(account);const o=this.orders.get(basket);if(!o)throw Error('unknown order');
    const type=o.type==='stop'?'stop':o.type==='limit'?'limit':null;if(!type)throw Error('only working limit or stop orders can be moved');
    await this.plants.order.request('RequestModifyOrder',{...f,basket_id:basket,symbol:o.symbol,exchange:o.exchange,quantity_64:qty??o.qty,...this.priceFields(type,price),manual_or_auto:'MANUAL'});
  }
  async cancel({account,basket}){const {f}=this.base(account);await this.plants.order.request('RequestCancelOrder',{...f,basket_id:basket,manual_or_auto:'MANUAL'})}
  async cancelAll({account}){const {f}=this.base(account);await this.plants.order.request('RequestCancelAllOrders',{...f,user_type:this.userType,manual_or_auto:'MANUAL'})}
  async exitPosition({account,symbol,exchange}){const {f}=this.base(account);await this.plants.order.request('RequestExitPosition',{...f,symbol,exchange,manual_or_auto:'MANUAL'})}

  // ---------- inbound ----------
  route(plant,name,m){
    switch(name){
      case 'LastTrade':if(m.trade_price!=null&&!m.is_snapshot)this.emit('trade',{symbol:m.symbol,exchange:m.exchange,p:m.trade_price,q:Number(m.trade_size_64??m.trade_size??0),side:m.aggressor==='BUY'?'buy':m.aggressor==='SELL'?'sell':null,t:m.ssboe?m.ssboe*1000+Math.floor((m.usecs||0)/1000):Date.now(),vol:m.volume!=null?Number(m.volume):null});break;
      case 'BestBidOffer':this.emit('bbo',{symbol:m.symbol,exchange:m.exchange,bid:m.bid_price,bidSize:num(m.bid_size_64??m.bid_size),ask:m.ask_price,askSize:num(m.ask_size_64??m.ask_size),t:m.ssboe?m.ssboe*1000:Date.now()});break;
      case 'DepthByOrder':{const sz=m.depth_size_64||m.depth_size||[],rows=(m.exchange_order_id||[]).map((id,i)=>({update:m.update_type?.[i]||'CHANGE',side:m.transaction_type?.[i]==='BUY'?'buy':m.transaction_type?.[i]==='SELL'?'sell':null,price:m.depth_price?.[i],size:Number(sz[i]||0),prio:m.depth_order_priority?.[i]!=null?String(m.depth_order_priority[i]):null,id}));
        if(rows.length)this.emit('mbo',{symbol:m.symbol,exchange:m.exchange,rows,t:m.ssboe?m.ssboe*1000+Math.floor((m.usecs||0)/1000):Date.now()});break}
      case 'OrderBook':this.emit('book',{symbol:m.symbol,exchange:m.exchange,type:m.update_type,bids:(m.bid_price||[]).map((p,i)=>[p,Number((m.bid_size_64||m.bid_size||[])[i]||0)]),asks:(m.ask_price||[]).map((p,i)=>[p,Number((m.ask_size_64||m.ask_size||[])[i]||0)]),t:m.ssboe?m.ssboe*1000:Date.now()});break;
      case 'RithmicOrderNotification':{
        if(!m.basket_id)break;const prev=this.orders.get(m.basket_id)||{};
        const o={...prev,basket:m.basket_id,account:m.account_id,symbol:m.symbol,exchange:m.exchange,side:m.transaction_type==='BUY'?'buy':m.transaction_type==='SELL'?'sell':prev.side,
          type:{LIMIT:'limit',MARKET:'market',STOP_MARKET:'stop',STOP_LIMIT:'stop-limit'}[m.price_type]||prev.type,qty:Number(m.quantity_64??m.quantity??prev.qty??0),
          price:m.price_type==='STOP_MARKET'||m.price_type==='STOP_LIMIT'?num(m.trigger_price):num(m.price)??prev.price,status:m.status||prev.status,filled:Number(m.total_fill_size_64??m.total_fill_size??prev.filled??0),
          avg:num(m.avg_fill_price)??prev.avg,reason:m.completion_reason||prev.reason||null,text:m.text||m.report_text||prev.text||null,bracket:m.bracket_type||prev.bracket||null,parent:m.original_basket_id||prev.parent||null,t:m.ssboe?m.ssboe*1000:Date.now()};
        o.working=isWorking(o);this.orders.set(o.basket,o);if(this.orders.size>2000){for(const [k,v] of this.orders)if(!v.working){this.orders.delete(k);if(this.orders.size<=1500)break}}
        this.emit('order',o);break}
      case 'ExchangeOrderNotification':
        if(m.notify_type==='FILL'&&m.fill_price!=null)this.emit('fill',{basket:m.basket_id,account:m.account_id,symbol:m.symbol,exchange:m.exchange,side:m.transaction_type==='BUY'?'buy':'sell',price:m.fill_price,qty:Number(m.fill_size_64??m.fill_size??0),id:m.fill_id||null,t:m.ssboe?m.ssboe*1000:Date.now()});
        else if(m.notify_type==='REJECT')this.emit('reject',{basket:m.basket_id,account:m.account_id,symbol:m.symbol,text:m.text||m.report_text||'rejected'});
        break;
      case 'InstrumentPnLPositionUpdate':{const k=m.account_id+'|'+m.symbol+'|'+m.exchange;const p={account:m.account_id,symbol:m.symbol,exchange:m.exchange,qty:Number(m.net_quantity??0),avg:num(m.avg_open_fill_price),openPnL:num(m.open_position_pnl),dayPnL:num(m.day_pnl),buyQty:Number(m.order_buy_qty||0),sellQty:Number(m.order_sell_qty||0)};this.positions.set(k,p);this.emit('position',p);break}
      case 'AccountPnLPositionUpdate':{const p={account:m.account_id,balance:num(m.account_balance),openPnL:num(m.open_position_pnl),closedPnL:num(m.closed_position_pnl),dayPnL:num(m.day_pnl),buyingPower:num(m.available_buying_power),t:Date.now()};this.pnl.set(m.account_id,p);this.emit('pnl',p);break}
      case 'ForcedLogout':this.#cred=null;this.emit('status',{state:'forced-logout',plant});this.logout().catch(()=>{});break;
      case 'Reject':this.emit('log',plant+': reject · '+rpText(m));break;
      case 'TradeRoute':{const r={fcm:m.fcm_id,ib:m.ib_id,exchange:m.exchange,route:m.trade_route,status:m.status,isDefault:!!m.is_default};const i=this.routes.findIndex(x=>x.exchange===r.exchange&&x.route===r.route&&x.fcm===r.fcm);if(i>=0)this.routes[i]=r;else if(r.route)this.routes.push(r);break}
      default:break;
    }
  }
}
