// Timeframes of any size, and the chart as a picture or a link. Windows and buttons only: the chart itself is terminal.js, the bars studies.js.
(()=>{'use strict';
const $=id=>document.getElementById(id),T=()=>window.ZafaTerminal,S=window.ZafaStudies,tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
if(!T()||!S||!$('tfGroup'))return;
const el=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e};
const button=(cls,text,run)=>{const b=el('button',{type:'button',class:cls},text);b.onclick=run;return b};
function panel(id,title){const d=el('dialog',{id,class:'indicator-window ct-window','aria-label':title}),head=el('div',{class:'window-head'}),body=el('div',{class:'window-body'}),x=button('','×',()=>d.close());
  x.setAttribute('aria-label',tr('Close','Închide'));x.dataset.windowClose=id;head.append(el('strong',{},title),x);d.append(head,body);document.body.append(d);T().dragWindow(d);return body}

// ---- timeframes the user adds; at most four, kept in this browser
const KEY='zafa-tf-v1',FIXED=[...S.STANDARD,S.WEEK];
let own=[];try{own=(JSON.parse(localStorage.getItem(KEY)||'[]')||[]).filter(p=>T().tfOk(p)&&!FIXED.includes(p)).slice(0,4)}catch{own=[]}
const group=$('tfGroup'),plus=button('ct-plus','+',()=>openTf());plus.title=tr('Another timeframe','Alt timeframe');plus.setAttribute('aria-label',plus.title);
// the chart may already be on a size that is not in the list (a saved layout, a link): it gets a button too
function drawOwn(){const now=T().period,list=[...new Set([...own,...(now&&!FIXED.includes(now)?[now]:[])])].sort((a,b)=>a-b);
  group.querySelectorAll('[data-own]').forEach(b=>b.remove());
  for(const p of list){const b=el('button',{type:'button','data-tf':p,'data-own':'','aria-pressed':String(now===p)},T().tfText(p));group.insertBefore(b,[...group.querySelectorAll('[data-tf]')].find(x=>Number(x.dataset.tf)>p)||plus)}}
{const last=[...group.querySelectorAll('[data-tf]')].at(-1);last.after(plus)}
drawOwn();let shown=T().period;setInterval(()=>{if(T().period!==shown){shown=T().period;drawOwn()}},300);
let tf=null;
function openTf(){if(!tf){const body=panel('tfDialog',tr('Another timeframe','Alt timeframe')),row=el('div',{class:'ct-row'});
    tf={n:el('input',{type:'number',min:1,step:1,value:45,inputmode:'numeric','aria-label':tr('How many','Cât')}),unit:el('select',{'aria-label':tr('Unit','Unitate')}),msg:el('p',{class:'note',role:'status'}),list:el('div',{class:'ct-list'})};
    for(const [v,t]of [[1,tr('minutes','minute')],[60,tr('hours','ore')],[1440,tr('days','zile')],[10080,tr('weeks','săptămâni')]])tf.unit.append(el('option',{value:v},t));
    row.append(tf.n,tf.unit,button('ct-main',tr('Show','Arată'),addTf));body.append(row,tf.msg,tf.list);tf.n.addEventListener('keydown',e=>{if(e.key==='Enter')addTf()})}
  tf.msg.textContent=tr('For example 2, 10 or 45 minutes, 2 hours, 1 week.','De exemplu 2, 10 sau 45 de minute, 2 ore, o săptămână.');listTf();T().openWindow('tfDialog');tf.n.select()}
function listTf(){tf.list.textContent='';for(const p of own){const c=el('span',{class:'ct-chip'}),x=button('','×',()=>{own=own.filter(v=>v!==p);save();if(T().period===p)T().setTf(S.sourceTf(p));drawOwn();listTf()});x.setAttribute('aria-label',tr('Remove ','Elimină ')+T().tfText(p));c.append(button('',T().tfText(p),()=>T().setTf(p)),x);tf.list.append(c)}}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(own))}catch{}};
function addTf(){const p=Number(tf.n.value)*Number(tf.unit.value);
  if(!T().tfOk(p)){const near=S.nearTf(p).map(v=>T().tfText(v));tf.msg.textContent=tr('This size does not divide a day evenly. Closest: ','Mărimea asta nu împarte exact o zi. Cele mai apropiate: ')+near.join(tr(' or ',' sau '))+'.';return}
  if(!FIXED.includes(p)&&!own.includes(p)){if(own.length>=4){tf.msg.textContent=tr('You already keep four. Remove one below first.','Ai deja patru salvate. Elimină întâi una de mai jos.');return}own=[...own,p].sort((a,b)=>a-b);save()}
  T().setTf(p);drawOwn();listTf();$('tfDialog').close()}

