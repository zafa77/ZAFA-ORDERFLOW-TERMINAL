import {readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const pages=['index.html','terminal.html','academy.html','privacy.html','terms.html','faq.html','community.html','calendar.html','trade.html','multi.html','evaluation.html','how.html','robot-box.html','404.html'];
const scripts=['terminal.js','flow-render.js','academy-app.js','privacy.js','home.js','fx.js','story.js','home-fx.js','globe.js','calendar.js','community.js','chart-link.js','candle-replay.js','multi.js','market-data.js','tape.js','heat-past.js','liq-map.js','advanced-flow.js','flow-alerts.js','strategy.js','monte-carlo.js','robot.js','robot-test.js','ai-link.js','robot-example.js','prop-rules.js','exec-core.js','zafa-trade.js','zen.js','i18n.js','site.js','holo.js','profiles.js','cvd.js','studies.js','chart-tools.js','depth3d.js','sources.js','alpaca.js','twelve.js','ct-web.js','play.js','game-board.js','dial.js','card.js','evaluation.js','how.js','how-screen.js','journal-data.js','palette.js','market-menu.js','rithmic-brand.js'];
const styles=['zafa-trade.css','zen.css','site.css','holo.css','palette.css','market-menu.css'];
// Rithmic's own artwork (binary files, copied as they are)
const brand=['trading-platform-by-rithmic-gray.png','trading-platform-by-rithmic-black.png','powered-by-omne-grey.svg','powered-by-omne-blue.png'].map(f=>'brand/'+f);
const assets=[...pages,...scripts,...styles,'calendar-data.json','_headers'];
const secretPatterns=[
 /sb_secret_[a-zA-Z0-9_-]{20,}/,
 /gh[pousr]_[a-zA-Z0-9]{30,}/,
 /github_pat_[a-zA-Z0-9_]{30,}/,
 /AIza[a-zA-Z0-9_-]{35}/,
 /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
 /eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}/
];
function fail(msg){throw Error(msg)}
for(const path of assets){const text=readFileSync(resolve(root,path),'utf8');if(secretPatterns.some(re=>re.test(text)))fail('Potential credential in '+path+' (value suppressed)');if(path.endsWith('.html')){if(!text.includes('Content-Security-Policy')||!(text.includes("script-src 'self'")||text.includes("default-src 'none'")))fail('Missing strict script policy in '+path);if(path!=='robot-box.html'&&/<script\b[^>]*>\s*[^<\s]/i.test(text)||/<[^>]*\son[a-z]+=["']/i.test(text))fail('Inline executable markup in '+path);for(const match of text.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)){const file=match[1].split('?')[0];if(!file.startsWith('./')||!scripts.includes(file.slice(2)))fail('Unexpected script source in '+path)}}if(path.endsWith('.js')){const check=spawnSync(process.execPath,['--check',resolve(root,path)],{encoding:'utf8'});if(check.status!==0)fail('Invalid script '+path+': '+check.stderr);if(/\beval\s*\(|\bnew\s+Function\s*\(/.test(text))fail('Dynamic evaluation in '+path)}}
{const box=readFileSync(resolve(root,'robot-box.html'),'utf8'),code=box.match(/<script>([\s\S]*)<\/script>/)?.[1]||'',hash=createHash('sha256').update(code).digest('base64');if(!box.includes("content=\"default-src 'none'; script-src 'sha256-"+hash+"' blob:; worker-src blob:\""))fail('robot-box.html: the policy must be exactly the sandbox policy with sha256-'+hash)}
if(!readFileSync(resolve(root,'_headers'),'utf8').includes("frame-ancestors 'self'"))fail('Missing frame protection (only ZAFA pages may frame ZAFA pages)');
const rights=spawnSync(process.execPath,[resolve(root,'scripts/security-tests.mjs')],{cwd:root,encoding:'utf8'});if(rights.status!==0)fail('Account rights mock tests failed: '+rights.stderr);console.log(rights.stdout.trim());
const advanced=spawnSync(process.execPath,[resolve(root,'scripts/advanced-flow-tests.mjs')],{cwd:root,encoding:'utf8'});if(advanced.status!==0)fail('Advanced flow tests failed: '+advanced.stderr);console.log(advanced.stdout.trim());
const bridgeTests=spawnSync(process.execPath,[resolve(root,'scripts/bridge-tests.mjs')],{cwd:root,encoding:'utf8'});if(bridgeTests.status!==0)fail('Bridge tests failed: '+bridgeTests.stderr);console.log(bridgeTests.stdout.trim());
const exec=spawnSync(process.execPath,[resolve(root,'scripts/exec-tests.mjs')],{cwd:root,encoding:'utf8'});if(exec.status!==0)fail('Execution core tests failed: '+exec.stderr);console.log(exec.stdout.trim());
const prop=spawnSync(process.execPath,[resolve(root,'scripts/prop-tests.mjs')],{cwd:root,encoding:'utf8'});if(prop.status!==0)fail('Prop rules tests failed: '+prop.stderr);console.log(prop.stdout.trim());
const iceT=spawnSync(process.execPath,[resolve(root,'scripts/iceberg-tests.mjs')],{cwd:root,encoding:'utf8'});if(iceT.status!==0)fail('Iceberg tests failed: '+iceT.stderr);console.log(iceT.stdout.trim());
const faT=spawnSync(process.execPath,[resolve(root,'scripts/flow-alerts-tests.mjs')],{cwd:root,encoding:'utf8'});if(faT.status!==0)fail('Order-flow alert tests failed: '+faT.stderr);console.log(faT.stdout.trim());
const stT=spawnSync(process.execPath,[resolve(root,'scripts/strategy-tests.mjs')],{cwd:root,encoding:'utf8'});if(stT.status!==0)fail('Strategy builder tests failed: '+stT.stderr);console.log(stT.stdout.trim());
const rbT=spawnSync(process.execPath,[resolve(root,'scripts/robot-tests.mjs')],{cwd:root,encoding:'utf8'});if(rbT.status!==0)fail('Robot tests failed: '+rbT.stderr);console.log(rbT.stdout.trim());
const aiT=spawnSync(process.execPath,[resolve(root,'scripts/ai-link-tests.mjs')],{cwd:root,encoding:'utf8'});if(aiT.status!==0)fail('Claude link tests failed: '+aiT.stderr);console.log(aiT.stdout.trim());
const mcT=spawnSync(process.execPath,[resolve(root,'scripts/monte-carlo-tests.mjs')],{cwd:root,encoding:'utf8'});if(mcT.status!==0)fail('Monte Carlo tests failed: '+mcT.stderr);console.log(mcT.stdout.trim());
const crT=spawnSync(process.execPath,[resolve(root,'scripts/candle-replay-tests.mjs')],{cwd:root,encoding:'utf8'});if(crT.status!==0)fail('Candle replay tests failed: '+crT.stderr);console.log(crT.stdout.trim());
const pfT=spawnSync(process.execPath,[resolve(root,'scripts/profiles-tests.mjs')],{cwd:root,encoding:'utf8'});if(pfT.status!==0)fail('Session profile tests failed: '+pfT.stderr);console.log(pfT.stdout.trim());
const cvdT=spawnSync(process.execPath,[resolve(root,'scripts/cvd-tests.mjs')],{cwd:root,encoding:'utf8'});if(cvdT.status!==0)fail('CVD pane tests failed: '+cvdT.stderr);console.log(cvdT.stdout.trim());
const suT=spawnSync(process.execPath,[resolve(root,'scripts/studies-tests.mjs')],{cwd:root,encoding:'utf8'});if(suT.status!==0)fail('Studies tests failed: '+suT.stderr);console.log(suT.stdout.trim());
const d3T=spawnSync(process.execPath,[resolve(root,'scripts/depth3d-tests.mjs')],{cwd:root,encoding:'utf8'});if(d3T.status!==0)fail('Order book 3D tests failed: '+d3T.stderr);console.log(d3T.stdout.trim());
const frT=spawnSync(process.execPath,[resolve(root,'scripts/flow-render-tests.mjs')],{cwd:root,encoding:'utf8'});if(frT.status!==0)fail('Footprint and heatmap tests failed: '+frT.stderr);console.log(frT.stdout.trim());
const alT=spawnSync(process.execPath,[resolve(root,'scripts/alpaca-tests.mjs')],{cwd:root,encoding:'utf8'});if(alT.status!==0)fail('Alpaca feed tests failed: '+alT.stderr);console.log(alT.stdout.trim());
const tdT=spawnSync(process.execPath,[resolve(root,'scripts/twelve-tests.mjs')],{cwd:root,encoding:'utf8'});if(tdT.status!==0)fail('Twelve Data feed tests failed: '+tdT.stderr);console.log(tdT.stdout.trim());
const cwT=spawnSync(process.execPath,[resolve(root,'scripts/ctrader-web-tests.mjs')],{cwd:root,encoding:'utf8'});if(cwT.status!==0)fail('cTrader web tests failed: '+cwT.stderr);console.log(cwT.stdout.trim());
const gbT=spawnSync(process.execPath,[resolve(root,'scripts/game-board-tests.mjs')],{cwd:root,encoding:'utf8'});if(gbT.status!==0)fail('Game leaderboard tests failed: '+gbT.stderr);console.log(gbT.stdout.trim());
const caT=spawnSync(process.execPath,[resolve(root,'scripts/calendar-tests.mjs')],{cwd:root,encoding:'utf8'});if(caT.status!==0)fail('Calendar tests failed: '+caT.stderr);console.log(caT.stdout.trim());
const bhT=spawnSync(process.execPath,[resolve(root,'scripts/box-history-tests.mjs')],{cwd:root,encoding:'utf8'});if(bhT.status!==0)fail('Range and Renko history tests failed: '+bhT.stderr);console.log(bhT.stdout.trim());
const hpT=spawnSync(process.execPath,[resolve(root,'scripts/heat-past-tests.mjs')],{cwd:root,encoding:'utf8'});if(hpT.status!==0)fail('Heatmap history tests failed: '+hpT.stderr);console.log(hpT.stdout.trim());
const lqT=spawnSync(process.execPath,[resolve(root,'scripts/liq-tests.mjs')],{cwd:root,encoding:'utf8'});if(lqT.status!==0)fail('Liquidation map tests failed: '+lqT.stderr);console.log(lqT.stdout.trim());
const tpT=spawnSync(process.execPath,[resolve(root,'scripts/tape-tests.mjs')],{cwd:root,encoding:'utf8'});if(tpT.status!==0)fail('Past trades tests failed: '+tpT.stderr);console.log(tpT.stdout.trim());
const fbT=spawnSync(process.execPath,[resolve(root,'scripts/feedback-tests.mjs')],{cwd:root,encoding:'utf8'});if(fbT.status!==0)fail('Community messages tests failed: '+fbT.stderr);console.log(fbT.stdout.trim());
const out=resolve(root,'dist');rmSync(out,{recursive:true,force:true});mkdirSync(out,{recursive:true});for(const file of assets)copyFileSync(resolve(root,file),resolve(out,file));
mkdirSync(resolve(out,'brand'));for(const file of brand)copyFileSync(resolve(root,file),resolve(out,file));
console.log('ZAFA: verified '+assets.length+' public assets. Deployment output: dist/. No server code, secrets or SQL copied.');
