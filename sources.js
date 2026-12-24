/* ZAFA · which market data sources a page may show.
 * The public sites show only sources that agreed to it. Alpaca answered on 24 Dec 2026 that a public app needs their approval first;
 * Binance was asked and has not answered. Twelve Data agreed on 24 Dec 2026, each user with their own key and nothing through ZAFA servers (twelve.js). After an approval set its line in PUBLIC to true: nothing else needs to change.
 * The page served by ZAFA Bridge on the user's own computer (it carries the zafa-bridge meta) keeps every source. */
(function(root){
'use strict';
const PUBLIC={alpaca:false,binance:false,twelve:true};
const NAME={alpaca:'Alpaca',binance:'Binance',twelve:'Twelve Data'},LABEL={'us:QQQ':'QQQ','xyz:XYZ100':'XYZ100'},SEEN='zafa-source-note-v1',KEY='zafa-alpaca-key-v1';
const doc=typeof document==='undefined'?null:document,tr=(en,ro)=>root.ZafaI18n?root.ZafaI18n.tr(en,ro):en;
const local=d=>!!d?.querySelector?.('meta[name="zafa-bridge"]');
// outside a page (the tests in Node) every source is on
const on=(name,d=doc)=>!d||!!PUBLIC[name]||local(d);
const of=sym=>{sym=String(sym);return sym.startsWith('us:')?'alpaca':sym.startsWith('td:')?'twelve':sym==='BTCUSDT'||sym==='QQQUSDT'?'binance':null};
const open=(sym,d=doc)=>{const s=of(sym);return !s||on(s,d)};
// what opens instead, always from Hyperliquid: for QQQ the contract that follows the same index (Nasdaq-100), else BTC
const use=(sym,d=doc)=>open(sym,d)?sym:/QQQ/.test(sym)?'xyz:XYZ100':'BTC';
const home=(d=doc)=>local(d)?'rt:MNQ':use('BTCUSDT',d);
const stores=()=>['sessionStorage','localStorage'].map(k=>{try{return root[k]}catch{return null}}).filter(Boolean);
const hasKey=()=>stores().some(s=>{try{return s.getItem(KEY)!==null}catch{return false}});
function clearKey(){for(const s of stores())try{s.removeItem(KEY)}catch{}return !hasKey()}
// Paper positions on an instrument that is off here have no price, so they cannot be closed on this page
function held(){try{const p=root.ZafaTrade.paper;return Object.keys(root.ZafaExec?.MARKETS||{}).filter(k=>!open(k)&&p.position(k).qty).map(k=>LABEL[k]||k)}catch{return []}}
let dlg=null;
// sym: the instrument that was asked for, or null when only a saved Alpaca key has to be explained. once: only if this browser has not seen a note yet
function note(sym,once){try{if(once&&localStorage.getItem(SEEN))return;localStorage.setItem(SEEN,'1')}catch{}
 const name=sym?LABEL[sym]||sym:'QQQ',src=NAME[of(sym||'us:QQQ')],to=sym?LABEL[use(sym)]||use(sym):'';
 if(!dlg){dlg=doc.createElement('dialog');dlg.id='sourceNote';dlg.className='indicator-window';dlg.style.cssText='width:min(360px,calc(100vw - 16px));z-index:400';
  dlg.innerHTML='<div class="window-head"><strong></strong><button type="button" data-x aria-label="'+tr('Close','Închide')+'">×</button></div><div class="window-body"><p class="note" data-why></p><p class="note" data-pos></p><div data-key><p class="note">'
   +tr('Your Alpaca key is still saved in this browser. It is not used here. You can delete it now or later on the Privacy page.','Cheia ta Alpaca este încă salvată în acest browser. Aici nu este folosită. O poți șterge acum sau mai târziu, din pagina Confidențialitate.')
   +'</p><button type="button" data-del>'+tr('Delete key','Șterge cheia')+'</button></div><p class="note" data-msg role="status"></p></div>';
  doc.body.append(dlg);const q=s=>dlg.querySelector(s);q('[data-x]').onclick=()=>dlg.close();
  q('[data-del]').onclick=()=>{const gone=clearKey();q('[data-key]').hidden=gone;q('[data-msg]').hidden=false;q('[data-msg]').textContent=gone?tr('Key deleted.','Cheie ștearsă.'):tr('The browser blocked storage.','Browserul a blocat stocarea.')}}
 const q=s=>dlg.querySelector(s),title=name+tr(' is paused on this site',' este oprit pe acest site'),pos=held();dlg.setAttribute('aria-label',title);q('strong').textContent=title;
 q('[data-why]').textContent=tr('Its data comes from '+src+', which has not approved the public site yet.','Datele vin de la '+src+', care nu a aprobat încă site-ul public.')+(sym?tr(' You now see '+to+' from Hyperliquid. Your drawings and alerts for '+name+' stay saved.',' Acum vezi '+to+' de la Hyperliquid. Desenele și alertele tale pentru '+name+' rămân salvate.'):'');
 q('[data-pos]').hidden=!pos.length;q('[data-pos]').textContent=pos.length?tr('Open Paper positions that cannot be closed here until then: ','Poziții Paper deschise, care nu pot fi închise aici până atunci: ')+pos.join(', ')+tr('. Resetting the Paper account also removes them.','. Dacă resetezi contul Paper, dispar și ele.'):'';
 q('[data-key]').hidden=!hasKey()||on('alpaca');q('[data-msg]').hidden=true;if(!dlg.open)dlg.show();
 const r=dlg.getBoundingClientRect();dlg.style.left=Math.max(4,(innerWidth-r.width)/2)+'px';dlg.style.top=Math.max(8,Math.min(innerHeight-r.height-8,Math.max(72,(innerHeight-r.height)/3)))+'px'}
const api={PUBLIC,on,of,open,use,home,hasKey,clearKey,note};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.ZafaSources=api;
})(typeof window!=='undefined'?window:globalThis);
