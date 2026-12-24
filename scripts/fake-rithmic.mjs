// Fake Rithmic gateway for tests and local UI checks. Synthetic schema with its own field numbers (nothing from the licensed kit).
import {parseProto,encode,decode,peekTemplate} from '../bridge/proto.mjs';
import {TEMPLATES,TID} from '../bridge/rithmic.mjs';

const ENUMS={transaction_type:'BUY=1;SELL=2;',aggressor:'BUY=1;SELL=2;',duration:'DAY=1;GTC=2;',price_type:'LIMIT=1;MARKET=2;STOP_LIMIT=3;STOP_MARKET=4;',manual_or_auto:'MANUAL=1;AUTO=2;',
  infra_type:'TICKER_PLANT=1;ORDER_PLANT=2;HISTORY_PLANT=3;PNL_PLANT=4;',request:'SUBSCRIBE=1;UNSUBSCRIBE=2;',bar_type:'SECOND_BAR=1;MINUTE_BAR=2;DAILY_BAR=3;TICK_BAR=11;',bar_sub_type:'REGULAR=1;CUSTOM=2;',direction:'FIRST=1;LAST=2;',time_order:'FORWARDS=1;BACKWARDS=2;',
  bracket_type:'STOP_ONLY=1;TARGET_ONLY=2;TARGET_AND_STOP=3;',user_type:'USER_TYPE_FCM=1;USER_TYPE_IB=2;USER_TYPE_TRADER=3;',notify_type:'STATUS=1;FILL=5;REJECT=6;',update_type:'NEW=1;CHANGE=2;DELETE=3;SOLO=7;',depth_side:'BUY=1;SELL=2;'};
const F='template_version:string user:string password:string app_name:string app_version:string system_name:string heartbeat_interval:double fcm_id:string ib_id:string user_tag:string account_id:string account_name:string account_currency:string loss_limit:string account_auto_liquidate:string exchange:string trade_route:string status:string is_default:bool subscribe_for_updates:bool symbol:string trading_symbol:string trading_exchange:string need_updates:bool update_bits:uint32 quantity_64:uint64 price:double trigger_price:double basket_id:string target_ticks:int32 stop_ticks:int32 target_quantity_64:uint64 stop_quantity_64:uint64 trade_price:double trade_size_64:uint64 volume:uint64 is_snapshot:bool ssboe:int32 usecs:int32 bid_price:double ask_price:double bid_size_64:uint64 ask_size_64:uint64 total_fill_size_64:uint64 avg_fill_price:double completion_reason:string text:string report_text:string fill_price:double fill_size_64:uint64 fill_id:string net_quantity:int32 avg_open_fill_price:double open_position_pnl:string closed_position_pnl:string day_pnl:string account_balance:string available_buying_power:string order_buy_qty:int32 order_sell_qty:int32 bar_type_period:int32 start_index:int32 finish_index:int32 user_max_count:int32 marker:int32 open_price:double close_price:double high_price:double low_price:double num_trades:uint64 ask_volume:uint64 bid_volume:uint64 original_basket_id:string bar_type_specifier:string data_bar_ssboe:int32 data_bar_usecs:int32'.split(' ').map(x=>x.split(':'));
const REPEATED=new Set(['system_name','data_bar_ssboe','data_bar_usecs']);
const MBO_REP=new Set(['update_type','transaction_type']);
function synth(){
  let txt='';
  for(const name of Object.values(TEMPLATES)){
    let body='enum E0 { X=0; }\n';let i=1;
    for(const [k,v] of Object.entries(ENUMS))body+=`enum T_${k} { ${v.split(';').filter(Boolean).map(x=>x.replace('=',' = ')).join('; ')}; }\n`;
    body+='required int32 template_id = 154467;\nrepeated string user_msg = 2;\nrepeated string rp_code = 3;\nrepeated string rq_handler_rp_code = 4;\nrepeated string system_name_list = 5;\n';
    for(const [k,t] of F){i++;const type=ENUMS[k]?'T_'+k:t;body+=`${REPEATED.has(k)||(name==='OrderBook'&&/^(bid|ask)_(price|size_64)$/.test(k))?'repeated':'optional'} ${type} ${k} = ${100+i};\n`}
    const mboMsg=name==='DepthByOrder'||name==='ResponseDepthByOrderSnapshot',rep=name==='DepthByOrder';
    for(const [k] of Object.entries(ENUMS))body+=`${rep&&MBO_REP.has(k)?'repeated':'optional'} T_${k} ${k} = ${300+Object.keys(ENUMS).indexOf(k)};\n`;
    if(mboMsg)body+=`${rep?'repeated':'optional'} double depth_price = 401;\nrepeated uint64 depth_size_64 = 402;\nrepeated uint64 depth_order_priority = 403;\nrepeated string exchange_order_id = 404;\n`;
    txt+=`message ${name} {\n${body}}\n`;
  }
  // system list uses repeated system_name
  return parseProto(txt.replace(/optional string system_name = /g,'repeated string system_name = '));
}

