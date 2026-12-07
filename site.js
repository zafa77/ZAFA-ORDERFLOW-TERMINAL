// ZAFA site shell: one nav and footer for every site page, in English or Romanian.
(()=>{'use strict';
const tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
const page=(location.pathname.split('/').pop()||'index.html').toLowerCase();
const logo='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l3 3-3 3-3-3zM12 16l3 3-3 3-3-3zM12 8.5l3.5 3.5-3.5 3.5L8.5 12z"/></svg>';
const links=[['./index.html#platform',tr('Platform','Platformă'),'#'],['./academy.html',tr('Academy','Academie'),'academy.html'],['./calendar.html','Calendar','calendar.html'],['./community.html',tr('Community','Comunitate'),'community.html']];
function nav(){const n=document.createElement('nav');n.className='znav'+(page==='index.html'||page===''?'':' always');n.id='znav';n.setAttribute('aria-label',tr('Main navigation','Navigare principală'));
  n.innerHTML=`<a class="zbrand" href="./index.html" aria-label="ZAFA">${logo}ZAFA</a><div class="zlinks">${links.map(([h,t,p])=>`<a href="${h}"${p===page?' aria-current="page"':''}>${t}</a>`).join('')}</div>`;
  n.append(ZafaI18n.switcher());const b=document.createElement('a');b.className='zbtn';b.href='./terminal.html';b.textContent=tr('Open platform →','Deschide platforma →');n.append(b);return n}
function foot(){const f=document.createElement('footer');f.className='zfoot';
  f.innerHTML=`<div class="zwrap"><div class="row"><a class="zbrand" href="./index.html" style="display:flex;gap:10px;align-items:center;font-weight:800;letter-spacing:.34em;color:var(--ink)">${logo}ZAFA</a><a href="./terminal.html">${tr('Platform','Platformă')}</a><a href="./academy.html">${tr('Academy','Academie')}</a><a href="./calendar.html">Calendar</a><a href="./community.html">${tr('Community','Comunitate')}</a><a href="./terms.html">${tr('Terms','Termeni')}</a><a href="./privacy.html">${tr('Privacy','Confidențialitate')}</a></div><p class="legal">${tr('Futures trading involves a high risk of loss. ZAFA is an analysis and execution tool; it does not give investment advice. Animations on the home page are simulated, not market data.','Tranzacționarea futures implică risc ridicat de pierdere. ZAFA este un instrument de analiză și execuție; nu oferă recomandări de investiții. Animațiile de pe pagina de start sunt simulate, nu date de piață.')}</p></div>`;return f}
document.body.classList.add('zsite');
document.body.prepend(nav());document.body.append(foot());
const n=document.getElementById('znav'),onScroll=()=>n.classList.toggle('solid',scrollY>40);addEventListener('scroll',onScroll,{passive:true});onScroll();
// gentle reveal for page sections
const io='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.08}):null;
if(page!=='index.html'&&page!=='')document.querySelectorAll('main section,main article').forEach(el=>{if(el.closest('.hero'))return;el.classList.add('zreveal');io?io.observe(el):el.classList.add('in')});
})();
