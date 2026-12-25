// zafa-liq (server/liq) and its reader liq-map.js: rotation, stops, sums per price, drawing rules.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import * as W from '../server/liq/worker.mjs';
const addr=i=>'0x'+i.toString(16).padStart(40,'0');
const list=W.readList('1700\n'+addr(1)+'\nnot an address\n'+addr(2)+'\n');assert.deepEqual(list,{v:1700,users:[addr(1),addr(2)]});
// every trader is read, whatever the length of the list
for(const n of [1,30,150,200,201,391,800]){const pos=new Set(),ord=new Set(),parts=new Map();for(let m=0;m<400;m++){const w=W.plan(n,m);for(let i=w.positions[0];i<w.positions[1];i++)pos.add(i);assert.ok(w.orders[1]>w.orders[0]&&w.orders[1]-w.orders[0]<=W.ORDERS,'orders '+n);parts.set(w.opart,w.orders+'');for(let i=w.orders[0];i<w.orders[1];i++)ord.add(i)}
  assert.equal(pos.size,n);assert.equal(ord.size,n);assert.equal(parts.size,W.plan(n,0).oparts,'parts '+n)}
const state=(...ps)=>({assetPositions:ps.map(([coin,szi,liq])=>({position:{coin,szi:String(szi),liquidationPx:liq===null?null:String(liq)}}))});
const held=W.positions(state(['BTC',2,40000],['SOL',5,1],['ETH',-10,null]));assert.deepEqual(held,[{coin:'BTC',q:2,liq:40000},{coin:'ETH',q:-10,liq:0}]);
const order=o=>({coin:'BTC',side:'A',sz:'0.0',isTrigger:true,isPositionTpsl:false,triggerPx:'45000',orderType:'Stop Market',...o});
assert.deepEqual(W.triggers([order({isPositionTpsl:true}),order({sz:'1.5',orderType:'Take Profit Limit',triggerPx:'60000'}),order({triggerPx:'0.0',sz:'3',orderType:'Trailing Stop Market'}),order({isTrigger:false,sz:'9'}),order({coin:'SOL',sz:'9'}),order({})],held),
  [{coin:'BTC',type:'s',q:-2,px:45000},{coin:'BTC',type:'t',q:-1.5,px:60000}]);
// one run with a fake exchange: user 3 refused, everything else saved
class Fake{constructor(){this.l=[];this.max=0;this.open=0}addEventListener(t,f){if(t==='message')this.l.push(f)}close(){}
  send(raw){const m=JSON.parse(raw),say=d=>setTimeout(()=>this.l.forEach(f=>f({data:JSON.stringify(d)})),1);if(m.method==='subscribe'){const c=m.subscription.coin;return say({channel:'activeAssetCtx',data:{coin:c,ctx:{openInterest:c==='BTC'?'100':'50',markPx:c==='BTC'?'50000':'1600'}}})}
    const q=m.request.payload,i=parseInt(q.user,16);this.max=Math.max(this.max,++this.open);const reply=response=>{setTimeout(()=>this.open--,1);say({channel:'post',data:{id:m.id,response}})};if(i===3)return reply({type:'error',payload:'429'});
    reply({type:'info',payload:{type:q.type,data:q.type==='clearinghouseState'?state(['BTC',i%2?1:-1,i%2?45010:55010]):[order({isPositionTpsl:true,side:i%2?'A':'B',triggerPx:i%2?'48000':'52000'})]}})}}
const saved=[],env={DB:{prepare:sql=>({sql,bind:(...a)=>({sql,a})}),batch:async l=>saved.push(...l)}},ws=new Fake();
const text='1700\n'+Array.from({length:20},(_,i)=>addr(i+1)).join('\n');
const r=await W.run(env,2,{open:async()=>ws,load:async()=>text,now:()=>5000});
assert.deepEqual([r.positions,r.orders,r.refused,r.saved],[19,19,3,2]);assert.ok(ws.max<=50);
const row=({a:[k,v,i,n,t,users,m,d]})=>({k,v,i,n,t,users,m,d}),rows=saved.map(row),out=W.sum(rows,W.COINS.btc);
assert.equal(out,['5000,5000,19,20,50000,100,9,10,1','2250,9,,,,,','2400,,,9,,,','2600,,,,10,,','2750,,10,,,,'].join('\n'));assert.ok(!/0x/.test(out),'no address leaves the server');
// a new list counts only when all its parts were read
const part=(v,i,n)=>({k:'p',v,i,n,t:v,users:1,m:'100,50000,50,1600',d:'BTC,1,45000'});assert.equal(W.newest([part(1,0,2),part(1,1,2),part(2,0,2)],'p')[0].v,1);assert.equal(W.newest([part(1,0,2),part(1,1,2),part(2,0,1)],'p')[0].v,2);assert.deepEqual(W.newest([],'p'),[]);
assert.equal((await W.default.fetch(new Request('https://zafaterminal.com/api/liq/sol'),env,{})).status,404);assert.equal((await W.default.fetch(new Request('https://zafaterminal.com/run/5'),env,{})).status,404);
// the page's side
const L=createRequire(import.meta.url)('../liq-map.js'),d=L.decode(out);assert.deepEqual([d.step,d.mark,d.oi,d.stops,d.rows.length],[20,50000,100,1,4]);assert.equal(L.decode(''),null);assert.equal(L.decode('<html>'),null);
assert.equal(Math.round(L.seen(d)*1000),95);assert.deepEqual([.5,1,2,3,7,30].map(n=>L.rowFactor(1,n)),[1,1,2,5,10,50]);
const liq=L.group(d,5,'liq'),st=L.group(d,5,'stops');assert.deepEqual(liq.map(g=>[g.low,g.high,g.a,g.b]),[[45000,45100,9,0],[55000,55100,0,10]]);assert.deepEqual(st.map(g=>[g.low,g.a,g.b,g.v[2],g.v[3]]),[[48000,9,0,9,0],[52000,10,0,0,10]]);
assert.equal(L.full(liq,50000),10);assert.equal(L.full(liq,100000),0,'far from the price does not set the scale');
const b=L.beyond(liq,49000,51000,50000);assert.deepEqual([b.up.low,b.down.low],[55000,45000]);assert.deepEqual(L.beyond(liq,40000,60000,50000),{up:null,down:null});
const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?s=>({width:s.length*5}):()=>{},set:(t,k,v)=>(t[k]=v,true)});
const hits=L.draw(ctx,{rows:liq,full:10,y:p=>(60000-p)/20,top:0,bottom:1000,right:300,width:100,colors:['red','green'],label:String,font:'mono'});assert.deepEqual(hits.map(h=>[h.liq.k,h.x]),[[450,300-Math.sqrt(.9)*100],[550,200]]);
console.log('Liquidations and stops map (server, format) tests passed');
