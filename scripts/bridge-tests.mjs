// ZAFA Bridge tests: protobuf codec, local risk guard, Rithmic session flow against a fake gateway, and the local server.
// Uses a synthetic schema (own field numbers), so nothing from the licensed Rithmic kit is needed or stored here.
// Optional: set ZAFA_RITHMIC_KIT=<kit>/proto to also check the real kit locally.
import assert from 'node:assert/strict';
import http from 'node:http';
import {parseProto,loadProtoDir,encode,decode,peekTemplate} from '../bridge/proto.mjs';
import {missingFields,checkSchema,RithmicSession,TID} from '../bridge/rithmic.mjs';
import {LiveGuard,rootOf,tradingDay,cleanLiveRules} from '../bridge/guard.mjs';
import {createBridge,transformHtml,resolveStatic,parseArgs} from '../bridge/zafa-bridge.mjs';
import {createVault} from '../bridge/vault.mjs';
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++},eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++};
const rejects=async(p,re,m)=>{await assert.rejects(p,re,m);n++};

import {schema,sent,control,FakeWS} from './fake-rithmic.mjs';

eq(checkSchema(schema),true,'synthetic schema has every template');

// ---------- codec ----------
const p=parseProto('message M { enum K { A = 1; B = 2; } required int32 template_id = 154467; optional sint32 s = 1; optional int32 neg = 2; optional uint64 big = 3; optional double d = 4; optional bool b = 5; repeated string r = 6; optional K k = 7; repeated int32 packed = 8; optional string u = 9; }');
const msg={template_id:7,s:-5,neg:-3,big:2n**60n,d:-1.25,b:true,r:['x','ț'],k:'B',u:'ăîș'};
const bytes=encode(p,'M',msg);eq(peekTemplate(bytes),7,'template peek');eq(decode(p,'M',bytes),{...msg},'roundtrip incl. negative int32, BigInt, utf8, enum');
assert.throws(()=>encode(p,'M',{template_id:1,nope:1}),/unknown field/);n++;
assert.throws(()=>encode(p,'M',{s:1}),/missing required/);n++;
assert.throws(()=>encode(p,'M',{template_id:1,k:'Z'}),/bad enum/);n++;
assert.throws(()=>encode(p,'M',{template_id:1,neg:1.5}),/integer/);n++;
eq(decode(p,'M',Uint8Array.from([0x42,3,1,2,0x7f])).packed,[1,2,127],'packed repeated decode');
eq(decode(p,'M',Uint8Array.from([0xF8,0x0F,0x01,0x08,0x02])).s,1,'unknown field skipped');
assert.throws(()=>decode(p,'M',Uint8Array.from([0x32,5,1])),/truncated/);n++;

// ---------- guard ----------
let clock=Date.UTC(2026,11,7,15,0,0);const now=()=>clock;
eq(rootOf('MNQZ6'),'MNQ');eq(rootOf('ESH27'),'ES');eq(rootOf('XYZ'),null);eq(tradingDay(Date.UTC(2026,11,7,23,1)),'2026-12-08');
eq(cleanLiveRules({maxContracts:-1,trailing:'bad',requireSL:'yes'}).maxContracts,5,'bad values ignored');
let g=new LiveGuard({now,rules:{startBalance:50000,dailyLossLimit:500,maxDrawdown:2000,maxContracts:3,requireSL:true,maxRiskPerTrade:200}});
const acct={balance:50000,openPnL:0,dayPnL:0},fresh={p:21000,t:clock};
const ctx=(o={})=>({last:fresh,position:0,working:0,acct,...o});
ok(/SL/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1},ctx())),'SL required');
eq(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:20950},ctx()),null,'valid entry: risk 50*1*2=100');
ok(/Risc/.test(g.check({symbol:'NQZ6',side:'buy',type:'market',qty:1,sl:20950},ctx())),'NQ risk 50*20=1000 > 200');
ok(/tick/.test(g.check({symbol:'MNQZ6',side:'buy',type:'limit',qty:1,price:20990.1,sl:20950},ctx())),'price must be on tick');
ok(/fat-finger/.test(g.check({symbol:'MNQZ6',side:'buy',type:'limit',qty:1,price:20000,sl:19990},ctx())),'fat-finger');
ok(/proaspăt/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:20950},ctx({last:{p:21000,t:clock-6000}}))),'stale price');ok(/proaspăt/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:20950},ctx({last:null}))),'no price: refused on production');eq(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:20950},{...ctx({last:null}),acct:null,test:true}),null,'Rithmic Test: no price and no P&L still allowed');ok(/SL/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1},{...ctx({last:null}),acct:null,test:true})),'Rithmic Test keeps the SL rule');
ok(/3 contracte/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:2,sl:20950},ctx({position:1,working:1}))),'max contracts incl. working');
eq(g.check({symbol:'MNQZ6',side:'sell',type:'market',qty:2},ctx({position:2})),null,'closing order needs no SL');
ok(/deja atins/.test(g.check({symbol:'MNQZ6',side:'buy',type:'stop',qty:1,price:20990,sl:20950},ctx())),'buy stop below market');
ok(/sub/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:21010},ctx())),'SL side');
ok(/întreg/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1.5,sl:20950},ctx())),'integer qty');
ok(/P&L/.test(g.check({symbol:'MNQZ6',side:'buy',type:'market',qty:1,sl:20950},ctx({acct:null}))),'needs account data');
eq(g.observe({balance:50000,openPnL:-100,dayPnL:-100}),null);
const lk=g.observe({balance:49600,openPnL:0,dayPnL:-500});eq(lk.kind,'daily','daily limit locks');ok(/blocată/.test(g.check({symbol:'MNQZ6',side:'sell',type:'market',qty:1},ctx())),'locked');
eq(g.unlock(),false,'same day stays locked');clock=Date.UTC(2026,11,8,0,0);g.observe({balance:49600,openPnL:0,dayPnL:0});eq(g.s.lock,null,'next CME day unlocks');
g=new LiveGuard({now,rules:{startBalance:50000,dailyLossLimit:0,maxDrawdown:1000,trailing:'eod',lockAtStart:true}});g.observe({balance:50000,openPnL:0,dayPnL:0});
g.observe({balance:50600,openPnL:0,dayPnL:600});eq(g.threshold(),49000,'EOD trailing fixed intraday');clock+=86400000;g.observe({balance:50600,openPnL:0,dayPnL:0});eq(g.threshold(),49600,'peak moves at day roll');
eq(g.observe({balance:49700,openPnL:-100,dayPnL:-900}).kind,'drawdown','drawdown lock');eq(g.unlock(),false,'drawdown lock is permanent');
g=new LiveGuard({now});g.lock('kill','STOP TOTAL');eq(g.unlock(),false,'kill lock holds for the day');

