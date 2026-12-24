'use strict';
const L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en;
// Messages go to the Worker in server/feedback, which exists only on the ZAFA domain
const HOME='https://zafaterminal.com',ENABLED=location.origin===HOME;
const MODULES=['Platform','ZAFA Academy','Economic Calendar','Home / Community','Other'];
const forms=[...document.querySelectorAll('.feedback-form')];
if(!ENABLED){
 const notice=document.getElementById('feedbackAvailability'),link=document.createElement('a');
 link.href=HOME+'/community';link.textContent='zafaterminal.com';delete notice.dataset.ro;
 notice.replaceChildren(L('Messages can be sent only from ','Mesajele se pot trimite doar de pe '),link,'.');
}
for(const form of forms){
 const fieldset=form.querySelector('fieldset'),status=form.querySelector('.form-status'),button=form.querySelector('button[type=submit]');
 fieldset.disabled=!ENABLED;
 let pending=false;
 const show=(message,state='')=>{status.textContent=message;status.dataset.state=state};
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!ENABLED||pending||!form.reportValidity())return;
  const data=new FormData(form),get=k=>String(data.get(k)||'').trim();
  const payload={kind:form.dataset.kind==='bug'?'bug':'idea',module:get('module'),title:get('title'),message:get('message'),environment:get('environment'),lang:window.ZafaI18n?.lang||'en',trap:get('_gotcha')};
  if(!MODULES.includes(payload.module)||payload.title.length<5||payload.title.length>120||payload.message.length<15||payload.message.length>3000||payload.environment.length>100){show(L('Check the fields and character limits.','Verifică datele și limitele de caractere.'),'error');return}
  pending=true;fieldset.disabled=true;button.setAttribute('aria-busy','true');show(L('Sending…','Se trimite mesajul…'));
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
  try{
   const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',signal:controller.signal});
   if(!response.ok){show(response.status===429?L('Message limit reached. Try again later.','Limita de mesaje a fost atinsă. Încearcă mai târziu.'):L('The message was not accepted. Try again later.','Mesajul nu a fost acceptat. Încearcă din nou mai târziu.'),'error');return}
   const {ref}=await response.json();
   form.reset();show(L('Message received. Thank you! Its code: ','Am primit mesajul. Mulțumim! Codul lui: ')+ref,'success');
  }catch{show(L('Could not confirm sending. Check your connection before trying again.','Nu am putut confirma trimiterea. Verifică conexiunea înainte de a încerca din nou.'),'error')}
  finally{clearTimeout(timeout);pending=false;fieldset.disabled=false;button.removeAttribute('aria-busy')}
 });
}
