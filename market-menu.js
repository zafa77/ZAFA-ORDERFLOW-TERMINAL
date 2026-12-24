// ZAFA market menu: the instrument button in the platform header opens one list with search, favourites and live prices.
// It replaces the separate Watchlist window. The page's own #marketSelect stays the source of the list and of every switch.
(()=>{'use strict';
const $=id=>document.getElementById(id),T=()=>window.ZafaTerminal,Z=()=>window.ZafaTrade,L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const FAV='zafa-fav-v1',PIN='zafa-market-pin-v1',WATCH='zafa-watch-v1',connects=v=>v.startsWith('connect:');
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const plain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const phone=matchMedia('(max-width:760px)'),wide=matchMedia('(min-width:1100px)');
let sel=null,btn=null,box=null,find=null,list=null,note=null,pinB=null,pinned=false,active=-1,timer=null,rows=[];

// ---- favourites; the futures among them are also the ones that get live Rithmic prices (they were the old Watchlist)
let favs=(()=>{const v=read(FAV);if(Array.isArray(v))return v.filter(x=>typeof x==='string');const w=read(WATCH),old=Array.isArray(w)?w:document.querySelector('meta[name="zafa-bridge"]')?['NQ','MNQ','ES','MES','GC','CL']:[];return old.map(r=>'rt:'+r)})();
function star(v){const on=!favs.includes(v);favs=on?[...favs,v]:favs.filter(x=>x!==v);save(FAV,favs);if(v.startsWith('rt:'))Z()?.watch?.set(v.slice(3),on);draw();list.querySelector('[data-star="'+CSS.escape(v)+'"]')?.focus()}

// ---- Hyperliquid prices for every listed market, over one socket that lives only while the list is open
const hl=new Map();let sock=null,again=null,wait=3000;
const isHL=v=>v.startsWith('xyz:')||v==='BTC'||v==='ETH'||v==='SOL';
function feed(on){clearTimeout(again);if(!on){const s=sock;sock=null;s?.close();hl.clear();return}if(sock)return;
  const coins=[...sel.options].map(o=>o.value).filter(isHL);if(!coins.length)return;
  const s=sock=new WebSocket('wss://api.hyperliquid.xyz/ws');
  s.onopen=()=>{for(const coin of coins)s.send(JSON.stringify({method:'subscribe',subscription:{type:'activeAssetCtx',coin}}))};
  s.onmessage=e=>{if(sock!==s)return;let m;try{m=JSON.parse(e.data)}catch{return}if(m.channel!=='activeAssetCtx'||!m.data?.ctx)return;const c=m.data.ctx,p=Number(c.midPx??c.markPx),y=Number(c.prevDayPx);if(p>0){wait=3000;hl.set(m.data.coin,{p,pct:y>0?(p/y-1)*100:null})}};
  s.onclose=()=>{if(sock!==s)return;sock=null;hl.clear();again=setTimeout(()=>feed(true),wait);wait=Math.min(30000,wait*2)}}
const digits=p=>p>=1000?1:p>=10?2:4,sign=n=>n>0?'+':n<0?'−':'';
function quote(v){const cur=T()?.symbol===v?T().last()?.p:null;
  if(isHL(v)){const q=hl.get(v),p=cur>0?cur:q?.p;return {px:p>0?p.toLocaleString('en-US',{minimumFractionDigits:digits(p),maximumFractionDigits:digits(p)}):'',ch:q?.pct??null,unit:'%'}}
  if(v.startsWith('rt:')){const q=Z()?.watch?.get(v.slice(3));return {px:q?.last>0?q.last.toFixed(q.decimals):'',ch:q?.ticks??null,unit:' t'}}
  return {px:cur>0?cur.toLocaleString('en-US',{maximumFractionDigits:T().digits??2}):'',ch:null,unit:''}}

// ---- the list
const GROUPS=()=>{const rt=['rt',L('CME futures · Rithmic','Futures CME · Rithmic'),v=>v.startsWith('rt:')],rest=[['crypto','Crypto',v=>/^(BTC|ETH|SOL|BTCUSDT)$/.test(v)],['xyz',L('Indices and gold · Hyperliquid','Indici și aur · Hyperliquid'),v=>v.startsWith('xyz:')],['ct',L('Forex, indices, gold · cTrader','Forex, indici, aur · cTrader'),v=>v.startsWith('ct:')||v==='connect:ctrader'],['td',L('Forex, gold, US shares · Twelve Data','Forex, aur, acțiuni SUA · Twelve Data'),v=>v.startsWith('td:')||v==='connect:twelve'],['other',L('Other','Altele'),v=>!v.startsWith('rt:')]];return T()?.hasBridge?[rt,...rest]:[...rest,rt]};
function markets(){return [...sel.options].filter(o=>!o.disabled&&!o.parentElement.disabled).map(o=>{const full=(o.dataset.full||o.textContent).trim(),i=full.indexOf(' · ');return {v:o.value,name:i<0?full:full.slice(0,i),desc:i<0?'':full.slice(i+3),words:plain(full+' '+(window.ZafaPalette?.words?.(o.value)||''))}})}
function row(m){const r=el('div','mk-row'+(m.v===T()?.symbol?' cur':'')),b=el('button','mk-go');b.type='button';b.dataset.go=m.v;if(m.v===T()?.symbol)b.setAttribute('aria-current','true');
  const n=el('span','mk-name'),q=el('span','mk-q'),px=el('b'),ch=el('small');n.append(el('b','',m.name),el('small','',m.desc));q.append(px,ch);b.append(n,q);r.append(b);
  if(!connects(m.v)){const on=favs.includes(m.v),s=el('button','mk-star',on?'★':'☆');s.type='button';s.dataset.star=m.v;s.setAttribute('aria-pressed',String(on));s.title=on?L('Remove from favourites','Scoate de la favorite'):L('Add to favourites','Adaugă la favorite');s.setAttribute('aria-label',s.title+': '+m.name);r.append(s)}
  rows.push({m,r,b,px,ch});return r}
function draw(){if(!box||box.hidden)return;const words=plain(find.value).split(/\s+/).filter(Boolean),top=list.scrollTop;rows=[];list.textContent='';
  let all=markets().filter(m=>words.every(w=>m.words.includes(w)));const add=(title,ms)=>{if(!ms.length)return;list.append(el('h3','',title));for(const m of ms)list.append(row(m))};
  const fav=favs.map(v=>all.find(m=>m.v===v)).filter(Boolean);add(L('Favourites','Favorite'),fav);all=all.filter(m=>!fav.includes(m));
  for(const [,title,test] of GROUPS()){add(title,all.filter(m=>test(m.v)));all=all.filter(m=>!test(m.v))}
  if(!rows.length)list.append(el('p','mk-none',L('No market found.','Nu am găsit piața.')));
  mark(words.length&&rows.length?0:-1);list.scrollTop=top;prices()}
function prices(){let pct=false,ticks=false;for(const x of rows){const q=quote(x.m.v),old=x.px.textContent;if(q.px!==old){x.px.textContent=q.px;if(old&&q.px){const up=Number(q.px.replace(/,/g,''))>Number(old.replace(/,/g,''));x.px.className=up?'up':'down'}}else x.px.className='';
    const has=q.ch!=null&&q.px;x.ch.textContent=has?sign(q.ch)+(q.unit==='%'?Math.abs(q.ch).toFixed(2):Math.abs(q.ch))+q.unit:'';x.ch.className=has?q.ch>0?'up':q.ch<0?'down':'':'';if(has)q.unit==='%'?pct=true:ticks=true}
  const s=[pct?L('% is the change since 24 h ago.','% este variația față de acum 24 h.'):'',ticks?L('t is the change in ticks since you logged in.','t este variația în ticks de când te-ai conectat.'):''].filter(Boolean).join(' ');if(note.textContent!==s)note.textContent=s;note.hidden=!s}
function mark(i,scroll){active=i;rows.forEach((x,k)=>x.r.classList.toggle('on',k===i));if(scroll)rows[i]?.r.scrollIntoView({block:'nearest'})}
function pick(v){if(!pinned||!wide.matches||connects(v))close(true);if(v===T()?.symbol)return;sel.value=v;sel.dispatchEvent(new Event('change',{bubbles:true}));sync();draw()}

// ---- open, close, keep open
function place(){if(!box||box.hidden)return;const side=pinned&&wide.matches;document.body.classList.toggle('zen-market',side);box.classList.toggle('side',side);
  if(side||phone.matches){box.style.left=box.style.top=box.style.maxHeight='';if(phone.matches)fit($('zenTop').getBoundingClientRect().bottom+6);return}const r=btn.getBoundingClientRect();box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,r.left-6))+'px';fit(r.bottom+10)}