const sess=new RithmicSession({schema,url:'wss://fake',appName:'T',appVersion:'1',WS:FakeWS});
await rejects(sess.login({user:'u',password:'bad',system:'Rithmic Test'}),/permission denied/,'bad password rejected with rp_code text');
eq(sess.connected,false,'failed login leaves no plants');
const snap=await sess.login({user:'u',password:'good-pass',system:'Rithmic Test'});
eq(snap.accounts.map(a=>a.id),['ACC1'],'account list');eq(snap.routes[0].route,'simulator','trade route');
eq(sent.filter(s=>s.name==='RequestLogin').map(s=>s.m.infra_type).sort(),['HISTORY_PLANT','ORDER_PLANT','ORDER_PLANT','PNL_PLANT','PNL_PLANT','TICKER_PLANT','TICKER_PLANT','HISTORY_PLANT'].sort(),'4 plants each login (twice: bad + good)');
ok(!JSON.stringify(snap).includes('good-pass'),'password never in snapshot');
await new Promise(r=>setTimeout(r,10));eq(sess.pnl.get('ACC1').balance,50000,'account pnl update');
const c=await sess.frontMonth('MNQ','CME');eq(c.symbol,'MNQZ6','front month');
const trades=[];sess.on('trade',t=>trades.push(t));await sess.subscribe(c.symbol,c.exchange);await new Promise(r=>setTimeout(r,10));eq(trades[0].p,21000,'last trade event');eq(trades[0].side,'buy');
{const {indexFront}=await import('../bridge/rithmic.mjs');eq(indexFront('MNQ',new Date(Date.UTC(2026,11,7,20))),'MNQZ6','Dec 7: Z6 before roll');eq(indexFront('MNQ',new Date(Date.UTC(2026,11,9,23))),'MNQZ6','Dec 9: still Z6');eq(indexFront('ES',new Date(Date.UTC(2026,11,10,1))),'ESH7','Dec 10: roll to H7');eq(indexFront('NQ',new Date(Date.UTC(2027,2,1))),'NQH7','Mar 1: H7');eq(indexFront('NQ',new Date(Date.UTC(2027,2,11))),'NQM7','Mar 11 (expiry Mar 19): M7')}
control.noFront=true;const fb=await sess.resolveContract('MNQ','CME','HMUZ',{probeMs:30,now:new Date(Date.UTC(2026,11,7))});eq(fb.symbol,'MNQZ6','calendar fallback when front month has no data');{control.quiet=true;const q=await sess.resolveContract('ZZ','COMEX','GJMQVZ',{probeMs:30,now:new Date(Date.UTC(2026,11,7))});eq(q.symbol,'ZZG7','quiet market: skip the delivery month');const r=await sess.resolveContract('ZZ','COMEX','GJMQVZ',{probeMs:30,now:new Date(Date.UTC(2026,9,7))});eq(r.symbol,'ZZZ6','quiet market: nearest listed month');control.quiet=false;}control.noFront=false;
eq((await sess.bars('MNQZ6','CME',1,1,2))[0].c,1.5,'history bars');
control.noBars=true;eq((await sess.bars('MNQZ6','CME',1,1,2)).length,0,'no data is an empty history');control.noBars=false;control.badBars=true;await assert.rejects(()=>sess.bars('MNQZ6','CME',1,1,2),/cannot read/);control.badBars=false;eq(missingFields(schema).length,0,'every chart field is known');eq(missingFields({...schema,LastTrade:{fields:{}}}).length,4,'a renamed field is reported');
{const tk=await sess.ticks('MNQZ6','CME',1,2);eq(tk,[{t:1765000000250,p:21000.25,q:2,side:'buy'},{t:1765000000250,p:21000.25,q:1,side:'sell'}],'tick history: ask volume bought, bid volume sold');const rq=sent.filter(s=>s.name==='RequestTickBarReplay').at(-1).m;eq([rq.bar_type,rq.bar_sub_type,rq.bar_type_specifier,rq.direction,rq.time_order],['TICK_BAR','REGULAR','1','LAST','FORWARDS'],'tick history request: one print per bar, newest first window');}
const r1=await sess.newOrder({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'limit',qty:1,price:20990});ok(r1.basket,'basket id');
const no=sent.filter(s=>s.name==='RequestNewOrder').at(-1).m;eq([no.price_type,no.price,no.trade_route,no.transaction_type,no.quantity_64,no.manual_or_auto],['LIMIT',20990,'simulator','BUY',1,'MANUAL'],'new order fields');
await new Promise(r=>setTimeout(r,10));eq(sess.orders.get(r1.basket).working,true,'order working');
await sess.cancel({account:'ACC1',basket:r1.basket});await new Promise(r=>setTimeout(r,10));eq(sess.orders.get(r1.basket).working,false,'cancel completes order');
await assert.rejects(sess.newOrder({account:'NOPE',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1}),/unknown account/);n++;
await assert.rejects(sess.newOrder({account:'ACC1',symbol:'GCZ6',exchange:'COMEX',side:'buy',type:'market',qty:1}),/no trade route/);n++;

