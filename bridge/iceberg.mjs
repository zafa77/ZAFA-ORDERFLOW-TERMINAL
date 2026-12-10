// ZAFA iceberg detector — heuristics on exchange data, never a certainty.
//
// Two signatures:
//  1. Order by order (MBO): a resting order keeps its exchange order id, its size goes back up and its queue priority
//     changes. That is how CME shows a native iceberg refill ("mbo" evidence, strong).
//  2. Price level + trades: at the best bid/ask, traders execute more than the size that was shown there while the
//     level holds and the shown size refills ("level" evidence, weaker: it can also be several traders joining).
// A level that is traded through or pulled is forgotten. Each detection is emitted once per level, then again only
// when the hidden volume has grown by another step.

export function createIcebergDetector({onDetect,minQty=20,ratio=2,minRefills=2,growth=1.5,now=()=>Date.now()}={}){
  const books=new Map();   // symbol -> {bid,ask,bidSize,askSize,lv:{ask:Level,bid:Level}}
  const orders=new Map();  // symbol -> Map(orderId -> {side,price,size,prio,refills,filled,max})
  const sent=new Map();    // symbol|side|price -> last executed reported
  const book=s=>{let b=books.get(s);if(!b){b={lv:{}};books.set(s,b)}return b};
  const emit=(d)=>{const k=d.symbol+'|'+d.side+'|'+d.price,prev=sent.get(k)||0;if(d.executed<prev*growth&&prev)return;sent.set(k,d.executed);onDetect?.({...d,t:d.t??now()})};
  // passive side at a level: ask -> a hidden seller, bid -> a hidden buyer
  const passive=k=>k==='ask'?'sell':'buy';
  function level(b,k,price,size){let L=b.lv[k];if(!L||L.price!==price){L=b.lv[k]={price,shown:size,maxShown:size,executed:0,refills:0,lastSize:size,dipped:false}}return L}
  function check(sym,k,L,t){if(L.executed>=minQty&&L.executed>=ratio*L.maxShown&&L.refills>=minRefills)
    emit({symbol:sym,side:passive(k),price:L.price,executed:L.executed,shown:L.maxShown,refills:L.refills,evidence:'level',t})}

  return {
    // best bid/offer: sizes shown at the top of the book
    bbo(m){const b=book(m.symbol);for(const [k,p,sz] of [['bid',m.bid,m.bidSize],['ask',m.ask,m.askSize]]){if(!(p>0)||sz==null)continue;const size=Number(sz);
      const L=level(b,k,p,size);if(size>L.lastSize&&L.dipped){L.refills++;L.dipped=false;check(m.symbol,k,L,m.t)}else if(size<L.lastSize)L.dipped=true;L.lastSize=size;L.maxShown=Math.max(L.maxShown,size);b[k]=p}},
    // trade with aggressor: buy aggressor lifts the ask, sell aggressor hits the bid
    trade(m){if(!m.side||!(m.q>0))return;const b=book(m.symbol),k=m.side==='buy'?'ask':'bid',L=b.lv[k];if(!L||L.price!==m.p)return;L.executed+=m.q;L.dipped=true;L.lastSize=Math.max(0,L.lastSize-m.q);check(m.symbol,k,L,m.t)},
    // order by order rows: {update:'NEW'|'CHANGE'|'DELETE', side:'buy'|'sell', price, size, prio, id}
    mbo(symbol,rows,t){let os=orders.get(symbol);if(!os){os=new Map();orders.set(symbol,os)}
      for(const r of rows){if(!r.id)continue;const o=os.get(r.id);
        if(r.update==='DELETE'){os.delete(r.id);continue}
        if(!o||r.update==='NEW'){os.set(r.id,{side:r.side,price:r.price,size:r.size,prio:r.prio,refills:0,filled:0,max:r.size});continue}
        if(r.price!==o.price){Object.assign(o,{price:r.price,size:r.size,prio:r.prio,refills:0,filled:0,max:r.size});continue}
        if(r.size<o.size){o.filled+=o.size-r.size;o.size=r.size;continue}
        // size back up with a new queue priority: the exchange refilled the visible part of a hidden order
        if(r.size>o.size&&r.prio!=null&&o.prio!=null&&String(r.prio)!==String(o.prio)){o.filled+=o.size;o.refills++;o.size=r.size;o.prio=r.prio;o.max=Math.max(o.max,r.size);
          if(o.refills>=1)emit({symbol,side:o.side,price:o.price,executed:o.filled,shown:o.max,refills:o.refills,evidence:'mbo',t});continue}
        o.size=r.size;o.prio=r.prio??o.prio;o.max=Math.max(o.max,r.size)}},
    reset(symbol){books.delete(symbol);orders.delete(symbol);for(const k of [...sent.keys()])if(k.startsWith(symbol+'|'))sent.delete(k)}
  };
}
