// Fake cTrader Open API server (JSON) for offline tests: no network, no credentials.
export const ctSent=[];export const ctControl={reject:false};
const R=(clientMsgId,payloadType,payload)=>({clientMsgId,payloadType,payload});
export class FakeCtWS{
  constructor(url){this.url=url;this.readyState=0;FakeCtWS.last=this;this.posSeq=500;this.ordSeq=900;this.positions=[];
    setTimeout(()=>{this.readyState=1;this.onopen?.()},1)}
  push(t,payload){setTimeout(()=>this.onmessage?.({data:JSON.stringify({payloadType:t,payload})}),1)}
  reply(id,t,payload){setTimeout(()=>this.onmessage?.({data:JSON.stringify(R(id,t,payload))}),1)}
  close(){if(this.readyState===3)return;this.readyState=3;setTimeout(()=>this.onclose?.(),1)}
  send(text){const m=JSON.parse(text),{payloadType:t,payload:d,clientMsgId:id}=m;ctSent.push(m);const acct=d.ctidTraderAccountId;
    switch(t){
      case 51:break;
      case 2100:d.clientSecret==='good-secret'?this.reply(id,2101,{}):this.reply(id,2142,{errorCode:'CH_CLIENT_AUTH_FAILURE',description:'bad client '+d.clientSecret});break;
      case 2149:this.reply(id,2150,{accessToken:d.accessToken,ctidTraderAccount:[{ctidTraderAccountId:111,isLive:false,traderLogin:5001,brokerTitleShort:'Demo Broker'},{ctidTraderAccountId:222,isLive:true,traderLogin:9001}]});break;
      case 2102:this.reply(id,2103,{ctidTraderAccountId:acct});break;
      case 2133:this.reply(id,2134,{ctidTraderAccountId:acct,deal:[{dealId:1,orderId:11,positionId:501,symbolId:1,volume:5000000,filledVolume:5000000,executionPrice:1.08012,tradeSide:1,dealStatus:2,executionTimestamp:1000,commission:-175,moneyDigits:2},{dealId:2,orderId:12,positionId:501,symbolId:1,volume:5000000,filledVolume:5000000,executionPrice:1.0801,tradeSide:2,dealStatus:2,executionTimestamp:2000,commission:-175,moneyDigits:2,closePositionDetail:{entryPrice:1.08012,grossProfit:-100,commission:-350,swap:0,balance:999550,moneyDigits:2}},{dealId:3,symbolId:1,dealStatus:4,executionTimestamp:3000,tradeSide:1,volume:100}]});break;
      case 2121:this.reply(id,2122,{ctidTraderAccountId:acct,trader:{ctidTraderAccountId:acct,balance:1000000,moneyDigits:2}});break;
      case 2114:this.reply(id,2115,{ctidTraderAccountId:acct,symbol:[{symbolId:1,symbolName:'EURUSD',enabled:true,description:'Euro vs US Dollar'},{symbolId:41,symbolName:'XAUUSD',enabled:true},{symbolId:99,symbolName:'US500',enabled:true},{symbolId:7,symbolName:'OFF',enabled:false}]});break;
      case 2116:this.reply(id,2117,{ctidTraderAccountId:acct,symbol:d.symbolId.map(s=>s===41?{symbolId:41,digits:2,pipPosition:1,lotSize:10000,minVolume:100,stepVolume:100,maxVolume:1000000}:{symbolId:s,digits:5,pipPosition:4,lotSize:10000000,minVolume:100000,stepVolume:100000,maxVolume:1000000000})});break;
      case 2124:this.reply(id,2125,{ctidTraderAccountId:acct,position:[],order:[]});break;
      case 2127:this.reply(id,2128,{ctidTraderAccountId:acct});for(const s of d.symbolId)this.push(2131,s===1?{ctidTraderAccountId:acct,symbolId:1,bid:108000,ask:108012,timestamp:Date.now()}:{ctidTraderAccountId:acct,symbolId:s,bid:265010000,ask:265040000,timestamp:Date.now()});break;
      case 2129:this.reply(id,2130,{ctidTraderAccountId:acct});break;
      case 2137:this.reply(id,2138,{ctidTraderAccountId:acct,period:d.period,trendbar:[{low:107900,deltaOpen:20,deltaHigh:60,deltaClose:40,volume:321,utcTimestampInMinutes:29000001},{low:107950,deltaOpen:0,deltaHigh:30,deltaClose:10,volume:120,utcTimestampInMinutes:29000000}]});break;
      case 2106:{if(ctControl.reject){this.reply(id,2132,{ctidTraderAccountId:acct,errorCode:'NOT_ENOUGH_MONEY',description:'Not enough money'});break}
        const oid=++this.ordSeq,td={symbolId:d.symbolId,volume:d.volume,tradeSide:d.tradeSide};
        if(d.orderType===1){const pid=++this.posSeq,px=d.tradeSide===1?1.08012:1.08;const sl=d.relativeStopLoss!=null?+(d.tradeSide===1?px-d.relativeStopLoss/1e5:px+d.relativeStopLoss/1e5).toFixed(5):undefined;
          const pos={positionId:pid,tradeData:td,positionStatus:1,price:px,stopLoss:sl,moneyDigits:2};this.positions.push(pos);
          this.reply(id,2126,{ctidTraderAccountId:acct,executionType:3,order:{orderId:oid,tradeData:td,orderType:1,orderStatus:2,executionPrice:px,positionId:pid},position:pos,deal:{dealId:1,orderId:oid,positionId:pid,symbolId:d.symbolId,volume:d.volume,filledVolume:d.volume,executionPrice:px,tradeSide:d.tradeSide,executionTimestamp:Date.now()}})}
        else this.reply(id,2126,{ctidTraderAccountId:acct,executionType:2,order:{orderId:oid,tradeData:td,orderType:d.orderType,orderStatus:1,limitPrice:d.limitPrice,stopPrice:d.stopPrice,stopLoss:d.stopLoss,takeProfit:d.takeProfit}});break}
      case 2109:this.reply(id,2126,{ctidTraderAccountId:acct,executionType:4,order:{orderId:d.orderId,tradeData:{symbolId:1,volume:d.volume,tradeSide:1},orderType:2,orderStatus:1,limitPrice:d.limitPrice,stopLoss:d.stopLoss,takeProfit:d.takeProfit}});break;
      case 2108:this.reply(id,2126,{ctidTraderAccountId:acct,executionType:5,order:{orderId:d.orderId,tradeData:{symbolId:1,volume:100000,tradeSide:1},orderType:2,orderStatus:5}});break;
      case 2110:{const p=this.positions.find(x=>x.positionId===d.positionId);p.stopLoss=d.stopLoss;p.takeProfit=d.takeProfit;this.reply(id,2126,{ctidTraderAccountId:acct,executionType:4,position:p});break}
      case 2111:{const p=this.positions.find(x=>x.positionId===d.positionId);this.positions=this.positions.filter(x=>x!==p);const closed={...p,positionStatus:2,tradeData:{...p.tradeData,volume:0}};
        this.reply(id,2126,{ctidTraderAccountId:acct,executionType:3,order:{orderId:++this.ordSeq,tradeData:{...p.tradeData,tradeSide:p.tradeData.tradeSide===1?2:1},orderType:1,orderStatus:2,closingOrder:true,positionId:p.positionId},position:closed,deal:{dealId:2,orderId:this.ordSeq,positionId:p.positionId,symbolId:p.tradeData.symbolId,volume:d.volume,filledVolume:d.volume,executionPrice:1.0801,tradeSide:p.tradeData.tradeSide===1?2:1,closePositionDetail:{entryPrice:1.08012,grossProfit:-100,commission:-350,swap:0,balance:999550,moneyDigits:2}}});break}
      case 2162:this.reply(id,2163,{ctidTraderAccountId:acct});break;
    }}
}
