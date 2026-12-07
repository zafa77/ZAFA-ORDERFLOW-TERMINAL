// ZAFA language: English by default, Romanian on request. Saved in this browser only.
// Markup: English is written in the HTML. data-ro="…" holds the Romanian text of an element,
// data-ro-title / data-ro-aria-label / data-ro-placeholder hold translated attributes,
// and [data-lang="en"] / [data-lang="ro"] blocks are shown only in their language.
// Scripts use ZafaI18n.tr(english, romanian). Switching language reloads the page.
(()=>{'use strict';
const KEY='zafa-lang';
let lang='en';try{const q=new URLSearchParams(location.search).get('lang');if(q==='ro'||q==='en'){localStorage.setItem(KEY,q)}lang=localStorage.getItem(KEY)==='ro'?'ro':'en'}catch{}
const ATTRS=['title','aria-label','placeholder','alt','content'];
function apply(root=document){
  if(lang==='ro'){
    root.querySelectorAll('[data-ro]').forEach(e=>{e.textContent=e.dataset.ro});
    for(const a of ATTRS){const k='data-ro-'+a;root.querySelectorAll('['+k+']').forEach(e=>e.setAttribute(a,e.getAttribute(k)))}
  }
  root.querySelectorAll('[data-lang]').forEach(e=>{e.hidden=e.dataset.lang!==lang});
  root.querySelectorAll('[data-lang-switch]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.langSwitch===lang))});
}
function set(v){if(v!=='ro'&&v!=='en'||v===lang)return;try{localStorage.setItem(KEY,v)}catch{}const u=new URL(location.href);u.searchParams.delete('lang');location.replace(u.pathname+u.search+u.hash)}
document.documentElement.lang=lang;
document.addEventListener('click',e=>{const b=e.target.closest('[data-lang-switch]');if(b){e.preventDefault();set(b.dataset.langSwitch)}});
window.ZafaI18n={get lang(){return lang},tr:(en,ro)=>lang==='ro'?ro:en,apply,set,
  // a small EN | RO switch; scripts can drop it anywhere
  switcher(){const w=document.createElement('div');w.className='lang-switch';w.setAttribute('role','group');w.setAttribute('aria-label',lang==='ro'?'Limbă':'Language');w.innerHTML='<button type="button" data-lang-switch="en">EN</button><button type="button" data-lang-switch="ro">RO</button>';apply(w);return w}};
apply();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>apply());
})();