function fit(top){const dock=$('zenDock')?.getBoundingClientRect().top||innerHeight;box.style.top=Math.round(top)+'px';box.style.maxHeight=Math.max(200,Math.min(phone.matches?9999:620,Math.floor(dock-top-8)))+'px'}
function open(quiet){if(!sel||sel.disabled)return;if(!box.hidden){if(!quiet)find.focus();return}box.hidden=false;btn.setAttribute('aria-expanded','true');find.value='';draw();list.scrollTop=0;feed(true);Z()?.watch?.refresh();place();if(pinned)window.dispatchEvent(new Event('resize'));clearInterval(timer);timer=setInterval(prices,400);if(!quiet&&!phone.matches)find.focus()}
function close(back){if(!box||box.hidden)return;const side=document.body.classList.contains('zen-market');box.hidden=true;btn.setAttribute('aria-expanded','false');clearInterval(timer);feed(false);document.body.classList.remove('zen-market');if(side)window.dispatchEvent(new Event('resize'));if(back)btn.focus()}
function pin(on){pinned=on;save(PIN,on?1:0);pinB.setAttribute('aria-pressed',String(on));place();window.dispatchEvent(new Event('resize'))}
function sync(){if(!btn)return;const o=sel.selectedOptions[0],full=(o?.dataset.full||o?.textContent||'').trim();if(btn._full!==full){btn._full=full;const i=full.indexOf(' · ');btn.querySelector('b').textContent=i<0?full:full.slice(0,i);btn.querySelector('small').textContent=i<0?'':full.slice(i+3);if(rows.length)draw()}if(btn.disabled!==sel.disabled){btn.disabled=sel.disabled;if(sel.disabled)close()}}

