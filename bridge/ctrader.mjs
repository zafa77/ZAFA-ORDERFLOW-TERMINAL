// ZAFA Bridge: cTrader Open API connector (JSON over WebSocket, port 5036). One connection per environment.
// Credentials (client id/secret, access token) stay in memory on this computer and are never logged.
// Prices from cTrader are integers in 1/100000 of the price; volumes are in 0.01 of a unit ("cents").
import {EventEmitter} from 'node:events';

export const CT_HOSTS={demo:'demo.ctraderapi.com',live:'live.ctraderapi.com'};
export const PT={HEARTBEAT:51,ERROR:50,APP_AUTH_REQ:2100,APP_AUTH_RES:2101,ACC_AUTH_REQ:2102,ACC_AUTH_RES:2103,NEW_ORDER:2106,CANCEL_ORDER:2108,AMEND_ORDER:2109,AMEND_SLTP:2110,CLOSE_POSITION:2111,
  SYMBOLS_REQ:2114,SYMBOLS_RES:2115,SYMBOL_BY_ID_REQ:2116,SYMBOL_BY_ID_RES:2117,TRADER_REQ:2121,TRADER_RES:2122,TRADER_UPDATED:2123,RECONCILE_REQ:2124,RECONCILE_RES:2125,EXECUTION:2126,
  SUB_SPOTS_REQ:2127,SUB_SPOTS_RES:2128,UNSUB_SPOTS_REQ:2129,UNSUB_SPOTS_RES:2130,SPOT:2131,ORDER_ERROR:2132,DEAL_LIST_REQ:2133,DEAL_LIST_RES:2134,TRENDBARS_REQ:2137,TRENDBARS_RES:2138,OA_ERROR:2142,TOKEN_INVALIDATED:2147,
  CLIENT_DISCONNECT:2148,ACCOUNTS_BY_TOKEN_REQ:2149,ACCOUNTS_BY_TOKEN_RES:2150,ACC_LOGOUT_REQ:2162,ACC_LOGOUT_RES:2163,ACC_DISCONNECT:2164};
const PERIOD={1:1,5:5,15:7,30:8,60:9,240:10,1440:12};
const SCALE=100000;
const num=v=>v==null||v===''?null:Number(v);
const round=(v,d)=>Number(Number(v).toFixed(Math.max(0,Math.min(10,d))));
// popular instruments, matched against the broker's own symbol names (they differ between brokers)
export const POPULAR=[['EURUSD'],['GBPUSD'],['USDJPY'],['XAUUSD','GOLD'],['XAGUSD','SILVER'],['US500','SPX500','US500.cash','USA500'],['NAS100','USTEC','US100','US100.cash','USA100'],['US30','DJ30','US30.cash','USA30'],
  ['GER40','DE40','GER40.cash','DAX40'],['UK100','FTSE100'],['XTIUSD','USOIL','WTI','SpotCrude'],['XBRUSD','UKOIL','BRENT','SpotBrent'],['BTCUSD'],['ETHUSD'],['AUDUSD'],['USDCAD']];

