// Rules behind the footprint and heatmap drawing (flow-render.js): book steps, wide book rows, heat scale, trade circles, columns.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const box={};vm.runInNewContext(readFileSync(new URL('../flow-render.js',import.meta.url),'utf8'),box);
const F=box.ZafaFlowRender;let n=0;const ok=(a,b,m)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),b,m);n++};

// Hyperliquid prices: five significant figures, whole numbers always allowed
ok(F.bookSteps(49762),{tick:1,figures:4,step:10},'BTC below 100k');
ok(F.bookSteps(100000),{tick:1,figures:5,step:10},'BTC from 100k');
ok(F.bookSteps(1850.5),{tick:.1,figures:4,step:1},'ETH');
ok(F.bookSteps(72.31),{tick:.001,figures:4,step:.01},'SOL');
ok(F.bookSteps(0),null,'no price yet');

// a wide bid covers the prices above its level, a wide ask those below it, so both land in the row they describe
{const m=F.wideBins([{px:'49710',sz:'2'},{px:'49700',sz:'3'}],[{px:'49720',sz:'5'},{px:'49730',sz:'7'}],10,5);
 ok([...m],[[9942,{buy:2,sell:5}],[9940,{buy:3,sell:0}],[9944,{buy:0,sell:7}]],'wide rows');
 ok([...F.wideBins([{px:'72.31',sz:'1'}],[],.01,5).keys()],[14.462],'decimal keys stay exact')}

// heat scale
{const L={low:0,high:100};ok(F.heatLevel(0,L),0,'nothing resting');ok(F.heatLevel(100,L),1,'top');ok(F.heatLevel(900,L),1,'above the top');
 assert.ok(F.heatLevel(20,L)<F.heatLevel(60,L)&&F.heatLevel(30,L)<.3,'small size stays dark');n++;ok(F.heatLevel(5,{low:10,high:100}),0,'below the cutoff');
 const W={low:0,high:300,ref:100};ok([F.heatLevel(100,W),F.heatLevel(300,W),F.heatLevel(900,W)],[.75,1,1],'own colour at the usual large size, white for walls');ok(F.usualSize([10,10,10,10,10,10,10,10,10,500]),30,'one wall does not change the scale');ok(F.usualSize([]),0,'no sizes');
 const lut=F.heatLut(1,'#000000');let up=true;const lum=i=>lut[i*3]*.3+lut[i*3+1]*.59+lut[i*3+2]*.11;for(let i=1;i<256;i++)if(lum(i)<lum(i-1)-13)up=false;assert.ok(up,'more size never looks much darker');n++}

// trade circles: sides are never netted, volume is kept, only the largest slices stay
{const t=[{t:0,p:10,q:1,side:'buy'},{t:100,p:12,q:3,side:'buy'},{t:200,p:9,q:2,side:'sell'},{t:1500,p:11,q:.5,side:'buy'}],a=F.tradeDots(t,1000,10);
 ok(a.dots.map(g=>[g.side,g.q,g.p]),[['buy',4,11.5],['sell',2,9],['buy',.5,11]],'merged by side and slice');ok(a.max,4,'largest');
 ok(F.tradeDots(t,1000,1).dots.length,2,'only the largest');ok(F.tradeDots([],1000,5),{dots:[],max:0},'no trades')}

// big orders: trades of one exchange transaction are one order for certain, others are joined only by side and time
{const t=[{t:5,p:10,q:1,side:'buy',h:7},{t:5,p:11,q:3,side:'buy',h:7},{t:5,p:11,q:2,side:'buy',h:8},{t:6,p:9,q:4,side:'sell',h:-1},{t:7,p:9,q:4,side:'sell',h:-2}],a=F.orders(t,100);
 ok(a.map(g=>[g.side,g.q,g.p,g.n,g.low,g.high,g.sure]),[['buy',4,10.75,2,10,11,true],['buy',2,11,1,11,11,true],['sell',4,9,1,9,9,true],['sell',4,9,1,9,9,true]],'one circle per transaction');
 const e=F.orders([{t:0,p:10,q:1,side:'buy'},{t:90,p:10,q:1,side:'buy'},{t:95,p:9,q:5,side:'sell'},{t:150,p:10,q:1,side:'buy'}],100);ok(e.map(g=>[g.side,g.q,g.sure]),[['buy',2,false],['sell',5,false],['buy',1,false]],'without a transaction: an estimate inside the window');ok(F.orders([],100),[],'no trades')}
ok([F.niceSize(1,1),F.niceSize(1,-1),F.niceSize(3,1),F.niceSize(3,-1),F.niceSize(.05,1),F.niceSize(50,0),F.niceSize(51,0)],[2,.5,5,2,.1,50,100],'round sizes');
{const L=[.1,.2,.3,1,4,9].map(q=>({q}));ok(F.autoMinimum(L,3,false),.5,'at most three circles');ok(F.autoMinimum(L,50,false),.1,'few trades: all of them');ok(F.autoMinimum([{q:7},{q:7},{q:7}],1,false),5,'equal sizes stay visible');ok(F.autoMinimum([],5,false),0,'nothing yet');ok(F.autoMinimum(L,50,true),1,'whole contracts')}
ok([...F.tradedRows([{p:11,q:1,side:'buy'},{p:10,q:2,side:'sell'},{p:12,q:4,side:'buy'}],2)],[[10,{buy:1,sell:2}],[12,{buy:4,sell:0}]],'traded volume per row');
{const lum=(l,i)=>l[i*3]*.3+l[i*3+1]*.59+l[i*3+2]*.11,l=F.sideLut(1,'#0E1220','#4FD1C5');let up=true;for(let i=1;i<256;i++)if(lum(l,i)<lum(l,i-1)-1)up=false;assert.ok(up&&lum(l,76)<40&&lum(l,255)>200,'small size dark, walls bright, never darker with more size');n++}

// hover finds the cell under the pointer, and nothing outside the recorded range
{const cols=[{x1:0,x2:10,cell:{start:1,end:2,bins:new Map([[20,{buy:1,sell:0}]])}}],price=y=>30-y;
 ok(F.heatAt(cols,2,5,9,price),{p:20,group:2,q:{buy:1,sell:0},start:1,end:2},'inside');ok(F.heatAt(cols,2,5,1,price),null,'no level');ok(F.heatAt(cols,2,50,9,price),null,'no column')}

// one giant print does not flatten the other rows, and a small trade is never shown as an empty cell
{const row=(b,s)=>({buy:b,sell:s}),m=new Map([[1,row(58,1)],[2,row(2,3)],[3,row(4,1)],[4,row(2,2)]]);ok(F.barScale(m,58),5,'capped');ok(F.barScale(new Map([[1,row(5,4)],[2,row(3,5)],[3,row(4,4)],[4,row(5,5)]]),5),5,'even candle keeps its maximum');
 ok([0,.002,.02,.4,3].map(F.tiny),['','~0','.02','.40',''],'small sizes')}

// candle and cells share the column without touching the neighbour
for(const cw of [30,60,116,400]){const c=F.footColumn(cw);assert.ok(c.x-c.candle/2>=-cw/2&&c.left>c.x+c.candle/2&&c.left+c.width<=cw/2,'column '+cw);n++}
console.log('Footprint and heatmap drawing: '+n+' checks passed.');
