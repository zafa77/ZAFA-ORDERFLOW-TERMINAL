// ZAFA and Claude: the person's own Claude app writes robots and tests them in this open page (server/mcp only passes messages).
// Trial: hidden until the page is opened once with #ai. Claude cannot start a robot, place an order or see the person's own robot file.
(function(root){
'use strict';
const HL=[1,3,5,15,30,60,120,240,480,720,1440],TF={1:'1m',3:'3m',5:'5m',15:'15m',30:'30m',60:'1h',120:'2h',240:'4h',480:'8h',720:'12h',1440:'1d'},SYM='BTC',CAP=5000;
const money=v=>(v<0?'-':'')+'$'+Math.abs(v).toFixed(2),stamp=t=>new Date(t).toISOString().slice(0,16).replace('T',' ');
// Hyperliquid rows -> closed candles in time order
function candles(rows,minutes,now){if(!Array.isArray(rows))throw Error('Hyperliquid sent no candles.');const step=minutes*60000,m=new Map();
  for(const x of rows){const k={t:Number(x.t),o:Number(x.o),h:Number(x.h),l:Number(x.l),c:Number(x.c),v:Number(x.v)};if(Number.isSafeInteger(k.t)&&k.t+step<=now&&k.o>0&&k.l>0&&k.h>=k.l&&k.c>0)m.set(k.t,k)}
  return [...m.values()].sort((a,b)=>a.t-b.t)}
// the text Claude reads
function report(meta,r,o){const s=r.stats,w=[],L=[];
  if(s.trades<30)w.push('Only '+s.trades+' closed trades: too few to judge the robot.');
  if(r.lossAt)w.push('On Paper ZAFA would have stopped this robot at '+stamp(r.lossAt)+' UTC, at its loss limit of '+money(r.lossLimit)+'. The numbers here continue past that point.');
  if(s.trades&&r.half1.net*r.half2.net<0)w.push('One half of the period made money and the other lost.');
  if(r.bothHit)w.push(r.bothHit+' trades had stop and target inside one candle; the stop was counted.');
  if(r.skipped.stop)w.push(r.skipped.stop+' orders refused: no valid stop.');if(r.skipped.qty)w.push(r.skipped.qty+' orders refused: qty must be a whole number up to maxQty.');if(r.skipped.busy)w.push(r.skipped.busy+' orders ignored: already in a position.');
  if(meta.maxQty>o.paperMax)w.push('maxQty '+meta.maxQty+' is above the Paper limit of '+o.paperMax+' contracts, so it cannot be started until that changes.');
  L.push('Robot: '+meta.name+' · BTC · '+meta.minutes+' min candles',
   'Tested '+stamp(r.from)+' to '+stamp(r.to)+' UTC, '+r.tested+' candles ('+r.warm+' earlier ones as history)',
   'Contract: '+o.pv+' BTC. Fee '+o.fee+'% per side (assumed), slippage '+o.slip+' ticks. Paper charges what the person set there, now '+o.paperFee+' $ per contract, so Paper results differ.','',
   'Net after fees: '+money(s.net)+' (fees '+money(r.fees)+', before fees '+money(s.net+r.fees)+')','Largest drop: '+money(s.maxDrawdown),
   'Closed trades: '+s.trades+', won '+s.winRate+'%, average win '+money(s.avgWin)+', average loss '+money(-s.avgLoss)+', profit factor '+(s.profitFactor===Infinity?'no losses':s.profitFactor)+', longest losing run '+s.maxLosingStreak,
   'Long: '+r.long.trades+' trades, '+money(r.long.net)+' · Short: '+r.short.trades+' trades, '+money(r.short.net),
   'First half: '+r.half1.trades+' trades, '+money(r.half1.net)+' · Second half: '+r.half2.trades+' trades, '+money(r.half2.net),
   'Exits: '+(Object.entries(r.reasons).map(([k,v])=>k+' '+v).join(', ')||'none'),'Holding one contract over the same time, without fees: '+money(r.hold));
  if(r.note)L.push('Last note of the robot: '+r.note);if(w.length)L.push('','Warnings:',...w.map(x=>'- '+x));
  if(r.trades.length)L.push('','Last trades (entry time, side, entry, exit, reason, net):',...r.trades.slice(-12).map(t=>stamp(t.entryT)+', '+t.side+', '+t.entry+', '+t.exit+', '+t.reason+', '+money(t.pnl)));
  L.push('','Past prices only. It says nothing certain about the future.');return L.join('\n')}
const api={candles,report,HL};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ZafaAiCore=api;

if(typeof document==='undefined')return;
const T=root.ZafaTerminal,Z=root.ZafaTrade,X=root.ZafaExec,S=root.ZafaStrategy,RT=root.ZafaRobotTest,R=root.ZafaRobot;
if(!T||T.pane||!Z?.paper||!X||!S||!RT||!R)return;
const ON='zafa-ai-on-v1',KEY='zafa-ai-key-v1',LIST='zafa-ai-robots-v1',LINK='https://zafaterminal.com/api/mcp',here=location.hostname==='zafaterminal.com';
const tr=(en,ro)=>root.ZafaI18n?root.ZafaI18n.tr(en,ro):en,get=k=>{try{return localStorage.getItem(k)}catch{return null}},put=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v);return true}catch{return false}};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,run)=>{const b=el('button',text);b.type='button';b.onclick=run;return b};
let list=[];try{list=JSON.parse(get(LIST))||[]}catch{}if(!Array.isArray(list))list=[];list=list.filter(x=>x&&typeof x.code==='string'&&x.meta&&typeof x.meta.name==='string');
const saveList=()=>{while(!put(LIST,JSON.stringify(list))&&list.length>1)list.pop()};
const find=name=>list.find(x=>x.meta.name===String(name||'').trim());

