// cTrader on the public site: the relay and the Worker (server/ctrader) against the fake Open API server. No network, no credentials.
import assert from 'node:assert/strict';
import {Relay} from '../server/ctrader/relay.mjs';
import worker from '../server/ctrader/worker.mjs';
import {seal,unseal} from '../server/ctrader/cookie.mjs';
import {FakeCtWS,ctSent} from './fake-ctrader.mjs';
const SITE='https://zafaterminal.com';let n=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++},ok=(v,m)=>{assert.ok(v,m);n++},wait=ms=>new Promise(r=>setTimeout(r,ms));
// the fake uses on* handlers, a Worker socket uses addEventListener
class Up extends FakeCtWS{constructor(url){super(url);this.h={};for(const k of ['message','close','open'])this['on'+k]=e=>(this.h[k]||[]).forEach(f=>f(e))}addEventListener(k,f){(this.h[k]||=[]).push(f)}}
const ups=[];const connect=kind=>new Promise(res=>{const u=new Up(kind);u.kind=kind;ups.push(u);u.addEventListener('open',()=>res(u))});
class Client{constructor(){this.h={};this.got=[];this.seq=0;this.closed=false}addEventListener(k,f){(this.h[k]||=[]).push(f)}send(t){this.got.push(JSON.parse(t))}close(){this.closed=true}
  emit(k,e){(this.h[k]||[]).forEach(f=>f(e))}leave(){this.emit('close',{})}ev(k){return this.got.filter(x=>x.ev===k)}
  async ask(op,p={}){const id=++this.seq;this.emit('message',{data:JSON.stringify({...p,op,id})});for(let i=0;i<200;i++){const r=this.got.find(x=>x.id===id);if(r)return r;await wait(2)}throw Error('no answer to '+op)}}
const limits={graceMs:20,barsGapMs:1,requestGapMs:0,timeoutMs:300};
const mk=(o={})=>new Relay({clientId:'cid',clientSecret:'good-secret',connect,limits:{...limits,...o}});

{const r=mk(),a=new Client();r.attach(a,{key:'k',token:'TOKEN-1'});await wait(20);
 eq([a.ev('ready')[0].env,a.ev('ready')[0].account,a.ev('ready')[0].accounts.length],['demo','111',2],'a demo account is chosen first, all accounts are listed');
 eq((await a.ask('symbols')).result.map(s=>s[1]),['EURUSD','XAUUSD','US500'],'enabled symbols only');
 eq((await a.ask('detail',{s:41})).result.digits,2);
 ok((await a.ask('sub',{s:1})).ok);await wait(5);eq([a.ev('spot')[0].s,a.ev('spot')[0].b,a.ev('spot')[0].a],[1,108000,108012]);
 const bars=(await a.ask('bars',{s:1,minutes:1,from:0,to:1000})).result;eq(bars[0],[29000001,107920,107960,107900,107940,321],'open, high, low, close from the low and deltas');
 // a second tab shares the connection and gets the last quote at once
 const before=ups.length,b=new Client();r.attach(b,{key:'k',token:'TOKEN-1'});await b.ask('sub',{s:1});eq(ups.length,before,'one connection per signed-in browser');eq(b.ev('spot')[0].b,108000);
 const subsSent=()=>ctSent.filter(m=>m.payloadType===2127).length,unsubs=()=>ctSent.filter(m=>m.payloadType===2129).length;eq(subsSent(),1,'one subscription for both tabs');
 await a.ask('unsub',{s:1});await wait(5);eq(unsubs(),0,'the feed stays while a tab needs it');b.leave();await wait(5);eq(unsubs(),1);
 a.leave();await wait(40);eq([r.sessions.size,ups.at(-1).readyState],[0,3],'idle connection closed');}
// nothing outside the read-only list reaches cTrader
{const r=mk(),c=new Client();r.attach(c,{key:'k2',token:'TOKEN-2'});await wait(20);const from=ctSent.length;
 for(const m of [{op:'order',s:1},{op:'raw',payloadType:2106},{op:'trader'},{op:'sub',s:'1;'},{op:'bars',s:1,minutes:2,from:0,to:9},{op:'bars',s:1,minutes:1,from:9,to:1}])eq((await c.ask(m.op,m)).error,'bad_request',JSON.stringify(m));
 eq(ctSent.length,from);
 const allowed=new Set([51,2100,2102,2114,2116,2127,2129,2137,2149]);ok(ctSent.every(m=>allowed.has(m.payloadType)),'only read-only message types were ever sent');
 ok(!JSON.stringify(c.got).includes('TOKEN-2')&&!JSON.stringify(c.got).includes('good-secret'),'no secret is sent to the page');
 for(let i=0;i<40;i++)c.emit('message',{data:'{"id":1,"op":"x"}'});eq([c.closed,c.ev('bye')[0].code],[true,'too_fast'],'flood is cut');}
{const r=mk(),c=new Client();r.attach(c,{key:'k3',token:'T',account:'222'});await wait(30);eq([c.ev('ready')[0].env,ups.at(-1).kind,ups.at(-2).readyState],['live','live',3],'a live account uses the live server and the demo connection is closed');
 ups.at(-1).push(2147,{reason:'x'});await wait(10);eq([c.ev('bye')[0].code,c.closed,r.sessions.size],['auth',true,0],'a cancelled authorisation ends the session')}
{const r=new Relay({clientId:'cid',clientSecret:'wrong',connect,limits}),c=new Client();r.attach(c,{key:'k',token:'T'});await wait(20);eq([c.ev('bye')[0].code,r.sessions.size],['config',0]);ok(!JSON.stringify(c.got).includes('wrong'))}
{const r=new Relay({clientId:'c',clientSecret:'s',connect:async()=>{throw Error('down')},limits}),c=new Client();r.attach(c,{key:'k',token:'T'});await wait(10);eq([c.ev('bye')[0].code,r.sessions.size],['unavailable',0])}
{const r=mk({clientsPerSession:1}),a=new Client(),b=new Client();r.attach(a,{key:'k',token:'T'});r.attach(b,{key:'k',token:'T'});eq(b.ev('bye')[0].code,'too_many_tabs');await wait(20);a.leave();await wait(40)}

