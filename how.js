// How ZAFA works: a click sends a price along the way of its source, plays a tool's drawing, or walks an order through its steps.
(()=>{'use strict';
const all=(s,r=document)=>[...r.querySelectorAll(s)],rows=all('.hw-row'),flow=document.getElementById('hwFlow');
const play=(e,c='play')=>{e.classList.remove(c);void e.offsetWidth;e.classList.add(c)};
for(const r of rows)r.addEventListener('click',()=>{for(const x of rows){x.setAttribute('aria-pressed',String(x===r));if(x!==r)x.classList.remove('go')}
  for(const d of all('.hw-det'))d.hidden=d.dataset.det!==r.dataset.route;play(r,'go')});
for(const t of all('.hw-tool')){t.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')play(t)});t.addEventListener('click',()=>play(t))}
for(const b of all('.hw-seg button'))b.addEventListener('click',()=>{flow.dataset.case=b.dataset.case;for(const x of all('.hw-seg button'))x.setAttribute('aria-pressed',String(x===b));play(flow)});
// on narrow screens the refused order sits between two steps: the line beside it needs its height
const nx=flow.querySelector('.nx'),fit=()=>flow.style.setProperty('--nx',nx.offsetHeight+'px');fit();addEventListener('resize',fit);
})();
