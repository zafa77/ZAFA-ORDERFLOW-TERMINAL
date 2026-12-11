// ZAFA order-flow alerts: big-trade aggregation, delta bursts with re-arming, level crossings, icebergs, cooldowns. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const ctx={Math,Number,Object,Array,Set,Map,String,Date,JSON};ctx.globalThis=ctx;vm.createContext(ctx);
vm.runInContext(readFileSync(resolve(root,'flow-alerts.js'),'utf8'),ctx);
const {FlowAlerts,clean}=ctx.ZafaFlowAlerts;let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++};
const T=(t,p,q,side='buy')=>({t,p,q,side});

// big trade: one order sweeping several prints within 150 ms
{const a=new FlowAlerts({big:{on:true,min:50}});let ev=[];
 for(const [t,p,q] of [[1000,100,20],[1050,100.25,20],[1100,100.5,15]])ev.push(...a.trade(T(t,p,q)));
 eq(ev.length,1,'one alert for the sweep');eq([ev[0].kind,ev[0].side,ev[0].qty,ev[0].from,ev[0].to],['big','buy',55,100,100.5],'aggregated size and range');
 eq(a.trade(T(1120,100.5,30)).length,0,'same order keeps growing: no second alert');
 eq(a.trade(T(1500,100.5,60)).length,0,'new order inside the 5 s cooldown: silent');
 eq(a.trade(T(7000,100.5,60))[0].qty,60,'after the cooldown it fires again');
 eq(a.trade(T(7010,100.25,60,'sell'))[0].side,'sell','the other side has its own cooldown');
 const b=new FlowAlerts({big:{on:true,min:50,side:'sell'}});eq(b.trade(T(1,100,80)).length,0,'side filter: buys ignored');
 const g=new FlowAlerts({big:{on:true,min:50}});g.trade(T(0,100,30));eq(g.trade(T(400,100,30)).length,0,'prints 400 ms apart are separate orders');}
// delta burst with hysteresis
{const a=new FlowAlerts({delta:{on:true,amount:100,secs:10}});let ev=[];
 for(let i=0;i<12;i++)ev.push(...a.trade(T(i*1000,100,10)));eq(ev.length,1,'fires once when +100 is reached');eq(ev[0].delta,100,'delta value');eq(ev[0].side,'buy');
 for(let i=12;i<20;i++)ev.push(...a.trade(T(i*1000,100,10)));eq(ev.length,1,'stays quiet while the delta stays high');
 ev=[];for(let i=20;i<40;i++)ev.push(...a.trade(T(i*1000,100,10,'sell')));eq(ev.length,1,'re-arms after falling back, fires on the selling burst');eq(ev[0].side,'sell');eq(ev[0].delta,-100,'window drops old trades');}
// key levels
{const a=new FlowAlerts({levels:{on:true}}),L=[{name:'PDH',p:105},{name:'ONL',p:95},{name:'OTHER',p:100}];
 eq(a.trade(T(1,104,1),L).length,0,'first print has nothing to compare');
 let ev=a.trade(T(2,105,1),L);eq([ev[0].kind,ev[0].name,ev[0].dir],['level','PDH','up'],'touching PDH from below counts');
 eq(a.trade(T(3,104.75,1),L).length,0,'falling back is inside the 60 s cooldown');
 eq(a.trade(T(4,100,1),L).length,0,'unknown level names are ignored');
 ev=a.trade(T(5,94,1),L);eq([ev[0].name,ev[0].dir],['ONL','down'],'crossing ONL down');
 eq(a.trade(T(4,90,1),L).length,0,'out-of-order prints are ignored');}
// icebergs
{const a=new FlowAlerts({iceberg:{on:true,min:20}});eq(a.iceberg({side:'sell',price:100,executed:10}),null,'below the minimum');
 const e=a.iceberg({side:'sell',price:100,executed:25,shown:5,evidence:'mbo',t:9});eq([e.kind,e.side,e.executed,e.evidence],['iceberg','sell',25,'mbo']);eq(a.iceberg({side:'sell',price:100,executed:40}),null,'one alert per level');
 eq(new FlowAlerts({}).iceberg({side:'buy',price:1,executed:99}),null,'off by default');}
// settings are cleaned
{const c=clean({big:{on:1,min:-5,side:'x'},delta:{secs:1},gapMs:'a'});eq([c.big.on,c.big.min,c.big.side,c.delta.secs,c.gapMs,c.delta.on],[true,1e-9,'both',5,150,false],'bad values fall back to safe ones');}
console.log('ZAFA order-flow alerts: '+n+' tests passed');