// ---------- Worker: sign-in, cookies, refresh ----------
const env={CTRADER_CLIENT_ID:'cid',CTRADER_CLIENT_SECRET:'top-secret'},B=SITE+'/api/ctrader';
const call=(p,o={},e=env)=>worker.fetch(new Request(B+p,{redirect:'manual',...o}),e),setc=(r,name)=>r.headers.getSetCookie().find(c=>c.startsWith(name+'='))||'',val=c=>c.split(';')[0];
const realFetch=globalThis.fetch;let asked=[],answer={};globalThis.fetch=async u=>{asked.push(new URL(u));return new Response(JSON.stringify(answer.body),{status:answer.status||200})};
try{
 eq(await (await call('/status',{},{})).json(),{configured:false,connected:false});ok((await call('/login',{},{})).headers.get('Location').endsWith('/terminal?ct=config'));
 const l=await call('/login'),to=new URL(l.headers.get('Location')),st=val(setc(l,'__Secure-zafa_ct_state'));
 eq([l.status,to.hostname,to.searchParams.get('scope'),to.searchParams.get('redirect_uri')],[302,'id.ctrader.com','accounts',B+'/callback'],'sign-in at cTrader, view-only scope');ok(!l.headers.get('Location').includes('top-secret'));
 answer={body:{accessToken:'AAA',refreshToken:'RRR',expiresIn:2628000}};
 for(const [q,c] of [['?code=1&state=bad',st],['?code=1',''],['?code=1&state=',st]])ok((await call('/callback'+q,{headers:{Cookie:c}})).headers.get('Location').endsWith('ct=expired'),q);eq(asked.length,0,'no token exchange without a valid sign-in');
 ok((await call('/callback?error=x',{headers:{Cookie:st}})).headers.get('Location').endsWith('ct=cancelled'));
 const good=await call('/callback?code=one&state='+to.searchParams.get('state'),{headers:{Cookie:st}}),sc=setc(good,'__Secure-zafa_ct');
 eq([good.headers.get('Location'),asked[0].searchParams.get('code')],[SITE+'/terminal?ct=connected','one']);ok(/HttpOnly/.test(sc)&&/Secure/.test(sc)&&/SameSite=Strict/.test(sc)&&!sc.includes('AAA'),'encrypted HttpOnly cookie');
 ok((await call('/callback?code=two',{headers:{Cookie:st}})).headers.get('Location').endsWith('ct=connected'),'works if cTrader does not return the state');
 const ck={headers:{Cookie:val(sc)}};eq(await (await call('/status',ck)).json(),{configured:true,connected:true});
 eq((await (await call('/status',ck,{...env,CTRADER_CLIENT_SECRET:'other'})).json()).connected,false,'a new Client Secret signs out');
 const body=await (await call('/status',ck)).text();ok(!/AAA|RRR/.test(body));
 const now=Date.now()/1000,cookieOf=async s=>({headers:{Cookie:'__Secure-zafa_ct='+await seal(env,s)}});
 asked=[];answer={body:{accessToken:'NEW',refreshToken:'R2',expiresIn:2628000}};let r=await call('/status',await cookieOf({a:'OLD',r:'R1',e:now+3600}));eq([(await r.json()).connected,asked[0].searchParams.get('grant_type')],[true,'refresh_token']);eq((await unseal(env,val(setc(r,'__Secure-zafa_ct')).split('=')[1])).a,'NEW');
 answer={body:{errorCode:'ACCESS_DENIED'}};eq((await (await call('/status',await cookieOf({a:'OLD',r:'R1',e:now+3600}))).json()).connected,true,'a failed refresh keeps a token that still works');
 r=await call('/status',await cookieOf({a:'OLD',r:'R1',e:now-5}));eq((await r.json()).connected,false);ok(/Max-Age=0/.test(setc(r,'__Secure-zafa_ct')));
 answer={status:503,body:{}};r=await call('/status',await cookieOf({a:'OLD',r:'R1',e:now-5}));eq(setc(r,'__Secure-zafa_ct'),'','a cTrader outage does not delete the sign-in');
 eq((await call('/logout',{method:'POST'})).status,403);eq((await call('/logout',{method:'POST',headers:{Origin:SITE}})).status,200);
 const up=(h={})=>call('/ws',{headers:{Upgrade:'websocket',Origin:SITE,...h}});eq([(await call('/ws')).status,(await up({Origin:'https://evil.example'})).status,(await up()).status,(await call('/nope')).status],[426,403,401,404]);
 let sent;const E={...env,RELAY:{idFromName:x=>x,get:()=>({fetch:async(u,o)=>{sent=o.headers;return new Response('ok')}})}};
 await worker.fetch(new Request(B+'/ws?account=12x',{headers:{Upgrade:'websocket',Origin:SITE,...(await cookieOf({a:'AAA',r:'',e:now+9999})).headers}}),E);eq([sent.get('x-zafa-token'),sent.get('x-zafa-account'),sent.get('x-zafa-key').length],['AAA','',43]);
}finally{globalThis.fetch=realFetch}
console.log('cTrader web tests: '+n+' passed');process.exit(0);
