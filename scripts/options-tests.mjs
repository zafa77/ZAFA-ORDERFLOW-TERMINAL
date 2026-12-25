// Options maths (options-core.js): known Black-Scholes values, finite differences, exposure signs, walls and flip.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const O=createRequire(import.meta.url)('../options-core.js');
const near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<e,(m||'')+': '+a+' / '+b);
let n=0;const t=(name,f)=>{f();n++};
const leg=(oi,vol=0,iv=.2)=>({bid:1,ask:1.1,iv,oi,vol}),chain=(rows,years=1/365)=>({symbol:'T',spot:100,expiries:[{id:'a',years,rows}]});

t('textbook price: S 100, K 100, 20%, one year, no interest',()=>{const c=O.greeks(true,100,100,.2,1),p=O.greeks(false,100,100,.2,1);near(c.price,7.9656,1e-3);near(p.price,7.9656,1e-3);near(c.delta,.53983,1e-4);near(c.gamma,.019848,1e-5)});
t('put-call parity, and delta and gamma against finite differences',()=>{for(const k of [90,97,100,104,112])for(const y of [2/8760,.01,.3]){const c=O.greeks(true,100,k,.25,y),p=O.greeks(false,100,k,.25,y),h=.01,f=s=>O.greeks(true,s,k,.25,y);
  near(c.price-p.price,100-k,1e-4,'parity');near(c.delta-p.delta,1,1e-9);near(c.gamma,p.gamma,1e-12);near(c.delta,(f(100+h).price-f(100-h).price)/(2*h),2e-3,'delta '+k);near(c.gamma,(f(100+h).delta-f(100-h).delta)/(2*h),2e-3,'gamma '+k)}});
t('at the bell and on broken input there is no NaN',()=>{const g=O.greeks(true,100,100,.2,0);assert.ok(Object.values(g).every(Number.isFinite));assert.equal(O.greeks(true,100,100,0,1),null);assert.equal(O.greeks(true,100,100,undefined,1),null);
  assert.deepEqual(O.levels(chain([{k:100,call:{oi:50},put:null}])).rows,[{k:100,call:0,put:0,net:0}])});
t('exposure of one line, by hand',()=>{const g=O.greeks(true,100,101,.2,1/365).gamma,[r]=O.exposure(chain([{k:101,call:leg(500),put:leg(200)}]));near(r.call,g*500*100*100*100*.01,1e-6);near(r.put,-g*200*100*100*100*.01,1e-6);near(r.net,r.call+r.put,1e-9)});
t('open interest or volume, one expiry or all',()=>{const c=chain([{k:101,call:leg(500,1000),put:leg(0)}]);c.expiries.push({id:'b',years:2/365,rows:[{k:101,call:leg(500),put:leg(0)}]});
  near(O.total(c,{expiry:'a',by:'vol'}),2*O.total(c,{expiry:'a'}),1e-6);near(O.total(c),O.total(c,{expiry:'a'})+O.total(c,{expiry:'b'}),1e-6)});
t('walls and flip',()=>{const l=O.levels(chain([{k:95,call:leg(0),put:leg(900)},{k:97,call:leg(0),put:leg(300)},{k:103,call:leg(300),put:leg(0)},{k:105,call:leg(900),put:leg(0)}],5/365));
  assert.equal(l.callWall,103,'300 near the price weigh more than 900 far away');assert.equal(l.putWall,97);assert.ok(l.flip>99&&l.flip<101,'symmetric chain flips near the middle: '+l.flip);
  assert.equal(O.levels(chain([{k:100,call:leg(5),put:leg(0)}])).flip,null,'only calls: no flip');assert.equal(O.levels(chain([])).callWall,null)});
t('who was the taker',()=>{const q={bid:1,ask:1.2,size:10};assert.deepEqual([1.2,1,1.1].map(price=>O.taker({...q,price})),['buy','sell','mid']);near(O.premium({price:1.1,size:10}),1100,1e-9)});
t('the simulated chain is marked, repeatable and sound',()=>{for(const s of Object.keys(O.DEMO)){const d=O.demo(s);assert.deepEqual(d,O.demo(s));assert.equal(d.demo,true);assert.equal(d.candles.at(-1).c,d.spot);
  for(const e of d.expiries)for(const r of e.rows)for(const o of [r.call,r.put])assert.ok(o.ask>o.bid&&o.bid>=0&&o.iv>.05&&o.oi>=0&&o.vol>=0,JSON.stringify([s,e.id,r]));
  for(const by of ['oi','vol'])for(const expiry of ['0dte','1d','week','all']){const l=O.levels(d,{by,expiry});assert.ok(l.callWall>=d.spot-2&&l.putWall<=d.spot+2&&l.flip!==null,JSON.stringify([s,by,expiry,l.callWall,l.putWall,l.flip]))}
  for(const x of d.trades)assert.ok(x.price>=x.bid&&x.price<=x.ask&&x.m>=570&&x.m<=810)}});
console.log('Options maths tests: '+n+' passed.');
