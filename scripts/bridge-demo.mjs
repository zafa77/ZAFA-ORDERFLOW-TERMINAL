// Local UI check only: runs the ZAFA Bridge against the fake gateway with synthetic prices (never a real broker,
// never published). Usage: node scripts/bridge-demo.mjs [port]  → http://127.0.0.1:<port>/terminal.html  (login: any user, password "good-pass")
import {createBridge} from '../bridge/zafa-bridge.mjs';
import {RithmicSession,TID} from '../bridge/rithmic.mjs';
import {encode} from '../bridge/proto.mjs';
import {schema,control,history,FakeWS} from './fake-rithmic.mjs';
// DEMO_ACCOUNTS=3 gives the simulated user several accounts (copier testing)
if(Number(process.env.DEMO_ACCOUNTS)>1)control.accounts=Array.from({length:Math.min(6,Number(process.env.DEMO_ACCOUNTS))},(_,i)=>['ACC'+(i+1),i?'Follow '+i:'Lead 50K']);
const port=Number(process.argv[2]||8771);
const b=createBridge({port,gateway:'wss://fake.demo',appName:'ZAFA Terminal (DEMO)',appVersion:'0',token:process.env.DEMO_TOKEN},{schema,stateFile:null,systems:async()=>['Rithmic Test'],Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
await b.listen();
const push=(ws,name,obj)=>{const x=encode(schema,name,{template_id:TID[name],...obj});ws.onmessage?.({data:x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength)})};
let px=21000,prevB=[],prevA=[];const lvl=new Map();// price*4 → resting size; sizes drift slowly so the heatmap shows bands, with a few sticky walls
const rest=k=>{if(!lvl.has(k))lvl.set(k,k%20===0?120+Math.floor(Math.random()*180):5+Math.floor(Math.random()*35));const v=Math.max(1,Math.round(lvl.get(k)*(0.92+Math.random()*0.16)));lvl.set(k,v);return v};
setInterval(()=>{for(const ws of control.sockets){if(ws.infra!=='TICKER_PLANT'||ws.readyState!==1)continue;const syms=[...(b.session?.md.values()||[])];if(!syms.length)continue;
  const now=Date.now(),ss=Math.floor(now/1000),us=(now%1000)*1000,drift=Math.round((Math.random()-.5)*3)*.25;px=Math.max(100,px+drift);control.last=px;
  {const m=ss-ss%60,k=history.get(m);if(k){k.h=Math.max(k.h,px);k.l=Math.min(k.l,px-.25);k.c=px}else history.set(m,{o:px,h:px,l:px-.25,c:px})}
  for(const sym of syms){
  const n=1+Math.floor(Math.random()*4);for(let i=0;i<n;i++){const side=Math.random()<.5+(drift>0?.15:drift<0?-.15:0)?'BUY':'SELL',big=Math.random()<.04,q=big?25+Math.floor(Math.random()*95):1+Math.floor(Math.random()*6);
    push(ws,'LastTrade',{symbol:sym.symbol,exchange:sym.exchange,trade_price:side==='BUY'?px:px-.25,trade_size_64:q,aggressor:side,ssboe:ss,usecs:us+i})}
  push(ws,'BestBidOffer',{symbol:sym.symbol,exchange:sym.exchange,bid_price:px-.25,ask_price:px,bid_size_64:rest(Math.round((px-.25)*4)),ask_size_64:rest(Math.round(px*4)),ssboe:ss});
  const bp=Array.from({length:10},(_,i)=>px-.25*(i+1)),ap=Array.from({length:10},(_,i)=>px+.25*i);
  const gb=prevB.filter(p=>!bp.includes(p)),ga=prevA.filter(p=>!ap.includes(p));if(sym===syms.at(-1)){prevB=bp;prevA=ap}// levels that left the top 10 go to size 0, as Rithmic sends them
  push(ws,'OrderBook',{symbol:sym.symbol,exchange:sym.exchange,update_type:'SOLO',ssboe:ss,bid_price:[...bp,...gb],bid_size_64:[...bp.map(p=>rest(Math.round(p*4))),...gb.map(()=>0)],ask_price:[...ap,...ga],ask_size_64:[...ap.map(p=>rest(Math.round(p*4))),...ga.map(()=>0)]});
  }
  for(const [k,p] of control.pos)if(p.qty)for(const w of control.sockets)if(w.infra==='PNL_PLANT')push(w,'AccountPnLPositionUpdate',{account_id:k.split('|')[0],account_balance:'50000',open_position_pnl:String((px-p.avg)*p.qty*2),day_pnl:String((px-p.avg)*p.qty*2)});
}},250);
console.log('DEMO bridge (synthetic prices, fake gateway) on http://127.0.0.1:'+port+'/terminal.html');
