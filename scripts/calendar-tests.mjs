// Economic calendar: parsers on fixed samples and the saved data. No network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseBls,parseBea,parseFomc,accept,easternToUtc,clock,validDay} from './calendar-sources.mjs';
assert.equal(easternToUtc('2027-01-08',8,30),'2027-01-08T13:30Z');assert.equal(easternToUtc('2027-07-02',8,30),'2027-07-02T12:30Z');
assert.equal(easternToUtc('2027-03-14',8,30),'2027-03-14T12:30Z','first day of summer time');assert.equal(easternToUtc('2027-11-07',8,30),'2027-11-07T13:30Z','first day of winter time');
assert.deepEqual(clock('2:00 p.m.'),[14,0]);assert.equal(clock(''),null);assert.equal(validDay(2027,2,29),null);
const bls='<table><tr><td>menu</td></tr></table><table class="release-list"><thead><tr><th>Reference Month</th></tr></thead><tr class="a"><td>December 2026</td><td>Jan. 08, 2027</td><td>08:30 AM</td></tr><tr><td>April 2027</td><td>May 07, 2027</td><td></td></tr><tr><td>x</td><td>Foo. 41, 2027</td><td>08:30 AM</td></tr></table>';
assert.deepEqual(parseBls({nfp:bls,cpi:'<h2>Access Denied</h2>'}),[{d:'2027-01-08',t:'2027-01-08T13:30Z',k:'nfp',p:'December 2026',s:'BLS'},{d:'2027-05-07',t:null,k:'nfp',p:'April 2027',s:'BLS'}]);
assert.deepEqual(parseBea(JSON.stringify({'Gross Domestic Product':{release_dates:['2027-01-28T13:30:00+00:00','bad']},'GDP by County and Personal Income by County':{release_dates:['2027-12-01T13:30:00+00:00']},file_last_updated:'x'})),[{d:'2027-01-28',t:'2027-01-28T13:30Z',k:'gdp',p:'',s:'BEA'}]);
const row=(m,d)=>`<div class="fomc-meeting__month a"><strong>${m}</strong></div> <div class="fomc-meeting__date b">${d}</div>`;
const fomc=parseFomc('<h4><a id="1">2027 FOMC Meetings</a></h4>'+row('January','26-27')+row('February','3 (unscheduled)')+row('March','16-17*')+row('Apr/May','30-1')+'<h4><a id="2">2026 FOMC Meetings</a></h4>'+row('December','8-9*'),
 JSON.stringify({events:[{title:'FOMC Meeting',time:'2:00 p.m.',month:'2027-01',days:'27'},{title:'FOMC Minutes',time:'2:00 p.m.',month:'2026-12',days:'30',description:'&lt;p&gt;Meeting of December 8-9&lt;/p&gt;'},{title:'Holiday',month:'2026-12',days:'25'}]}),'2026-12-24');
assert.deepEqual(fomc.map(e=>[e.d,e.t,e.k,e.p,e.x]),[['2026-12-09',null,'fomc','8–9',undefined],['2027-01-27','2027-01-27T19:00Z','fomc','26–27',undefined],['2027-03-17',null,'fomc','16–17',1],['2027-05-01',null,'fomc','30–1',1],['2026-12-30','2026-12-30T19:00Z','minutes','December 8-9',undefined]]);
const ev=(d,k='cpi')=>({d,t:null,k,p:'',s:'BLS'}),old=['2026-12-01','2027-01-01','2027-02-01','2027-03-01','2027-04-01'].map(d=>ev(d));
assert.throws(()=>accept([],old,['cpi'],'2026-12-24'),/no cpi/);assert.throws(()=>accept([ev('2027-01-01')],old,['cpi'],'2026-12-24'),/only 1/);
assert.deepEqual(accept([ev('2027-01-02'),ev('2027-01-02'),ev('2027-02-01'),ev('2027-03-01')],old,['cpi'],'2026-12-24').map(e=>e.d),['2027-01-02','2027-02-01','2027-03-01','2026-12-01'],'a moved date replaces the old one, the past is kept');
const data=JSON.parse(readFileSync(new URL('../calendar-data.json',import.meta.url),'utf8')),seen=new Set();
assert.ok(data.events.length>0);
for(const e of data.events){assert.ok(validDay(...e.d.split('-').map(Number)),e.d);assert.ok(['nfp','cpi','ppi','jolts','gdp','pce','fomc','minutes'].includes(e.k));assert.ok(['BLS','BEA','Fed'].includes(e.s));if(e.t!==null)assert.ok(Math.abs(Date.parse(e.t)-Date.parse(e.d))<2*864e5,e.t);assert.ok(![0,6].includes(new Date(e.d).getUTCDay()),'weekend: '+e.d);const id=e.d+e.k;assert.ok(!seen.has(id),'twice: '+id);seen.add(id)}
console.log('Economic calendar tests passed: '+data.events.length+' dates.');