export class CTraderSession extends EventEmitter{
  constructor({env='demo',clientId,clientSecret,WebSocketImpl=globalThis.WebSocket,url,heartbeatMs=10000,timeoutMs=15000}={}){
    super();this.env=env==='live'?'live':'demo';this.url=url||`wss://${CT_HOSTS[this.env]}:5036`;this.WS=WebSocketImpl;this.heartbeatMs=heartbeatMs;this.timeoutMs=timeoutMs;
    this.#client={clientId:String(clientId||''),clientSecret:String(clientSecret||'')};
    this.ws=null;this.seq=0;this.pending=new Map();this.connected=false;this.accounts=[];this.symbols=new Map();this.byName=new Map();this.details=new Map();this.spots=new Map();this.subs=new Set();
    this.positions=new Map();this.orders=new Map();this.traders=new Map();this.dayStart=new Map();this.beat=null;
  }
  #client;#token='';
  // -------------------------------------------------- transport
  open(){return new Promise((res,rej)=>{let ws;try{ws=new this.WS(this.url)}catch(e){rej(e);return}this.ws=ws;let done=false;
    const fail=e=>{if(!done){done=true;rej(e instanceof Error?e:Error('cTrader connection failed'))}};
    ws.onopen=()=>{done=true;this.beat=setInterval(()=>this.raw(PT.HEARTBEAT,{}),this.heartbeatMs);res()};
    ws.onerror=()=>fail(Error('cTrader connection error'));
    ws.onclose=()=>{clearInterval(this.beat);this.beat=null;const was=this.connected;this.connected=false;for(const p of this.pending.values()){clearTimeout(p.timer);p.rej(Error('cTrader connection closed'))}this.pending.clear();fail(Error('cTrader connection closed'));if(was)this.emit('status',{state:'lost',broker:'ctrader'})};
    ws.onmessage=e=>{let m;try{m=JSON.parse(typeof e.data==='string'?e.data:Buffer.from(e.data).toString('utf8'))}catch{return}this.receive(m)}})}
  raw(payloadType,payload,clientMsgId){if(this.ws?.readyState!==1)return;const msg={payloadType,payload};if(clientMsgId)msg.clientMsgId=clientMsgId;this.ws.send(JSON.stringify(msg))}
  req(payloadType,payload,expect){return new Promise((res,rej)=>{if(this.ws?.readyState!==1){rej(Error('Not connected to cTrader.'));return}const id='z'+(++this.seq);
    const timer=setTimeout(()=>{this.pending.delete(id);rej(Error('cTrader did not answer in time.'))},this.timeoutMs);this.pending.set(id,{res,rej,timer,expect});this.raw(payloadType,payload,id)})}
  receive(m){const t=m.payloadType,d=m.payload||{};
    const p=m.clientMsgId&&this.pending.get(m.clientMsgId);
    if(p&&(t===PT.OA_ERROR||t===PT.ERROR||t===PT.ORDER_ERROR)){this.pending.delete(m.clientMsgId);clearTimeout(p.timer);p.rej(Error(d.description?`${d.errorCode}: ${d.description}`:String(d.errorCode||'cTrader error')))}
    else if(p&&(!p.expect||p.expect===t)){this.pending.delete(m.clientMsgId);clearTimeout(p.timer);p.res(d)}
    this.event(t,d)}
  // -------------------------------------------------- login
  async login({accessToken}){
    this.#token=String(accessToken||'');if(!this.#client.clientId||!this.#client.clientSecret||!this.#token)throw Error('cTrader needs the Client ID, the Client Secret and an access token.');
    await this.open();
    try{
      await this.req(PT.APP_AUTH_REQ,{clientId:this.#client.clientId,clientSecret:this.#client.clientSecret},PT.APP_AUTH_RES);
      const list=await this.req(PT.ACCOUNTS_BY_TOKEN_REQ,{accessToken:this.#token},PT.ACCOUNTS_BY_TOKEN_RES);
      const wanted=(list.ctidTraderAccount||[]).filter(a=>!!a.isLive===(this.env==='live'));
      if(!wanted.length)throw Error(this.env==='live'?'This access token has no live cTrader accounts.':'This access token has no demo cTrader accounts.');
      this.accounts=[];
      for(const a of wanted){const id=String(a.ctidTraderAccountId);
        await this.req(PT.ACC_AUTH_REQ,{ctidTraderAccountId:Number(id),accessToken:this.#token},PT.ACC_AUTH_RES);
        const tr=(await this.req(PT.TRADER_REQ,{ctidTraderAccountId:Number(id)},PT.TRADER_RES)).trader||{};this.trader(id,tr);
        this.accounts.push({id:'ct:'+id,raw:id,name:(a.brokerTitleShort||'cTrader')+' '+(a.traderLogin??id),live:!!a.isLive,broker:'ctrader'})}
      const first=this.accounts[0].raw;
      const syms=await this.req(PT.SYMBOLS_REQ,{ctidTraderAccountId:Number(first)},PT.SYMBOLS_RES);
      for(const s of syms.symbol||[])if(s.enabled!==false&&s.symbolName){const x={id:Number(s.symbolId),name:String(s.symbolName),description:s.description||''};this.symbols.set(x.id,x);this.byName.set(x.name.toUpperCase(),x)}
      for(const a of this.accounts)await this.reconcile(a.raw);
      this.connected=true;
    }catch(e){this.close();throw e}
    return this.snapshot()}
  popular(){const out=[];for(const names of POPULAR){for(const n of names){const s=this.byName.get(n.toUpperCase());if(s){out.push({name:s.name,description:s.description});break}}}return out}
  search(q){q=String(q||'').toUpperCase();const out=[];for(const s of this.symbols.values())if(s.name.toUpperCase().includes(q)){out.push({name:s.name,description:s.description});if(out.length>=40)break}return out}
  async reconcile(acct){const r=await this.req(PT.RECONCILE_REQ,{ctidTraderAccountId:Number(acct)},PT.RECONCILE_RES);
    for(const k of [...this.positions.keys()])if(k.startsWith(acct+'|'))this.positions.delete(k);for(const k of [...this.orders.keys()])if(this.orders.get(k).raw===acct)this.orders.delete(k);
    for(const p of r.position||[])this.positions.set(acct+'|'+p.positionId,this.positionOf(acct,p));
    for(const o of r.order||[])if(!o.closingOrder)this.orders.set(String(o.orderId),this.orderOf(acct,o));
    const ids=new Set([...this.positions.values()].filter(p=>p.raw===acct).map(p=>p.symbolId));for(const id of ids){await this.detail(id).catch(()=>{});await this.spot(acct,id).catch(()=>{})}}
  trader(acct,tr){const md=Number(tr.moneyDigits??2),bal=num(tr.balance);const t={balance:bal==null?null:bal/10**md,moneyDigits:md};this.traders.set(acct,t);if(!this.dayStart.has(acct)&&t.balance!=null)this.dayStart.set(acct,{day:new Date().toISOString().slice(0,10),balance:t.balance})}
  // -------------------------------------------------- symbols and market data
  symbolByName(name){const s=this.byName.get(String(name).toUpperCase());if(!s)throw Error('Unknown cTrader symbol: '+name);return s}
  async detail(id){if(this.details.has(id))return this.details.get(id);const acct=this.accounts[0]?.raw;const r=await this.req(PT.SYMBOL_BY_ID_REQ,{ctidTraderAccountId:Number(acct),symbolId:[id]},PT.SYMBOL_BY_ID_RES);
    const s=(r.symbol||[])[0];if(!s)throw Error('cTrader returned no details for the symbol.');const digits=Number(s.digits??5),lotSize=Number(s.lotSize??10000000);
    const d={id,name:this.symbols.get(id)?.name||String(id),digits,tick:round(10**-digits,digits),lotSize,units:lotSize/100,minLots:Number(s.minVolume??lotSize)/lotSize,stepLots:Number(s.stepVolume??lotSize)/lotSize,maxLots:s.maxVolume!=null?Number(s.maxVolume)/lotSize:null};
    this.details.set(id,d);return d}
  async spot(acct,id){if(this.subs.has(id))return;this.subs.add(id);try{await this.req(PT.SUB_SPOTS_REQ,{ctidTraderAccountId:Number(acct),symbolId:[id],subscribeToSpotTimestamp:true},PT.SUB_SPOTS_RES)}catch(e){this.subs.delete(id);if(!/ALREADY_SUBSCRIBED/.test(e.message))throw e}}
  async subscribe(name){const s=this.symbolByName(name),d=await this.detail(s.id);await this.spot(this.accounts[0].raw,s.id);
    return {symbol:'ct:'+s.name,name:s.name,description:s.description,exchange:'cTrader',tick:d.tick,digits:d.digits,pv:d.units,lotUnits:d.units,minLots:d.minLots,stepLots:d.stepLots,maxLots:d.maxLots}}
  async unsubscribe(name){const s=this.byName.get(String(name).toUpperCase());if(!s||!this.subs.has(s.id))return;if([...this.positions.values()].some(p=>p.symbolId===s.id))return;this.subs.delete(s.id);await this.req(PT.UNSUB_SPOTS_REQ,{ctidTraderAccountId:Number(this.accounts[0].raw),symbolId:[s.id]},PT.UNSUB_SPOTS_RES).catch(()=>{})}
  async bars(name,minutes,from,to){const s=this.symbolByName(name),d=await this.detail(s.id),period=PERIOD[minutes];if(!period)throw Error('Unsupported timeframe for cTrader.');
    const r=await this.req(PT.TRENDBARS_REQ,{ctidTraderAccountId:Number(this.accounts[0].raw),symbolId:s.id,period,fromTimestamp:Math.floor(from*1000),toTimestamp:Math.floor(to*1000),count:1500},PT.TRENDBARS_RES);
    return (r.trendbar||[]).map(b=>{const low=Number(b.low||0),px=v=>round(v/SCALE,d.digits);return {t:Number(b.utcTimestampInMinutes)*60000,o:px(low+Number(b.deltaOpen||0)),h:px(low+Number(b.deltaHigh||0)),l:px(low),c:px(low+Number(b.deltaClose||0)),v:Number(b.volume||0),n:Number(b.volume||0)}}).filter(b=>b.l>0).sort((a,b)=>a.t-b.t)}
  // -------------------------------------------------- orders
  account(id){const raw=String(id).replace(/^ct:/,'');const a=this.accounts.find(x=>x.raw===raw);if(!a)throw Error('Unknown cTrader account.');return a}
  volumeOf(d,lots){const v=Math.round(Number(lots)*d.lotSize);const step=Math.round(d.stepLots*d.lotSize)||1;if(!(v>0)||v%step!==0||v<Math.round(d.minLots*d.lotSize)||(d.maxLots&&v>Math.round(d.maxLots*d.lotSize)))throw Error(`Invalid volume for ${d.name}: minimum ${d.minLots} lots, step ${d.stepLots}.`);return v}
  async newOrder({account,symbol,side,type,lots,price,sl,tp}){const a=this.account(account),s=this.symbolByName(String(symbol).replace(/^ct:/,'')),d=await this.detail(s.id),q=this.spots.get(s.id);
    const o={ctidTraderAccountId:Number(a.raw),symbolId:s.id,orderType:{market:1,limit:2,stop:3}[type],tradeSide:side==='buy'?1:2,volume:this.volumeOf(d,lots),label:'ZAFA',clientOrderId:'zafa-'+Date.now().toString(36)};
    if(!o.orderType)throw Error('Invalid order type.');
    if(type==='limit')o.limitPrice=round(price,d.digits);if(type==='stop')o.stopPrice=round(price,d.digits);
    if(type==='market'){const ref=side==='buy'?q?.ask:q?.bid;if((sl!=null||tp!=null)&&!(ref>0))throw Error('No live price for the symbol yet.');
      if(sl!=null)o.relativeStopLoss=Math.round(Math.abs(ref-sl)*SCALE);if(tp!=null)o.relativeTakeProfit=Math.round(Math.abs(tp-ref)*SCALE)}
    else{if(sl!=null)o.stopLoss=round(sl,d.digits);if(tp!=null)o.takeProfit=round(tp,d.digits)}
    const r=await this.req(PT.NEW_ORDER,o,PT.EXECUTION);
    // relative SL/TP are measured from the fill: move them to the exact prices chosen on the chart
    if(type==='market'&&r?.position&&(sl!=null||tp!=null)){const pp=r.position,want={stopLoss:sl!=null?round(sl,d.digits):num(pp.stopLoss),takeProfit:tp!=null?round(tp,d.digits):num(pp.takeProfit)},half=d.tick/2;
      if((sl!=null&&Math.abs((num(pp.stopLoss)??-1)-want.stopLoss)>=half)||(tp!=null&&Math.abs((num(pp.takeProfit)??-1)-want.takeProfit)>=half)){const body={ctidTraderAccountId:Number(a.raw),positionId:Number(pp.positionId)};if(want.stopLoss!=null)body.stopLoss=want.stopLoss;if(want.takeProfit!=null)body.takeProfit=want.takeProfit;
        await this.req(PT.AMEND_SLTP,body,PT.EXECUTION).catch(e=>this.emit('reject',{account:a.id,symbol:'ct:'+s.name,text:'SL/TP kept relative to the fill: '+e.message}))}}
    return r}
  async modify({account,basket,price}){const a=this.account(account),id=String(basket);
    const pm=/^(sl|tp):(\d+)$/.exec(id);if(pm){const p=this.positions.get(a.raw+'|'+pm[2]);if(!p)throw Error('The position is no longer open.');const d=await this.detail(p.symbolId);
      return await this.req(PT.AMEND_SLTP,{ctidTraderAccountId:Number(a.raw),positionId:Number(pm[2]),...(pm[1]==='sl'?{stopLoss:round(price,d.digits)}:p.sl!=null?{stopLoss:p.sl}:{}),...(pm[1]==='tp'?{takeProfit:round(price,d.digits)}:p.tp!=null?{takeProfit:p.tp}:{})},PT.EXECUTION)}
    const o=this.orders.get(id);if(!o)throw Error('The order is no longer working.');const d=await this.detail(o.symbolId);
    // the SL/TP of a waiting order are sent again with every move, at the same distance from the new entry
    const exits={};if(o.price>0)for(const [k,f] of [['sl','stopLoss'],['tp','takeProfit']])if(o[k]!=null)exits[f]=round(o[k]+price-o.price,d.digits);
    return await this.req(PT.AMEND_ORDER,{ctidTraderAccountId:Number(a.raw),orderId:Number(id),volume:o.volume,...(o.type==='limit'?{limitPrice:round(price,d.digits)}:{stopPrice:round(price,d.digits)}),...exits},PT.EXECUTION)}
  async cancel({account,basket}){const a=this.account(account),id=String(basket);
    const pm=/^(sl|tp):(\d+)$/.exec(id);if(pm){const p=this.positions.get(a.raw+'|'+pm[2]);if(!p)throw Error('The position is no longer open.');
      return await this.req(PT.AMEND_SLTP,{ctidTraderAccountId:Number(a.raw),positionId:Number(pm[2]),...(pm[1]==='sl'?{}:p.sl!=null?{stopLoss:p.sl}:{}),...(pm[1]==='tp'?{}:p.tp!=null?{takeProfit:p.tp}:{})},PT.EXECUTION)}
    return await this.req(PT.CANCEL_ORDER,{ctidTraderAccountId:Number(a.raw),orderId:Number(id)},PT.EXECUTION)}
  async cancelAll({account,symbol}){const a=this.account(account);const sid=symbol?this.byName.get(String(symbol).replace(/^ct:/,'').toUpperCase())?.id:null;
    for(const o of [...this.orders.values()])if(o.raw===a.raw&&(!sid||o.symbolId===sid))await this.cancel({account,basket:o.basket}).catch(e=>this.emit('log','cancel failed: '+e.message))}
  async flatten({account,symbol}){const a=this.account(account);const sid=symbol?this.byName.get(String(symbol).replace(/^ct:/,'').toUpperCase())?.id:null;
    for(const p of [...this.positions.values()])if(p.raw===a.raw&&(!sid||p.symbolId===sid))await this.req(PT.CLOSE_POSITION,{ctidTraderAccountId:Number(a.raw),positionId:Number(p.positionId),volume:p.volume},PT.EXECUTION)}
  // -------------------------------------------------- state from cTrader messages
  positionOf(acct,p){const td=p.tradeData||{};return {raw:acct,account:'ct:'+acct,positionId:String(p.positionId),symbolId:Number(td.symbolId),volume:Number(td.volume||0),side:Number(td.tradeSide)===1?'buy':'sell',price:num(p.price),sl:num(p.stopLoss),tp:num(p.takeProfit),moneyDigits:Number(p.moneyDigits??2),swap:num(p.swap),commission:num(p.commission)}}
  orderOf(acct,o){const td=o.tradeData||{},type={1:'market',2:'limit',3:'stop'}[Number(o.orderType)]||'other',sid=Number(td.symbolId);
    return {raw:acct,account:'ct:'+acct,basket:String(o.orderId),symbolId:sid,symbol:'ct:'+(this.symbols.get(sid)?.name||sid),exchange:'cTrader',side:Number(td.tradeSide)===1?'buy':'sell',type,volume:Number(td.volume||0),
      qty:null,price:type==='limit'?num(o.limitPrice):type==='stop'?num(o.stopPrice):num(o.executionPrice),sl:num(o.stopLoss)||null,tp:num(o.takeProfit)||null,status:{1:'open',2:'filled',3:'rejected',4:'expired',5:'cancelled'}[Number(o.orderStatus)]||'open',working:Number(o.orderStatus)===1&&type!=='market',filled:0,t:Date.now()}}
  lotsOf(symbolId,volume){const d=this.details.get(symbolId);return d?round(volume/d.lotSize,4):volume/100}
  view(o){return {...o,qty:this.lotsOf(o.symbolId,o.volume)}}
  netPosition(acct,symbolId){let units=0,cost=0,open=0,any=false;const d=this.details.get(symbolId),q=this.spots.get(symbolId);
    for(const p of this.positions.values())if(p.raw===acct&&p.symbolId===symbolId){any=true;const sg=p.side==='buy'?1:-1,u=p.volume/100;units+=sg*u;cost+=sg*u*(p.price||0);const mark=p.side==='buy'?q?.bid:q?.ask;if(mark>0&&p.price)open+=sg*u*(mark-p.price)}
    if(!any)return null;const lots=d?units/(d.units):units;return {account:'ct:'+acct,symbol:'ct:'+(this.symbols.get(symbolId)?.name||symbolId),exchange:'cTrader',qty:round(lots,4),avg:units?round(cost/units,d?.digits??5):0,openPnL:round(open,2)}}
  pushPositions(acct,symbolId){const p=this.netPosition(acct,symbolId);this.emit('position',p||{account:'ct:'+acct,symbol:'ct:'+(this.symbols.get(symbolId)?.name||symbolId),exchange:'cTrader',qty:0,avg:0,openPnL:0});
    // a position's SL/TP show as working orders, so the chart can drag (amend) or remove them
    for(const x of this.positions.values())if(x.raw===acct&&x.symbolId===symbolId)for(const k of ['sl','tp'])this.emit('order',this.protection(x,k))}
  protection(x,k){const close=x.side==='buy'?'sell':'buy',price=x[k];return {account:x.account,basket:k+':'+x.positionId,symbol:'ct:'+(this.symbols.get(x.symbolId)?.name||x.symbolId),exchange:'cTrader',side:close,type:k==='sl'?'stop':'limit',qty:this.lotsOf(x.symbolId,x.volume),price,working:price!=null&&this.positions.has(x.raw+'|'+x.positionId),bracket:k==='sl'?'SL':'TP',filled:0,t:Date.now()}}
  // the broker's own record of executions (deals) for the last days: proof of every fill, its P&L and the balance after it
  async deals(account,days=7){const a=this.accounts.find(x=>x.id===account||x.raw===String(account));if(!a)throw Error('Unknown cTrader account.');
    const to=Date.now(),from=to-Math.max(1,Math.min(7,Number(days)||7))*864e5,r=await this.req(PT.DEAL_LIST_REQ,{ctidTraderAccountId:Number(a.raw),fromTimestamp:from,toTimestamp:to,maxRows:500},PT.DEAL_LIST_RES);
    const list=r.deal||[];for(const id of new Set(list.map(x=>Number(x.symbolId))))await this.detail(id).catch(()=>{});
    const md0=this.traders.get(a.raw)?.moneyDigits??2;
    return list.filter(x=>[2,3].includes(Number(x.dealStatus??2))).map(x=>{const sid=Number(x.symbolId),c=x.closePositionDetail,md=Number(c?.moneyDigits??x.moneyDigits??md0),m=v=>v==null?null:round(Number(v)/10**md,2);
      return {id:String(x.dealId),t:Number(x.executionTimestamp||x.createTimestamp),symbol:this.symbols.get(sid)?.name||String(sid),side:Number(x.tradeSide)===1?'buy':'sell',qty:this.lotsOf(sid,Number(x.filledVolume||x.volume||0)),price:num(x.executionPrice),
        positionId:String(x.positionId||''),closing:!!c,pnl:c?round((Number(c.grossProfit||0)+Number(c.swap||0)+Number(c.commission||0))/10**md,2):null,commission:m(x.commission),balance:c?m(c.balance):null}}).sort((p,q)=>q.t-p.t)}
  pnl(acct){const t=this.traders.get(acct)||{},ds=this.dayStart.get(acct);let open=0;for(const id of new Set([...this.positions.values()].filter(p=>p.raw===acct).map(p=>p.symbolId)))open+=this.netPosition(acct,id)?.openPnL||0;
    const p={account:'ct:'+acct,balance:t.balance,openPnL:round(open,2),dayPnL:t.balance!=null&&ds?round(t.balance-ds.balance+open,2):null,t:Date.now()};this.emit('pnl',p);return p}
  event(t,d){
    switch(t){
      case PT.SPOT:{const id=Number(d.symbolId),dd=this.details.get(id),prev=this.spots.get(id)||{},px=v=>v==null?null:round(Number(v)/SCALE,dd?.digits??5);
        const q={bid:d.bid!=null?px(d.bid):prev.bid,ask:d.ask!=null?px(d.ask):prev.ask,t:d.timestamp?Number(d.timestamp):Date.now()};this.spots.set(id,q);const name='ct:'+(this.symbols.get(id)?.name||id);
        this.emit('bbo',{symbol:name,exchange:'cTrader',bid:q.bid,ask:q.ask,t:q.t});
        // cTrader has no public trade prints for CFDs: each bid change is a tick on the chart (bid chart, volume = tick count)
        if(d.bid!=null&&q.bid>0)this.emit('trade',{symbol:name,exchange:'cTrader',p:q.bid,q:1,side:prev.bid!=null&&q.bid<prev.bid?'sell':'buy',t:q.t,tick:true});
        for(const a of this.accounts)if([...this.positions.values()].some(p=>p.raw===a.raw&&p.symbolId===id)){const np=this.netPosition(a.raw,id);if(np)this.emit('position',np);this.pnl(a.raw)}
        break}
      case PT.EXECUTION:{const acct=String(d.ctidTraderAccountId);
        if(d.order){const o=this.orderOf(acct,d.order);if(o.working&&!d.order.closingOrder)this.orders.set(o.basket,o);else this.orders.delete(o.basket);this.emit('order',this.view({...o,working:o.working&&!d.order.closingOrder}))}
        if(d.position){const p=this.positionOf(acct,d.position);this.detail(p.symbolId).catch(()=>{});if(Number(d.position.positionStatus)===1&&p.volume>0)this.positions.set(acct+'|'+p.positionId,p);else{this.positions.delete(acct+'|'+p.positionId);for(const k of ['sl','tp'])this.emit('order',{...this.protection(p,k),working:false})}
          this.spot(acct,p.symbolId).catch(()=>{});this.pushPositions(acct,p.symbolId);this.pnl(acct)}
        if(d.deal&&Number(d.executionType)===3||d.deal&&Number(d.executionType)===11){const x=d.deal,sid=Number(x.symbolId),cpd=x.closePositionDetail;let closed=null;
          // a closing deal carries the new balance and the realised P&L (gross + commission + swap)
          if(cpd){const tr=this.traders.get(acct)||{moneyDigits:2},md=Number(cpd.moneyDigits??tr.moneyDigits??2);if(cpd.balance!=null){tr.balance=Number(cpd.balance)/10**md;this.traders.set(acct,tr)}closed=round((Number(cpd.grossProfit||0)+Number(cpd.commission||0)+Number(cpd.swap||0))/10**md,2)}
          this.emit('fill',{...(closed!=null?{closed:true,pnl:closed}:{}),account:'ct:'+acct,basket:String(x.orderId),symbol:'ct:'+(this.symbols.get(sid)?.name||sid),exchange:'cTrader',side:Number(x.tradeSide)===1?'buy':'sell',price:num(x.executionPrice),qty:this.lotsOf(sid,Number(x.filledVolume||x.volume||0)),t:Number(x.executionTimestamp)||Date.now()});if(cpd)this.pnl(acct)}
        if(Number(d.executionType)===7)this.emit('reject',{account:'ct:'+acct,symbol:'',text:String(d.errorCode||'order rejected')});
        break}
      case PT.ORDER_ERROR:this.emit('reject',{account:'ct:'+d.ctidTraderAccountId,symbol:'',text:String(d.description||d.errorCode||'order error')});break;
      case PT.TRADER_UPDATED:{const acct=String(d.ctidTraderAccountId);this.trader(acct,d.trader||{});this.pnl(acct);break}
      case PT.TOKEN_INVALIDATED:this.emit('status',{state:'lost',broker:'ctrader',reason:'access token invalidated: '+(d.reason||'')});this.close();break;
      case PT.CLIENT_DISCONNECT:this.emit('status',{state:'lost',broker:'ctrader',reason:String(d.reason||'disconnected by cTrader')});this.close();break;
      case PT.ACC_DISCONNECT:this.emit('status',{state:'lost',broker:'ctrader',reason:'account '+d.ctidTraderAccountId+' disconnected'});break;
    }
  }
  snapshot(){return {broker:'ctrader',env:this.env,accounts:this.accounts.map(({id,name,live})=>({id,name,live,broker:'ctrader'})),popular:this.popular(),
    orders:[...this.orders.values()].map(o=>this.view(o)),positions:[...new Set([...this.positions.values()].map(p=>p.raw+'|'+p.symbolId))].map(k=>{const [a,s]=k.split('|');return this.netPosition(a,Number(s))}).filter(Boolean),
    pnl:this.accounts.map(a=>{const t=this.traders.get(a.raw)||{};return {account:a.id,balance:t.balance,openPnL:null,dayPnL:null}})}}
  async logout(){for(const a of this.accounts)await this.req(PT.ACC_LOGOUT_REQ,{ctidTraderAccountId:Number(a.raw)},PT.ACC_LOGOUT_RES).catch(()=>{});this.close();this.emit('status',{state:'logged-out',broker:'ctrader'})}
  close(){this.#token='';this.connected=false;clearInterval(this.beat);this.beat=null;try{this.ws?.close()}catch{}this.ws=null}
}
