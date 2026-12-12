// ZAFA holographic surfaces: marks cards and panels, moves the light with the pointer (or with scrolling on touch screens)
// and tilts site cards a little. Styles live in holo.css.
(()=>{'use strict';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine=matchMedia('(hover: hover) and (pointer: fine)').matches;
const site=document.body.classList.contains('zsite');
const SITE='.card,.stat,.step,.learn a,.module,.lesson,.lab,.tbc-card,.page-panel,.controls,.notice,.feedback-notice';
const APP='.zen-glass,.zen-chip,#indicatorCatalog.zen-gallery,#zenTrade';
// more platform boxes: only where the box has no ::before/::after of its own
const APP_MORE='.zt-live,.zt-prop,.zt-confirm,.zt-quotes,.zt-info,.zt-ct>summary,.zt-more,.zt-pos,.panel.widget:not(#widget-trade)';
// scrolling windows get the rim as a border (a pseudo-element would scroll away with the content)
const APP_RIM='dialog.indicator-window:not(.zen-gallery),dialog.zt-conn';
const free=el=>getComputedStyle(el,'::before').content==='none'&&getComputedStyle(el,'::after').content==='none';
const tiltOk=site&&fine&&!reduce;
const seen=new Set();
let io=null;
if(site&&'IntersectionObserver' in window)io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)));
function mark(){
  if(site)document.querySelectorAll(SITE).forEach(el=>{if(el.classList.contains('holo')||el.parentElement?.closest('.holo'))return;el.classList.add('holo');io?.observe(el)});
  else{document.querySelectorAll(APP).forEach(el=>{if(!el.classList.contains('holo'))el.classList.add('holo','holo-lite')});
    document.querySelectorAll(APP_MORE).forEach(el=>{if(el.classList.contains('holo')||el._holoNo)return;if(free(el))el.classList.add('holo','holo-lite');else el._holoNo=true});
    document.querySelectorAll(APP_RIM).forEach(el=>el.classList.add('holo-rim'))}
}
mark();
{let t=0;new MutationObserver(()=>{if(!t)t=setTimeout(()=>{t=0;mark()},600)}).observe(document.body,{childList:true,subtree:true})}
const S=new Map();let act=null,rim=null,raf=0;
const TR='--hp .6s cubic-bezier(.16,1,.3,1),--hx .18s linear,--hy .18s linear,box-shadow .6s,opacity .9s';
function light(el,x,y){const r=el.getBoundingClientRect();if(!r.width||!r.height)return;const px=Math.min(1,Math.max(0,(x-r.left)/r.width)),py=Math.min(1,Math.max(0,(y-r.top)/r.height));
  el.style.setProperty('--hx',(px*100).toFixed(1)+'%');el.style.setProperty('--hy',(py*100).toFixed(1)+'%');
  if(tiltOk&&!el.classList.contains('holo-lite')&&!(el._flat??=!!el.querySelector('input,textarea,select,table'))){const s=S.get(el)||{x:0,y:0,l:0};s.tx=(.5-py)*7;s.ty=(px-.5)*9;s.on=true;S.set(el,s);el.style.transition=TR;if(!raf)raf=requestAnimationFrame(loop)}}
function enter(el){el.style.setProperty('--hp','1')}
function leave(el){el.style.setProperty('--hp','0');const s=S.get(el);if(s){s.tx=0;s.ty=0;s.on=false;if(!raf)raf=requestAnimationFrame(loop)}if(site)scrollLight()}
function loop(){raf=0;for(const[el,s]of S){s.x+=(s.tx-s.x)*.12;s.y+=(s.ty-s.y)*.12;s.l+=((s.on?1:0)-s.l)*.12;
    if(!s.on&&Math.abs(s.x)+Math.abs(s.y)+s.l<.03){el.style.transform='';el.style.transition='';S.delete(el);continue}
    el.style.transform=`perspective(1100px) rotateX(${s.x.toFixed(2)}deg) rotateY(${s.y.toFixed(2)}deg) translateY(${(-5*s.l).toFixed(2)}px)`}
  if(S.size)raf=requestAnimationFrame(loop)}
document.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return;if(site&&!reduce){const d=document.documentElement.style;d.setProperty('--sx',e.clientX+'px');d.setProperty('--sy',e.clientY+'px')}const el=e.target.closest?.('.holo')||null;
  if(el!==act){if(act)leave(act);act=el;if(el)enter(el)}if(el)light(el,e.clientX,e.clientY);
  if(!site){const r=e.target.closest?.('.holo-rim')||null;if(r!==rim){if(rim)rim.style.setProperty('--hp','0');rim=r;if(r)r.style.setProperty('--hp','1')}if(r)light(r,e.clientX,e.clientY)}},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{if(act){leave(act);act=null}if(rim){rim.style.setProperty('--hp','0');rim=null}});
// without a hovering pointer, the light drifts across visible site cards as the page scrolls
let sraf=0;
function scrollLight(){if(sraf)return;sraf=requestAnimationFrame(()=>{sraf=0;const vh=innerHeight;for(const el of seen){if(el===act)continue;const r=el.getBoundingClientRect(),c=(r.top+r.height/2)/vh;
    el.style.setProperty('--hy',((1-c)*100).toFixed(1)+'%');el.style.setProperty('--hx',(50+Math.sin(c*3.1+r.left/300)*40).toFixed(1)+'%');el.style.setProperty('--hp',fine?'.18':(c>.15&&c<.85?'.55':'.15'))}})}
if(site&&!reduce){addEventListener('scroll',scrollLight,{passive:true});addEventListener('resize',scrollLight,{passive:true});setTimeout(scrollLight,300)}
})();
