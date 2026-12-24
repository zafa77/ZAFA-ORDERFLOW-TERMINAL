'use strict';
// Economic calendar. The dates are in calendar-data.json, refreshed once a day from the official schedules (scripts/update-calendar.mjs).
const L=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,tz=L(undefined,'Europe/Bucharest'),loc=L('en-GB','ro-RO');
const SOURCES={BLS:'https://www.bls.gov/schedule/',BEA:'https://www.bea.gov/news/schedule/',Fed:'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'};
const KINDS={nfp:['Employment Situation / NFP','high'],cpi:['CPI','high'],ppi:['PPI','medium'],jolts:['JOLTS','medium'],gdp:['GDP','high'],pce:['Personal Income and Outlays / PCE','high'],
 fomc:[L('FOMC rate decision','FOMC, decizia privind dobânda'),'high'],minutes:[L('FOMC minutes','Minuta FOMC'),'medium']};
const DAY=864e5,STALE=7*DAY;
const $=id=>document.getElementById(id),dayFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}),timeFmt=new Intl.DateTimeFormat(loc,{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const rowDay=new Intl.DateTimeFormat(loc,{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}),rowMonth=new Intl.DateTimeFormat(loc,{timeZone:'UTC',month:'long',year:'numeric'}),longMonth=new Intl.DateTimeFormat(loc,{timeZone:'UTC',month:'long'});
const MONTHS='January February March April May June July August September October November December'.split(' ');
const period=p=>p.replace(/[A-Z][a-z]+/g,w=>{const i=MONTHS.indexOf(w);return i<0?w:longMonth.format(Date.UTC(2026,i,1))});
const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;return td};
let data=null;
function render(){
  const now=Date.now(),view=$('calPeriod').value,high=$('calImpact').value==='high',body=$('calRows'),today=dayFmt.format(now),limit=dayFmt.format(now+30*DAY);
  body.replaceChildren();let n=0,month='';
  for(const e of data.events){
    const kind=KINDS[e.k];if(!kind||!SOURCES[e.s])continue;
    const at=e.t?new Date(e.t):null,day=at?dayFmt.format(at):e.d;
    if(view!=='all'&&(at?at<now:day<today)||view==='30'&&day>limit||high&&kind[1]!=='high')continue;
    const date=new Date(day+'T00:00:00Z');
    if(day.slice(0,7)!==month){month=day.slice(0,7);const tr=document.createElement('tr'),th=document.createElement('th');tr.className='cal-month';th.colSpan=5;th.scope='rowgroup';th.textContent=rowMonth.format(date);tr.append(th);body.append(tr)}
    const tr=document.createElement('tr'),src=cell(''),a=document.createElement('a');
    a.textContent=e.s;a.href=SOURCES[e.s];a.target='_blank';a.rel='noopener noreferrer';src.append(a);
    tr.append(cell(rowDay.format(date)),cell(at?timeFmt.format(at):L('Unconfirmed','Neconfirmată')),cell(kind[0]+(e.p?' · '+(e.k==='fomc'?L('meeting of ','reuniunea din ')+e.p:e.k==='minutes'?L('meeting of ','reuniunea din ')+(loc==='ro-RO'?period(e.p).replace(/^(\S+) ([\d-]+)$/,'$2 $1'):e.p):period(e.p)):'')+(e.x?L(' · tentative date',' · dată provizorie'):'')),cell(kind[1]==='high'?L('High','Ridicată'):L('Medium','Medie'),kind[1]),src);
    body.append(tr);n++}
  $('calStatus').textContent=n===1?L('1 event.','1 eveniment.'):n?n+L(' events.',' evenimente.'):L('No published events in this selection.','Niciun eveniment publicat în această selecție.')}
function checked(){
  const el=$('calChecked');el.replaceChildren(L('Last successful check: ','Ultima verificare reușită: '));let old=false;
  Object.keys(SOURCES).forEach((s,i)=>{const t=Date.parse(data.sources[s]?.checked);if(!(Date.now()-t<STALE))old=true;el.append((i?' · ':'')+s+' '+(t?dayFmt.format(t)+', '+timeFmt.format(t):L('never','niciodată')))});
  if(old){const b=document.createElement('strong');b.textContent=L(' A source has not answered for over 7 days. Its last known dates are shown; check them at the source.',' O sursă nu a mai răspuns de peste 7 zile. Sunt afișate ultimele date cunoscute; verifică-le la sursă.');el.append(b)}}
$('calPeriod').onchange=$('calImpact').onchange=()=>data&&render();
fetch('./calendar-data.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(d=>{data=d;render();checked()}).catch(()=>{$('calStatus').textContent=L('The calendar did not load. Reload the page or use the official calendars below.','Calendarul nu s-a încărcat. Reîncarcă pagina sau folosește calendarele oficiale de mai jos.')});