// ---- the work, all of it in this page
async function history(minutes,count){const now=Date.now(),step=minutes*60000,res=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({type:'candleSnapshot',req:{coin:SYM,interval:TF[minutes],startTime:Math.floor(now/step)*step-count*step,endTime:now}}),signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error('Hyperliquid answered '+res.status+'. Try again in a minute.');return candles(await res.json(),minutes,now).slice(-count)}
const between=(v,lo,hi,d)=>{v=v===undefined?d:Number(v);if(!Number.isFinite(v)||v<lo||v>hi)throw Error('A number is outside its limits ('+lo+' to '+hi+').');return v};
let busy=false;
async function test(a){if(busy)throw Error('Another test is running. Wait for it.');busy=true;let box=null;
  try{const old=a.code?null:find(a.name),code=a.code??old?.code;if(typeof code!=='string')throw Error('No robot with that name is saved here. Send its code.');if(code.length>100000)throw Error('The robot file is too large.');
    const count=Math.round(between(a.candles,200,CAP,CAP)),fee=between(a.fee_percent,0,1,.045),slip=Math.round(between(a.slippage_ticks,0,100,1));
    box=new R.Box(code);const meta=await box.load();
    if(meta.market&&meta.market!==SYM)throw Error('Only BTC can be tested for now. Leave "market" out or set it to BTC.');if(!HL.includes(meta.minutes))throw Error('minutes must be one of '+HL.join(', ')+'.');
    const params={...meta.params,...(a.code?{}:old.params)};for(const [k,v] of Object.entries(a.params||{})){if(!Object.hasOwn(meta.params,k)||typeof v!==typeof meta.params[k])throw Error('The robot has no setting "'+String(k).slice(0,40)+'" of that type.');params[k]=v}
    const bars=await history(meta.minutes,count);if(bars.length<150)throw Error('Too few candles came back ('+bars.length+').');
    const warm=Math.max(50,Math.min(Math.ceil(meta.days*1440/meta.minutes),Math.floor(bars.length*.3))),pv=Z.paper.specOf(SYM).pointValue,rules=Z.paper.rules;
    const r=await RT.run({robot:box,bars,warm,tick:X.MARKETS[SYM].tick,pv,maxQty:meta.maxQty,lossLimit:meta.lossLimit||200,params,symbol:SYM,balance:rules.startBalance,fee,slippage:slip,through:rules.tradeThrough,stats:S.stats,dayOf:X.tradingDay,deadline:Date.now()+80000});
    const keep={code,meta,params,at:Date.now(),test:{net:r.stats.net,trades:r.stats.trades,win:r.stats.winRate,dd:r.stats.maxDrawdown,from:r.from,to:r.to,list:r.trades.slice(-600).map(t=>({side:t.side,entryT:t.entryT,exitT:t.exitT,entry:t.entry,exit:t.exit,pnl:t.pnl}))}};
    list=[keep,...list.filter(x=>x.meta.name!==meta.name)].slice(0,10);saveList();drawList();
    return report(meta,r,{pv,fee,slip,paperFee:rules.commission,paperMax:rules.maxContracts||Infinity})}
  finally{box?.close();busy=false}}
