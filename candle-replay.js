// ZAFA candle replay: the data side of "replay from any candle", used by terminal.js and multi.js. No drawing, no network of its own.
// Rule: a candle may be shown only once it has closed at the replay time. The candle still open at that time is built
// from smaller candles that have already closed, so nothing from after the replay time can reach the chart.
(function(root){'use strict';
const MIN=60000;
// smaller candles used to build the open one, by chart timeframe in minutes (1m candles appear whole)
const FINER={5:1,15:1,30:5,60:5,240:15,1440:60};
// index of the first row that closes after `clock`
function after(rows,step,clock){let lo=0,hi=rows.length;while(lo<hi){const m=(lo+hi)>>1;if(rows[m].t+step>clock)hi=m;else lo=m+1}return lo}

// Candles of one timeframe, loaded in chunks. fetch(from,to) returns candles {t,o,h,l,c,vol,quote,buy,n} opening in [from,to).
class Series{
  constructor({period,end,fetch,chunk=1500}){this.step=period*MIN;this.end=end;this.fetch=fetch;this.chunk=chunk;this.rows=[];this.from=this.to=0;this.loading=null}
  // everything that closed before the replay began is loaded
  get done(){return this.to>=this.end}
  async pull(from,to){const seen=new Map(this.rows.map(k=>[k.t,k]));for(const k of await this.fetch(from,to))if(k&&k.t>=from&&k.t<to&&k.t+this.step<=this.end)seen.set(k.t,k);this.rows=[...seen.values()].sort((a,b)=>a.t-b.t)}
  async open(clock,before=1000){const base=Math.floor(clock/this.step)*this.step,from=base-before*this.step,to=Math.min(this.end,from+this.chunk*this.step);await this.pull(from,to);this.from=from;this.to=to;return this}
  // next chunk; a closed market gives empty chunks, so a few are tried in a row
  more(){if(this.loading)return this.loading;if(this.done)return Promise.resolve();
    return this.loading=(async()=>{try{for(let i=0,n=this.rows.length;i<6&&!this.done&&this.rows.length===n;i++){const to=Math.min(this.end,this.to+this.chunk*this.step);await this.pull(this.to,to);this.to=to}}finally{this.loading=null}})()}
  has(clock){return after(this.rows,this.step,clock)>0}
  covers(from,to){return this.from<=from&&this.to>=to}
  left(clock){return this.rows.length-after(this.rows,this.step,clock)}
  // when the next candle closes; null when none is loaded
  nextEnd(clock){const k=this.rows[after(this.rows,this.step,clock)];return k?k.t+this.step:null}
  closedIn(from,to){return this.rows.slice(after(this.rows,this.step,from),after(this.rows,this.step,to))}
}

// what a chart may show at `clock`: closed candles, then the open one built from `fine`
function visible(main,fine,clock,keep=3000){
  const n=after(main.rows,main.step,clock),out=main.rows.slice(Math.max(0,n-keep),n),t=Math.floor(clock/main.step)*main.step;
  if(!fine||clock<=t||out.length&&out.at(-1).t>=t||!fine.covers(t,clock))return out;
  const part=fine.closedIn(t,clock).filter(k=>k.t>=t);if(!part.length)return out;
  const k={t,o:part[0].o,h:-Infinity,l:Infinity,c:part.at(-1).c,vol:0,quote:0,buy:0,n:0,closed:false,event:clock};
  for(const x of part){k.h=Math.max(k.h,x.h);k.l=Math.min(k.l,x.l);k.vol+=x.vol;k.quote+=x.quote;k.buy+=x.buy;k.n+=x.n}
  out.push(k);return out}

// The order in which a candle's prices are played to the replay account: open, the extreme closer to the open's side, the other one, close.
// levels() gives the order prices waiting now; the path stops at each one it crosses, so a stop fills at its own price, not at the candle's extreme.
function* path(k,step,levels=()=>[]){
  const pts=k.c>=k.o?[k.o,k.l,k.h,k.c]:[k.o,k.h,k.l,k.c];let at=pts[0];yield {p:at,t:k.t};
  for(let i=1;i<4;i++){const to=pts[i],dir=Math.sign(to-at),t=k.t+Math.round(step*i/3);
    for(let guard=0;dir&&guard<50;guard++){let hit=null;for(const v of levels())if((v-at)*dir>0&&(to-v)*dir>0&&(hit===null||(hit-v)*dir>0))hit=v;if(hit===null)break;at=hit;yield {p:at,t}}
    at=to;yield {p:at,t}}}

// One clock for several charts. states: [{clock,next,state}], state 'ready' | 'busy' | 'end' | 'error'.
// Returns {wait:true}, {end:true} or {clock}: the nearest candle close on any chart.
function nextClock(states,clock){
  const live=states.filter(s=>s?.state!=='error');if(!live.length)return {end:true};
  if(live.some(s=>!s||s.state==='busy'||s.clock!==clock))return {wait:true};
  const ends=live.filter(s=>s.state==='ready'&&s.next>clock).map(s=>s.next);return ends.length?{clock:Math.min(...ends)}:{end:true}}

const api={FINER,Series,visible,path,nextClock};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ZafaCandleReplay=api;
})(typeof window!=='undefined'?window:globalThis);
