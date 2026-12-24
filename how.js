// How ZAFA works: a click lights up the way of one data source, and shows what happens to an order inside or above the limits.
(()=>{'use strict';
const all=(s,r=document)=>[...r.querySelectorAll(s)],rows=all('.hw-row'),flow=document.getElementById('hwFlow');
const run=r=>{r.classList.remove('go');void r.offsetWidth;r.classList.add('go')};
for(const r of rows)r.addEventListener('click',()=>{for(const x of rows){x.setAttribute('aria-pressed',String(x===r));if(x!==r)x.classList.remove('go')}
  for(const d of all('.hw-det'))d.hidden=d.dataset.det!==r.dataset.route;run(r)});
for(const b of all('.hw-seg button'))b.addEventListener('click',()=>{flow.dataset.case=b.dataset.case;for(const x of all('.hw-seg button'))x.setAttribute('aria-pressed',String(x===b))});
// on narrow screens the refused order sits between two steps: the line beside it needs its height
const nx=flow.querySelector('.nx'),fit=()=>flow.style.setProperty('--nx',nx.offsetHeight+'px');fit();addEventListener('resize',fit);
})();
