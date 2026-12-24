// ZAFA Robot: runs one Strategy Builder rule by itself on the PAPER simulator, candle by candle.
// It is given the simulated broker of exec-core.js and nothing else: it has no path to Rithmic, cTrader or any real account.
// Same rules as the backtest (strategy.js): signal at a candle close, entry at the next candle's first price, one position at a time.
(function(root){
'use strict';
const LATE=20000;// a candle that opened longer ago than this is no longer "the next open": the entry is skipped
class Robot{
  constructor({broker,strategy,markets,now=()=>Date.now(),onChange=()=>{}}){this.b=broker;this.S=strategy;this.M=markets;this.now=now;this.onChange=onChange;this.r=null;broker.on((type,d)=>this.event(type,d))}
  get running(){return !!this.r&&!this.r.ended}
  // why the robot cannot start with these settings; null when it can
  refuse({sym,rule,tick,qty,maxLoss}){const m=this.M[sym],b=this.b,e=rule.exit;
    if(!m)return ['noMarket'];if(b.s.lock)return ['locked'];
    if(!(e.sl>0))return ['noStop'];if(e.sl*tick<m.tick-1e-9)return ['stopSmall',m.tick];
    if(!Number.isInteger(qty)||qty<1)return ['qty'];if(b.rules.maxContracts>0&&qty>b.rules.maxContracts)return ['maxQty',b.rules.maxContracts];
    if(!(maxLoss>0))return ['maxLoss'];const risk=e.sl*tick*qty*b.specOf(sym).pointValue+2*b.rules.commission*qty;if(risk>maxLoss)return ['risk',Math.round(risk*100)/100];
    if(b.position(sym).qty||b.working(sym).length)return ['busy'];if(!b.fresh(sym))return ['stale'];return null}
  // s = {key, sym, tick, lastT}: the chart the robot is tied to and its forming candle, which only counts once it has closed
  // a robot from a file: script.bar(candle, context) answers with requests; it sizes itself up to its declared maxQty
  refuseFile(s,{minutes=1,maxQty=1,maxLoss}){const m=this.M[s.sym],b=this.b;if(this.running)return ['running'];if(s.replay)return ['replay'];if(!m)return ['noMarket'];if(b.s.lock)return ['locked'];
    if(s.minutes!==minutes)return ['chartTf',minutes];if(b.rules.maxContracts>0&&maxQty>b.rules.maxContracts)return ['maxQtyFile',[maxQty,b.rules.maxContracts]];if(!(maxLoss>0))return ['maxLoss'];
    if(b.position(s.sym).qty||b.working(s.sym).length)return ['busy'];if(!(s.lastT>0)||!b.fresh(s.sym))return ['stale'];return null}
  startFile(s,{script,name,minutes=1,maxQty=1,maxLoss}){const no=this.refuseFile(s,{minutes,maxQty,maxLoss});if(no)return no;
    this.r={...this.blank(s,maxLoss),script,maxQty,rule:{name,exit:{}},queue:Promise.resolve()};this.onChange();return null}
  blank(s,maxLoss){return {key:s.key,sym:s.sym,tick:s.tick,maxLoss,t0:this.now(),lastT:s.lastT,exitT:0,pos:null,placing:false,realized:0,trades:0,wins:0,tradePnl:0,note:null,ended:null}}
  start(s,{rule,qty,maxLoss}){if(this.running)return ['running'];const r=this.S.cleanRule(rule),no=s.replay?['replay']:!(s.lastT>0)?['stale']:this.refuse({sym:s.sym,rule:r,tick:s.tick,qty,maxLoss});if(no)return no;
    this.r={...this.blank(s,maxLoss),rule:r,qty};this.onChange();return null}
  event(type,d){const r=this.r;if(!this.running)return;
    if(type==='reset'){this.end('reset');return}
    if(type==='lock'&&d){this.end('locked');return}
    if(type!=='fill'||d.sym!==r.sym)return;
    if(r.placing){r.placing=false;r.pos={side:d.side,qty:d.qty,entry:d.price,barT:r.lastT};r.tradePnl=-d.fee;r.realized-=d.fee;this.onChange();return}
    const left=this.b.position(r.sym).qty;
    // a fill that is neither the robot's entry nor its exit: the user trades this market by hand, so the robot lets go of it
    if(!r.pos||left){if(r.pos)r.realized+=d.pnl-d.fee;r.pos=null;this.end('manual');return}
    r.realized+=d.pnl-d.fee;r.tradePnl+=d.pnl-d.fee;r.trades++;if(r.tradePnl>0)r.wins++;r.pos=null;r.exitT=r.lastT;r.note=null;this.onChange()}
  pnl(){const r=this.r;return r?r.realized+(this.running&&r.pos?this.b.unrealized(r.sym):0):0}
  end(why){const r=this.r;r.final=Math.round(this.pnl()*100)/100;r.ended={why,t:this.now(),left:!!this.b.position(r.sym).qty};this.onChange()}
  stop(why='user'){if(!this.running)return;const r=this.r;if(r.pos)this.b.flatten(r.sym,'Robot');if(this.running)this.end(why)}
  // call it often (every trade and on a timer): s as in start() plus {replay, sessionOver, bars()}
  step(s){const r=this.r;if(!this.running)return;
    if(s.replay){this.stop('replay');return}if(s.key!==r.key){this.stop('chart');return}
    if(this.pnl()<=-r.maxLoss){this.stop('loss');return}
    // futures trade without a pause for hours, so silence means a closed market or a lost connection: do not sit in the position
    if(r.pos&&s.quietMs&&this.now()-this.b.market[r.sym].t>s.quietMs){this.stop('quiet');return}
    // a file robot is always taken out before its market closes, on short holiday sessions too (it may be waiting for a candle that never comes)
    const over=r.script?(r.pos||s.lastT>r.lastT?r.over=!!s.closing:r.over):r.rule.exit.sessionEnd&&s.sessionOver;if(over&&r.pos)this.b.flatten(r.sym,'Session end');
    if(!this.running||!(s.lastT>r.lastT))return;
    if(r.script){const from=r.lastT;r.lastT=s.lastT;this.feed(r,s.bars().filter(b=>!b.empty&&b.t>=from&&b.t<s.lastT),s.lastT);return}
    const B=s.bars(),n=B.length-1;if(n<1||B[n].t!==s.lastT)return;
    if(r.pos&&r.rule.exit.maxBars){const i=B.findIndex(b=>b.t===r.pos.barT);if(i<0||n-i>=r.rule.exit.maxBars)this.b.flatten(r.sym,'Time')}
    if(!this.running)return;r.lastT=s.lastT;
    if(r.pos||over||B[n-1].t<=r.exitT)return;
    if(this.S.signals(B,r.rule,{tick:r.tick}).at(-1)!==n-1)return;
    if(this.now()-s.lastT>LATE){r.note=['late'];this.onChange();return}
    this.enter({side:r.rule.side==='long'?'buy':'sell',qty:r.qty,stop:r.rule.exit.sl*r.tick,target:r.rule.exit.tp*r.tick})}
  // closed candles go to the file one by one; only the answer to the newest one may open a trade
  feed(r,B,openT){r.queue=r.queue.then(async()=>{for(const b of B){if(this.r!==r||!this.running)return;const p=r.pos,a=await r.script.bar(b,{position:p?{side:p.side,qty:p.qty,entry:p.entry,open:this.b.unrealized(r.sym)}:null,account:this.account()});
      if(this.r!==r||!this.running)return;r.note=a.note?['file',a.note]:null;if(a.bad){r.err=a.bad;this.stop('file');return}
      for(const x of a.acts){if(!this.running)return;if(x.do==='exit'){if(r.pos)this.b.flatten(r.sym,'Robot')}else if(b===B.at(-1)&&!r.pos)this.request(x,openT)}this.onChange()}}).catch(e=>{if(this.r===r&&this.running){r.err=String(e?.message||e);this.stop('file')}})}
  account(){const b=this.b;return {balance:b.s.balance,dayPnl:b.dayPnL(),robotPnl:this.r?this.r.realized:0}}
  // whatever the file asks for is untrusted: whole contracts up to its limit, always with a stop loss
  request(x,openT){const r=this.r,qty=Number(x.qty),stop=Number(x.stop),target=Number(x.target)||0;if(r.over){r.note=['closing'];return}
    if(this.now()-openT>LATE){r.note=['late'];return}if(!Number.isInteger(qty)||qty<1||qty>r.maxQty){r.note=['badQty'];return}if(!(stop>0)||!Number.isFinite(stop)||!(target>=0)){r.note=['noStop'];return}
    const step=this.M[r.sym].tick,snap=d=>Math.max(1,Math.round(d/step))*step;this.enter({side:x.do==='buy'?'buy':'sell',qty,stop:snap(stop),target:target?snap(target):0})}
  enter({side,qty,stop,target}){const r=this.r,b=this.b;if(b.position(r.sym).qty||b.working(r.sym).length){r.note=['busy'];this.onChange();return}
    const k=b.market[r.sym]||{},long=side==='buy',dir=long?1:-1,p=(long?k.ask||k.last:k.bid||k.last)+dir*b.rules.slippageTicks*this.M[r.sym].tick;
    r.placing=true;const x=b.place({sym:r.sym,side,type:'market',qty,sl:p-dir*stop,tp:target?p+dir*target:undefined,reason:'Robot'});r.placing=false;
    if(!x.ok&&this.running){r.note=['refused',x.error];this.onChange()}else if(this.running&&r.pos)r.note=null}
}
// Rithmic may stamp a history candle with its start or its end. Compare with the same minutes built from single trades and
// return the shift in ms with clearly the smaller difference in highs and lows, or null when that cannot be told. rows [{t,h,l}], ticks [[t,price]] in time order.
function align(rows,ticks,step=60000){const m=new Map();for(const [t,p] of ticks){const k=t-t%step,b=m.get(k);if(!b)m.set(k,[p,p]);else{if(p>b[0])b[0]=p;if(p<b[1])b[1]=p}}
  const keys=[...m.keys()].slice(1,-1),by=new Map(rows.map(r=>[r.t,r]));
  const [a,b]=[0,-step].map(shift=>{let n=0,e=0;for(const k of keys){const r=by.get(k-shift),v=m.get(k);if(r){n++;e+=Math.abs(r.h-v[0])+Math.abs(r.l-v[1])}}return n>=5?e/n:Infinity});
  return a<b*.6?0:b<a*.6?-step:null}
// New York minute at which US index futures stop trading on a date (17:00 on a normal day). Computed from the usual US rules, not from an exchange feed:
// 13:15 on short days, 13:00 on holidays with a half session, 9:15 on Good Friday. A one-off change is caught by quietMs above.
function closeMinute(y,mo,d){const wd=(m,x)=>new Date(Date.UTC(y,m-1,x)).getUTCDay(),w=wd(mo,d),nth=(m,day,n)=>1+(day-wd(m,1)+7)%7+(n-1)*7,is=(m,x)=>mo===m&&d===x;
  const observed=(m,x)=>{const v=wd(m,x);return is(m,v===6?x-1:v===0?x+1:x)},thanks=nth(11,4,4);
  if(is(11,thanks+1)||is(12,24)&&w>0&&w<5||is(7,3)&&w>0&&w<5)return 795;
  if(is(1,nth(1,1,3))||is(2,nth(2,1,3))||mo===5&&w===1&&d>24||observed(6,19)||observed(7,4)||is(9,nth(9,1,1))||is(11,thanks))return 780;
  const a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,q=h+l-7*Math.floor((a+11*h+22*l)/451)+114;
  const gf=new Date(Date.UTC(y,Math.floor(q/31)-1,q%31+1-2));return is(gf.getUTCMonth()+1,gf.getUTCDate())?555:1020}
const api={Robot,LATE,align,closeMinute};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ZafaRobotCore=api;

// ------------------------------------------------------------------ page: settings in the Strategy Builder and a small bar over the chart
if(typeof document==='undefined')return;
const T=root.ZafaTerminal,Z=root.ZafaTrade,X=root.ZafaExec,S=root.ZafaStrategy,$=id=>document.getElementById(id);
if(!T||T.pane||!Z?.paper||!X||!S||!$('rbStart'))return;
const tr=(en,ro)=>root.ZafaI18n?root.ZafaI18n.tr(en,ro):en,KEY='zafa-robot-v1';
let cfg={};try{cfg=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch{}};
const usd=v=>(v<0?'−':v>0?'+':'')+Math.abs(v).toFixed(2)+' $';
const TEXT={
  noMarket:()=>tr('The Paper simulator does not know this market.','Simulatorul Paper nu cunoaște piața asta.'),
  locked:()=>tr('Paper trading is locked by your loss rules.','Contul Paper e blocat de regulile tale de pierdere.'),
  noStop:()=>tr('Set a stop loss first. The robot does not run without one.','Pune întâi un stop loss. Robotul nu pornește fără el.'),
  stopSmall:v=>tr('The stop loss is smaller than one price step here ('+v+'). Make it larger.','Stop loss-ul e mai mic decât un pas de preț aici ('+v+'). Mărește-l.'),
  qty:()=>tr('Contracts must be a whole number, at least 1.','Contractele trebuie să fie un număr întreg, minim 1.'),
  maxQty:v=>tr('Your Paper rules allow at most '+v+' contracts.','Regulile tale Paper permit cel mult '+v+' contracte.'),
  maxLoss:()=>tr('Set the loss that stops the robot.','Pune pierderea la care se oprește robotul.'),
  risk:v=>tr('One stop loss costs '+v+' $, more than the robot may lose. Raise the limit or make the stop smaller.','Un stop loss costă '+v+' $, mai mult decât are voie să piardă robotul. Mărește limita sau micșorează stopul.'),
  busy:()=>tr('Paper already has a position or an order on this market. Close it first.','Paper are deja o poziție sau un ordin pe piața asta. Închide-l întâi.'),
  stale:()=>tr('Waiting for live prices. Try again in a moment.','Aștept prețuri live. Încearcă din nou imediat.'),
  replay:()=>tr('The robot runs on live prices only, not in Replay.','Robotul merge doar pe prețuri live, nu în Replay.'),
  running:()=>tr('The robot is already running.','Robotul merge deja.'),
  otherTab:()=>tr('The robot already runs in another ZAFA tab.','Robotul merge deja în alt tab ZAFA.'),
  chartTf:v=>tr('This robot needs the '+v+' minute time chart.','Robotul ăsta are nevoie de graficul de '+v+(v===1?' minut.':' minute.')),
  maxQtyFile:v=>tr('This robot may use up to '+v[0]+' contracts, but your Paper rules allow '+v[1]+'. Raise "Max contracts" in the Trade panel.','Robotul ăsta poate folosi până la '+v[0]+' contracte, dar regulile tale Paper permit '+v[1]+'. Mărește „Max contracte” în panoul Trade.'),
  align:()=>tr('Could not check the Rithmic history against live trades yet. Try again in a few minutes.','Încă nu pot verifica istoricul Rithmic cu tranzacțiile live. Încearcă din nou în câteva minute.'),
  file:v=>v,badQty:()=>tr('Refused: the robot asked for a wrong number of contracts.','Refuzat: robotul a cerut un număr greșit de contracte.'),
  closing:()=>tr('The market is about to close: no new trades.','Piața se închide imediat: fără tranzacții noi.'),
  late:()=>tr('Skipped a signal: prices came too late.','Am sărit un semnal: prețurile au venit prea târziu.'),
  refused:e=>tr('Paper refused the order: ','Paper a refuzat ordinul: ')+(root.ZafaTrade.say?.(e)??e)};
const ENDED={user:()=>tr('Stopped by you','Oprit de tine'),loss:()=>tr('Stopped: loss limit reached','Oprit: limita de pierdere atinsă'),chart:()=>tr('Stopped: the chart was changed','Oprit: graficul a fost schimbat'),
  replay:()=>tr('Stopped: Replay started','Oprit: a pornit Replay'),locked:()=>tr('Stopped: Paper is locked','Oprit: contul Paper e blocat'),reset:()=>tr('Stopped: Paper was reset','Oprit: contul Paper a fost resetat'),
  quiet:()=>tr('Stopped: no prices for 5 minutes, position closed at the last price','Oprit: fără prețuri de 5 minute, poziția închisă la ultimul preț'),
  file:()=>tr('Stopped: ','Oprit: ')+(bot.r?.err||'').slice(0,140),
  manual:()=>tr('Stopped: you traded this market yourself','Oprit: ai tranzacționat tu pe piața asta')};
const say=a=>TEXT[a[0]](a[1]);
const bar=document.createElement('div');bar.id='zafaRobot';bar.hidden=true;bar.setAttribute('role','status');
bar.innerHTML='<i></i><span><b></b><small></small></span><button type="button"></button>';document.body.append(bar);
const [dot,name,info,btn]=['i','b','small','button'].map(q=>bar.querySelector(q));
let release=null,starting=false,left=null,box=null;
const put=(e,v)=>{if(e.textContent!==v)e.textContent=v};
const bot=new Robot({broker:Z.paper,strategy:S,markets:X.MARKETS,onChange:()=>{if(!bot.running){release?.();release=null;box?.close();box=null;if(cfg.run){cfg.run=null;save()}}draw()}});
function draw(){const r=bot.r,on=bot.running;bar.hidden=!r&&!left;bar.classList.toggle('on',on);
  if(r){const p=on?bot.pnl():r.final,money=usd(Math.round(p*100)/100),n=r.trades+' '+(r.trades===1?tr('trade','tranzacție'):tr('trades','tranzacții'));
    put(name,(on?'Robot · Paper · ':'')+(on?r.rule.name:ENDED[r.ended.why]()));
    put(info,money+' · '+n+(on?' · '+(r.note?say(r.note):r.pos?(r.pos.side==='buy'?'BUY ':'SELL ')+r.pos.qty+' @ '+r.pos.entry:tr('waiting for a signal','așteaptă un semnal')):r.ended.left?' · '+tr('the position is still open in Paper','poziția e încă deschisă în Paper'):''));
    info.className=p>0?'up':p<0?'down':''}
  else if(left){put(name,tr('The robot stopped when the page closed','Robotul s-a oprit când s-a închis pagina'));put(info,left)}
  put(btn,on?'Stop':'×');btn.setAttribute('aria-label',on?tr('Stop the robot and close its position','Oprește robotul și închide-i poziția'):tr('Close this message','Închide mesajul'));
  put($('rbStart'),on?tr('Stop the robot','Oprește robotul'):tr('Start the robot on Paper','Pornește robotul pe Paper'));$('rbStart').classList.toggle('on',on);
  for(const id of ['rbQty','rbLoss','rbSrc','rbFile','rbData'])$(id).disabled=on;for(const e of $('rbParams').querySelectorAll('input'))e.disabled=on}
btn.onclick=()=>{if(bot.running)bot.stop();else{bot.r=null;left=null;draw()}};
let hold=0;const note=(v,ms=0)=>{hold=Date.now()+ms;put($('rbNote'),v)};
function hint(){const m=T.robotChart(),sp=X.MARKETS[m.sym]&&Z.paper.specOf(m.sym);if(bot.running)note(tr('It trades the rules it was started with. Changes above apply at the next start.','Merge pe regulile cu care a pornit. Schimbările de mai sus se aplică la următoarea pornire.'));
  else if(fileMode()){const k=file.meta;note((k.market&&k.market!==m.sym?tr('Made for ','Făcut pentru ')+k.market.replace(/^rt:/,'')+tr('. On this market its results mean nothing. ','. Pe piața asta rezultatele lui nu spun nimic. '):'')+tr('The file stays in this browser and runs isolated: it cannot see your accounts or passwords. Simulated money only.','Fișierul rămâne în browserul ăsta și rulează izolat: nu vede conturile sau parolele tale. Doar bani simulați.'))}
  else if(sp){const c=T.robotRule(),e=Math.round(c.exit.sl*m.tick*sp.pointValue*(Number($('rbQty').value)||0)*100)/100;note(tr('Simulated money only. One stop loss costs about ','Doar bani simulați. Un stop loss costă cam ')+e+' $ ('+sp.label+').')}
  else note(TEXT.noMarket())}
// one robot per browser: two tabs would trade the same Paper account twice
const claim=()=>navigator.locks?new Promise(done=>{navigator.locks.request('zafa-robot',{ifAvailable:true},k=>{if(!k){done(false);return}return new Promise(r=>{release=r;done(true)})}).catch(()=>done(false))}):Promise.resolve(true);
// ---- robots from a file: the code runs in robot-box.html (sandboxed), this page only exchanges messages with it
const CODE='zafa-robot-file-v1';let file=null;try{file=JSON.parse(localStorage.getItem(CODE))}catch{}if(!file?.meta||typeof file.code!=='string')file=null;
const saveFile=()=>{try{if(file)localStorage.setItem(CODE,JSON.stringify(file));else localStorage.removeItem(CODE);return true}catch{return false}};
class Box{
  // keep(store): called with what the robot wants to remember; a test passes nothing, so it never touches the saved robot
  constructor(code,keep){this.keep=keep;this.wait=null;this.frame=document.createElement('iframe');this.frame.setAttribute('sandbox','allow-scripts');this.frame.hidden=true;this.frame.src='./robot-box.html';this.code=code;
    this.on=e=>{if(e.source!==this.frame.contentWindow)return;const d=e.data||{};if(d.type==='box'){this.frame.contentWindow.postMessage({type:'code',code},'*');return}const w=this.wait;if(!w)return;this.wait=null;clearTimeout(w.timer);if(d.type==='error')w.no(Error(String(d.error).slice(0,200)));else if(d.type===w.type)w.yes(d);else w.no(Error('Unexpected answer from the robot.'))};
    addEventListener('message',this.on)}
  ask(msg,type,ms){return new Promise((yes,no)=>{if(!this.frame)return no(Error('The robot is closed.'));this.wait={type,yes,no,timer:setTimeout(()=>{this.wait=null;this.close();no(Error(tr('The robot file did not answer in time.','Fișierul robotului nu a răspuns la timp.')))},ms)};if(msg)this.frame.contentWindow.postMessage(msg,'*');else document.body.append(this.frame)})}
  answer(d){let st={};try{st=JSON.parse(d.store)||{}}catch{}if(d.store?.length<300000)this.keep?.(st);return {acts:Array.isArray(d.acts)?d.acts.slice(0,4).map(a=>Object(a)):[],note:String(d.note||'').slice(0,120),bad:String(d.bad||'').slice(0,160)}}
  async load(){return cleanMeta(JSON.parse((await this.ask(null,'ready',8000)).meta))}
  async warm(x){return this.answer(await this.ask({type:'warm',...x},'reply',30000))}
  async bar(bar,c){return this.answer(await this.ask({type:'bar',bar,...c},'reply',5000))}
  close(){removeEventListener('message',this.on);this.frame?.remove();this.frame=null;if(this.wait){clearTimeout(this.wait.timer);this.wait.no(Error('closed'));this.wait=null}}}
function cleanMeta(m){const int=(v,lo,hi,d)=>{v=Math.round(Number(v));return v>=lo&&v<=hi?v:d},params={};
  for(const [k,v] of Object.entries(m.params&&typeof m.params==='object'?m.params:{}).slice(0,60))if(typeof v==='boolean'||Number.isFinite(v))params[k.slice(0,60)]=v;
  return {name:String(m.name||'Robot').slice(0,60),market:m.market?String(m.market).slice(0,40):'',minutes:int(m.minutes,1,1440,1),days:int(m.days,1,20,2),maxQty:int(m.maxQty,1,1000,1),lossLimit:int(m.lossLimit,1,1e6,0),dataFile:m.dataFile?String(m.dataFile).slice(0,60):'',params}}
const fileMode=()=>$('rbSrc').value==='file'&&!!file;
function paint(){const f=fileMode(),opt=$('rbSrc').querySelector('[value=file]');opt.disabled=!file;put(opt,file?file.meta.name:tr('A robot from a file','Un robot din fișier'));
  $('rbQtyBox').hidden=f;$('rbDrop').hidden=!f;$('rbDataBox').hidden=!f||!file.meta.dataFile;$('rbParamBox').hidden=!f||!Object.keys(file.meta.params).length;$('rbParams').textContent='';
  if(f){put($('rbDataName'),file.meta.dataFile+(file.data?tr(' (loaded)',' (încărcat)'):''));for(const [k,v] of Object.entries(file.meta.params)){const l=document.createElement('label'),i=document.createElement('input'),now=file.params[k]??v;l.textContent=k;if(typeof v==='boolean'){i.type='checkbox';i.checked=now}else{i.type='number';i.step='any';i.value=now}i.onchange=()=>{file.params[k]=typeof v==='boolean'?i.checked:Number.isFinite(i.valueAsNumber)?i.valueAsNumber:v;saveFile()};l.append(i);$('rbParams').append(l)}}
  hint();draw()}
$('rbSrc').onchange=()=>{cfg.src=$('rbSrc').value;save();if(fileMode()&&file.meta.lossLimit)$('rbLoss').value=file.maxLoss||file.meta.lossLimit;paint()};
async function loadCode(text,params={}){if(bot.running||starting)return false;let b=null;try{const code=await text();b=new Box(code);const meta=await b.load(),same=file?.meta.name===meta.name;
    file={code,meta,params:same?Object.fromEntries(Object.entries(file.params).filter(([k,v])=>typeof v===typeof meta.params[k])):{},store:same?file.store:{},data:same?file.data:'',maxLoss:same?file.maxLoss:0};for(const [k,v] of Object.entries(params))if(typeof v===typeof meta.params[k])file.params[k]=v;const kept=saveFile();$('rbSrc').querySelector('[value=file]').disabled=false;$('rbSrc').value='file';$('rbSrc').onchange();
    if(!kept)note(tr('Loaded, but this browser refused to remember it.','Încărcat, dar browserul nu l-a putut memora.'),9000);return true}
  catch(e){note(tr('This file cannot be used: ','Fișierul nu poate fi folosit: ')+e.message,12000);return false}finally{b?.close()}}
$('rbFile').onchange=()=>{const f=$('rbFile').files[0];$('rbFile').value='';if(f)loadCode(async()=>{if(f.size>300000)throw Error(tr('The file is too large.','Fișierul e prea mare.'));return f.text()})};
$('rbData').onchange=async()=>{const f=$('rbData').files[0];$('rbData').value='';if(!f||!file)return;if(f.size>1e6){note(tr('The file is too large.','Fișierul e prea mare.'),9000);return}file.data=await f.text();saveFile();paint()};
$('rbDrop').onclick=()=>{if(bot.running||!confirm(tr('Remove this robot and its saved data from the browser?','Scot robotul și datele lui din browser?')))return;file=null;saveFile();$('rbSrc').value='rules';$('rbSrc').onchange()};
async function startFile(maxLoss){const s=T.robotChart(),k=file.meta,sp=Z.paper.specOf(s.sym);note(tr('Loading the history the robot needs…','Încarc istoricul de care are nevoie robotul…'),60000);
  const no=bot.refuseFile(s,{...k,maxLoss});if(no)return no;
  const h=await T.robotHistory(k.days);let shift=0;if(h.ticks){shift=align(h.rows,h.ticks,k.minutes*60000);if(shift===null)return ['align']}
  const mine=file,b=new Box(file.code,st=>{if(file===mine){file.store=st;saveFile()}});try{await b.load();const a=await b.warm({params:{...k.params,...file.params},store:file.store,data:file.data,market:{symbol:s.sym,tick:X.MARKETS[s.sym].tick,pointValue:sp.pointValue},account:{balance:Z.paper.s.balance,dayPnl:Z.paper.dayPnL(),robotPnl:0},
      bars:h.rows.map(r=>({t:r.t+shift,o:r.o,h:r.h,l:r.l,c:r.c,v:r.v})).filter(r=>r.t<s.lastT)});if(a.bad)throw Error(a.bad);
    const now=T.robotChart();if(now.key!==s.key)throw Error(tr('the chart was changed','graficul a fost schimbat'));
    // candles that closed while the history loaded are sent to the robot first
    const bad=bot.startFile({...now,lastT:s.lastT},{...k,maxLoss,script:b});if(bad){b.close();return bad}box=b;if(a.note)bot.r.note=['file',a.note];file.maxLoss=maxLoss;saveFile();return null}
  catch(e){b.close();return ['file',e.message]}}
$('rbStart').onclick=async()=>{if(bot.running){bot.stop();hint();return}if(starting)return;starting=true;
  try{const qty=Number($('rbQty').value),maxLoss=Number($('rbLoss').value);if(!await claim()){note(TEXT.otherTab(),9000);return}
    const no=fileMode()?await startFile(maxLoss):bot.start(T.robotChart(),{rule:T.robotRule(),qty,maxLoss});if(no){release?.();release=null;note(say(no),9000);return}
    left=null;cfg={...cfg,...(fileMode()?{}:{qty,maxLoss}),run:{sym:bot.r.sym,t:Date.now()}};save();$('stratSettings').close();hold=0;hint();draw()}
  catch(e){release?.();release=null;note(String(e?.message||e).slice(0,160),9000)}
  finally{starting=false}};
const step=()=>{if(bot.running)try{bot.step(T.robotChart())}catch(e){console.error('Robot',e);bot.stop()}};
root.ZafaRobot={poke:step,get running(){return bot.running||starting},Box,load:(code,params)=>loadCode(async()=>code,params),get fileName(){return file?.meta.name||''}};
setInterval(()=>{step();if(bot.running)draw()},250);
setInterval(()=>{if($('stratSettings').open&&Date.now()>hold)hint()},1500);
$('rbQty').value=cfg.qty>0?cfg.qty:1;$('rbLoss').value=cfg.maxLoss>0?cfg.maxLoss:200;
if(cfg.src==='file'&&file)$('rbSrc').value='file';if(fileMode()&&file.meta.lossLimit)$('rbLoss').value=file.maxLoss||file.meta.lossLimit;paint();
addEventListener('beforeunload',e=>{if(bot.running)e.preventDefault()});
if(cfg.run){const open=Z.paper.position(cfg.run.sym).qty;left=open?tr('Its position is still open in Paper. Check it in the Trade panel.','Poziția lui e încă deschisă în Paper. Verific-o în panoul Trade.'):tr('No position is open.','Nu are nicio poziție deschisă.');cfg.run=null;save()}
draw();
})(typeof window!=='undefined'?window:globalThis);
