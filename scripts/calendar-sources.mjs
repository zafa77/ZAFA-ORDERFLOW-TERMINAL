// Parsers for the economic calendar. Official release schedules only: BLS, BEA, Federal Reserve. No forecasts, no results.
// An event is {d: day in US Eastern time, t: UTC time or null when the source gives none, k: kind, p: period text, s: source, x: 1 when tentative}.
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad=n=>String(n).padStart(2,'0');
const monthOf=name=>{const n=String(name).trim().toLowerCase().slice(0,3);return MONTHS.findIndex(m=>m.startsWith(n))+1};
const ny=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const wall=ms=>{const p=Object.fromEntries(ny.formatToParts(ms).map(x=>[x.type,x.value]));return {day:`${p.year}-${p.month}-${p.day}`,min:Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)}};
export const iso=ms=>new Date(ms).toISOString().slice(0,16)+'Z';
export const easternDay=ms=>wall(ms).day;
export function easternToUtc(day,h,m){const [Y,M,D]=day.split('-').map(Number),want=Date.UTC(Y,M-1,D,h,m);let ms=want;for(let i=0;i<2;i++)ms+=want-wall(ms).min;return iso(ms)}
export function validDay(y,m,d){const t=new Date(Date.UTC(y,m-1,d));return m>=1&&m<=12&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?`${y}-${pad(m)}-${pad(d)}`:null}
export function clock(text){const m=/(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m/i.exec(text||'');return m?[+m[1]%12+(m[3].toLowerCase()==='p'?12:0),+(m[2]||0)]:null}
export const clean=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/&#0?39;|&rsquo;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();

// One BLS schedule page per release: reference month, release date, release time. (The BLS iCal feed lags: in December 2026 it had no 2027 dates.)
export function parseBls(pages){
  const out=[];
  for(const [k,text] of Object.entries(pages)){
    const table=/<table class="release-list">([\s\S]*?)<\/table>/.exec(text)?.[1]||'';
    for(const [,row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)){
      const c=[...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m=>clean(m[1])),m=/^([A-Z][a-z]+)\.? (\d{1,2}), (\d{4})/.exec(c[1]||''),day=m&&validDay(+m[3],monthOf(m[1]),+m[2]);
      if(!day)continue;const h=clock(c[2]);
      out.push({d:day,t:h?easternToUtc(day,...h):null,k,p:/^[A-Z][a-z]+ \d{4}$/.test(c[0])?c[0]:'',s:'BLS'})}}
  return out}

// BEA's own machine-readable file, linked on its release schedule page. It has dates and hours, not the period covered.
export function parseBea(text){
  const d=JSON.parse(text),out=[];
  for(const [name,k] of [['Gross Domestic Product','gdp'],['Personal Income and Outlays','pce']])for(const v of d[name]?.release_dates||[]){
    const ms=Date.parse(v);if(Number.isFinite(ms))out.push({d:easternDay(ms),t:iso(ms),k,p:'',s:'BEA'})}
  return out}

// Meeting days come from the FOMC page. The Fed's news calendar (JSON) covers only the next weeks: it confirms the hour of a decision
// and gives the minutes. A meeting without an hour there stays unconfirmed.
// Its own rule: a meeting is tentative until the meeting before it confirms the date.
export function parseFomc(text,news,today){
  const out=[],listed=[];
  for(const e of JSON.parse(news.replace(/^\uFEFF/,'')).events||[]){
    const k={'FOMC Meeting':'fomc','FOMC Minutes':'minutes'}[clean(e.title)],[y,m]=String(e.month).split('-').map(Number),day=k&&/^\d{1,2}$/.test(String(e.days).trim())&&validDay(y,m,+e.days),c=clock(e.time);
    if(day&&c)listed.push({d:day,t:easternToUtc(day,...c),k,p:k==='minutes'?/Meeting of ([A-Z][a-z]+ [\d -]+\d)/.exec(clean(clean(String(e.description||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>'))))?.[1]||'':'',s:'Fed'})}
  for(const block of text.split(/(?=<h4[^>]*>\s*(?:<a[^>]*>)?\s*\d{4} FOMC Meetings)/)){
    const year=+(/^<h4[^>]*>\s*(?:<a[^>]*>)?\s*(\d{4}) FOMC Meetings/.exec(block)?.[1]||0);if(!year)continue;
    for(const [,mm,dd] of block.matchAll(/fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>\s*<\/div>\s*<div[^>]*fomc-meeting__date[^>]*>([^<]+)</g)){
      if(/unscheduled|notation|cancel/i.test(dd))continue;
      const days=dd.match(/\d{1,2}/g),day=days&&validDay(year,monthOf(mm.split('/').at(-1)),+days.at(-1));
      if(day)out.push({d:day,t:listed.find(e=>e.k==='fomc'&&e.d===day)?.t||null,k:'fomc',p:days.length>1?days[0]+'–'+days.at(-1):'',s:'Fed'})}
  }
  out.sort((a,b)=>a.d<b.d?-1:1);
  let next=true;for(const e of out)if(e.d>=today){if(!next)e.x=1;next=false}
  return [...out,...listed.filter(e=>e.k==='minutes')]}

// One source's new list, checked before it may replace the old one. Throws when the answer looks broken.
export function accept(fresh,old,need,today){
  for(const k of need)if(!fresh.some(e=>e.k===k))throw Error('no '+k+' in the answer');
  const ahead=l=>l.filter(e=>e.d>=today).length,was=ahead(old),now=ahead(fresh);
  if(was>=4&&now<was/2)throw Error(`only ${now} dates ahead, there were ${was}`);
  const from=fresh.reduce((a,e)=>e.d<a?e.d:a,'9999'),seen=new Set();
  return [...fresh,...old.filter(e=>e.d<today&&e.d<from)].filter(e=>{const id=e.d+e.k;return !seen.has(id)&&seen.add(id)})}
