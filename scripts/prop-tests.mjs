import '../prop-rules.js';
const P=globalThis.ZafaProp;let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
const R={on:true,start:50000,maxLoss:2000,type:'eod',daily:1000,target:3000,consistency:40,maxContracts:5};
let st=P.update(null,R,{balance:50000,day:'d1'});ok(st.floor===48000,'floor starts at start-maxLoss');
st=P.update(st,R,{balance:50800,open:400,day:'d1'});ok(st.floor===48000,'EOD floor does not move intraday');
st=P.update(st,R,{balance:50800,day:'d2'});ok(st.floor===48800,'EOD floor trails the closing balance');
st=P.update(st,R,{balance:53000,day:'d3'});st=P.update(st,R,{balance:53000,day:'d4'});ok(st.floor===50000,'trailing locks at the starting balance');
let s=P.status(st,R,{balance:53000});ok(s.trailingLocked&&s.room===3000,'locked floor, room 3000');
// intraday trailing uses equity peaks, open profit included
let si=P.update(null,{...R,type:'intraday'},{balance:50000,open:600,day:'d1'});ok(si.floor===48600,'intraday floor follows the equity peak');
// static never moves
let ss=P.update(null,{...R,type:'static'},{balance:50000,day:'d1'});ss=P.update(ss,{...R,type:'static'},{balance:52000,day:'d2'});ss=P.update(ss,{...R,type:'static'},{balance:52000,day:'d3'});ok(ss.floor===48000,'static floor stays');
// daily limit
let sd=P.update(null,R,{balance:50000,day:'d1'});s=P.status(sd,R,{balance:49200,open:-200});ok(s.breach==='daily'&&s.dailyLeft===0,'daily limit breach at -1000');
ok(P.block(sd,R,{balance:49200,open:-200})?.code==='daily','daily breach blocks');
ok(P.block(sd,R,{balance:50000},{qty:6})?.code==='contracts','contract cap');
ok(P.block(sd,R,{balance:50000},{riskUsd:1200,qty:1})?.code==='risk-daily','risk larger than daily room');
ok(P.block(sd,{...R,daily:0},{balance:50000},{riskUsd:2500,qty:1})?.code==='risk-dd','risk larger than drawdown room');
ok(P.block(sd,R,{balance:50000},{riskUsd:100,qty:1})===null,'normal order passes');
ok(P.block(sd,{...R,on:false},{balance:40000})===null,'off never blocks');
s=P.status(P.update(null,R,{balance:50000,day:'d1'}),R,{balance:47900});ok(s.breach==='drawdown','drawdown breach');
// consistency: best day / total profit
let sc=P.update(null,R,{balance:50000,day:'d1'});sc=P.update(sc,R,{balance:51500,day:'d2'});sc=P.update(sc,R,{balance:52000,day:'d3'});s=P.status(sc,R,{balance:52000});ok(Math.abs(s.ratio-0.75)<1e-9&&!s.consOk,'consistency 75% > 40%');
console.log('ZAFA prop rules: '+n+' tests passed');
