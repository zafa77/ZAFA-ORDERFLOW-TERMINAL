// Public leaderboard of the 20-second game on the home page (server: server/game). No account: a nickname plus a random key kept in this browser.
// In leaderboard mode the server makes the price and fills the orders, so only its own results can be sent. Nothing is sent without pressing Send.
(()=>{'use strict';
const $=id=>document.getElementById(id),box=$('board');if(!box||!window.ZafaFx)return;
const {draw:{tr,usd}}=ZafaFx,API='/api/game/',ME='zafa-game-player-v1',live=location.hostname==='zafaterminal.com';
if(!live){$('boardAway').hidden=false;return}
$('boardIn').hidden=false;$('gameMode').hidden=false;
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join(''),mine=()=>{try{const o=JSON.parse(localStorage.getItem(ME));return o&&/^[0-9a-f]{64}$/.test(o.key)?{key:o.key,name:String(o.name||'').slice(0,16)}:null}catch{return null}};
let ranked=false,busy=false,tab='week',data=null,offer=null,key='',owner='',asked=false;
const say=t=>{$('boardSaid').textContent=t};
const WHY={shape:['Use 3 to 16 letters or digits.','Folosește 3-16 litere sau cifre.'],refused:['Please choose another nickname.','Alege altă poreclă.'],taken:['This nickname is taken.','Porecla este luată.'],late:['This result is too old. Play another round.','Rezultatul e prea vechi. Mai joacă o rundă.'],busy:['Too many tries. Wait a minute.','Prea multe încercări. Așteaptă un minut.']};
const why=c=>{const w=WHY[c]||['The leaderboard does not answer. Try again.','Clasamentul nu răspunde. Încearcă din nou.'];return tr(w[0],w[1])};
async function call(path,body){try{const r=await fetch(API+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)}:{signal:AbortSignal.timeout(12000)});return await r.json()}catch{return {error:'net'}}}
function show(){const me=mine(),list=$('boardList'),rows=data?data[tab]:[];for(const b of box.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  $('boardNone').hidden=rows.length>0;$('boardNone').textContent=!asked||data?tr('Nobody here yet. The first place is free.','Încă nu e nimeni. Primul loc e liber.'):why('net');list.hidden=!rows.length;
  list.replaceChildren(...rows.map((r,i)=>{const li=document.createElement('li'),add=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;li.append(e)};if(me&&me.name===r.n)li.className='me';add('span',String(i+1));add('b',r.n);add('strong',usd(r.s));add('span',tr('market ','piața ')+usd(r.h));return li}));
  $('boardLeave').hidden=!me;$('boardForm').hidden=!offer;if(offer)$('boardScore').textContent=tr('Your result: ','Rezultatul tău: ')+usd(offer.s)}
async function load(){asked=true;const d=await call('board');data=d.week&&d.all?d:null;show()}
function mode(v){if(busy)return;ranked=v;$('modeOwn').setAttribute('aria-pressed',String(!v));$('modeBoard').setAttribute('aria-pressed',String(v))}
$('modeOwn').addEventListener('click',()=>mode(false));$('modeBoard').addEventListener('click',()=>mode(true));
for(const b of box.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{tab=b.dataset.tab;show()});
$('boardForm').addEventListener('submit',async e=>{e.preventDefault();if(!offer)return;const send=$('boardSend'),name=$('boardName').value.trim();if(name.length<3){say(why('shape'));$('boardName').focus();return}
  send.disabled=true;say(tr('Sending…','Se trimite…'));const o=offer,k=key,r=await call('submit',{token:o.token,name,key:k});send.disabled=false;
  if(!r.ok){say(why(r.error));if(r.error==='late'||r.error==='result'){offer=null;show()}return}
  let kept=true;try{localStorage.setItem(ME,JSON.stringify({name:r.name,key:k}))}catch{kept=false}if(offer===o)offer=null;data=r.board;show();
  say(kept?tr('Sent. Your best result counts.','Trimis. Contează cel mai bun rezultat al tău.'):tr('Sent, but this browser blocks storage, so the entry cannot be removed from here later.','Trimis, dar browserul blochează stocarea, deci nu vei putea șterge scorul de aici mai târziu.'))});
$('boardLeave').addEventListener('click',async()=>{const me=mine();if(!me||!confirm(tr('Remove your nickname and scores from the leaderboard?','Îți ștergi porecla și scorurile din clasament?')))return;const r=await call('remove',{key:me.key});if(!r.ok){say(why(r.error));return}
  try{localStorage.removeItem(ME)}catch{}key='';data=r.board;show();say(tr('Your entry was removed.','Ai fost șters din clasament.'))});
addEventListener('storage',e=>{if(e.key===ME||e.key===null)show()});
new IntersectionObserver((es,o)=>{if(es.some(e=>e.isIntersecting)){o.disconnect();load()}},{rootMargin:'300px'}).observe(box);show();
window.ZafaBoard={get ranked(){return ranked},
  // opens a round on the server; on: prices(i,list), filled([step,price,side,sum]), done(score,hold), lost()
  async round(first,on){busy=true;$('modeOwn').disabled=$('modeBoard').disabled=true;offer=null;say('');show();let over=false,ws=null,q=[String(first)];const free=()=>{busy=false;$('modeOwn').disabled=$('modeBoard').disabled=false},lost=code=>{if(over)return;over=true;free();on.lost(code===4003?tr('The leaderboard is full right now. You can still play just for yourself.','Clasamentul e plin acum. Poți juca în continuare doar pentru tine.'):code===4029?why('busy'):tr('The connection was lost, so this round does not count.','S-a pierdut conexiunea, runda nu se pune.'))};
    try{const me=mine();if(me)key=me.key;else if(!key)key=hex(crypto.getRandomValues(new Uint8Array(32)));owner=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))));
      ws=new WebSocket('wss://'+location.host+API+'round?o='+owner);const slow=setTimeout(()=>{if(ws.readyState===0){ws.close();lost()}},8000);
      ws.onopen=()=>{clearTimeout(slow);for(const m of q)ws.send(m);q=[]};ws.onclose=e=>{clearTimeout(slow);lost(e.code)};
      ws.onmessage=e=>{if(over)return;const m=JSON.parse(e.data);if(m.p)on.prices(m.i,m.p);if(m.f)on.filled(m.f);if(m.end){over=true;free();on.done(m.end.s,m.end.h);if(m.end.s>0){offer=m.end;const n=$('boardName');if(!n.value&&mine())n.value=mine().name}show()}}}catch{lost()}
    return {order:d=>{if(ws&&ws.readyState===1)ws.send(String(d));else if(ws&&ws.readyState===0)q.push(String(d))}}}}
})();
