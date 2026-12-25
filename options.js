// Options page: one price scale shared by the chart and by the exposure bars, the chain and the large trades. Simulated data only (options-core.js, demo).
(()=>{'use strict';
const O=window.ZafaOptions,$=id=>document.getElementById(id),RO=window.ZafaI18n?.lang==='ro',tr=(en,ro)=>RO?ro:en,loc=RO?'ro-RO':'en-US';
const CALL='#2BAA9E',PUT='#E8543F',NS='http://www.w3.org/2000/svg';
const num=(x,d=0)=>x.toLocaleString(loc,{minimumFractionDigits:d,maximumFractionDigits:d});
function money(x,sign=false){const a=Math.abs(x),[v,u,d]=a>=1e9?[a/1e9,tr('B',' mld.'),2]:a>=1e6?[a/1e6,tr('M',' mil.'),a>=1e8?0:1]:[a/1e3,tr('K',' mii'),0],s=x<0?'−':sign?'+':'';return RO?s+num(v,d)+u+' $':s+'$'+num(v,d)+u}
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const EXP={'0dte':'0DTE','1d':tr('tomorrow','mâine'),week:tr('4 days','4 zile'),all:tr('all expiries','toate expirările')};
const st={sym:'QQQ',exp:'0dte',by:'oi',all:false};let chain,lv,scale=null;
const node=(tag,attrs,text)=>{const e=document.createElementNS(NS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(text!==undefined)e.textContent=text;return e};
const td=(text,cls)=>{const e=document.createElement('td');e.textContent=text;if(cls)e.className=cls;return e};

function draw(){const svg=$('opSvg'),W=svg.clientWidth,H=svg.clientHeight;if(!W)return;svg.replaceChildren();svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const small=W<620,top=8,bottom=H-26,rows=lv.rows.filter(r=>Math.abs(r.k-chain.spot)<=(small?8:11)),lo=rows[0].k-.7,hi=rows.at(-1).k+.7,y=p=>bottom-(p-lo)/(hi-lo)*(bottom-top);
  const cw=Math.round(W*(small?.44:.6)),left=small?0:158,axis=small?40:56,gx=cw+axis,half=(W-gx)/2,zero=gx+half,max=Math.max(...rows.map(r=>Math.max(r.call,-r.put)),1),bw=v=>v/max*(half-6),h=Math.min(18,(bottom-top)/(rows.length+.4)-2);
  const add=(tag,a,t)=>svg.append(node(tag,a,t));
  for(const r of rows)if(r.k%5===0){add('line',{x1:0,x2:W,y1:y(r.k),y2:y(r.k),stroke:'#1E2438'});add('text',{x:cw+axis/2,y:y(r.k)+4,'text-anchor':'middle'},num(r.k))}
  // candles
  const n=chain.candles.length,step=(cw-left-14)/n;chain.candles.forEach((c,i)=>{const x=left+8+step*(i+.5),col=c.c>=c.o?'#8FA0C8':'#5B668C';add('line',{x1:x,x2:x,y1:y(c.h),y2:y(c.l),stroke:col});add('rect',{x:x-step*.33,width:step*.66,y:y(Math.max(c.o,c.c)),height:Math.max(1,Math.abs(y(c.o)-y(c.c))),fill:col});
    if(c.m%(small?120:60)===0)add('text',{x,y:H-6,'text-anchor':'middle'},clock(c.m))});
  // exposure
  for(const r of rows){if(bw(r.call)>=.5)add('rect',{x:zero+1,y:y(r.k)-h/2,width:bw(r.call),height:h,rx:3,fill:CALL});if(bw(-r.put)>=.5){const w=bw(-r.put);add('rect',{x:zero-1-w,y:y(r.k)-h/2,width:w,height:h,rx:3,fill:PUT})}}
  add('line',{x1:zero,x2:zero,y1:top,y2:bottom,stroke:'#4A5270'});add('text',{x:zero,y:H-6,'text-anchor':'middle'},tr('GEX per strike','GEX pe strike'));
  // levels, with their names pushed apart where they would touch
  const marks=[['Call wall',lv.callWall,'#4FD1C5',''],['Put wall',lv.putWall,'#FF6B5A',''],['Gamma flip',lv.flip,'#B48CFF','6 5'],[tr('Price','Preț'),chain.spot,'#F6C343','2 4']].filter(m=>m[1]!==null&&m[1]>lo&&m[1]<hi).sort((a,b)=>b[1]-a[1]);
  const gap=24;let last=-99;const at=marks.map(m=>last=Math.max(y(m[1]),last+gap,top+12));for(let i=at.length-1,lim=bottom-12;i>=0;i--){at[i]=Math.min(at[i],lim);lim=at[i]-gap}
  marks.forEach(([,p,col,dash])=>{add('line',{x1:left,x2:cw,y1:y(p),y2:y(p),stroke:col,'stroke-width':2,'stroke-dasharray':dash});add('line',{x1:gx,x2:W,y1:y(p),y2:y(p),stroke:col,'stroke-opacity':.45,'stroke-dasharray':dash});
    });
  // on a phone there is no room for names: the figures above carry the same line colours
  if(!small)marks.forEach(([name,p,col],i)=>{const text=name+' '+num(p,p%1?2:0),w=text.length*7+16;add('path',{d:`M${w} ${at[i]}L${left} ${y(p)}`,stroke:col,fill:'none'});add('rect',{x:0,y:at[i]-11,width:w,height:22,rx:7,fill:'#0E1220',stroke:col});add('text',{x:8,y:at[i]+4,class:'lv'},text)});
  svg.append(node('rect',{id:'opHot',x:gx,width:W-gx,height:h+4,y:-99,fill:'#fff','fill-opacity':.1,rx:4}));
  scale={rows,y,h,gx,W,H,lo,hi,top,bottom}}
function hover(e){const box=$('opSvg').getBoundingClientRect(),py=e.clientY-box.top,s=scale,tip=$('opTip');if(!s)return;const p=s.lo+(s.bottom-py)/(s.bottom-s.top)*(s.hi-s.lo),r=s.rows.reduce((a,b)=>Math.abs(b.k-p)<Math.abs(a.k-p)?b:a);
  $('opHot').setAttribute('y',s.y(r.k)-s.h/2-2);const b=document.createElement('b');b.textContent='Strike '+num(r.k);tip.replaceChildren(b,...[['Call',r.call],['Put',r.put],['Net',r.net]].map(([n,v])=>{const d=document.createElement('div');d.textContent=n+' '+money(v,true);return d}));tip.hidden=false;
  const x=e.clientX-box.left;tip.style.left=Math.max(0,Math.min(s.W-tip.offsetWidth,x-tip.offsetWidth-18<0?x+18:x-tip.offsetWidth-18))+'px';tip.style.top=Math.max(0,Math.min(s.H-tip.offsetHeight,py-tip.offsetHeight/2))+'px'}
function leave(){$('opTip').hidden=true;$('opHot')?.setAttribute('y',-99)}

function table(){const id=st.exp==='all'?'0dte':st.exp,e=chain.expiries.find(x=>x.id===id),n=st.all?99:8;
  $('opChainOf').textContent=chain.symbol+', '+EXP[id]+(st.exp==='all'?tr(' (the chain shows one expiry)',' (lanțul arată o singură expirare)'):'');$('opAll').textContent=st.all?tr('Fewer strikes','Mai puține'):tr('All strikes','Toate');$('opAll').setAttribute('aria-pressed',String(st.all));
  const cols=[['OI','wide'],['Vol',''],['IV','wide'],['Delta','wide'],['Gamma','wide'],[tr('Bid / ask','Bid / ask'),'']],th=(t,c,k)=>{const x=document.createElement('th');x.scope='col';x.textContent=t;x.className=c+(k?' k':'');return x};
  $('opCols').replaceChildren(...cols.map(c=>th(c[0],c[1])),th('Strike','',true),...cols.slice().reverse().map(c=>th(c[0],c[1])));
  const leg=(o,call,r)=>{const g=O.greeks(call,chain.spot,r.k,o.iv,e.years),itm=(call?r.k<chain.spot:r.k>chain.spot)?' itm':'',c=[td(num(o.oi),'wide'+itm),td(num(o.vol),itm),td(num(o.iv*100,1)+'%','wide'+itm),td(num(Math.round(g.delta*100)/100+0,2),'wide'+itm),td(num(g.gamma,3),'wide'+itm),td(num(o.bid,2)+' / '+num(o.ask,2),'nw'+itm)];return call?c:c.reverse()};
  let above=false;$('opRows').replaceChildren(...e.rows.filter(r=>Math.abs(r.k-chain.spot)<=n).map(r=>{const row=document.createElement('tr');if(!above&&r.k>chain.spot){above=true;row.className='atm'}row.append(...leg(r.call,true,r),td(num(r.k),'k'),...leg(r.put,false,r));return row}))}
function trades(){const WHO={buy:tr('bought','cumpărat'),sell:tr('sold','vândut'),mid:tr('unclear','neclar')};
  $('opTrades').replaceChildren(...chain.trades.filter(t=>st.exp==='all'||t.expiry===st.exp).slice(0,10).map(t=>{const row=document.createElement('tr'),a=td(''),b=document.createElement('b'),s=document.createElement('small'),w=document.createElement('span'),k=O.taker(t);b.textContent=num(t.k)+(t.call?' Call':' Put');w.textContent=WHO[k];w.className=k;s.append(clock(t.m)+' · '+(st.exp==='all'?EXP[t.expiry]+' · ':''),w);a.append(b,s);row.append(a,td(num(t.size)),td(money(O.premium(t))));return row}));
  if(!$('opTrades').children.length){const row=document.createElement('tr'),c=td(tr('No large trades on this expiry.','Nicio tranzacție mare pe expirarea asta.'));c.colSpan=3;row.append(c);$('opTrades').append(row)}}
function say(){const f=lv.flip,up=lv.net>=0;
  $('opSay').textContent=(up?tr('The total is positive: under the usual assumption, dealers sell rises and buy dips, which calms the price.','Totalul e pozitiv: după presupunerea obișnuită, dealerii vând pe creștere și cumpără pe scădere, ceea ce liniștește prețul.')
    :tr('The total is negative: under the usual assumption, dealers buy rises and sell dips, which can make moves larger.','Totalul e negativ: după presupunerea obișnuită, dealerii cumpără pe creștere și vând pe scădere, ceea ce poate mări mișcările.'))
    +(f===null?'':' '+tr(`Price is ${num(Math.abs(chain.spot-f),2)} ${chain.spot>f?'above':'below'} the gamma flip.`,`Prețul e cu ${num(Math.abs(chain.spot-f),2)} ${chain.spot>f?'peste':'sub'} gamma flip.`))}
function render(){chain=O.demo(st.sym);lv=O.levels(chain,{expiry:st.exp,by:st.by});for(const [id,k] of [['opSym','sym'],['opExp','exp'],['opBy','by']])for(const b of $(id).children)b.setAttribute('aria-pressed',String(b.dataset.v===st[k]));
  $('opSpot').textContent=num(chain.spot,2);$('opNet').textContent=money(lv.net,true);$('opCall').textContent=lv.callWall===null?'–':num(lv.callWall);$('opPut').textContent=lv.putWall===null?'–':num(lv.putWall);$('opFlip').textContent=lv.flip===null?'–':num(lv.flip,2);leave();draw();table();trades();say()}
for(const [id,k] of [['opSym','sym'],['opExp','exp'],['opBy','by']])$(id).addEventListener('click',e=>{const b=e.target.closest('button');if(b){st[k]=b.dataset.v;render()}});
$('opAll').onclick=()=>{st.all=!st.all;table()};
$('opSvg').addEventListener('pointermove',hover);$('opSvg').addEventListener('pointerdown',hover);$('opSvg').addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')leave()});
let w=0;new ResizeObserver(()=>{const n=$('opSvg').clientWidth;if(n!==w){w=n;leave();draw()}}).observe($('opSvg'));render();
})();