// ---- picture and link
const label=()=>String(T().symbol).replace(/^(rt|ct|us|td|xyz):/,''),source=()=>{const s=String(T().symbol);return s.startsWith('rt:')?'Rithmic':s.startsWith('ct:')?'cTrader':s.startsWith('td:')?'Twelve Data':s.startsWith('us:')?'Alpaca':/USDT$/.test(s)?'Binance':'Hyperliquid'};
function picture(){const c=$('chart'),k=c.width/Math.max(1,c.clientWidth),h=Math.round(46*k),out=el('canvas'),x=out.getContext('2d'),bg=document.documentElement.classList.contains('zen-light')?'#FFFFFF':getComputedStyle(document.body).getPropertyValue('--z-bg').trim()||'#0f121b';
  out.width=c.width;out.height=c.height+h;x.fillStyle=bg;x.fillRect(0,0,out.width,out.height);x.drawImage(c,0,h);x.textBaseline='middle';
  const light=(()=>{const d=x.getImageData(0,0,1,1).data;return d[0]+d[1]+d[2]>380})(),ink=light?'#141a26':'#f3f6fb',soft=light?'#5a6475':'#93a0b4',put=(s,px,align,color,size,bold)=>{x.font=(bold?'700 ':'500 ')+Math.round(size*k)+'px Manrope,system-ui,sans-serif';x.textAlign=align;x.fillStyle=color;x.fillText(s,px,h/2);return x.measureText(s).width};
  const small=c.clientWidth<620,last=T().last();let at=14*k;at+=put(label(),at,'left',ink,17,true)+10*k;at+=put(T().chartLabel,at,'left',soft,13,true)+12*k;if(last)put(last.p.toFixed(Math.min(8,T().digits??2)),at,'left',ink,14,true);
  const when=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Bucharest',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(T().replayClock??Date.now());
  put(small?'zafaterminal.com':(T().replay?'REPLAY · ':'')+when+' RO · '+tr('Data: ','Date: ')+source()+' · zafaterminal.com',out.width-14*k,'right',soft,12,false);return out}
// the market, the timeframe and the indicators: nothing about orders, accounts or drawings
function link(){const ind=T().shareable();return 'https://zafaterminal.com/terminal#go='+[T().symbol,T().period||'',ind.join('.')].join(',').replace(/,+$/,'')}
const toBlob=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('no picture')),'image/png'));
let sh=null;
function openShare(){if(!sh){const body=panel('shareDialog',tr('Share the chart','Trimite graficul')),row=el('div',{class:'ct-row'});sh={view:el('div',{class:'ct-view'}),url:el('input',{type:'text',readonly:'','aria-label':tr('Chart link','Linkul graficului')}),msg:el('p',{class:'note',role:'status'}),shot:null};
    const say=t=>sh.msg.textContent=t;
    const copy=button('ct-main',tr('Copy picture','Copiază poza'),async()=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':toBlob(sh.shot)})]);say(tr('Picture copied.','Poza e copiată.'))}catch{say(tr('This browser did not allow copying. Use Download.','Browserul nu a permis copierea. Folosește Descarcă.'))}});
    const down=button('',tr('Download','Descarcă'),async()=>{const u=URL.createObjectURL(await toBlob(sh.shot)),a=el('a',{href:u,download:'ZAFA-'+label().replace(/[^A-Za-z0-9]+/g,'')+'-'+T().chartLabel.replace(/[^A-Za-z0-9]+/g,'')+'.png'});a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)});
    const lk=button('',tr('Copy link','Copiază linkul'),async()=>{sh.url.select();try{await navigator.clipboard.writeText(sh.url.value);say(tr('Link copied.','Linkul e copiat.'))}catch{say(tr('Select the link and copy it.','Selectează linkul și copiază-l.'))}});
    row.append(copy,down,lk);body.append(sh.view,row,sh.url,sh.msg)}
  sh.shot=picture();sh.view.textContent='';sh.view.append(sh.shot);sh.url.value=link();
  sh.msg.textContent=tr('The link opens this market, timeframe and indicators. The picture shows the chart as you see it, positions and orders included.','Linkul deschide piața, timeframe-ul și indicatorii. Poza arată graficul așa cum îl vezi, cu tot cu poziții și ordine.');T().openWindow('shareDialog')}
window.ZafaChartTools={share:openShare,timeframe:openTf,link,picture};
})();
