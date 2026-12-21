import {createRequire} from 'node:module';
const P=createRequire(import.meta.url)('../profiles.js');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
const near=(a,b,e=1e-9)=>Math.abs(a-b)<=e;
// rows and nice sizes
ok(P.rowOf(100.37,.25)===100.25,'row floor .25');ok(P.rowOf(45172.6,5)===45170,'row floor 5');ok(P.rowOf(-0.1,1)===-1,'row floor negative');
ok(P.niceRow(3.2)===5,'nice 3.2 -> 5');ok(P.niceRow(.7,.25)===1,'nice .7 on .25 ticks -> 1');ok(P.niceRow(.1,.25)===.25,'nice never below a tick');ok(P.niceRow(1.6,.25)===2,'nice 1.6 -> 2');
// volume profile sums buy/sell per row
{const m=P.volumeProfile([{p:100.1,q:2,side:'buy'},{p:100.2,q:3,side:'sell'},{p:101,q:1,side:'buy'},{p:NaN,q:1},{p:100,q:0,side:'buy'}],.5);
 ok(m.size===2,'two rows');ok(m.get(100).buy===2&&m.get(100).sell===3,'row 100 buy 2 sell 3');ok(m.get(101).buy===1,'row 101');}
// value area: POC 102, 70% of 100 reached by adding the larger neighbour each step
{const m=new Map([[100,5],[101,10],[102,40],[103,20],[104,15],[105,10]]);const v=P.valueArea(m,.7,1);
 ok(v.poc===102&&v.total===100,'poc 102 total 100');ok(v.val===102&&v.vah===104,'VA 102-104 = 75 (103 then 104 added)');ok(v.max===40,'max 40');}
{const v=P.valueArea(new Map([[10,{buy:1,sell:1}],[12,{buy:4,sell:0}]]),.7,1);ok(v.poc===12&&v.rows.length===3,'gap row filled, poc 12');}
ok(P.valueArea(new Map(),.7,1)===null,'empty profile -> null');
// TPO: three 30m periods, letters A B C, IB from A+B, single print
{const s=Date.UTC(2026,11,21,14,30),c=[{time:s,open:100,high:102,low:100,close:101},{time:s+15*60000,open:101,high:103,low:101,close:103},{time:s+30*60000,open:103,high:104,low:102,close:102},{time:s+60*60000,open:102,high:108,low:102,close:107}];
 const t=P.tpo(c,{start:s,periodMs:1800000,row:1});
 ok(t.periods===3,'3 periods');ok(t.rows.get(102).letters==='ABC','102 = ABC');ok(t.rows.get(100).letters==='A','100 = A');ok(t.rows.get(103).letters==='ABC','103 counted once per period');
 ok(t.ibHigh===104&&t.ibLow===100,'IB 100-104');ok(t.open===100&&t.close===107,'open/close');ok(t.poc===102||t.poc===103,'poc in the ABC rows');
 ok(t.singles.includes(105)&&t.singles.includes(106)&&!t.singles.includes(108),'single prints 105-107 inside, not the top row');}
ok(P.tpo([],{start:0,row:1}).rows.size===0,'no candles -> empty TPO');
// LVN: two volume humps with a valley between them
{const m=new Map();const hump=(c,h)=>{for(let i=-4;i<=4;i++)m.set(c+i,(m.get(c+i)||0)+h*(1-Math.abs(i)/5))};hump(100,100);hump(115,80);for(let p=95;p<=120;p++)if(!m.has(p))m.set(p,1);
 const z=P.lowVolumeNodes(m,{row:1,look:8});ok(z.length>=1,'valley found');ok(z[0].price>104&&z[0].price<111,'LVN between the humps ('+z[0].price+')');ok(z[0].depth>.7,'deep valley');
 const none=P.lowVolumeNodes(new Map([[100,10],[101,11],[102,10],[103,11],[104,10],[105,11],[106,10],[107,11],[108,10]]),{row:1});ok(none.length===0,'flat profile has no LVN');
 const tails=P.lowVolumeNodes(new Map([[100,1],[101,2],[102,50],[103,60],[104,50],[105,2],[106,1]]),{row:1});ok(tails.length===0,'thin tails are not LVNs');}
