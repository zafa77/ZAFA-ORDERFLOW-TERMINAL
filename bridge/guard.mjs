// ZAFA Bridge: local pre-trade risk guard. Every live order passes here before it is sent to Rithmic.
// It is an extra layer on the owner's computer; the broker's own risk system (RMS) still applies.

// Contracts the bridge can trade. Point value = $ per 1.00 price move; tick = minimum price step.
export const FUTURES={
  NQ:{exchange:'CME',months:'HMUZ',tick:.25,pv:20,name:'E-mini Nasdaq-100'},MNQ:{exchange:'CME',months:'HMUZ',tick:.25,pv:2,name:'Micro E-mini Nasdaq-100'},
  ES:{exchange:'CME',months:'HMUZ',tick:.25,pv:50,name:'E-mini S&P 500'},MES:{exchange:'CME',months:'HMUZ',tick:.25,pv:5,name:'Micro E-mini S&P 500'},
  YM:{exchange:'CBOT',months:'HMUZ',tick:1,pv:5,name:'E-mini Dow'},MYM:{exchange:'CBOT',months:'HMUZ',tick:1,pv:.5,name:'Micro E-mini Dow'},
  RTY:{exchange:'CME',months:'HMUZ',tick:.1,pv:50,name:'E-mini Russell 2000'},M2K:{exchange:'CME',months:'HMUZ',tick:.1,pv:5,name:'Micro E-mini Russell 2000'},
  GC:{exchange:'COMEX',months:'GJMQVZ',tick:.1,pv:100,name:'Gold'},MGC:{exchange:'COMEX',months:'GJMQVZ',tick:.1,pv:10,name:'Micro Gold'},
  CL:{exchange:'NYMEX',months:'FGHJKMNQUVXZ',tick:.01,pv:1000,name:'Crude Oil'},MCL:{exchange:'NYMEX',months:'FGHJKMNQUVXZ',tick:.01,pv:100,name:'Micro Crude Oil'}
};
export const rootOf=sym=>{const m=/^([A-Z0-9]+?)([FGHJKMNQUVXZ]\d{1,2})$/.exec(String(sym||''));return m&&FUTURES[m[1]]?m[1]:FUTURES[sym]?sym:null};

const nyDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const tradingDay=t=>nyDay.format(new Date(t+6*3600000)); // CME day starts 18:00 New York

export const LIVE_DEFAULTS={startBalance:50000,dailyLossLimit:1000,maxDrawdown:2000,trailing:'eod',lockAtStart:true,maxContracts:5,requireSL:true,maxRiskPerTrade:0,staleMs:5000,maxDeviationPct:2};
export function cleanLiveRules(r){
  const o={...LIVE_DEFAULTS};if(!r||typeof r!=='object')return o;
  for(const k of ['startBalance','dailyLossLimit','maxDrawdown','maxContracts','maxRiskPerTrade','staleMs','maxDeviationPct']){const n=Number(r[k]);if(r[k]!==undefined&&Number.isFinite(n)&&n>=0)o[k]=n}
  if(!(o.startBalance>0))o.startBalance=LIVE_DEFAULTS.startBalance;o.maxContracts=Math.max(1,Math.floor(o.maxContracts));o.staleMs=Math.max(1000,o.staleMs);
  if(!(o.maxDeviationPct>0))o.maxDeviationPct=LIVE_DEFAULTS.maxDeviationPct;
  if(['eod','intraday','none'].includes(r.trailing))o.trailing=r.trailing;for(const k of ['lockAtStart','requireSL'])if(typeof r[k]==='boolean')o[k]=r[k];
  return o;
}