function show(x){if(R.running)throw Error('A robot is running on Paper. Changing the chart would stop it, so nothing was changed.');if(T.replay)throw Error('The chart is in Replay. The person has to leave it first.');
  if(T.symbol!==SYM)T.switchMarket(SYM);T.setTf(x.meta.minutes);if(T.symbol!==SYM||T.period!==x.meta.minutes)throw Error('The chart could not be changed.');
  T.robotTest={sym:SYM,minutes:x.meta.minutes,name:x.meta.name,trades:x.test.list};mark(x);return 'The trades of "'+x.meta.name+'" are drawn on the ZAFA chart (BTC, '+x.meta.minutes+' min). Only the trades inside the candles loaded on the chart are visible.'}
const WORK={
  zafa_status(){const c=T.robotChart(),sp=Z.paper.specOf(SYM);return ['ZAFA is open and connected.','Chart: '+T.symbol+', '+(c.minutes?c.minutes+' min':'not a time chart'),'BTC contract on Paper: '+sp.pointValue+' BTC. Paper allows '+(Z.paper.rules.maxContracts||'any number of')+' contracts.',
    'A robot is running on Paper: '+(R.running?'yes':'no'),'Robots made here: '+(list.map(x=>x.meta.name+' ('+x.meta.minutes+' min, last test '+money(x.test.net)+', '+x.test.trades+' trades)').join('; ')||'none')].join('\n')},
  async read_candles(a){const m=Number(a.minutes);if(!HL.includes(m))throw Error('minutes must be one of '+HL.join(', ')+'.');const n=Math.round(between(a.count,1,500,100)),b=await history(m,n+1);
    return 'time_utc,open,high,low,close,volume\n'+b.slice(-n).map(k=>[stamp(k.t),k.o,k.h,k.l,k.c,k.v].join(',')).join('\n')},
  test_robot:test,
  show_robot(a){const x=find(a.name);if(!x)throw Error('No robot with that name is saved here. Test it first.');return show(x)}};
const DOING={zafa_status:['Claude checked the page','Claude a verificat pagina'],read_candles:['Claude reads candles…','Claude citește lumânări…'],test_robot:['Claude tests a robot…','Claude testează un robot…'],show_robot:['Claude shows a robot on the chart','Claude arată un robot pe grafic']};

// ---- the connection
let ws=null,state='off',tries=0,timer=0,beat=0,pong=0;
const wanted=()=>here&&get(ON)==='1'&&KEY_OK.test(get(KEY)||'');const KEY_OK=/^zafa_[A-Za-z0-9_-]{43}$/;
function setState(s){state=s;drawState()}
function drop(){clearTimeout(timer);clearInterval(beat);const w=ws;ws=null;if(w){w.onclose=w.onmessage=w.onopen=null;try{w.close(1000)}catch{}}}
function connect(){drop();if(!wanted()){setState('off');return}setState('wait');
  const w=ws=new WebSocket('wss://zafaterminal.com/api/mcp/ws',['zafa-ai',get(KEY)]);
  w.onopen=()=>{tries=0;pong=Date.now();setState('on');beat=setInterval(()=>{if(Date.now()-pong>100000){w.close();return}try{w.send('ping')}catch{}},40000)};
  w.onmessage=async e=>{if(e.data==='pong'){pong=Date.now();return}let m;try{m=JSON.parse(e.data)}catch{return}if(!m?.id||!Object.hasOwn(WORK,m.tool))return;
    said(tr(...DOING[m.tool]),true);let out;try{out={text:String(await WORK[m.tool](m.args||{}))}}catch(x){out={text:String(x?.message||x).slice(0,400),error:true}}
    if(m.tool==='test_robot')said(out.error?tr('The test stopped: ','Testul s-a oprit: ')+out.text:list[0].meta.name+': '+line(list[0]));else said('');
    if(ws===w)try{w.send(JSON.stringify({id:m.id,...out}))}catch{}};
  w.onclose=e=>{if(ws!==w)return;drop();if(e.code===4001){setState('moved');return}setState('wait');timer=setTimeout(connect,Math.min(60000,2000*2**tries++))}}