function mount(){sel=$('marketSelect');if(!sel||btn)return null;
  btn=el('button');btn.type='button';btn.id='zenMarket';btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-expanded','false');btn.title=L('Markets, favourites and prices','Piețe, favorite și prețuri');btn.append(el('b'),el('small'));btn.insertAdjacentHTML('beforeend','<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
  sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');sel.classList.add('mk-native');
  box=el('div');box.id='zenMarkets';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label',L('Markets','Piețe'));
  const head=el('div','mk-head');find=el('input');find.type='search';find.autocomplete='off';find.spellcheck=false;find.placeholder=L('Search a market…','Caută o piață…');find.setAttribute('aria-label',L('Search a market','Caută o piață'));
  pinB=el('button','mk-pin');pinB.type='button';pinB.title=L('Keep the list open beside the chart','Ține lista deschisă lângă grafic');pinB.setAttribute('aria-label',pinB.title);pinB.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z M12 15v5"/></svg>';
  const x=el('button','mk-x','×');x.type='button';x.setAttribute('aria-label',L('Close','Închide'));head.append(find,pinB,x);
  list=el('div','mk-list');note=el('p','mk-note');box.append(head,list,note);document.body.append(box);
  pinned=read(PIN)===1;pinB.setAttribute('aria-pressed',String(pinned));
  btn.onclick=()=>box.hidden?open():close();x.onclick=()=>close(true);pinB.onclick=()=>pin(!pinned);find.oninput=()=>{list.scrollTop=0;draw()};
  list.addEventListener('click',e=>{const s=e.target.closest('[data-star]'),g=e.target.closest('[data-go]');if(s)star(s.dataset.star);else if(g)pick(g.dataset.go)});
  // keys typed here must not reach the chart's own shortcuts; Ctrl+K still opens the quick command
  box.addEventListener('keydown',e=>{e.stopPropagation();const n=rows.length;if(e.key==='Escape'){e.preventDefault();close(true)}else if((e.key==='ArrowDown'||e.key==='ArrowUp')&&n){e.preventDefault();mark(active<0?(e.key==='ArrowDown'?0:n-1):(active+(e.key==='ArrowDown'?1:n-1))%n,true)}else if(e.key==='Enter'&&e.target===find&&rows[active]){e.preventDefault();pick(rows[active].m.v)}});
  document.addEventListener('pointerdown',e=>{if(!box.hidden&&!(pinned&&wide.matches)&&!box.contains(e.target)&&!btn.contains(e.target))close()},true);
  addEventListener('resize',place);new MutationObserver(()=>{btn._full=null;sync();draw()}).observe(sel,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  sync();if(pinned&&wide.matches)setTimeout(()=>open(true));return btn}
window.ZafaMarkets={mount,open:()=>open(),close:()=>close(),sync};
})();
