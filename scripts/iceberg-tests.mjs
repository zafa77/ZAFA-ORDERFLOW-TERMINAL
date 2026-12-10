import {createIcebergDetector} from '../bridge/iceberg.mjs';
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
// level evidence: ask 100 shows 10, buyers take 60 while it refills
{const got=[];const d=createIcebergDetector({onDetect:x=>got.push(x)});const S='MNQZ6';
 d.bbo({symbol:S,bid:99.75,bidSize:12,ask:100,askSize:10});
 for(let i=0;i<6;i++){d.trade({symbol:S,p:100,q:10,side:'buy'});d.bbo({symbol:S,bid:99.75,bidSize:12,ask:100,askSize:10})}
 ok(got.length>=1,'hidden seller found at the ask');ok(got[0].side==='sell'&&got[0].price===100&&got[0].evidence==='level','seller at 100 from level evidence');
 ok(got.at(-1).executed>=got[0].executed,'reports grow');const c=got.length;d.trade({symbol:S,p:100,q:1,side:'buy'});d.bbo({symbol:S,bid:99.75,bidSize:12,ask:100,askSize:10});ok(got.length===c,'no repeat without growth')}
// no iceberg when the level simply fills and moves away
{const got=[];const d=createIcebergDetector({onDetect:x=>got.push(x)});const S='MNQZ6';
 d.bbo({symbol:S,bid:99.75,bidSize:12,ask:100,askSize:30});d.trade({symbol:S,p:100,q:30,side:'buy'});d.bbo({symbol:S,bid:100,bidSize:5,ask:100.25,askSize:8});ok(!got.length,'normal fill is not an iceberg')}
// trades at another price are ignored
{const got=[];const d=createIcebergDetector({onDetect:x=>got.push(x)});d.bbo({symbol:'X',bid:1,bidSize:5,ask:2,askSize:5});for(let i=0;i<10;i++)d.trade({symbol:'X',p:3,q:10,side:'buy'});ok(!got.length,'trades away from the level ignored')}
// mbo evidence: same order id, size back up, new priority
{const got=[];const d=createIcebergDetector({onDetect:x=>got.push(x)});
 d.mbo('MNQZ6',[{update:'NEW',side:'buy',price:99.5,size:5,prio:'1',id:'A'}]);d.mbo('MNQZ6',[{update:'CHANGE',side:'buy',price:99.5,size:2,prio:'1',id:'A'}]);
 ok(!got.length,'partial fill alone is not an iceberg');d.mbo('MNQZ6',[{update:'CHANGE',side:'buy',price:99.5,size:5,prio:'9',id:'A'}]);
 ok(got.length===1&&got[0].evidence==='mbo'&&got[0].side==='buy'&&got[0].price===99.5,'refill with new priority = native iceberg buyer');ok(got[0].executed===5,'executed counts what was taken (3 + the 2 left before the refill)');
 d.mbo('MNQZ6',[{update:'CHANGE',side:'buy',price:99.5,size:8,prio:'9',id:'A'}]);ok(got.length===1,'size up with same priority is a normal modify');
 d.mbo('MNQZ6',[{update:'DELETE',side:'buy',price:99.5,size:0,prio:'9',id:'A'}]);d.mbo('MNQZ6',[{update:'CHANGE',side:'buy',price:99.5,size:5,prio:'10',id:'A'}]);ok(got.length===1,'deleted order is forgotten')}
console.log('ZAFA iceberg detector: '+n+' tests passed');