// ---------- connection loss, auto-reconnect, forced logout ----------
const wait=ms=>new Promise(r=>setTimeout(r,ms));
{const s2=new RithmicSession({schema,url:'wss://fake',appName:'T',appVersion:'1',WS:FakeWS,retryDelays:[5,5,5]}),st=[];s2.on('status',x=>st.push(x.state));
 await s2.login({user:'u',password:'good-pass',system:'Rithmic Test',keep:true});eq(s2.autoReconnect,true,'auto-reconnect on when asked');await s2.subscribe('MNQZ6','CME');
 ok(!(await import('node:util')).inspect(s2,{depth:1}).includes('good-pass')&&!Object.values(s2).some(v=>typeof v==='string'&&v.includes('good-pass'))&&!JSON.stringify(s2.snapshot()).includes('good-pass'),'kept password is not reachable from the session object');
 const logins=sent.filter(x=>x.name==='RequestLogin').length;s2.plants.ticker.ws.close();for(let i=0;i<100&&st.at(-1)!=="reconnected";i++)await wait(20);
 eq(st.includes('reconnecting')&&st.at(-1),'reconnected','dropped plant: reconnects');eq(s2.connected,true,'connected again');eq(sent.filter(x=>x.name==='RequestLogin').length-logins,4,'all 4 plants log in again');
 eq(s2.md.has('MNQZ6.CME'),true,'market data restored');ok(sent.filter(x=>x.name==='RequestSubscribeForOrderUpdates').length>=2,'order updates re-subscribed');
 control.denyLogin=true;st.length=0;s2.plants.order.ws.close();for(let i=0;i<100&&st.at(-1)!=="logged-out";i++)await wait(20);control.denyLogin=false;
 eq(st.filter(x=>x==='reconnecting').length,3,'gives up after the retry list');eq(st.at(-1),'logged-out','then logs out');eq(s2.connected,false);eq(s2.autoReconnect,false,'credentials dropped after giving up');}
{const s3=new RithmicSession({schema,url:'wss://fake',appName:'T',appVersion:'1',WS:FakeWS,retryDelays:[5]}),st=[];s3.on('status',x=>st.push(x.state));
 await s3.login({user:'u',password:'good-pass',system:'Rithmic Test'});eq(s3.autoReconnect,false,'off by default');s3.plants.pnl.ws.close();await wait(40);eq(st[0],'lost','without auto-reconnect a drop is reported');eq(s3.connected,false);}
{const s4=new RithmicSession({schema,url:'wss://fake',appName:'T',appVersion:'1',WS:FakeWS,retryDelays:[5]}),st=[];s4.on('status',x=>st.push(x.state));
 await s4.login({user:'u',password:'good-pass',system:'Rithmic Test',keep:true});s4.plants.order.ws.reply('ForcedLogout',{});await wait(40);
 eq(st[0],'forced-logout','forced logout reported');ok(!st.includes('reconnecting'),'never reconnects after a forced logout');eq(s4.connected,false);eq(s4.autoReconnect,false);}

// ---------- bridge ops (guard in front of every order) ----------
const quiet=()=>{};
const bridge=createBridge({port:18770,gateway:'wss://fake',appName:'T',appVersion:'1',token:'t0ken'},{schema,stateFile:null,log:quiet,systems:async()=>['Rithmic Test'],
  Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
eq(await bridge.ops.systems(),['Rithmic Test']);
const loginMsg={user:'u',password:'good-pass',system:'Rithmic Test'};const lr=await bridge.ops.login(loginMsg);eq(loginMsg.password,null,'password dropped from request object');eq(lr.guards[0].rules.requireSL,true,'live default requires SL');
await rejects(bridge.ops.login({user:'u',password:'x',system:'Rithmic Test'}),/deja/,'double login refused');
const sub=await bridge.ops.subscribe({root:'MNQ'});eq([sub.symbol,sub.tick,sub.pv],['MNQZ6',.25,2]);await new Promise(r=>setTimeout(r,10));
{const r=await bridge.ops.mbo({symbol:'MNQZ6',exchange:'CME'});eq([r.on,r.rows],[true,1],'order-by-order depth on, snapshot read');await new Promise(r=>setTimeout(r,30));
 const ice=bridge.icebergLog||[];ok(ice.length>=1,'iceberg found from order-by-order refills');if(ice[0])eq([ice[0].side,ice[0].price,ice[0].evidence],['sell',21000.25,'mbo'],'hidden seller at 21000.25')}
// two pages watching the same market: the feed stops only when the last one lets go (also when a page closes)
{const A={},B={},md=()=>bridge.session.md.has('MNQZ6.CME');await bridge.ops.subscribe({root:'MNQ'},A);await bridge.ops.subscribe({root:'MNQ'},B);
 await bridge.ops.unsubscribe({symbol:'MNQZ6',exchange:'CME'},A);eq(md(),true,'feed kept while another page needs it');
 await bridge.ops.unsubscribe({symbol:'MNQZ6',exchange:'CME'});eq(md(),true,'the first page still holds it');
 bridge.releaseAll(B);await new Promise(r=>setTimeout(r,10));eq(md(),false,'feed stopped when the last page closed');
 await bridge.ops.subscribe({root:'MNQ'});eq(md(),true,'subscribed again for the rest of the tests')}
await rejects(bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1}),/SL/,'guard blocks entry without SL');
const before=sent.length;await rejects(bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:9,sl:20990}),/contracte/);eq(sent.length,before,'blocked order never reaches Rithmic');
await bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1,sl:20990,tp:21020});
const br=sent.filter(s=>s.name==='RequestBracketOrder').at(-1).m;eq([br.bracket_type,br.stop_ticks,br.target_ticks,br.stop_quantity_64],['TARGET_AND_STOP',40,80,1],'bracket ticks from live price');
// exact SL/TP: the fill lands away from the last price, the bracket legs are moved to the chosen prices
{bridge.last.set('MNQZ6',{p:21000,t:Date.now()});control.last=21002;const m0=sent.filter(x=>x.name==='RequestModifyOrder').length;
 await bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1,sl:20990,tp:21020});await wait(30);
 const mods=sent.filter(x=>x.name==='RequestModifyOrder').slice(m0).map(x=>x.m);
 eq(mods.map(x=>x.trigger_price??x.price).sort(),[20990,21020],'bracket legs moved from fill-relative (20992/21022) to the exact SL/TP');
 const legs=[...bridge.session.orders.values()].filter(o=>o.parent&&o.working);ok(legs.length>=2,'legs know their parent');
 bridge.session.route('order','InstrumentPnLPositionUpdate',{account_id:'ACC1',symbol:'MNQZ6',exchange:'CME',net_quantity:0});await wait(20);
 ok(legs.every(o=>sent.some(x=>x.name==='RequestCancelOrder'&&x.m.basket_id===o.basket)),'flat: leftover SL/TP legs cancelled');
 await rejects(bridge.ops.attach({account:'ACC1',symbol:'MNQZ6',exchange:'CME',kind:'sl',price:20990}),/No open position/,'attach needs a position');
 bridge.session.route('order','InstrumentPnLPositionUpdate',{account_id:'ACC1',symbol:'MNQZ6',exchange:'CME',net_quantity:2,avg_open_fill_price:21000});bridge.last.set('MNQZ6',{p:21000,t:Date.now()});
 await rejects(bridge.ops.attach({account:'ACC1',symbol:'MNQZ6',exchange:'CME',kind:'sl',price:21005}),/wrong side/,'SL above market on a long refused');
 await rejects(bridge.ops.attach({account:'ACC1',symbol:'MNQZ6',exchange:'CME',kind:'tp',price:21000.1}),/tick/,'attach price on tick');
 await bridge.ops.attach({account:'ACC1',symbol:'MNQZ6',exchange:'CME',kind:'sl',price:20980});await wait(20);
 const at=sent.filter(x=>x.name==='RequestNewOrder').at(-1).m;eq([at.transaction_type,at.price_type,at.trigger_price,Number(at.quantity_64)],['SELL','STOP_MARKET',20980,2],'SL attached as a sell stop for the whole position');
 await rejects(bridge.ops.attach({account:'ACC1',symbol:'MNQZ6',exchange:'CME',kind:'sl',price:20970}),/already has a SL/,'one SL per position');
 control.last=21000;}
