import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const mem=()=>({v:{},getItem(k){return this.v[k]??null},setItem(k,x){this.v[k]=String(x)},removeItem(k){delete this.v[k]}});
globalThis.localStorage=mem();globalThis.sessionStorage=mem();
const A=createRequire(import.meta.url)('../twelve.js');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL '+m);process.exit(1)}n++};
const key='0123456789abcdef0123456789abcdef',M=60000;
ok(A.checkKey(' '+key+' ').key===key&&A.checkKey('demo').error&&A.checkKey('a b').error&&A.checkKey(null).error,'key format');
A.saveKey({key},false);ok(A.loadKey().key===key&&!localStorage.v[A.KEY],'this tab only by default');A.saveKey({key},true);ok(localStorage.v[A.KEY]&&!sessionStorage.v[A.KEY],'remembered when asked');
A.clearKey();ok(!A.loadKey(),'key deleted');
ok(A.ms('2026-12-24 14:30:00')===Date.UTC(2026,11,24,14,30)&&A.ms('2026-12-24')===Date.UTC(2026,11,24)&&Number.isNaN(A.ms('x')),'times are UTC');
const bar=(h,o,hi,l,c,v)=>({datetime:'2026-12-22 '+h+':00',open:''+o,high:''+hi,low:''+l,close:''+c,volume:v});
{const r=A.join([bar('15:30',3,5,2,4,'10'),bar('14:30',1,2,1,2,'5'),bar('15:00',2,3,2,3,'5')],60);
 ok(r.length===2&&r[0].t===Date.UTC(2026,11,22,14)&&r[1].o===2&&r[1].h===5&&r[1].l===2&&r[1].c===4&&r[1].v===15,'1h joined from 30m, newest first input');}
ok(A.join([bar('15:00',1,1,1,1)],1)[0].v===0&&A.join([bar('15:00',0,1,1,1)],1).length===0&&A.join(null,1).length===0,'forex without volume, bad rows dropped');
// limiter
{const t=Date.UTC(2026,11,24,12);let sent=0;while(A.slot(t+sent)===0)sent++;ok(sent===8,'eight requests a minute, got '+sent);ok(A.slot(t+30000)>29000&&A.slot(t+61000)===0,'then it waits until a minute has passed');ok(A.usage(t+61000).n===9&&A.usage(t+864e5).n===0,'day count restarts at 00:00 UTC');localStorage.removeItem('zafa-twelve-use-v1');}
// requests: straight to Twelve Data, nothing else
{const urls=[];let answer;globalThis.fetch=async(u,o)=>{urls.push([new URL(u),o]);return {ok:true,status:200,json:async()=>answer}};A.saveKey({key},false);
 answer={values:[bar('15:00',1,1,1,1)],status:'ok'};const r=await A.bars('EUR/USD',240,100);const [u,o]=urls[0];
 ok(r.rows.length===1&&r.sipEnd===0&&u.origin==='https://api.twelvedata.com'&&u.searchParams.get('symbol')==='EUR/USD'&&u.searchParams.get('interval')==='30min'&&u.searchParams.get('outputsize')==='800'&&u.searchParams.get('timezone')==='UTC'&&!u.searchParams.has('end_date'),'candle request');
 ok(o.credentials==='omit'&&o.referrerPolicy==='no-referrer','no cookies, no referrer');
 await A.bars('EUR/USD',240,100);ok(urls.length===1,'the same request within seconds is not paid twice');
 await A.bars('SPY',1,9000,Date.UTC(2026,11,22,15));ok(urls[1][0].searchParams.get('end_date')==='2026-12-22 15:00:00'&&urls[1][0].searchParams.get('outputsize')==='5000','older page');
 const fail=async a=>{answer=a;A.clearKey();A.saveKey({key},false);try{await A.bars('SPY',5,10);return null}catch(e){return e}};
 ok((await fail({status:'error',code:401,message:'apikey parameter is incorrect'})).status===401,'key refused');
 ok(/Daily/.test((await fail({status:'error',code:429,message:'You have run out of API credits for the day.'})).message),'daily limit named');
 ok(await fail({status:'error',code:403,message:'available starting with Grow plan'}).then(e=>/plan/.test(e.message)&&e.status===402),'market outside the plan');
 answer={status:'error',code:400,message:'No data is available on the specified dates.'};ok((await A.bars('SPY',15,10,Date.UTC(2020,0,1))).rows.length===0,'end of history is not an error');}
// stream
{const sent=[],ev=[];globalThis.WebSocket=class{constructor(u){this.url=u;this.readyState=1}send(x){sent.push(JSON.parse(x))}close(){this.readyState=3;this.onclose()}};
 const w=A.stream('EUR/USD',{ready:()=>ev.push('ready'),price:p=>ev.push(p),refused:()=>ev.push('refused'),closed:()=>ev.push('closed')});w.onopen();const say=x=>w.onmessage({data:JSON.stringify(x)});
 ok(w.url==='wss://ws.twelvedata.com/v1/quotes/price?apikey='+key&&sent[0].action==='subscribe'&&sent[0].params.symbols==='EUR/USD','subscribe');
 say({event:'subscribe-status',status:'ok',success:[{symbol:'EUR/USD'}],fails:null});say({event:'price',symbol:'EUR/USD',price:1.1});say({event:'price',symbol:'QQQ',price:9});say({event:'heartbeat'});say({event:'subscribe-status',status:'error',success:null,fails:[{symbol:'EUR/USD'}]});w.close();
 ok(ev.join()==='ready,1.1,refused,closed','stream events: '+ev.join());}
ok(A.isOpen('QQQ',Date.UTC(2026,11,22,15))&&!A.isOpen('QQQ',Date.UTC(2026,11,22,14,29)),'US session');
ok(A.isOpen('EUR/USD',Date.UTC(2026,11,22,3))&&!A.isOpen('EUR/USD',Date.UTC(2026,11,26,12))&&!A.isOpen('EUR/USD',Date.UTC(2026,11,25,22,1))&&A.isOpen('EUR/USD',Date.UTC(2026,11,27,22,1)),'forex week');
// the condition Twelve Data set: no ZAFA server in between
{const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),hosts=[...read('twelve.js').matchAll(/(?:https|wss):\/\/([a-z.]+)/g)].map(m=>m[1]);ok(hosts.every(h=>/(^|\.)twelvedata\.com$/.test(h))&&!/twelvedata/.test(read('server/ctrader/worker.mjs')),'only Twelve Data hosts');
 for(const f of ['terminal.html','_headers'])ok(read(f).includes('https://api.twelvedata.com wss://ws.twelvedata.com'),'allowed in '+f);
 const page=read('terminal.html');ok(Object.keys(A.MARKETS).every(k=>page.includes('value="td:'+k+'"')),'every market is in the list');}
console.log('PASS Twelve Data feed: '+n+' checks passed');
