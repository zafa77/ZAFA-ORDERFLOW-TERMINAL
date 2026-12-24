// Attribution required by Rithmic for commercial conformance: the "Trading Platform by Rithmic" and "Powered by OMNE" artwork
// plus the copyright and trademark notices, on screen while the platform is logged in to Rithmic or shows Rithmic data.
// The artwork in brand/ is Rithmic's own: scale it, never redraw or recolour it. The notices stay in English, word for word.
(()=>{'use strict';
const $=id=>document.getElementById(id),L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const YEAR=Math.max(2026,new Date().getFullYear());
const NOTICES=[
  `The R | Protocol API™ software is Copyright © ${YEAR} by Rithmic, LLC. All rights reserved.`,
  'Trading Platform by Rithmic™ is a trademark of Rithmic, LLC. All rights reserved.',
  `The OMNE™ software is Copyright © ${YEAR} by Omnesys, LLC and Omnesys Technologies, Inc. All rights reserved.`,
  'Powered by OMNE™ is a trademark of Omnesys, LLC and Omnesys Technologies, Inc. All rights reserved.'];
const pic=(cls,rithmic,omne)=>`<span class="rb-logos ${cls}"><img src="./brand/${rithmic}" alt="Trading Platform by Rithmic™"><img src="./brand/${omne}" alt="Powered by OMNE™"></span>`;
// light artwork for the dark themes, dark artwork for the White theme (zafa-trade.css shows one of the two)
const LOGOS=pic('rb-dark','trading-platform-by-rithmic-gray.png','powered-by-omne-grey.svg')+pic('rb-light','trading-platform-by-rithmic-black.png','powered-by-omne-blue.png');
const notices=()=>'<div class="rb-notices" lang="en">'+NOTICES.map(n=>'<p>'+n+'</p>').join('')+'</div>';
const active=()=>!!window.ZafaTrade?.bridge?.logged||(String(window.ZafaTerminal?.symbol||'').startsWith('rt:')&&window.ZafaTerminal?.barCount>0);
function build(){
  const stack=document.querySelector('.chartstack'),box=$('ztRtBox');
  if(box){const d=document.createElement('div');d.className='rb-login';d.innerHTML=LOGOS+notices();box.append(d)}
  if(!stack)return;
  const bar=document.createElement('div');bar.id='rithmicBar';bar.hidden=true;
  bar.innerHTML=LOGOS+`<span class="rb-short" lang="en">© ${YEAR} Rithmic, LLC · © ${YEAR} Omnesys, LLC and Omnesys Technologies, Inc.</span><button type="button" id="rithmicNotices" aria-label="${L('Legal notices','Note legale')}">${L('Legal notices','Note legale')}</button>`;
  stack.append(bar);
  const dlg=document.createElement('dialog');dlg.id='rithmicLegal';dlg.className='zt-conn';dlg.setAttribute('aria-labelledby','rithmicLegalT');
  dlg.innerHTML=`<div class="zt-conn-head"><b id="rithmicLegalT">${L('Legal notices','Note legale')}</b><button type="button" aria-label="${L('Close','Închide')}">✕</button></div><div class="zt-conn-body">${LOGOS}${notices()}</div>`;
  document.body.append(dlg);dlg.querySelector('button').onclick=()=>dlg.close();dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
  $('rithmicNotices').onclick=()=>dlg.showModal();
  const sync=()=>{const on=active();if(bar.hidden!==on)return;bar.hidden=!on;window.dispatchEvent(new Event('resize'))};
  sync();setInterval(sync,500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