// sessions: Romania midnight, New York RTH and CME day, DST-safe
{const t=Date.UTC(2026,11,21,12,0);const d=P.session(t,'day');ok(d.start===Date.UTC(2026,11,20,22,0)&&d.end===Date.UTC(2026,11,21,22,0),'Romania day (UTC+2 in winter)');
 const r=P.session(t+3*3600000,'rth');ok(r.start===Date.UTC(2026,11,21,14,30)&&r.end===Date.UTC(2026,11,21,21,0),'NY RTH in winter');
 const before=P.session(Date.UTC(2026,11,21,10,0),'rth');ok(before.start===Date.UTC(2026,11,18,14,30)||before.start===Date.UTC(2026,11,20,14,30),'before the open -> previous RTH');
 const s=P.session(Date.UTC(2026,6,15,15,0),'rth');ok(s.start===Date.UTC(2026,6,15,13,30),'NY RTH in summer (DST)');
 const e=P.session(Date.UTC(2026,11,21,23,30),'eth');ok(e.start===Date.UTC(2026,11,21,23,0)&&e.end===Date.UTC(2026,11,22,22,0),'CME day starts 18:00 NY');
 const list=P.sessions(Date.UTC(2026,11,18),Date.UTC(2026,11,21,12),'day',3);ok(list.length===3&&list[2].start===d.start&&list[0].end===list[1].start,'last 3 Romania days, contiguous');}
// RTH and overnight ETH as separate sessions, no weekend sessions
{const on=P.session(Date.UTC(2026,11,22,12,0),'on');ok(on.start===Date.UTC(2026,11,21,23,0)&&on.end===Date.UTC(2026,11,22,14,30)&&on.kind==='ETH','overnight 18:00-09:30 NY');
 const sp=P.sessions(Date.UTC(2026,11,21,0),Date.UTC(2026,11,22,18,0),'split',2);ok(sp.every(x=>x.kind==='RTH'||x.kind==='ETH'),'split sessions are labelled');
 for(let i=1;i<sp.length;i++)ok(sp[i].start>=sp[i-1].end,'split sessions do not overlap');ok(sp.filter(x=>x.kind==='RTH').length===2&&sp.filter(x=>x.kind==='ETH').length===2,'2 RTH + 2 ETH');
 const wk=P.sessions(Date.UTC(2026,11,14),Date.UTC(2026,11,21,12),'rth',3);ok(wk.every(x=>{const d=new Date(x.start).getUTCDay();return d>=1&&d<=5}),'no RTH on Saturday or Sunday');ok(wk.length===3,'3 weekday RTH sessions');}
// LVN between two humps that are far apart, with a smaller second hump
{const m=new Map();for(let p=0;p<=60;p++)m.set(p,1);const hump=(c,h,w)=>{for(let i=-w;i<=w;i++)m.set(c+i,(m.get(c+i)||0)+h*(1-Math.abs(i)/(w+1)))};hump(12,100,6);hump(48,30,5);
 const z=P.lowVolumeNodes(m,{row:1,look:16,minPeak:.12,smooth:1,edgeRows:2});ok(z.length>=1&&z[0].price>20&&z[0].price<42,'LVN found between a big and a smaller hump');}
// London, NY and Asia cash sessions
{const l=P.session(Date.UTC(2026,11,21,12,0),'london');ok(l.start===Date.UTC(2026,11,21,8,0)&&l.end===Date.UTC(2026,11,21,16,30)&&l.kind==='London','London winter 08:00-16:30 GMT');
 const ls=P.session(Date.UTC(2026,6,21,12,0),'london');ok(ls.start===Date.UTC(2026,6,21,7,0),'London summer starts 07:00 UTC');
 const a=P.session(Date.UTC(2026,11,21,3,0),'asia');ok(a.start===Date.UTC(2026,11,21,0,0)&&a.end===Date.UTC(2026,11,21,6,0),'Tokyo 09:00-15:00');
 const ny=P.session(Date.UTC(2026,11,21,18,0),'ny');ok(ny.start===Date.UTC(2026,11,21,14,30)&&ny.kind==='NY','NY 09:30');
 const w=P.sessions(Date.UTC(2026,11,14),Date.UTC(2026,11,21,12),'london',4);ok(w.length===4&&w.every(x=>{const d=new Date(x.start).getUTCDay();return d>=1&&d<=5}),'no London weekend sessions');}
// CME week: Sunday 18:00 to Friday 17:00 New York
{const w=P.session(Date.UTC(2026,11,23,15,0),'week');ok(w.start===Date.UTC(2026,11,20,23,0)&&w.end===Date.UTC(2026,11,25,22,0),'week Sun 18:00 - Fri 17:00 NY');
 const sat=P.session(Date.UTC(2026,11,26,15,0),'week');ok(sat.start===w.start,'Saturday belongs to the week just closed');
 const sun=P.session(Date.UTC(2026,11,27,23,30),'week');ok(sun.start===Date.UTC(2026,11,27,23,0),'Sunday 18:30 NY starts the next week');
 const ws=P.sessions(Date.UTC(2026,11,1),Date.UTC(2026,11,23),'week',3);ok(ws.length===3&&ws[2].start===w.start,'3 weeks back');}
console.log('ZAFA session profiles: '+n+' tests passed');