// a waiting entry tells the page its SL/TP; moving the entry moves them, and the legs after the fill use the moved prices
{bridge.session.route('order','InstrumentPnLPositionUpdate',{account_id:'ACC1',symbol:'MNQZ6',exchange:'CME',net_quantity:0});await wait(20);
 const seen=[],c={open:true,send:x=>{if(x.ev==='order')seen.push(x.data)}};bridge.clients.add(c);
 const {basket}=await bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'limit',qty:1,price:20980,sl:20970,tp:21000});await wait(20);
 const at=()=>{const o=seen.filter(x=>x.basket===basket).at(-1);return [o.price,o.sl,o.tp]};eq(at(),[20980,20970,21000],'waiting entry carries its SL/TP');
 await bridge.ops.modify({account:'ACC1',basket,price:20960});await wait(20);eq(at(),[20960,20950,20980],'SL/TP follow the moved entry');
 eq((await bridge.ops.hello()).snapshot.orders.filter(o=>o.basket===basket).map(o=>[o.sl,o.tp]),[[20950,20980]],'a reloaded page gets them too');
 const m0=sent.filter(x=>x.name==='RequestModifyOrder').length,n=x=>bridge.session.route('order','RithmicOrderNotification',{account_id:'ACC1',symbol:'MNQZ6',exchange:'CME',...x});
 n({basket_id:basket,status:'complete',completion_reason:'Fill',total_fill_size_64:1});eq(seen.filter(x=>x.basket===basket).at(-1).sl,undefined,'gone from the entry once it filled');
 bridge.last.set('MNQZ6',{p:20959,t:Date.now()});n({basket_id:basket+'S',original_basket_id:basket,transaction_type:'SELL',price_type:'STOP_MARKET',quantity_64:1,trigger_price:20949,status:'open'});await wait(20);
 eq(sent.filter(x=>x.name==='RequestModifyOrder').slice(m0).map(x=>x.m.trigger_price),[20950],'the SL leg goes to the moved price, not the old one');
 bridge.session.route('order','InstrumentPnLPositionUpdate',{account_id:'ACC1',symbol:'MNQZ6',exchange:'CME',net_quantity:0});await wait(20);bridge.clients.delete(c);bridge.last.set('MNQZ6',{p:21000,t:Date.now()})}
control.fail=true;await rejects(bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'sell',type:'limit',qty:1,price:21010,sl:21030}),/RMS/,'broker reject surfaces');control.fail=false;
await rejects(bridge.ops.rules({account:'ACC1',rules:{maxContracts:2}}).then(()=>bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:3,sl:20990})),/2 contracte/,'rules update applies');
const k=await bridge.ops.kill({account:'ACC1'});eq(k.lock.kind,'kill');ok(sent.some(s=>s.name==='RequestCancelAllOrders'),'kill cancels all');
await rejects(bridge.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1,sl:20990}),/blocată/,'kill blocks new orders');
await rejects(bridge.ops.rules({account:'ACC1',rules:{dailyLossLimit:99999}}),/blocat/,'rules frozen while locked');
await rejects(bridge.ops.unlock({account:'ACC1'}),/18:00/,'kill cannot be lifted the same day');

