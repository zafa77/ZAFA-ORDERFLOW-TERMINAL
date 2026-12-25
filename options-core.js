/* ZAFA · options maths: price, greeks, exposure per strike (GEX), walls and gamma flip. No network, no page: any source is turned into one chain first.
 * chain = {symbol, spot, expiries:[{id, years, rows:[{k, call:{bid,ask,iv,oi,vol}, put:{...}}]}], trades:[], candles:[]}
 *   k: strike. iv: a fraction (0.18). oi: open interest, a figure published once a day. vol: contracts traded today. years: time left, in years.
 * Exposure is in dollars for a 1% move of the underlying: gamma x contracts x 100 shares x spot x spot x 1%.
 * Calls count plus and puts minus. That is the usual assumption (dealers hold the calls and are short the puts), not something the data shows. */
(function(root){
'use strict';
const SHARES=100,MIN_YEARS=1/(365*24*60);
const pdf=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Abramowitz and Stegun 26.2.17, error under 1e-7
function cdf(x){const t=1/(1+.2316419*Math.abs(x)),p=pdf(x)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?1-p:p}
// Black-Scholes without interest or dividends: over a few days both are far below the bid-ask spread
function greeks(call,s,k,iv,years){
  if(!(s>0&&k>0&&iv>0))return null;
  const y=Math.max(years,MIN_YEARS),v=iv*Math.sqrt(y),d1=Math.log(s/k)/v+v/2,d2=d1-v;
  return {price:call?s*cdf(d1)-k*cdf(d2):k*cdf(-d2)-s*cdf(-d1),delta:call?cdf(d1):cdf(d1)-1,gamma:pdf(d1)/(s*v)}}
const count=(o,by)=>Math.max(0,Number(o?.[by==='vol'?'vol':'oi'])||0);
function side(call,o,k,years,s,by){const n=count(o,by),g=n&&greeks(call,s,k,o.iv,years);return g?(call?1:-1)*g.gamma*n*SHARES*s*s*.01:0}
const pick=(chain,id)=>chain.expiries.filter(e=>!id||id==='all'||e.id===id);
// one row per strike, low to high, for one expiry or for all of them
function exposure(chain,{expiry='all',by='oi',spot=chain.spot}={}){const m=new Map();
  for(const e of pick(chain,expiry))for(const r of e.rows){const x=m.get(r.k)||{k:r.k,call:0,put:0,net:0};x.call+=side(true,r.call,r.k,e.years,spot,by);x.put+=side(false,r.put,r.k,e.years,spot,by);x.net=x.call+x.put;m.set(r.k,x)}
  return [...m.values()].sort((a,b)=>a.k-b.k)}
const total=(chain,o)=>exposure(chain,o).reduce((t,r)=>t+r.net,0);
// the price where the total changes sign, the one nearest to spot; null when it does not change sign inside the strikes we have
function flip(chain,o={}){const ks=pick(chain,o.expiry).flatMap(e=>e.rows.map(r=>r.k));if(!ks.length)return null;
  const lo=Math.min(...ks),hi=Math.max(...ks),n=160;let best=null,p=lo,v=total(chain,{...o,spot:lo});
  for(let i=1;i<=n;i++){const q=lo+(hi-lo)*i/n,w=total(chain,{...o,spot:q});
    if(v&&w&&v<0!==w<0){let a=p,b=q,va=v;for(let j=0;j<24;j++){const c=(a+b)/2,vc=total(chain,{...o,spot:c});if(vc<0===va<0){a=c;va=vc}else b=c}
      const x=(a+b)/2;if(best===null||Math.abs(x-chain.spot)<Math.abs(best-chain.spot))best=x}
    p=q;v=w}
  return best}
function levels(chain,o={}){const rows=exposure(chain,o);let c=null,p=null;for(const r of rows){if(r.call>0&&(!c||r.call>c.call))c=r;if(r.put<0&&(!p||r.put<p.put))p=r}
  return {rows,net:rows.reduce((t,r)=>t+r.net,0),callWall:c?c.k:null,putWall:p?p.k:null,flip:flip(chain,o)}}
// a trade at the ask was bought, at the bid sold; between them nobody can tell
const taker=t=>t.price>=t.ask?'buy':t.price<=t.bid?'sell':'mid';
const premium=t=>t.price*t.size*SHARES;

// ---------------------------------------------------------------- simulated chain, the same on every visit. Prices are round on purpose: they are not a market
const DEMO={QQQ:{spot:502.64,seed:11},SPY:{spot:597.42,seed:29}};
function demo(symbol){const {spot,seed}=DEMO[symbol];let q=seed*7919;const rnd=()=>(q=q*16807%2147483647)/2147483647,cent=x=>Math.round(x*100)/100;
  const mid=Math.round(spot),expiries=[['0dte',2.5/(365*24),1],['1d',1.1/365,.55],['week',4.1/365,.8]].map(([id,years,size])=>({id,years,rows:Array.from({length:41},(_,i)=>{
    const k=mid-20+i,far=(k-spot)/spot,iv=.17+(id==='0dte'?.03:0)-far*.9+far*far*22,round=k%10===0?4.2:k%5===0?3.6:1;
    const leg=call=>{const g=greeks(call,spot,k,iv,years),d=call?k-spot:spot-k,near=(d<0?.35:1)*Math.exp(-((d-4)**2)/90)+.03,oi=Math.round(9000*size*round*near*(.6+.8*rnd())),vol=Math.round(oi*(d<0?.5:1)*(id==='0dte'?2.6:.5)*Math.exp(-(d*d)/70)*(.5+rnd())+20*rnd()),half=Math.max(.01,g.price*.012);
      return {bid:Math.max(0,cent(g.price-half)),ask:Math.max(.01,cent(g.price+half)),iv,oi,vol}};
    return {k,call:leg(true),put:leg(false)}})}));
  // 48 candles of 5 minutes, 9:30 to 13:30 New York, that end at spot
  const steps=[0];for(let i=0;i<48;i++)steps.push(steps[i]+(rnd()-.5)*1.5);const end=steps[48],start=spot-3.1,line=steps.map((x,i)=>start+x-end*i/48+(spot-start)*i/48);line[48]=spot;
  const candles=line.slice(1).map((c,i)=>{const o=line[i];return {m:570+i*5,o,c,h:Math.max(o,c)+rnd()*.45,l:Math.min(o,c)-rnd()*.45}});
  let m=812;const trades=Array.from({length:16},()=>{const e=expiries[rnd()<.65?0:rnd()<.5?1:2],call=rnd()<.52,off=Math.floor(rnd()*(e.id==='0dte'?3:7)),k=mid+(call?off:-off),o=e.rows.find(r=>r.k===k)[call?'call':'put'],w=rnd();
    m-=3+Math.floor(rnd()*14);return {m,expiry:e.id,call,k,size:Math.round((300+rnd()*2600)/10)*10,bid:o.bid,ask:o.ask,price:w<.45?o.ask:w<.85?o.bid:cent((o.bid+o.ask)/2)}});
  return {symbol,spot,demo:true,expiries,trades,candles}}

const api={cdf,greeks,exposure,total,flip,levels,taker,premium,demo,DEMO};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ZafaOptions=api;
})(typeof window!=='undefined'?window:globalThis);
