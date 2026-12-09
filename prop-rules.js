/* ZAFA Prop Rules — tracks a prop-firm account against the rules the trader enters (from the firm's own dashboard).
 * No network. Values are the trader's; ZAFA ships no firm presets because firms change their rules often.
 * Drawdown: end-of-day trailing (floor rises with the closing balance), intraday trailing (rises with equity peaks,
 * open profit included) or static. Trailing stops at the lock level (by default the starting balance).
 * Trading day starts 18:00 New York (futures session).
 */
(function(root){
'use strict';
const fin=Number.isFinite,pos=x=>fin(x)&&x>0,r2=x=>Math.round(x*100)/100;
const DEFAULTS={on:false,start:50000,maxLoss:2000,type:'eod',lockAt:null,daily:0,target:0,consistency:0,maxContracts:0};
function clean(r){const o={...DEFAULTS,...(r||{})};o.on=!!o.on;for(const k of ['start','maxLoss','daily','target','consistency','maxContracts'])o[k]=Math.max(0,Number(o[k])||0);
  o.type=['eod','intraday','static'].includes(o.type)?o.type:'eod';o.lockAt=pos(Number(o.lockAt))?Number(o.lockAt):null;o.consistency=Math.min(100,o.consistency);return o}
const lockOf=r=>r.lockAt??r.start;
function fresh(r){return {floor:r2(r.start-r.maxLoss),peak:r.start,day:null,dayStart:null,last:null,days:{}}}
// feed the latest balance / open P&L; rolls the trading day and moves the trailing floor
function update(st,rules,{balance,open=0,day}){const r=clean(rules);if(!fin(balance))return st;st=st||fresh(r);const eq=balance+(fin(open)?open:0),lock=lockOf(r);
  if(st.day!==day){if(st.day!=null&&fin(st.last)&&fin(st.dayStart)){st.days[st.day]=r2(st.last-st.dayStart);if(r.type==='eod')st.floor=r2(Math.min(lock,Math.max(st.floor,st.last-r.maxLoss)))}
    st.day=day;st.dayStart=fin(st.last)?st.last:balance;const keep=Object.keys(st.days).sort().slice(-60);st.days=Object.fromEntries(keep.map(k=>[k,st.days[k]]))}
  if(r.type==='intraday'){st.peak=Math.max(st.peak||r.start,eq);st.floor=r2(Math.min(lock,Math.max(st.floor,st.peak-r.maxLoss)))}
  st.last=balance;return st}
function status(st,rules,{balance,open=0}){const r=clean(rules);if(!st||!fin(balance))return null;const eq=balance+(fin(open)?open:0),room=r2(eq-st.floor),dd=r.maxLoss>0?Math.min(1,Math.max(0,1-room/r.maxLoss)):0;
  const today=r2(eq-(fin(st.dayStart)?st.dayStart:balance)),dailyUsed=r.daily>0?Math.max(0,-today)/r.daily:null,profit=r2(balance-r.start);
  const days=[...Object.values(st.days),r2(balance-(fin(st.dayStart)?st.dayStart:balance))],best=Math.max(0,...days),ratio=profit>0?best/profit:null;
  const consOk=!r.consistency||ratio==null||ratio<=r.consistency/100+1e-9;
  return {equity:r2(eq),floor:st.floor,room,dd,today,dailyUsed,dailyLeft:r.daily>0?r2(r.daily+today):null,profit,target:r.target,targetPct:r.target>0?Math.max(0,profit)/r.target:null,best,ratio,consOk,
    breach:room<=0?'drawdown':dailyUsed!=null&&dailyUsed>=1?'daily':null,warn:dd>=.8||(dailyUsed??0)>=.8,trailingLocked:st.floor>=lockOf(r)}}
// reason to refuse a new opening order, or null; riskUsd = loss at the SL if known
function block(st,rules,m,{riskUsd=null,qty=0}={}){const r=clean(rules);if(!r.on)return null;const s=status(st,r,m);if(!s)return null;
  if(s.breach==='drawdown')return {code:'drawdown',room:s.room};if(s.breach==='daily')return {code:'daily',left:s.dailyLeft};
  if(r.maxContracts>0&&qty>r.maxContracts)return {code:'contracts',max:r.maxContracts};
  if(pos(riskUsd)&&riskUsd>=s.room)return {code:'risk-dd',risk:r2(riskUsd),room:s.room};
  if(pos(riskUsd)&&s.dailyLeft!=null&&riskUsd>=s.dailyLeft)return {code:'risk-daily',risk:r2(riskUsd),left:s.dailyLeft};
  return null}
root.ZafaProp={DEFAULTS,clean,fresh,update,status,block};
})(typeof window!=='undefined'?window:globalThis);