addEventListener('online',()=>{if(state==='wait'){tries=0;connect()}});

// ---- the window
const line=x=>(x.test.net<0?'−':'+')+Math.abs(x.test.net).toFixed(2)+' $ · '+x.test.trades+' '+tr('trades','tranzacții')+' · '+tr('won ','câștigate ')+x.test.win+'% · '+tr('largest drop ','scădere maximă ')+x.test.dd.toFixed(2)+' $';
let dlg=null,ui={},saying='';
function said(text,wait=false){saying=text;const n=$bar();n.hidden=!text;n.firstChild.textContent=text;n.classList.toggle('wait',wait);clearTimeout(said.t);if(text&&!wait)said.t=setTimeout(()=>{n.hidden=true},12000)}
let bar=null;function $bar(){if(!bar){bar=el('div');bar.id='aiSaid';bar.hidden=true;bar.setAttribute('role','status');bar.append(el('span'),button(tr('Open','Deschide'),()=>open()));document.body.append(bar)}return bar}
function mark(x){if(ui.off)ui.off.hidden=!x}
function drawState(){if(!dlg)return;const t={on:tr('ZAFA is ready. Talk to Claude.','ZAFA e pregătit. Vorbește cu Claude.'),wait:tr('Connecting…','Se conectează…'),off:here?tr('Not connected','Neconectat'):tr('Works only on zafaterminal.com','Merge doar pe zafaterminal.com'),moved:tr('Claude now talks to another ZAFA tab','Claude vorbește acum cu alt tab ZAFA')}[state];
  ui.state.textContent=t;ui.state.dataset.s=state;ui.again.hidden=state!=='moved'}
function drawList(){if(!dlg)return;ui.list.textContent='';ui.none.hidden=!!list.length;
  for(const x of list){const row=el('div','','ai-robot'),act=el('div','','ai-act');row.append(el('b',x.meta.name),el('small',x.meta.minutes+' min · '+line(x)));
    act.append(button(tr('Show on chart','Vezi pe grafic'),()=>{try{show(x);note('')}catch(e){note(R.running?tr('A robot is running. Stop it first.','Un robot merge acum. Oprește-l întâi.'):tr('The chart could not be changed now.','Graficul nu poate fi schimbat acum.'))}}),
      button(tr('Put in Robot','Pune în Robot'),async()=>{if(R.running){note(tr('A robot is running. Stop it first.','Un robot merge acum. Oprește-l întâi.'));return}
        if(R.fileName&&!confirm(tr('ZAFA keeps one robot file. "'+R.fileName+'" and its settings will be replaced. Continue?','ZAFA ține un singur fișier de robot. „'+R.fileName+'” și setările lui vor fi înlocuite. Continui?')))return;
        if(!await R.load(x.code,x.params)){note(tr('The robot could not be loaded.','Robotul nu a putut fi încărcat.'));return}dlg.close();T.strategy();setTimeout(()=>document.getElementById('rbSec')?.scrollIntoView({block:'center'}),80)}),
      button(tr('Delete','Șterge'),()=>{if(!confirm(tr('Delete "','Ștergi „')+x.meta.name+tr('" from this list?','” din listă?')))return;list=list.filter(y=>y!==x);saveList();drawList()}));row.append(act);ui.list.append(row)}}