// production systems stay locked until Rithmic approves the app; session log never holds credentials
{const nlog=sent.filter(x=>x.name==='RequestLogin').length;await rejects(bridge.ops.login({user:'u',password:'good-pass',system:'LucidTrading'}),/approval/,'production system refused without --approved');eq(sent.filter(x=>x.name==='RequestLogin').length,nlog,'nothing sent to Rithmic');}
{const {mkdtempSync,readFileSync:rf,rmSync}=await import('node:fs'),{tmpdir}=await import('node:os'),{join:jn}=await import('node:path');const dir=mkdtempSync(jn(tmpdir(),'zafa-')),file=jn(dir,'s.jsonl');
 const b2=createBridge({port:18771,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x',log:file},{schema,stateFile:null,log:quiet,Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
 await b2.ops.login({user:'someone',password:'good-pass',system:'Rithmic Test',keep:true});await b2.ops.subscribe({root:'MNQ'});await wait(20);await b2.ops.logout();const txt=rf(file,'utf8');
 ok(txt.includes('"msg":"RequestLogin"')&&txt.includes('"msg":"ResponseLogin"'),'session log has requests and responses');ok(!txt.includes('good-pass')&&!txt.includes('someone'),'session log has no user or password');
 ok(!txt.includes('"msg":"LastTrade"'),'market data left out by default');rmSync(dir,{recursive:true,force:true});
 const b3=createBridge({port:18772,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x',approved:true},{schema,stateFile:null,log:quiet,Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
 await b3.ops.login({user:'u',password:'good-pass',system:'LucidTrading'});ok(b3.session.connected,'with --approved the production system is allowed');await b3.ops.logout();}
eq(parseArgs(['--kit','x','--approved','--log','a.jsonl']).approved,true);eq(parseArgs(['--kit','x']).approved,false,'approval is off by default');
// ---------- local server ----------
eq(parseArgs(['--kit','x']).port,8770);assert.throws(()=>parseArgs(['--gateway','http://evil']),/wss/);n++;
const html=transformHtml('<html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'self\' https://api.x"></head>',{port:8770,token:'abc'});
ok(html.includes('connect-src ws://127.0.0.1:8770 http://127.0.0.1:8770 \'self\''),'CSP allows only the local bridge in addition');ok(html.includes('name="zafa-bridge" content="abc"'),'token meta injected');
eq(resolveStatic('/bridge/zafa-bridge.mjs'),null,'bridge source not served');eq(resolveStatic('/../package.json'),null,'no traversal');eq(resolveStatic('/%2e%2e/x.html'),null,'no encoded traversal');eq(resolveStatic('/.git/config'),null,'no dotfiles');ok(resolveStatic('/terminal.html'),'terminal served');
await bridge.listen();
const get=(path,host='127.0.0.1:18770')=>new Promise(r=>http.get({host:'127.0.0.1',port:18770,path,headers:{host}},res=>{let b='';res.on('data',d=>b+=d);res.on('end',()=>r({s:res.statusCode,b,h:res.headers}))}));
let res=await get('/terminal.html');eq(res.s,200);ok(res.b.includes('content="t0ken"'),'served page carries token');eq(res.h['x-frame-options'],'SAMEORIGIN');eq(res.h['content-security-policy'],"frame-ancestors 'self'",'only ZAFA pages may frame ZAFA pages');
eq((await get('/terminal.html','evil.example:18770')).s,421,'DNS-rebinding host refused');
{const {connect}=await import('node:net');for(let i=0;i<25;i++)await new Promise(ok=>{const s=connect(18770,'127.0.0.1',()=>{s.write('GET /bridge HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'+'x'.repeat(i*200));setTimeout(()=>{s.resetAndDestroy();ok()},i%4)});s.on('error',()=>{})});await new Promise(r=>setTimeout(r,50));eq((await get('/terminal.html')).s,200,'a refused client that resets does not end the bridge')}
const up=(headers)=>new Promise(r=>{const q=http.request({host:'127.0.0.1',port:18770,path:'/bridge',headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':'dGhlIHNhbXBsZSBub25jZQ==',host:'127.0.0.1:18770',...headers}});q.on('upgrade',(rs,sock)=>{sock.destroy();r(101)});q.on('response',rs=>r(rs.statusCode));q.on('error',()=>r(0));q.end()});
eq(await up({Origin:'https://evil.example','Sec-WebSocket-Protocol':'zafa.v1, tok.t0ken'}),403,'foreign origin refused');
eq(await up({Origin:'http://127.0.0.1:18770','Sec-WebSocket-Protocol':'zafa.v1, tok.wrong'}),403,'wrong token refused');
eq(await up({Origin:'http://127.0.0.1:18770','Sec-WebSocket-Protocol':'zafa.v1, tok.t0ken'}),101,'local page with token accepted');
// full round trip through the WebSocket framing using Node's client (Origin cannot be set there, so test framing on a second bridge with origin check relaxed via a raw socket)
await bridge.close();

// ---------- cTrader connector (fake Open API server) ----------
{const {CTraderSession}=await import('../bridge/ctrader.mjs'),{FakeCtWS,ctSent,ctControl}=await import('./fake-ctrader.mjs');
 const s=new CTraderSession({env:'demo',clientId:'cid',clientSecret:'bad',WebSocketImpl:FakeCtWS,timeoutMs:500});
 await rejects(s.login({accessToken:'tok'}),/CH_CLIENT_AUTH_FAILURE/,'bad client secret refused');
 const b=createBridge({port:18773,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x'},{schema:null,stateFile:null,log:quiet,CTSession:class extends CTraderSession{constructor(o){super({...o,WebSocketImpl:FakeCtWS})}}});
 const h=await b.ops.hello();eq([h.rithmic,h.ctrader.enabled,h.ctrader.live],[false,true,false],'cTrader-only bridge');
 await rejects(b.ops.login({user:'u',password:'p',system:'Rithmic Test'}),/without the Rithmic kit/,'no Rithmic without kit');
 const lm={env:'live',clientId:'cid',clientSecret:'good-secret',accessToken:'tok'};await rejects(b.ops.ctLogin(lm),/--ctrader-live/,'live off by default');eq([lm.clientSecret,lm.accessToken],[null,null],'secrets dropped from request');
 await rejects(b.ops.ctLogin({env:'demo',clientId:'cid',clientSecret:'my-secret-9',accessToken:'tok'}).catch(e=>{ok(!e.message.includes('my-secret-9'),'secret redacted from error');throw e}),/AUTH/);
 const snap=await b.ops.ctLogin({env:'demo',clientId:'cid',clientSecret:'good-secret',accessToken:'tok'});
 eq(snap.accounts.map(a=>a.id),['ct:111'],'only demo accounts on a demo connection');eq(snap.popular.map(x=>x.name),['EURUSD','XAUUSD','US500'],'popular symbols matched to broker names');
 ok(!ctSent.some(m=>m.payloadType===2102&&m.payload.ctidTraderAccountId===222),'live account never authorised on demo');
 eq((await b.ops.ctSearch({q:'us'})).map(x=>x.name),['EURUSD','XAUUSD','US500'],'search');
 const evs=[];const c={open:true,send:x=>evs.push(x)};b.clients.add(c);
 const info=await b.ops.ctSubscribe({name:'EURUSD'});eq([info.symbol,info.tick,info.digits,info.pv,info.minLots,info.stepLots],['ct:EURUSD',0.00001,5,100000,0.01,0.01],'symbol details');await wait(10);
 ok(evs.some(e=>e.ev==='bbo'&&e.data.bid===1.08&&e.data.ask===1.08012),'spot decoded /100000');ok(evs.some(e=>e.ev==='trade'&&e.data.symbol==='ct:EURUSD'&&e.data.p===1.08),'bid ticks feed the chart');
 const bars=await b.ops.ctBars({name:'EURUSD',minutes:15,from:1,to:2});eq(bars[0],{t:29000000*60000,o:1.0795,h:1.0798,l:1.0795,c:1.0796,v:120,n:120},'trendbar decoded and sorted');
 eq(ctSent.filter(m=>m.payloadType===2137).at(-1).payload.period,7,'M15 period enum');
 await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:9}),/5 lots/,'cTrader max lots');
 await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:1,sl:1.081}),/wrong side/,'SL side');
 await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'limit',qty:1,price:1.2}),/fat-finger/,'fat-finger');
 await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:0.015}),/step/,'volume step');
 await b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:0.5,sl:1.0790});await wait(10);
 const no=ctSent.filter(m=>m.payloadType===2106).at(-1).payload;eq([no.orderType,no.tradeSide,no.volume,no.relativeStopLoss,no.stopLoss],[1,1,5000000,112,undefined],'market order: volume in cents, relative SL from the ask');
 ok(evs.some(e=>e.ev==='fill'&&e.data.qty===0.5&&e.data.price===1.08012),'fill in lots');
 const pe=evs.filter(e=>e.ev==='position').at(-1).data;eq([pe.symbol,pe.qty,pe.avg],['ct:EURUSD',0.5,1.08012],'net position in lots');
 const slo=evs.filter(e=>e.ev==='order'&&e.data.basket==='sl:501').at(-1).data;eq([slo.side,slo.type,slo.price,slo.working,slo.qty],['sell','stop',1.079,true,0.5],'position SL shown as a working order');
 await b.ops.modify({account:'ct:111',basket:'sl:501',price:1.0785});eq(ctSent.at(-1).payload,{ctidTraderAccountId:111,positionId:501,stopLoss:1.0785},'dragging SL amends the position');
 await b.ops.modify({account:'ct:111',basket:'tp:501',price:1.09});eq(ctSent.at(-1).payload,{ctidTraderAccountId:111,positionId:501,stopLoss:1.0785,takeProfit:1.09},'TP added, SL kept');
 await b.ops.cancel({account:'ct:111',basket:'tp:501'});eq(ctSent.at(-1).payload,{ctidTraderAccountId:111,positionId:501,stopLoss:1.0785},'removing TP keeps SL');
 await b.ops.ctSubscribe({name:'XAUUSD'});await wait(10);await b.ops.order({account:'ct:111',symbol:'ct:XAUUSD',side:'sell',type:'limit',qty:0.1,price:2655,sl:2665,tp:2640});
 const lo=ctSent.filter(m=>m.payloadType===2106).at(-1).payload;eq([lo.orderType,lo.volume,lo.limitPrice,lo.stopLoss,lo.takeProfit],[2,1000,2655,2665,2640],'limit order with absolute SL/TP');
 await wait(10);{const w=()=>evs.filter(e=>e.ev==='order'&&e.data.type==='limit'&&e.data.working&&!String(e.data.basket).includes(':')).at(-1).data,o=w();eq([o.price,o.sl,o.tp],[2655,2665,2640],'waiting cTrader order carries its SL/TP');
  await b.ops.modify({account:'ct:111',basket:o.basket,price:2657});const am=ctSent.filter(m=>m.payloadType===2109).at(-1).payload;eq([am.limitPrice,am.stopLoss,am.takeProfit],[2657,2667,2642],'moving it sends the SL/TP again, moved with it')}
 ctControl.reject=true;await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'sell',type:'market',qty:0.1}),/NOT_ENOUGH_MONEY/,'broker error surfaces');ctControl.reject=false;
 await b.ops.flatten({account:'ct:111',symbol:'ct:EURUSD'});await wait(10);eq(ctSent.filter(m=>m.payloadType===2111).at(-1).payload,{ctidTraderAccountId:111,positionId:501,volume:5000000},'flatten closes the position');
 eq(evs.filter(e=>e.ev==='position').at(-1).data.qty,0,'flat after close');{const cf=evs.filter(e=>e.ev==='fill').at(-1).data;eq([cf.closed,cf.pnl],[true,-4.5],'closing fill carries realised P&L (gross + commission)');eq(evs.filter(e=>e.ev==='pnl'&&e.data.account==='ct:111').at(-1).data.balance,9995.5,'balance updated from the closing deal')}ok(evs.filter(e=>e.ev==='order'&&e.data.basket==='sl:501').at(-1).data.working===false,'SL line removed after close');
 {const dl=await b.ops.ctDeals({account:'ct:111'});eq(dl.length,2,'deal history: filled deals only');eq([dl[0].side,dl[0].closing,dl[0].pnl,dl[0].balance,dl[0].qty],['sell',true,-4.5,9995.5,0.5],'closing deal: P&L, balance, lots');eq([dl[1].closing,dl[1].pnl,dl[1].commission],[false,null,-1.75],'opening deal');eq(ctSent.filter(m=>m.payloadType===2133).at(-1).payload.ctidTraderAccountId,111)}
 await b.ops.kill({account:'ct:111'});await rejects(b.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:0.1}),/STOP TOTAL/,'kill blocks cTrader orders');
 b.clients.delete(c);await b.ops.ctLogout();ok(!b.ct,'logged out');ok(!JSON.stringify(ctSent.filter(m=>m.payloadType!==2100)).includes('good-secret'),'secret only sent in the app auth request');
 eq(parseArgs(['--ctrader-live']).ctraderLive,true);
 // cTrader: a market fill away from the quote is snapped to the exact SL/TP; attach on an open position
 {const {CTraderSession}=await import('../bridge/ctrader.mjs');const s=new CTraderSession({clientId:'c',clientSecret:'good-secret',WebSocketImpl:FakeCtWS});await s.login({accessToken:'t'});await s.subscribe('EURUSD');await wait(10);
  s.spots.get(1).ask=1.08002;const n0=ctSent.length;await s.newOrder({account:'ct:111',symbol:'EURUSD',side:'buy',type:'market',lots:0.1,sl:1.0790,tp:1.0850});await wait(10);
  const am=ctSent.slice(n0).find(m=>m.payloadType===2110);eq(am&&[am.payload.stopLoss,am.payload.takeProfit],[1.079,1.085],'cTrader SL/TP snapped to the exact chart prices after the fill');
  const b2=createBridge({port:18774,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x'},{schema:null,stateFile:null,log:quiet,CTSession:class extends CTraderSession{constructor(o){super({...o,WebSocketImpl:FakeCtWS})}}});
  await b2.ops.ctLogin({env:'demo',clientId:'c',clientSecret:'good-secret',accessToken:'t'});await b2.ops.ctSubscribe({name:'EURUSD'});await wait(10);
  await rejects(b2.ops.attach({account:'ct:111',symbol:'ct:EURUSD',kind:'sl',price:1.07}),/No open position/,'cTrader attach needs a position');
  await b2.ops.order({account:'ct:111',symbol:'ct:EURUSD',side:'buy',type:'market',qty:0.1});await wait(10);
  await rejects(b2.ops.attach({account:'ct:111',symbol:'ct:EURUSD',kind:'sl',price:1.09}),/wrong side/,'cTrader SL side');
  await b2.ops.attach({account:'ct:111',symbol:'ct:EURUSD',kind:'tp',price:1.0850});eq(ctSent.at(-1).payload.takeProfit,1.085,'cTrader TP attached by amending the position');
  await b2.ops.ctLogout();s.close();}}

// ---------- remember the cTrader login (encrypted vault, injected here as a fake cipher) ----------
{const {CTraderSession}=await import('../bridge/ctrader.mjs'),{FakeCtWS}=await import('./fake-ctrader.mjs');const {mkdtempSync,readFileSync:rf,existsSync:ex}=await import('node:fs');const {tmpdir}=await import('node:os');const {join:jn}=await import('node:path');
 const file=jn(mkdtempSync(jn(tmpdir(),'zafa-v-')),'ct.vault');const enc=b=>'X'+Buffer.from(b).reverse().toString('base64'),dec=b=>Buffer.from(b.slice(1),'base64').reverse().toString();
 const v=createVault(file,{protect:async b=>enc(b),unprotect:async b=>dec(b),enabled:true});const logs=[];const lg=(...a)=>logs.push(a.join(' '));
 const mk=port=>createBridge({port,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x'},{schema:null,stateFile:null,vault:v,log:lg,CTSession:class extends CTraderSession{constructor(o){super({...o,WebSocketImpl:FakeCtWS})}}});
 let b=mk(18775);const r=await b.ops.ctLogin({env:'demo',clientId:'cid',clientSecret:'good-secret',accessToken:'tok',remember:true});eq(r.remembered,true,'login saved when Remember is ticked');ok(ex(file),'vault file written');
 ok(!rf(file,'utf8').includes('good-secret'),'secret not readable in the vault file');ok(!logs.join('|').includes('good-secret')&&!logs.join('|').includes('tok '),'secret never logged');
 eq((await b.ops.hello()).ctrader.remembered,true,'hello reports a saved login');await b.ops.ctLogout();
 b=mk(18776);eq(await b.autoCtLogin(),true,'next start signs in with the saved login');ok(b.ct||(await b.ops.hello()).ctrader.connected,'connected after auto login');await b.ops.ctLogout();
 await b.ops.ctForget();ok(!ex(file),'Forget deletes the saved login');eq(await mk(18777).autoCtLogin(),false,'nothing saved: no auto login');
 b=mk(18778);await b.ops.ctLogin({env:'demo',clientId:'cid',clientSecret:'good-secret',accessToken:'tok',remember:true});await b.ops.ctLogout();
 const bad=mk(18779);const bv=createVault(file,{protect:async b=>enc(b),unprotect:async()=>{throw Error('nope')},enabled:true});
 const b5=createBridge({port:18780,gateway:'wss://fake',appName:'T',appVersion:'1',token:'x'},{schema:null,stateFile:null,vault:bv,log:lg,CTSession:class extends CTraderSession{constructor(o){super({...o,WebSocketImpl:FakeCtWS})}}});
 eq(await b5.autoCtLogin(),false,'unreadable vault: no crash, asks to log in again');ok(logs.some(l=>/Saved cTrader login did not work/.test(l)));
 await b.ops.ctLogin({env:'demo',clientId:'cid',clientSecret:'good-secret',accessToken:'tok',remember:false}).catch(()=>{});ok(!ex(file),'unticking Remember forgets it');await b.ops.ctLogout()}

// ---------- copier: leader orders repeated on follower accounts, each through its own guard ----------
{control.accounts=[['ACC1','Lead'],['ACC2','Follow A'],['ACC3','Follow B']];const lines=[];
 const b=createBridge({port:18779,gateway:'wss://fake',appName:'T',appVersion:'1',token:'c0py'},{schema,stateFile:null,log:(...a)=>lines.push(a.join(' ')),systems:async()=>['Rithmic Test'],Session:class extends RithmicSession{constructor(o){super({...o,WS:FakeWS})}}});
 await b.ops.login({user:'u',password:'good-pass',system:'Rithmic Test'});eq(b.session.accounts.map(a=>a.id),['ACC1','ACC2','ACC3'],'three accounts');
 eq((await b.ops.copier()).on,false,'copier off by default');
 await rejects(b.ops.copier({set:{on:true,leader:'ACC1',followers:[{account:'NOPE',on:true}]}}),/Unknown account/,'unknown follower refused');
 await rejects(b.ops.copier({set:{on:true,leader:'ACC1',followers:[{account:'ACC2',on:false}]}}),/at least one/,'needs an active follower');
 const c=await b.ops.copier({set:{on:true,leader:'ACC1',followers:[{account:'ACC2',on:true,mode:'ratio',value:2,max:3},{account:'ACC3',on:true,mode:'fixed',value:1,max:5},{account:'ACC1',on:true}]}});
 eq([c.on,c.followers.length,c.followers[0].max],[true,2,3],'leader cannot follow itself; settings cleaned');
 const px=21000;b.last.set('MNQZ6',{p:px,t:Date.now()});control.last=px;
 const n0=sent.length;await rejects(b.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1}),/SL/,'leader guard refuses');eq(sent.length,n0,'refused leader: nothing copied');
 const r=await b.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:2,sl:20990,tp:21020});await wait(30);
 const brs=sent.slice(n0).filter(x=>x.name==='RequestBracketOrder').map(x=>[x.m.account_id,Number(x.m.quantity_64)]).sort();
 eq(brs,[['ACC1',2],['ACC2',3],['ACC3',1]],'copies: ×2 capped at 3, fixed 1');
 // moving the leader's SL moves the copies' SL
 const leg=[...b.session.orders.values()].find(o=>o.parent===r.basket&&o.type==='stop'&&o.working);ok(leg,'leader SL leg');
 const m0=sent.length;await b.ops.modify({account:'ACC1',basket:leg.basket,price:20985});await wait(20);
 eq(sent.slice(m0).filter(x=>x.name==='RequestModifyOrder').map(x=>x.m.account_id).sort(),['ACC1','ACC2','ACC3'],'SL move mirrored on followers');
 // a locked follower is skipped and reported; the leader and the other follower still trade
 await b.ops.kill({account:'ACC3'});lines.length=0;const k0=sent.length;
 await b.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'sell',type:'limit',qty:1,price:21010,sl:21030});await wait(20);
 eq(sent.slice(k0).filter(x=>x.name==='RequestBracketOrder').map(x=>x.m.account_id).sort(),['ACC1','ACC2'],'locked follower skipped');ok(lines.some(l=>/copier skipped ACC3/.test(l)),'skip is reported');
 // cancel all and flatten follow the leader
 const f0=sent.length;await b.ops.cancelAll({account:'ACC1'});await wait(20);eq(sent.slice(f0).filter(x=>x.name==='RequestCancelAllOrders').map(x=>x.m.account_id).sort(),['ACC1','ACC2','ACC3'],'cancel all reaches every follower');
 const e0=sent.length;await b.ops.flatten({account:'ACC1',symbol:'MNQZ6',exchange:'CME'});await wait(30);ok(sent.slice(e0).some(x=>x.name==='RequestExitPosition'&&x.m.account_id==='ACC2'),'flatten mirrored on the follower with a position');
 // a follower's own order is never copied; noCopy and copier off stop copies
 const o0=sent.length;await b.ops.order({account:'ACC2',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1,sl:20990});await wait(20);eq(sent.slice(o0).filter(x=>x.name==='RequestBracketOrder').map(x=>x.m.account_id),['ACC2'],'follower orders stay on the follower');
 await b.ops.copier({set:{...c,on:false}});const p0=sent.length;await b.ops.order({account:'ACC1',symbol:'MNQZ6',exchange:'CME',side:'buy',type:'market',qty:1,sl:20990});await wait(20);
 eq(sent.slice(p0).filter(x=>x.name==='RequestBracketOrder').map(x=>x.m.account_id),['ACC1'],'copier off: only the leader');
 await b.ops.logout();control.accounts=[['ACC1','Eval 50K']];}

