import {createRequire} from 'node:module';
const A=createRequire(import.meta.url)('../alpaca.js');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
const secret='abcdefghijABCDEFGHIJ0123456789abcdefghij';
ok(A.checkKey(' PKTEST0123456789AB ',secret).id==='PKTEST0123456789AB','paper key accepted, spaces trimmed');
ok(A.checkKey('AKTEST0123456789AB',secret).error==='live','live key refused');
ok(A.checkKey('hello',secret).error==='id'&&A.checkKey('PKTEST0123456789AB','x').error==='secret','bad input refused');
ok(A.ms('2026-12-22T14:30:00.123456789Z')===Date.UTC(2026,11,22,14,30,0,123)&&A.ms('2026-12-22T14:30:00Z')===Date.UTC(2026,11,22,14,30),'timestamps with nanoseconds');
const q={bid:610.10,ask:610.14};
ok(A.sideOf(610.14,q)==='buy'&&A.sideOf(610.10,q)==='sell','trade at the ask buys, at the bid sells');
ok(A.sideOf(610.13,q)==='buy'&&A.sideOf(610.11,q)==='sell','inside the spread: nearest side');
ok(A.sideOf(610.12,q,{p:610.10,side:'sell'})==='buy'&&A.sideOf(610.12,q,{p:610.12,side:'sell'})==='sell','at the middle: price change, then the previous side');
ok(A.sideOf(5,null,{p:6,side:'buy'})==='sell','no quote: price change');
const T=h=>'2026-12-22T'+h+':00Z',b=(t,o,h,l,c,v)=>({t:T(t),o,h,l,c,v,n:1});
{const r=A.bucketBars([b('17:00',3,5,2,4,10),b('16:00',1,2,1,2,5),b('20:00',4,4,4,4,1)],240);
 ok(r.length===2&&r[0].t===Date.UTC(2026,11,22,16)&&r[0].o===1&&r[0].h===5&&r[0].l===1&&r[0].c===4&&r[0].v===15,'hourly bars join into UTC 4H bars, any input order');}
ok(A.bucketBars([b('05:00',1,1,1,1,1)],1440)[0].t===Date.UTC(2026,11,22),'daily bar lands on its date');
ok(A.bucketBars([{t:T('16:00'),o:0,h:1,l:1,c:1,v:1},{t:'x',o:1,h:1,l:1,c:1,v:1}],1).length===0,'invalid bars dropped');
ok(A.frame(5)[0]==='5Min'&&A.frame(240)[1]===4&&A.frame(1440)[0]==='1Day','timeframes');
{const now=Date.UTC(2026,11,22,15,7,30),M=60000,x=A.plan(1,1500,now,now),y=A.plan(15,100,now,now),z=A.plan(1440,100,now,now),h=A.plan(5,100,now-864e5,now);
 ok(x.sipEnd===Date.UTC(2026,11,22,14,51)&&x.parts.length===2&&x.parts[0].end===x.sipEnd-1&&x.parts[1].feed==='iex'&&x.parts[1].start===x.sipEnd,'1m: full market until 16 minutes ago, then IEX, no overlap');
 ok(y.parts.length===3&&y.parts[0].end===Date.UTC(2026,11,22,14,45)-1&&y.parts[1].timeframe==='1Min'&&y.parts[1].start===Date.UTC(2026,11,22,14,45),'15m: only complete bars, the rest from minutes');
 ok(z.parts[1].start===Date.UTC(2026,11,22,8)&&z.parts[0].end===Date.UTC(2026,11,22)-1,'1D: today is joined from minutes');
 ok(h.parts.every(p=>p.feed==='sip')&&h.parts.every(p=>p.end<=now-864e5),'older pages are full market only');
 ok([x,y,z,h].every(p=>p.parts.filter(q=>q.feed==='sip').every(q=>q.end<=now-15*M)),'never asks for full-market data newer than 15 minutes');}
