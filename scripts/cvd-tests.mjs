import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../cvd.js');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
// running delta inside a bar, also when trades arrive later
{const t=[{q:2,side:'buy'},{q:5,side:'sell'},{q:4,side:'buy'},{q:NaN,side:'buy'}],s=C.intrabar(t);
 ok(s.sum===1&&s.hi===2&&s.lo===-3&&s.vol===11,'intrabar extremes');
 t.push({q:3,side:'buy'});const again=C.intrabar(t,s);ok(again.sum===4&&again.hi===4&&again.lo===-3,'intrabar continues');
 ok(C.intrabar([{q:1,side:'sell'}],again).sum===-1,'shorter list starts over');}
// candles chain, reset on a new session, gaps stay gaps
{const p=C.series([{delta:null,session:1},{delta:10,session:1,hi:12,lo:-3},{delta:-4,session:1},{delta:null,session:1},{delta:1,session:1},{delta:5,session:2}]);
 ok(p[0]===null&&p[3]===null,'unknown delta is a gap, not zero');
 ok(p[1].open===0&&p[1].close===10&&p[1].high===12&&p[1].low===-3,'candle with wicks');
 ok(p[2].open===10&&p[2].close===6&&p[2].high===10&&p[2].low===6,'candle without intrabar data has no wicks');
 ok(p[4].open===6&&p[4].close===7&&!p[4].reset,'total continues after a gap');
 ok(p[5].reset&&p[5].open===0&&p[5].close===5&&!p[1].reset,'session reset');}
// scale and labels
{ok(C.scale([null])===null,'no data, no scale');const s=C.scale([{low:100,high:1000}]);ok(s.lo<0&&s.hi>1000,'zero kept in view when close');
 const far=C.scale([{low:900,high:1000}]);ok(far.lo>800,'zero does not flatten distant data');const flat=C.scale([{low:0,high:0}]);ok(flat.hi>flat.lo,'flat data has a span');
 const t=C.ticks(-880,40,4);ok(t.values.includes(0)&&t.values.every(v=>v>=-880&&v<=40)&&t.values.length>=3,'nice ticks');}
ok(C.format(-733.493)==='\u2212733','plain');ok(C.format(1250)==='1.25K','thousands');ok(C.format(-2.5e6)==='\u22122.50M','millions');ok(C.format(.042)==='0.042','small');ok(C.format(0)==='0','zero');
ok(C.format(1500,500)==='1.5K'&&C.format(500,500)==='500','axis decimals');
ok(C.paneHeight(600,150,false)===150&&C.paneHeight(200,150,true)===52,'pane never takes over the chart');
// manual zoom keeps the anchored value in place
{const r={lo:0,hi:100},at=(v,f)=>{const q=C.applyView(r,v);return q.hi-f*(q.hi-q.lo)},z=C.zoomView(C.AUTO,2,.2);
 ok(Math.abs(at(z,.2)-80)<1e-9,'value under the pointer stays put');const q=C.applyView(r,z);ok(Math.abs(q.hi-q.lo-50)<1e-9,'zoom 2 halves the span');
 ok(C.zoomView(z,1e9).zoom===25&&C.zoomView(z,1e-9).zoom===.2,'zoom limits');ok(C.applyView(r,C.AUTO).hi===100,'automatic view unchanged');
 ok(Math.abs(at(C.panView(C.AUTO,.1),0)-110)<1e-9,'dragging down shows higher values');}
console.log('CVD pane: '+n+' checks passed.');
