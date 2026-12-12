// Reads a bridge session log (--log conformance.jsonl) and says which steps of bridge/CONFORMANCE.md it shows.
// Usage: node scripts/conformance-check.mjs [log.jsonl] [--since 2026-12-10]   (default: %APPDATA%\ZAFA\logs\conformance.jsonl, written by the launcher)
// Reads only the local file; prints no user names, accounts or order ids.
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const args=process.argv.slice(2),si=args.indexOf('--since'),since=si>=0?args[si+1]:null;
// default: the log of the ZAFA launcher (%APPDATA%\ZAFA\logs), else conformance.jsonl in this folder
const launcherLog=process.env.APPDATA?join(process.env.APPDATA,'ZAFA','logs','conformance.jsonl'):null;
const file=args.find((a,i)=>!a.startsWith('--')&&args[i-1]!=='--since')||(launcherLog&&existsSync(launcherLog)?launcherLog:'conformance.jsonl');
const rows=readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return null}}).filter(r=>r&&(!since||r.t>=since));
const ok=r=>!r.rp_code||r.rp_code[0]==='0';
const has=(msg,f=()=>true)=>rows.some(r=>r.msg===msg&&f(r));
const okResp=msg=>rows.some(r=>r.msg===msg&&r.dir==='in'&&r.rp_code&&ok(r));
const plantsIn=msg=>new Set(rows.filter(r=>r.msg===msg&&r.dir==='in'&&ok(r)).map(r=>r.plant));
const ex=t=>rows.some(r=>r.msg==='ExchangeOrderNotification'&&r.report_type===t);
// reconnect: a plant logs in again without a logout in between
let reconnect=false;{const on={};let marked=false;for(const r of rows){if(r.msg==='UserLogin'){marked=true;for(const k in on)on[k]=false;continue}if(r.msg==='ResponseLogin'&&ok(r)){if(on[r.plant]&&marked)reconnect=true;on[r.plant]=true}if(r.msg==='RequestLogout'||r.msg==='ForcedLogout')on[r.plant]=false}}
const steps=[
 ['1','Login on 4 plants (ticker, order, P&L, history)',plantsIn('ResponseLogin').size>=4],
 ['2','Market data subscribe and unsubscribe',has('RequestMarketDataUpdate',r=>r.request==='SUBSCRIBE')&&has('RequestMarketDataUpdate',r=>r.request==='UNSUBSCRIBE')],
 ['3','History bars requested (time bar replay)',has('RequestTimeBarReplay')],
 ['4','Market order filled',has('RequestNewOrder',r=>r.price_type==='MARKET')&&ex('fill')],
 ['4b','Flatten (exit position)',okResp('ResponseExitPosition')],
 ['5','Limit order working',has('RequestNewOrder',r=>r.price_type==='LIMIT')],
 ['5b','Order modified',okResp('ResponseModifyOrder')],
 ['5c','Order cancelled',okResp('ResponseCancelOrder')&&ex('cancel')],
 ['6','Stop order',has('RequestNewOrder',r=>r.price_type==='STOP_MARKET')],
 ['7','Bracket order (TP and SL)',okResp('ResponseBracketOrder')],
 ['9','Cancel all',okResp('ResponseCancelAllOrders')],
 ['10','Reconnect after a network drop',reconnect],
 ['12','Logout on 4 plants',plantsIn('ResponseLogout').size>=4],
];
const rejects=rows.filter(r=>r.dir==='in'&&/^Response(NewOrder|ModifyOrder|CancelOrder|BracketOrder|CancelAllOrders|ExitPosition)$/.test(r.msg)&&r.rp_code&&!ok(r));
console.log('Session log: '+file+(since?' (since '+since+')':'')+' · '+rows.length+' lines');
for(const [n,label,done] of steps)console.log((done?'  ✓ ':'  · ')+n.padEnd(4)+label);
if(rejects.length){console.log('Rejected by Rithmic:');for(const r of rejects)console.log('  '+r.t+' '+r.msg+' · '+r.rp_code.join(' '))}
const left=steps.filter(s=>!s[2]).length;console.log(left?left+' step(s) not in the log yet. Step 11 (reconnect off) is checked by eye.':'Every logged step is there. Step 11 (reconnect off) is checked by eye.');