ok(A.isOpen(Date.UTC(2026,11,22,15))&&!A.isOpen(Date.UTC(2026,11,22,14,29))&&!A.isOpen(Date.UTC(2026,11,26,16)),'regular session');
// stream: login, subscribe, quote-based side, errors
{const sent=[],ev=[];globalThis.sessionStorage={v:{},getItem(k){return this.v[k]??null},setItem(k,x){this.v[k]=x},removeItem(k){delete this.v[k]}};
 ok(A.stream('QQQ',{error:e=>ev.push(e)})===null&&ev[0]==='nokey','no key, no connection');A.saveKey({id:'PKTEST0123456789AB',secret},false);
 globalThis.WebSocket=class{send(x){sent.push(JSON.parse(x))}};const w=A.stream('QQQ',{ready:()=>ev.push('ready'),quote:x=>ev.push('q'+x.bid),trade:x=>ev.push(x.side+x.q),error:c=>ev.push(c),state(){},closed(){}});
 const say=x=>w.onmessage({data:JSON.stringify(x)});say([{T:'success',msg:'connected'}]);say([{T:'success',msg:'authenticated'}]);
 ok(sent[0].action==='auth'&&sent[1].action==='subscribe'&&sent[1].trades[0]==='QQQ','login then subscribe');
 const t=T('15:00');say([{T:'q',S:'QQQ',bp:10,ap:10.02,bs:1,as:2,t},{T:'t',S:'QQQ',p:10.02,s:100,t},{T:'t',S:'SPY',p:9,s:7,t},{T:'t',S:'QQQ',p:10,s:50,t}]);say([{T:'error',code:406,msg:'connection limit exceeded'}]);say([{T:'error',code:402,msg:'auth failed'}]);
 ok(ev.join()==='nokey,ready,q10,buy100,sell50,limit,key','events in order, other symbols ignored: '+ev.join());A.clearKey();ok(!A.loadKey(),'key deleted');}
// sources.js: on a public page (no zafa-bridge meta) nothing is sent to a source that has not approved it; the local page keeps all of them
{const S=createRequire(import.meta.url)('../sources.js'),page=meta=>({querySelector:s=>meta&&s==='meta[name="zafa-bridge"]'?{}:null}),pub=page(false),loc=page(true);
 ok(!S.on('alpaca',pub)&&!S.on('binance',pub)&&S.on('alpaca',loc)&&S.on('binance',loc),'Alpaca and Binance only on the local page');
 ok(['us:QQQ','BTCUSDT','QQQUSDT'].every(k=>S.use(k,pub)===(k==='BTCUSDT'?'BTC':'xyz:XYZ100')&&S.use(k,loc)===k)&&['xyz:GOLD','BTC','ETH','SOL','rt:NQ','ct:EURUSD'].every(k=>S.use(k,pub)===k),'closed instruments fall back to BTC or, for QQQ, the Nasdaq-100 contract on Hyperliquid, the others stay');
 ok(S.home(pub)==='BTC'&&S.home(loc)==='rt:MNQ','first chart');
 S.PUBLIC.binance=true;ok(S.home(pub)==='BTCUSDT'&&S.open('QQQUSDT',pub)&&!S.open('us:QQQ',pub),'one switch turns a source back on');S.PUBLIC.binance=false;
 const vm=await import('node:vm'),{readFileSync}=await import('node:fs'),code=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
 const run=async meta=>{const calls=[],errs=[],store={v:{'zafa-alpaca-key-v1':JSON.stringify({id:'PKTEST0123456789AB',secret})},getItem(k){return this.v[k]??null},setItem(k,x){this.v[k]=x},removeItem(k){delete this.v[k]}};
  const w={document:page(meta),localStorage:store,sessionStorage:{getItem:()=>null,removeItem(){}},fetch:async()=>{calls.push('rest');return {ok:true,json:async()=>({bars:[],trades:[]})}},WebSocket:class{constructor(){calls.push('ws')}},URLSearchParams,AbortController,setTimeout,clearTimeout,Intl};w.window=w;for(const f of ['sources.js','alpaca.js'])vm.runInNewContext(code(f),w);
  const Z=w.ZafaAlpaca;await Z.bars('QQQ',1,10).catch(()=>errs.push('bars'));await Z.trades('QQQ').catch(()=>errs.push('trades'));Z.stream('QQQ',{error:c=>errs.push(c)});return {w,calls,errs}};
 const a=await run(false),b=await run(true);
 ok(a.calls.length===0&&a.errs.join()==='bars,trades,off','public page: nothing is sent to Alpaca, even with a saved key');
 ok(a.w.ZafaSources.hasKey()&&a.w.ZafaSources.clearKey()&&!a.w.ZafaSources.hasKey(),'public page: the saved key can still be deleted');
 ok(b.calls.includes('rest')&&b.calls.includes('ws')&&!b.errs.length,'local page: works as before');}
console.log('ZAFA Alpaca feed: '+n+' tests passed (no network, no real key).');