const note=t=>{ui.note.textContent=t};
const newKey=()=>{let s='';for(const b of crypto.getRandomValues(new Uint8Array(32)))s+=String.fromCharCode(b);return 'zafa_'+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
async function copy(text,b,label){try{await navigator.clipboard.writeText(text);b.textContent=tr('Copied','Copiat')}catch{b.textContent=tr('Copy it by hand','Copiază-l de mână')}setTimeout(()=>{b.textContent=label},2000)}
function build(){dlg=el('dialog','','indicator-window');dlg.id='aiLink';dlg.setAttribute('aria-label','Claude');
  const head=el('div','','window-head'),x=button('×',()=>dlg.close());x.setAttribute('aria-label',tr('Close','Închide'));head.append(el('strong',tr('Claude makes your robot','Claude îți face robotul')),x);
  const b=el('div','','window-body'),steps=el('ol'),li=(...n)=>{const e=el('li');e.append(...n);steps.append(e)},cl=tr('Copy','Copiază');
  ui.state=el('p','','ai-state');ui.state.setAttribute('role','status');ui.again=button(tr('Use this tab','Folosește tabul ăsta'),connect);
  const go=el('a',tr('Open the connectors in Claude','Deschide conectorii în Claude'));go.href='https://claude.ai/customize/connectors';go.target='_blank';go.rel='noopener noreferrer';
  const f1=el('code',LINK),c1=button(cl,()=>copy(LINK,c1,cl)),f2=el('code','zafa_••••••••'),c2=button(cl,()=>copy(get(KEY)||'',c2,cl));
  li(go,el('span',tr('. Press Add, then Add custom connector.','. Apasă Add, apoi Add custom connector.')));
  li(el('span',tr('Paste the link:','Lipește linkul:')),f1,c1);
  li(el('span',tr('At sign-in choose API key, sent as "Authorization: Bearer", and paste the key:','La sign-in alege API key, trimis ca „Authorization: Bearer”, și lipește cheia:')),f2,c2);
  li(el('span',tr('In a new chat, press + and turn ZAFA on. Then write, for example: "Make me a BTC robot that buys when EMA 9 crosses above EMA 21, with a 1% stop, and test it in ZAFA."','Într-un chat nou, apasă + și pornește ZAFA. Apoi scrie, de exemplu: „Fă-mi un robot pe BTC care cumpără când EMA 9 trece peste EMA 21, cu stop de 1%, și testează-l în ZAFA.”')));
  const more=el('details'),sum=el('summary',tr('Key','Cheia'));more.append(sum,el('p',tr('The key lets Claude work in this page. Do not show it to anyone. A new key cuts off the old one, and you paste it in Claude again.','Cu cheia, Claude poate lucra în pagina asta. Nu o arăta nimănui. O cheie nouă o oprește pe cea veche și o lipești din nou în Claude.'),'note'),
    button(tr('Make a new key','Fă o cheie nouă'),()=>{if(!confirm(tr('Make a new key? Claude stops working here until you paste it there.','Fac o cheie nouă? Claude nu mai merge aici până o lipești acolo.')))return;put(KEY,newKey());connect()}),
    button(tr('Turn off','Oprește legătura'),()=>{put(KEY,null);put(ON,null);drop();setState('off');dlg.close();entry()}));
  ui.none=el('p',tr('No robot yet. The ones Claude tests appear here.','Încă niciun robot. Aici apar cei testați de Claude.'),'note');ui.list=el('div');ui.note=el('p','','note');ui.note.setAttribute('role','status');
  ui.off=button(tr('Remove the test from the chart','Scoate testul de pe grafic'),()=>{T.robotTest=null;mark(null)});ui.off.hidden=!T.robotTest;
  b.append(ui.state,ui.again,steps,el('b',tr('Robots made with Claude','Roboți făcuți cu Claude')),ui.none,ui.list,ui.off,ui.note,more,
    el('p',tr('Tests on past prices and Paper only. Claude cannot start a robot or place orders. Leave this page open while you talk to it. The robot and the results pass through ZAFA\'s server on their way to Claude and are not kept there.','Doar teste pe prețuri trecute și Paper. Claude nu poate porni un robot și nu poate da ordine. Lasă pagina deschisă cât vorbești cu el. Robotul și rezultatele trec prin serverul ZAFA spre Claude și nu rămân acolo.'),'note'));
  dlg.append(head,b);document.body.append(dlg);T.dragWindow?.(dlg)}
function open(){put(ON,'1');if(!KEY_OK.test(get(KEY)||''))put(KEY,newKey());entry();if(!dlg)build();drawState();drawList();T.openWindow('aiLink');if(!ws&&state!=='moved')connect()}
// the way in, next to the robot settings, only where the trial is on
function entry(){let b=document.getElementById('aiOpen');if(get(ON)!=='1'){b?.remove();return}if(b)return;b=button(tr('Make a robot with Claude','Fă un robot cu Claude'),open);b.id='aiOpen';document.getElementById('rbHelp')?.before(b)}
const hash=()=>{if(location.hash==='#ai'){root.history.replaceState(null,'',location.pathname+location.search);open()}};addEventListener('hashchange',hash);
root.ZafaAi={open,get state(){return state}};
entry();hash();if(!ws)connect();
})(typeof window!=='undefined'?window:globalThis);