export const schema=synth();
export const sent=[];export const control={fail:false,sockets:new Set(),last:21000,pos:new Map(),open:new Map(),noFront:false,noBars:false,badBars:false,denyLogin:false,accounts:[['ACC1','Eval 50K']]};
// One simulated price path, minute by minute, for both the candles and the trade history. The terminal stretches a candle to the
// trades it holds, so two unrelated random paths would draw false long wicks. scripts/bridge-demo.mjs adds its live minutes here.
const candle=c=>{const o=c+Math.round((Math.random()-.5)*16)*.25;return {o,h:Math.max(o,c)+Math.round(Math.random()*8)*.25,l:Math.min(o,c)-Math.round(Math.random()*8)*.25,c}};
export const history=new Map();// minute start (s) -> {o,h,l,c}
function minutes(end){let c=control.last;for(let t=Math.floor(end/60)*60,i=0;i<6000;i++,t-=60){if(!history.has(t))history.set(t,i?candle(c):{o:c,h:c,l:c,c});c=history.get(t).o}return history}


export class FakeWS{
  constructor(url){this.url=url;this.readyState=0;control.sockets.add(this);setTimeout(()=>{this.readyState=1;this.onopen?.()},1)}
  reply(name,obj){const b=encode(schema,name,{template_id:TID[name],...obj});setTimeout(()=>this.onmessage?.({data:b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}),1)}
  close(){this.readyState=3;control.sockets.delete(this);setTimeout(()=>this.onclose?.(),1)}
  send(buf){
    const name=TEMPLATES[peekTemplate(buf)],m=decode(schema,name,buf),u={user_msg:m.user_msg};sent.push({name,m,ws:this});
    const R=TEMPLATES[TID[name]+1],done=x=>this.reply(R,{...u,rp_code:['0'],...x});
    switch(name){
      case 'RequestLogin':if(m.password!=='good-pass'||control.denyLogin){this.reply(R,{...u,rp_code:['13','permission denied']});break}this.infra=m.infra_type;done({heartbeat_interval:60,fcm_id:'FCM',ib_id:'IB'});break;
      case 'RequestLoginInfo':done({fcm_id:'FCM',ib_id:'IB',user_type:'USER_TYPE_TRADER'});break;
      case 'RequestAccountList':for(const [id,name] of control.accounts)this.reply(R,{...u,rq_handler_rp_code:['0'],account_id:id,account_name:name,fcm_id:'FCM',ib_id:'IB'});done();break;
      case 'RequestTradeRoutes':this.reply(R,{...u,rq_handler_rp_code:['0'],fcm_id:'FCM',ib_id:'IB',exchange:'CME',trade_route:'simulator',status:'UP',is_default:true});done();break;
      case 'RequestPnLPositionSnapshot':done();for(const [id] of control.accounts)this.reply('AccountPnLPositionUpdate',{account_id:id,account_balance:'50000',open_position_pnl:'0',day_pnl:'0'});break;
      case 'RequestFrontMonthContract':if(control.noFront){this.reply(R,{...u,rp_code:['7','no data']});break}done({symbol:m.symbol,trading_symbol:m.symbol+'Z6',trading_exchange:m.exchange});break;
      case 'RequestDepthByOrderSnapshot':if(control.noMbo){this.reply(R,{...u,rp_code:['13','permission denied']});break}
        this.reply(R,{...u,rq_handler_rp_code:['0'],symbol:m.symbol,exchange:m.exchange,depth_side:'SELL',depth_price:21000.25,depth_size_64:[5],depth_order_priority:[1],exchange_order_id:['ICE1']});done();break;
      case 'RequestDepthByOrderUpdates':done();if(m.request==='SUBSCRIBE'){let prio=1;const row=(size,newPrio)=>this.reply('DepthByOrder',{symbol:m.symbol,exchange:m.exchange,update_type:['CHANGE'],transaction_type:['SELL'],depth_price:[21000.25],depth_size_64:[size],depth_order_priority:[newPrio?++prio:prio],exchange_order_id:['ICE1']});
          row(2,false);row(5,true);row(1,false);row(5,true)}break;
      case 'RequestMarketDataUpdate':done();if(m.request==='SUBSCRIBE'&&!control.quiet){this.reply('LastTrade',{symbol:m.symbol,exchange:m.exchange,trade_price:21000,trade_size_64:2,aggressor:'BUY',ssboe:Math.floor(Date.now()/1000)});this.reply('BestBidOffer',{symbol:m.symbol,exchange:m.exchange,bid_price:20999.75,ask_price:21000,bid_size_64:5,ask_size_64:7})}break;
      case 'RequestTimeBarReplay':{if(control.noBars){this.reply(R,{...u,rp_code:['7','no data']});break}if(control.badBars){this.reply(R,{...u,rq_handler_rp_code:['0'],symbol:m.symbol});done();break}const span=m.finish_index-m.start_index,step=(m.bar_type==='DAILY_BAR'?1440:m.bar_type_period||1)*60;if(span<120){this.reply(R,{...u,rq_handler_rp_code:['0'],marker:1765000000,open_price:1,high_price:2,low_price:.5,close_price:1.5,volume:10});done();break}
        const mins=minutes(m.finish_index),rows=[];let c=null;for(let t=Math.floor(m.finish_index/step)*step-step;t>=m.start_index&&rows.length<300;t-=step){const part=[];for(let x=t;x<t+step;x+=60)if(mins.has(x))part.push(mins.get(x));
          const k=part.length?{o:part[0].o,h:Math.max(...part.map(x=>x.h)),l:Math.min(...part.map(x=>x.l)),c:part.at(-1).c}:candle(c??control.last);rows.push({marker:t,open_price:k.o,high_price:k.h,low_price:k.l,close_price:k.c,volume:100+Math.floor(Math.random()*900)});c=k.o}
        for(const r of rows.reverse())this.reply(R,{...u,rq_handler_rp_code:['0'],...r});done();break}
      case 'RequestTickBarReplay':{if(control.noBars||control.badBars){this.reply(R,{...u,rp_code:['7','no data']});break}if(m.finish_index-m.start_index<120){this.reply(R,{...u,rq_handler_rp_code:['0'],data_bar_ssboe:[1765000000],data_bar_usecs:[250000],close_price:21000.25,volume:3,ask_volume:2,bid_volume:1});done();break}
        const mins=minutes(m.finish_index),rows=[],n=Math.min(m.user_max_count||600,600),end=Math.floor(m.finish_index/6)*6;for(let i=0;i<n;i++){const t=end-(n-i)*6,k=mins.get(t-t%60);if(!k)continue;const s=t%60,c=s===0?k.o:s===54?k.c:k.l+Math.round(Math.random()*(k.h-k.l)*4)/4;const q=1+Math.floor(Math.random()*(Math.random()<.04?60:4)),buy=Math.random()<.5;rows.push({data_bar_ssboe:[t],data_bar_usecs:[Math.floor(Math.random()*1e6)],close_price:c,volume:q,ask_volume:buy?q:0,bid_volume:buy?0:q})}
        for(const r of rows)this.reply(R,{...u,rq_handler_rp_code:['0'],...r});done();break}
      case 'RequestNewOrder':case 'RequestBracketOrder':if(control.fail){this.reply(R,{...u,rp_code:['5','order rejected by RMS']});break}
        {const id='B'+sent.length;done({basket_id:id});const base={account_id:m.account_id,symbol:m.symbol,exchange:m.exchange};const note=(bid,x)=>{if(x.status==='open')control.open.set(bid,base);else control.open.delete(bid);this.reply('RithmicOrderNotification',{...base,basket_id:bid,...x})};
        note(id,{transaction_type:m.transaction_type,price_type:m.price_type,quantity_64:m.quantity_64,price:m.price,trigger_price:m.trigger_price,status:'open'});
        if(m.price_type==='MARKET'){const px=control.last,q=Number(m.quantity_64),s1=m.transaction_type==='BUY'?1:-1;note(id,{status:'complete',completion_reason:'Fill',avg_fill_price:px,total_fill_size_64:q});
          this.reply('ExchangeOrderNotification',{...base,basket_id:id,notify_type:'FILL',transaction_type:m.transaction_type,fill_price:px,fill_size_64:q,fill_id:'F'+id});
          const k=m.account_id+'|'+m.symbol,p=control.pos.get(k)||{qty:0,avg:0};const nq=p.qty+s1*q;p.avg=nq===0?0:Math.sign(nq)===Math.sign(p.qty)||!p.qty?(p.avg*Math.abs(p.qty)+px*q)/Math.abs(nq):px;p.qty=nq;control.pos.set(k,p);
          this.reply('InstrumentPnLPositionUpdate',{...base,net_quantity:p.qty,avg_open_fill_price:p.avg,open_position_pnl:'0',day_pnl:'0'});
          if(name==='RequestBracketOrder'){const opp=s1>0?'SELL':'BUY',tick=.25;if(m.target_ticks)note(id+'T',{original_basket_id:id,transaction_type:opp,price_type:'LIMIT',quantity_64:q,price:px+s1*m.target_ticks*tick,status:'open',bracket_type:'TARGET_AND_STOP'});if(m.stop_ticks)note(id+'S',{original_basket_id:id,transaction_type:opp,price_type:'STOP_MARKET',quantity_64:q,trigger_price:px-s1*m.stop_ticks*tick,status:'open',bracket_type:'TARGET_AND_STOP'})}}}
        break;
      case 'RequestModifyOrder':done();this.reply('RithmicOrderNotification',{basket_id:m.basket_id,account_id:m.account_id,symbol:m.symbol,exchange:m.exchange,status:'open',price_type:m.price_type,price:m.price,trigger_price:m.trigger_price,quantity_64:m.quantity_64});break;
      case 'RequestExitPosition':{done();const k=m.account_id+'|'+m.symbol,p=control.pos.get(k);if(p&&p.qty){this.reply('ExchangeOrderNotification',{account_id:m.account_id,symbol:m.symbol,exchange:m.exchange,basket_id:'X'+sent.length,notify_type:'FILL',transaction_type:p.qty>0?'SELL':'BUY',fill_price:control.last,fill_size_64:Math.abs(p.qty)});p.qty=0;p.avg=0;this.reply('InstrumentPnLPositionUpdate',{account_id:m.account_id,symbol:m.symbol,exchange:m.exchange,net_quantity:0,avg_open_fill_price:0,open_position_pnl:'0',day_pnl:'0'})}break}
      case 'RequestCancelAllOrders':done();for(const [bid,base] of control.open)if(base.account_id===m.account_id){control.open.delete(bid);this.reply('RithmicOrderNotification',{...base,basket_id:bid,status:'complete',completion_reason:'Cancel'})}break;
      case 'RequestCancelOrder':done();control.open.delete(m.basket_id);this.reply('RithmicOrderNotification',{basket_id:m.basket_id,account_id:m.account_id,status:'complete',completion_reason:'Cancel'});break;
      default:done();
    }
  }
}