export class LiveGuard{
  constructor({rules,state,now=()=>Date.now()}={}){this.now=now;this.rules=cleanLiveRules(rules);this.s={peak:this.rules.startBalance,day:null,lock:null,...(state||{})}}
  setRules(r){this.rules=cleanLiveRules({...this.rules,...r});if(!(this.s.peak>=this.rules.startBalance))this.s.peak=this.rules.startBalance}
  roll(balance){const d=tradingDay(this.now());if(this.s.day===d)return false;const first=this.s.day===null;this.s.day=d;
    if(!first){if(this.rules.trailing==='eod'&&Number.isFinite(balance))this.s.peak=Math.max(this.s.peak,balance);if(this.s.lock&&this.s.lock.kind!=='drawdown')this.s.lock=null}return true}
  threshold(){const r=this.rules;if(!(r.maxDrawdown>0))return -Infinity;if(r.trailing==='none')return r.startBalance-r.maxDrawdown;const t=this.s.peak-r.maxDrawdown;return r.lockAtStart?Math.min(t,r.startBalance):t}
  lock(kind,reason){if(this.s.lock?.kind==='drawdown')return this.s.lock;this.s.lock={kind,reason,t:this.now(),day:tradingDay(this.now())};return this.s.lock}
  unlock(){if(!this.s.lock||this.s.lock.kind==='drawdown')return false;if(['daily','kill'].includes(this.s.lock.kind)&&this.s.lock.day===tradingDay(this.now()))return false;this.s.lock=null;return true}
  /** Feed account P&L; returns a lock object when a rule is breached (the caller must flatten and cancel). */
  observe(acct){
    if(!acct)return null;const bal=Number(acct.balance),open=Number(acct.openPnL)||0,day=Number(acct.dayPnL);
    this.roll(bal);if(this.s.lock)return null;const r=this.rules,eq=Number.isFinite(bal)?bal+open:NaN;
    if(r.trailing==='intraday'&&Number.isFinite(eq))this.s.peak=Math.max(this.s.peak,eq);
    if(r.maxDrawdown>0&&Number.isFinite(eq)&&eq<=this.threshold())return this.lock('drawdown','Pragul de drawdown ('+this.threshold().toFixed(2)+' $) a fost atins');
    if(r.dailyLossLimit>0&&Number.isFinite(day)&&day<=-r.dailyLossLimit)return this.lock('daily','Limita de pierdere zilnică ('+r.dailyLossLimit+' $) a fost atinsă · reia la 18:00 New York');
    return null;
  }
  /**
   * o: {symbol, side, type, qty, price?, sl?, tp?}; ctx: {last:{p,t}, position: net qty, working: qty of working entry orders, acct}
   * Returns an error string, or null when the order may be sent.
   */
  check(o,ctx){
    const r=this.rules,root=rootOf(o.symbol),spec=root&&FUTURES[root];
    this.roll(Number(ctx.acct?.balance));
    if(!spec)return 'Contract necunoscut pentru garda de risc.';
    if(this.s.lock)return 'Tranzacționare blocată: '+this.s.lock.reason;
    if(!['buy','sell'].includes(o.side))return 'Direcție invalidă.';
    if(!['market','limit','stop'].includes(o.type))return 'Tip de ordin invalid.';
    if(!Number.isInteger(o.qty)||o.qty<1)return 'Cantitatea trebuie să fie un număr întreg de contracte (minim 1).';
    // ctx.test: Rithmic Test, no real money. Its feed and P&L are often silent, so orders go out without a fresh price or a balance
    // (the price and balance checks below are skipped for lack of data); production keeps every check.
    const fresh=ctx.last&&ctx.last.p>0&&this.now()-ctx.last.t<=r.staleMs,last=fresh?ctx.last:null;if(!last&&!ctx.test)return 'Prețul live nu e proaspăt; ordinul nu a fost trimis.';
    const hasAcct=ctx.acct&&Number.isFinite(Number(ctx.acct.balance)),acct=ctx.acct;if(!hasAcct&&!ctx.test)return 'Contul nu are încă date P&L de la Rithmic.';
    if(hasAcct&&r.dailyLossLimit>0&&Number(acct.dayPnL)<=-r.dailyLossLimit)return 'Limita de pierdere zilnică a fost atinsă.';
    const onTick=p=>Math.abs(p/spec.tick-Math.round(p/spec.tick))<1e-6;
    for(const k of ['price','sl','tp'])if(o[k]!=null&&(!(o[k]>0)||!onTick(o[k])))return 'Prețul '+k+' nu este pe un tick valid ('+spec.tick+').';
    if(o.type!=='market'&&!(o.price>0))return 'Prețul ordinului lipsește.';
    if(last&&o.price>0&&Math.abs(o.price-last.p)/last.p*100>r.maxDeviationPct)return 'Prețul e la peste '+r.maxDeviationPct+'% de ultimul preț (protecție fat-finger).';
    if(last&&o.type==='stop'&&(o.side==='buy'?o.price<=last.p:o.price>=last.p))return 'Stop-ul este deja atins de preț.';
    const s=o.side==='buy'?1:-1,pos=Number(ctx.position)||0,opening=!pos||Math.sign(pos)===s||o.qty>Math.abs(pos);
    const ref=o.type==='market'?last?.p:o.price;
    if(ref>0&&o.sl!=null&&(s>0?o.sl>=ref:o.sl<=ref))return 'SL trebuie să fie '+(s>0?'sub':'peste')+' prețul de intrare.';
    if(ref>0&&o.tp!=null&&(s>0?o.tp<=ref:o.tp>=ref))return 'TP trebuie să fie '+(s>0?'peste':'sub')+' prețul de intrare.';
    if(opening){
      const exposure=Math.abs(pos+s*o.qty)+(Number(ctx.working)||0);
      if(exposure>r.maxContracts)return 'Ar depăși maximul de '+r.maxContracts+' contracte (poziție + ordine în lucru).';
      if(r.requireSL&&o.sl==null)return 'Regula ta cere SL la fiecare intrare.';
      if(r.maxRiskPerTrade>0&&o.sl!=null&&ref>0){const risk=Math.abs(ref-o.sl)*o.qty*spec.pv;if(risk>r.maxRiskPerTrade)return 'Risc de '+risk.toFixed(2)+' $ peste limita de '+r.maxRiskPerTrade+' $ pe tranzacție.'}
      const t=this.threshold();if(hasAcct&&Number.isFinite(t)&&Number(acct.balance)+(Number(acct.openPnL)||0)<=t)return 'Contul este la pragul de drawdown.';
    }
    return null;
  }
  ticks(symbol,from,to){const spec=FUTURES[rootOf(symbol)];return Math.round(Math.abs(to-from)/spec.tick)}
}
