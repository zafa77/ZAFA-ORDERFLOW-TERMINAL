// Map of Hyperliquid liquidations, stops and targets for BTC and ETH: reads the sums per price of ZAFA's Worker (server/liq), joins them
// into rows for the chart and draws them from the right edge. Only the traders the Worker follows are in it, so it is always partial.
(function(root){'use strict';
const PATH={BTC:'btc',ETH:'eth'},BASE='https://zafaterminal.com/api/liq/',EVERY=60000,NEAR=.3;
const has=symbol=>Object.hasOwn(PATH,symbol);
// Text format: see `sum` in server/liq/worker.mjs. A row: [index, longs liquidated, shorts liquidated, stop sells, stop buys, target sells, target buys].
function decode(text){const lines=String(text||'').trim().split('\n'),h=lines[0].split(',').map(Number);if(h.length<9||h.some(v=>!Number.isFinite(v))||!(h[3]>0))return null;
  const rows=lines.slice(1).map(l=>{const v=l.split(',').map(Number);while(v.length<7)v.push(0);return v}).filter(v=>v.every(Number.isFinite));
  return {from:h[0],to:h[1],traders:h[2],step:h[3],mark:h[4],oi:h[5],long:h[6],short:h[7],stops:h[8],rows}}
async function load(symbol){const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);try{const r=await fetch(BASE+PATH[symbol],{signal:c.signal,credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);return decode(await r.text())}finally{clearTimeout(timer)}}
// How many price steps make one row, so that a row is at least `least` pixels high: 1, 2, 5, 10, 20 ...
function rowFactor(pxPerStep,least){if(!(pxPerStep>0))return 1;const n=least/pxPerStep;if(n<=1)return 1;const e=10**Math.floor(Math.log10(n)+1e-9);for(const k of [1,2,5,10])if(k*e>=n-1e-9)return k*e;return 10*e}
// The two parts of each row in a mode: 'liq' = longs and shorts liquidated, 'stops' = stops and targets, whichever side they are on.
function group(data,factor,mode){const out=new Map(),size=data.step*factor;for(const v of data.rows){const k=Math.floor(v[0]/factor+1e-9),a=mode==='liq'?v[1]:v[3]+v[4],b=mode==='liq'?v[2]:v[5]+v[6];if(!(a+b>0))continue;const g=out.get(k)||{k,low:k*size,high:(k+1)*size,a:0,b:0,q:0,v:[0,0,0,0,0,0]};g.a+=a;g.b+=b;g.q+=a+b;for(let i=0;i<6;i++)g.v[i]+=v[i+1];out.set(k,g)}return [...out.values()].sort((x,y)=>x.low-y.low)}
// The size that fills a bar: the largest row near the price, on screen or not, so a level keeps its length when the view moves.
const near=(g,mark)=>!mark||g.high>mark*(1-NEAR)&&g.low<mark*(1+NEAR);
function full(rows,mark){let m=0;for(const g of rows)if(near(g,mark)&&g.q>m)m=g.q;return m}
// The largest row above and below what is on screen, among those near the price.
function beyond(rows,low,high,mark){let up=null,down=null;for(const g of rows){if(!near(g,mark))continue;if(g.low>=high){if(!up||g.q>up.q)up=g}else if(g.high<=low&&(!down||g.q>down.q))down=g}return {up,down}}
const seen=d=>d.oi>0?Math.min(1,(d.long+d.short)/(2*d.oi)):0;
function ageText(ms){const m=Math.max(0,Math.round(ms/60000));return m<1?'now':m<60?m+' min ago':Math.round(m/60)+' h ago'}
// o: {rows,full,y(price),top,bottom,right,width,colors:[a,b],label(q),font}. Returns the bars for the hover card.
function draw(ctx,o){const hits=[];ctx.save();ctx.beginPath();ctx.rect(0,o.top,o.right,o.bottom-o.top);ctx.clip();ctx.textBaseline='middle';ctx.font='600 9px '+o.font;
  for(const g of o.rows){const y1=o.y(g.high),y2=o.y(g.low);if(y2<o.top||y1>o.bottom||!(o.full>0))continue;const h=Math.max(2,y2-y1-1),share=Math.min(1,g.q/o.full),w=Math.max(2,Math.sqrt(share)*o.width),wa=w*g.a/g.q;
    if(share>=.25){ctx.globalAlpha=.05+.13*share;ctx.fillStyle=g.a>=g.b?o.colors[0]:o.colors[1];ctx.fillRect(0,y1,o.right-w,h)}
    ctx.globalAlpha=.45+.45*share;ctx.fillStyle=o.colors[0];ctx.fillRect(o.right-wa,y1,wa,h);ctx.fillStyle=o.colors[1];ctx.fillRect(o.right-w,y1,w-wa,h);ctx.globalAlpha=1;
    const text=h>=9&&share>=.04?o.label(g.q):'';if(text){const tw=ctx.measureText(text).width,inside=w>tw+8;ctx.textAlign='right';ctx.lineWidth=3;ctx.strokeStyle='rgba(6,9,18,.75)';ctx.fillStyle='#f4f7fb';const x=inside?o.right-4:o.right-w-4;ctx.strokeText(text,x,y1+h/2);ctx.fillText(text,x,y1+h/2)}
    hits.push({liq:g,left:o.right-Math.max(w,o.touch?44:14),right:o.right,top:y1-(o.touch?Math.max(0,(14-h)/2):0),bottom:y1+h+(o.touch?Math.max(0,(14-h)/2):0),x:o.right-w,y:y1+h/2})}
  ctx.restore();return hits}
const api={EVERY,has,decode,load,rowFactor,group,full,beyond,seen,ageText,draw};
root.ZafaLiqMap=api;if(typeof module!=='undefined'&&module.exports)module.exports=api})(typeof window!=='undefined'?window:globalThis);
