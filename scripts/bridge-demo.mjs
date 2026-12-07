// Local UI check only: runs the ZAFA Bridge against the fake gateway with synthetic prices (never a real broker,
// never published). Usage: node scripts/bridge-demo.mjs [port]  → http://127.0.0.1:<port>/terminal.html  (login: any user, password "good-pass")
import {createBridge} from '../bridge/zafa-bridge.mjs';
import {RithmicSession,TID} from '../bridge/rithmic.mjs';
import {encode} from '../bridge/proto.mjs';
import {schema,control,FakeWS} from './fake-rithmic.mjs';
const port=Number(process.argv[2]||8771);
const b=createBridge({port,gateway:'wss://fake.demo',appName:'ZAFA Terminal (DEMO)',appVersion:'0',token:process.env.DEMO_TOKEN},{schema,stateFile:null,systems:async()=>['Rithmic Test (DEMO)'],Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
await b.listen();
const push=(ws,name,obj)=>{const x=encode(schema,name,{template_id:TID[name],...obj});ws.onmessage?.({data:x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength)})};
let px=21000;
setInterval(()=>{for(const ws of control.sockets){if(ws.infra!=='TICKER_PLANT'||ws.readyState!==1)continue;const sym=[...(b.session?.md.values()||[])][0];if(!sym)continue;
  px=Math.max(100,px+(Math.round((Math.random()-.5)*4))*.25);control.last=px;const now=Date.now(),ss=Math.floor(now/1000),us=(now%1000)*1000;
  push(ws,'LastTrade',{symbol:sym.symbol,exchange:sym.exchange,trade_price:px,trade_size_64:1+Math.floor(Math.random()*5),aggressor:Math.random()<.5?'BUY':'SELL',ssboe:ss,usecs:us});
  push(ws,'BestBidOffer',{symbol:sym.symbol,exchange:sym.exchange,bid_price:px-.25,ask_price:px,bid_size_64:10,ask_size_64:12,ssboe:ss});
  push(ws,'OrderBook',{symbol:sym.symbol,exchange:sym.exchange,update_type:'SOLO',ssboe:ss,bid_price:Array.from({length:10},(_,i)=>px-.25*(i+1)),bid_size_64:Array.from({length:10},()=>1+Math.floor(Math.random()*40)),ask_price:Array.from({length:10},(_,i)=>px+.25*i),ask_size_64:Array.from({length:10},()=>1+Math.floor(Math.random()*40))});
  for(const [k,p] of control.pos)if(p.qty)for(const w of control.sockets)if(w.infra==='PNL_PLANT')push(w,'AccountPnLPositionUpdate',{account_id:k.split('|')[0],account_balance:'50000',open_position_pnl:String((px-p.avg)*p.qty*2),day_pnl:String((px-p.avg)*p.qty*2)});
}},250);
console.log('DEMO bridge (synthetic prices, fake gateway) on http://127.0.0.1:'+port+'/terminal.html');
