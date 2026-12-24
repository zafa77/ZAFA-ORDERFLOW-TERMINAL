// Refreshes calendar-data.json from the official schedules. Run by .github/workflows/update-calendar.yml once a day.
// A source that fails keeps its last good dates and its old "checked" time, which the page shows.
import {readFileSync,writeFileSync} from 'node:fs';
import {parseBls,parseBea,parseFomc,accept,easternDay} from './calendar-sources.mjs';
const file=new URL('../calendar-data.json',import.meta.url),KEEP_DAYS=45,STALE_DAYS=7;
const UA='EconomicCalendar/1.0',BLS='https://www.bls.gov/schedule/news_release/';
const now=new Date(),today=easternDay(now.getTime()),from=easternDay(now.getTime()-KEEP_DAYS*864e5);
const SOURCES={
  // BLS wants programs to say whose they are; the owner chose the site's address (2026-12-24)
  BLS:{ua:UA+' (+https://zafaterminal.com)',urls:['empsit','cpi','ppi','jolts'].map(n=>BLS+n+'.htm'),parse:(nfp,cpi,ppi,jolts)=>parseBls({nfp,cpi,ppi,jolts}),need:['nfp','cpi','ppi','jolts']},
  BEA:{urls:['https://apps.bea.gov/API/signup/release_dates.json'],parse:parseBea,need:['gdp','pce']},
  Fed:{urls:['https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm','https://www.federalreserve.gov/json/calendar.json'],parse:(a,b)=>parseFomc(a,b,today),need:['fomc']}};
const old=JSON.parse(readFileSync(file,'utf8')),out={version:1,sources:{},events:[]};let stale=false;
for(const [name,s] of Object.entries(SOURCES)){
  const mine=old.events.filter(e=>e.s===name);let list=mine,checked=old.sources[name]?.checked||null;
  try{
    const texts=[];for(const url of s.urls){const r=await fetch(url,{headers:{'User-Agent':s.ua||UA},signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('HTTP '+r.status);texts.push(await r.text())}
    list=accept(s.parse(...texts),mine,s.need,today);checked=now.toISOString().slice(0,16)+'Z';console.log(name+': '+list.filter(e=>e.d>=today).length+' dates ahead');
  }catch(e){console.log(`::warning::${name} not updated, last good dates kept: ${e.message}`);if(!checked||now-Date.parse(checked)>STALE_DAYS*864e5)stale=true}
  out.sources[name]={checked};out.events.push(...list.filter(e=>e.d>=from))}
out.events.sort((a,b)=>(a.d+(a.t||'')+a.k).localeCompare(b.d+(b.t||'')+b.k));
writeFileSync(file,`{"version":1,"sources":${JSON.stringify(out.sources)},"events":[\n${out.events.map(e=>JSON.stringify(e)).join(',\n')}\n]}\n`);
if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'stale='+stale+'\n',{flag:'a'});