// ---------- one bad message never ends the bridge ----------
{const s=new RithmicSession({schema,url:'wss://fake',appName:'T',appVersion:'0',WS:FakeWS}),logs=[],got=[];s.on('log',m=>logs.push(m));s.on('bbo',b=>got.push(JSON.parse(JSON.stringify(b))));
 await s.login({user:'u',password:'good-pass',system:'Rithmic Test'});const ws=s.plants.ticker.ws,put=(name,o)=>ws.onmessage({data:Uint8Array.from(encode(schema,name,{template_id:TID[name],...o})).buffer});
 put('BestBidOffer',{symbol:'NQZ6',exchange:'CME',bid_price:1,ask_price:2,bid_size_64:2n**64n-1n,ask_size_64:3});eq([got.length,typeof got[0].bidSize,got[0].askSize],[1,'number',3],'sizes past 2^53 can still be sent to the page');
 s.once('trade',()=>{throw Error('boom')});put('LastTrade',{symbol:'NQZ6',exchange:'CME',trade_price:1,trade_size_64:1});ok(logs.some(m=>/message skipped · boom/.test(m)),'a handler that fails is reported, not thrown');
 ws.onmessage({data:Uint8Array.from([1,2,3]).buffer});ok(s.connected,'still connected after unreadable bytes');await s.logout()}

// ---------- optional: real kit on this computer ----------
if(process.env.ZAFA_RITHMIC_KIT){const real=loadProtoDir(process.env.ZAFA_RITHMIC_KIT);eq(checkSchema(real),true,'real kit has every template');const b=encode(real,'RequestNewOrder',{template_id:312,symbol:'MNQZ6',quantity_64:1,price_type:'MARKET'});eq(decode(real,'RequestNewOrder',b).price_type,'MARKET','real kit roundtrip')}
console.log('ZAFA Bridge: '+n+' assertions passed (fake gateway, no credentials, no network).');
