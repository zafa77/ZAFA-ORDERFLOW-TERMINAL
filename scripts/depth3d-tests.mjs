import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const D=createRequire(import.meta.url)('../depth3d.js');
const slice=(k,bins,len=5000)=>({start:k*5000,end:k*5000+len,bins});
// prices outside the book are unknown, prices inside it with nothing resting are zero
{const g=D.build({ms:5000,step:10,last:105,slices:[slice(0,[[100,2,0],[130,0,4]]),slice(1,[[110,1,0],[140,0,3]])]});
 assert.equal(g.n,5);assert.deepEqual(g.slices[0].buy,[2,0,0,0,null]);assert.deepEqual(g.slices[1].sell,[null,0,0,0,3]);assert.equal(D.size(g.slices[0],4),null);assert.equal(D.size(g.slices[0],1),0);assert.equal(g.price(3),130)}
// two pieces of one time step: the longer one stands
{const g=D.build({ms:5000,step:1,last:1,slices:[{start:0,end:1000,bins:[[1,9,0]]},{start:1500,end:5000,bins:[[1,3,0]]}]});assert.equal(g.slices.length,1);assert.equal(g.slices[0].buy[0],3)}
// a long book is cut to the rows around the last price
{const bins=Array.from({length:200},(_,i)=>[1000+i,1,0]),g=D.build({ms:5000,step:1,last:1150,slices:[slice(0,bins)]},60);assert.equal(g.n,60);assert.equal(g.price(0),1120);assert.equal(g.price(59),1179)}
{const bins=Array.from({length:200},(_,i)=>[1000+i,1,0]),g=D.build({ms:5000,step:1,last:1199,slices:[slice(0,bins)]},60);assert.equal(g.price(59),1199)}
// small steps keep their rows apart
{const g=D.build({ms:5000,step:.1,last:1553.2,slices:[slice(0,[[1553.1,1,0],[1553.2,0,2],[1553.3,0,3]])]});assert.equal(g.n,3);assert.deepEqual(g.slices[0].sell,[0,2,3])}
// one huge order does not flatten the rest
{const bins=Array.from({length:300},(_,i)=>[i+1,i===7?1e6:10,0]),g=D.build({ms:5000,step:1,last:150,slices:[slice(0,bins)]},400);assert.equal(g.top,10);assert.equal(g.max,1e6);assert.equal(D.height(1e6,g.top),1);assert.equal(D.height(5,g.top),.5)}
assert.equal(D.build({ms:5000,step:1,last:1,slices:[]}),null);assert.equal(D.build(null),null);
// camera: higher is further up the screen, now is nearer than the past, more to the right is a higher price
{const c=D.camera(0,.6,1,800,500);assert.ok(c.at(0,1,0).y<c.at(0,0,0).y);assert.ok(c.at(0,0,1).d<c.at(0,0,-1).d);assert.ok(c.at(1,0,0).x>c.at(-1,0,0).x);
 for(const yaw of [-2,-.6,0,.6,2])for(const [x,z]of [[-1,-1],[1,-1],[1,1],[-1,1]])for(const y of [0,1]){const p=D.camera(yaw,.62,1,800,500).at(x,y,z);assert.ok(p.d>0&&p.x>0&&p.x<800&&p.y>0&&p.y<500,'fits '+[yaw,x,y,z])}}
// far to near
assert.deepEqual(D.order(4,i=>i,10),[0,1,2,3]);assert.deepEqual(D.order(4,i=>i,-10),[3,2,1,0]);assert.deepEqual(D.order(3,i=>i-1,0).at(-1),1);
assert.deepEqual(D.ticks(49210,49590,4),[49300,49400,49500]);assert.deepEqual(D.ticks(1,1.4,4),[1,1.1,1.2,1.3,1.4]);
console.log('Order book 3D tests: passed');
