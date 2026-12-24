// ZAFA home, "What's inside a candle?": one candle opens into its footprint on click, then the reader decides.
// The scenario is scripted and local (no market data). Nothing is drawn unless the step, the size, the hovered price
// or the outcome changes, so the section costs nothing while the page is still.
(()=>{'use strict';
const sec=document.getElementById('inside'),cv=document.getElementById('insideCanvas');if(!sec||!cv)return;
const ctx=cv.getContext('2d'),steps=[...sec.querySelectorAll('.in-step')],res=document.getElementById('insideResult'),btns=[...sec.querySelectorAll('[data-side]')];
const tr=(en,ro)=>window.ZafaI18n?ZafaI18n.tr(en,ro):en,ro=window.ZafaI18n&&ZafaI18n.lang==='ro';
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEAL='79,209,197',CORAL='255,107,90',INK='238,241,248',MUTED='169,177,199',GOLD='232,201,135';
const MONO='"JetBrains Mono",ui-monospace,monospace';
// open, high, low, close
const PAST=[[26499,26503,26497,26502],[26502,26508,26500,26506],[26506,26509,26502,26503],[26503,26507,26501,26506],[26506,26507,26498,26499],[26499,26502,26497,26501],[26501,26502,26493,26494],[26494,26497,26491,26496],[26496,26496,26488,26489],[26489,26492,26485,26486]];
const FOCUS=[26486,26487,26474,26478];
const NEXT=[[26478,26480,26476,26479],[26479,26484.5,26478,26484],[26484,26488,26482.5,26487],[26487,26491,26486,26490.5],[26490.5,26493,26489,26491]];
// footprint rows from high to low: [sold at bid, bought at ask]
const ROWS=[[38,61],[142,96],[205,118],[231,140],[264,121],[318,152],[287,133],[342,160],[365,171],[402,214],[448,236],[531,305],[912,188],[1240,96]];
const LOWS=2,sold=ROWS.slice(-LOWS).reduce((s,r)=>s+r[0],0),MAX=1240;
const ENTRY=26478,PLAN={buy:{sl:26472,tp:26490},sell:{sl:26484,tp:26466}},RISK=6;
const num=n=>n.toLocaleString(ro?'ro-RO':'en-US');
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,rgba=(c,a)=>'rgba('+c+','+cl(a).toFixed(3)+')';
let W=0,H=0,cur=0,target=0,side=null,out=0,raf=0,last=0,seen=false;
function size(){const r=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=Math.round(W*r);cv.height=Math.round(H*r);ctx.setTransform(r,0,0,r,0,0)}
// the four steps: click the chart, the main button or a dot. With WebGL, step 0 is the glass candle of home-fx.js
let step=0,from=0,run=1,hover=-1;
const next=document.getElementById('inNext'),dots=[...sec.querySelectorAll('[data-step-to]')],stageEl=cv.parentElement;
const LABEL=[tr('Open the candle','Deschide lumânarea'),tr('Find the trick','Găsește șmecheria'),tr('Your turn','E rândul tău'),tr('Start again','Ia-o de la capăt')];
function mark(){sec.dataset.step=step;steps.forEach((s,k)=>s.classList.toggle('on',k===step));dots.forEach((d,k)=>d.setAttribute('aria-current',k===step?'step':'false'));next.textContent=LABEL[step];stageEl.classList.toggle('can',step<3)}
function go(i){i=cl(i,0,3);if(i===step)return;if(i<3){side=null;out=0;res.textContent='';btns.forEach(b=>b.setAttribute('aria-pressed','false'))}
  if(step===0&&sec.classList.contains('glass'))cur=.45;from=cur;step=target=i;run=0;hover=-1;mark();sec.dispatchEvent(new CustomEvent('zafa:step',{detail:i}));kick()}
next.addEventListener('click',()=>go(step===3?0:step+1));dots.forEach((d,k)=>d.addEventListener('click',()=>go(k)));
stageEl.addEventListener('click',()=>{if(step<3)go(step+1)});
// price path inside one forming candle: open, first extreme, second extreme, close
function forming([o,h,l,c],q){const a=c>=o?[o,l,h,c]:[o,h,l,c],k=Math.min(2,Math.floor(q*3)),v=mix(a[k],a[k+1],q*3-k),s=a.slice(0,k+1).concat(v);return [o,Math.max(...s),Math.min(...s),v]}
function text(s,x,y,c,a,f,al='left'){ctx.font=f;ctx.fillStyle=rgba(c,a);ctx.textAlign=al;ctx.fillText(s,x,y)}
function draw(){
  const p=cur,zoom=p<=1?p:p<=2?1:3-p,back=cl(p-2),nums=cl((zoom-.62)/.38),mark=p<=2?cl(p-1):cl(3-p),axis=W<520?52:66,plot=W-axis,small=W<520;
  const sp=Math.exp(mix(Math.log(plot/(small?12.5:14)),Math.log(plot*1.5),zoom)),cx=plot*mix(mix(.74,.5,zoom),.52,back*(1-zoom)),X=i=>cx+(i-PAST.length)*sp;
  const hi=mix(26512,26488.2,zoom),lo=mix(26462,26472.8,zoom),top=14,Y=v=>top+(hi-v)/(hi-lo)*(H-2*top),row=Y(0)-Y(1);
  ctx.clearRect(0,0,W,H);ctx.textBaseline='middle';
  // price grid
  const st=zoom>.6?2:10;ctx.lineWidth=1;for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st){const y=Math.round(Y(v))+.5;ctx.strokeStyle='rgba(38,44,66,.55)';ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(plot,y);ctx.stroke();text(v.toFixed(0),W-6,y,MUTED,.62,'500 11px '+MONO,'right')}
  const bw=Math.min(sp*.62,small?26:38),candle=(c,x,w,a)=>{if(a<=.01||x<-w||x>plot+w)return;const col=c[3]>=c[0]?TEAL:CORAL;ctx.fillStyle=rgba(col,a);ctx.fillRect(x-.75,Y(c[1]),1.5,Y(c[2])-Y(c[1]));const a1=Y(Math.max(c[0],c[3])),a2=Y(Math.min(c[0],c[3]));ctx.fillRect(x-w/2,a1,w,Math.max(1.5,a2-a1))};
  ctx.save();ctx.beginPath();ctx.rect(0,0,plot,H);ctx.clip();
  PAST.forEach((c,i)=>candle(c,X(i),bw,(1-zoom)*mix(.42,.8,back)));
  const fx=X(PAST.length),fw=Math.min(plot*.86,440),left=fx-fw/2;
  // the candle steps aside and its rows open
  const x0=mix(fx,left+7,ease(cl((zoom-.35)/.5)));candle(FOCUS,x0,mix(bw,10,ease(cl((zoom-.35)/.5))),1);
  if(zoom>.35){const open=ease(cl((zoom-.35)/.5)),gx=left+22,half=(fw-22)/2*open,mid=gx+(fw-22)/2,h=Math.max(2,row-3);
    ROWS.forEach(([b,a],k)=>{const v=FOCUS[1]-k,y=Y(v),hot=k>=ROWS.length-LOWS,dim=hot?1:1-.62*mark,big=hot?mark:0;
      ctx.fillStyle=rgba(CORAL,(.06+.5*Math.sqrt(b/MAX)*(.55+.45*big))*open*dim);ctx.fillRect(mid-half,y-h/2,half-1.5,h);
      ctx.fillStyle=rgba(TEAL,(.06+.5*Math.sqrt(a/MAX)*.55)*open*dim);ctx.fillRect(mid+1.5,y-h/2,half-1.5,h);
      if(k===hover&&nums>.9){ctx.strokeStyle=rgba(INK,.7);ctx.lineWidth=1;ctx.strokeRect(mid-half-1.5,y-h/2-.5,half*2+3,h+1);const dl=a-b;if(!small)text((dl>0?'+':'−')+num(Math.abs(dl)),mid+half+12,y,dl>0?TEAL:CORAL,1,'700 13px '+MONO)}
      if(nums>0){const f=(hot&&mark>.5?'700 ':'500 ')+(small?12:14)+'px '+MONO;text(num(b),mid-14,y,INK,nums*dim*.95,f,'right');text(num(a),mid+14,y,INK,nums*dim*.95,f)}});
    if(mark>0){const y1=Y(FOCUS[2]+LOWS-1)-h/2-3,y2=Y(FOCUS[2])+h/2+3;ctx.strokeStyle=rgba(GOLD,mark*zoom);ctx.lineWidth=1.5;ctx.strokeRect(mid-half-3,y1,(half+3)*2,y2-y1)}}
  // decision: entry, then the plan and what happened next
  if(back>.5){const a=cl((back-.5)*2),plan=side&&PLAN[side],x1=X(PAST.length)+bw,n=out*NEXT.length;
    const line=(v,c,s,al)=>{const y=Math.round(Y(v))+.5;ctx.strokeStyle=rgba(c,al);ctx.lineWidth=1.25;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(plot,y);ctx.stroke();ctx.setLineDash([]);ctx.font='700 11px '+MONO;const w=ctx.measureText(s).width+12;ctx.fillStyle='rgba(14,18,32,'+al+')';ctx.fillRect(plot-w-2,y-9,w,18);text(s,plot-8,y,c,al,'700 11px '+MONO,'right')};
    let px=ENTRY,exit=null;for(let i=0;i<NEXT.length&&n>i;i++){const c=forming(NEXT[i],cl(n-i));candle(c,X(PAST.length+1+i),bw,1);px=c[3];if(plan&&!exit){if(side==='buy'){if(c[2]<=plan.sl)exit='sl';else if(c[1]>=plan.tp)exit='tp'}else{if(c[1]>=plan.sl)exit='sl';else if(c[2]<=plan.tp)exit='tp'}}}
    if(plan){line(plan.tp,TEAL,'TP',a);line(plan.sl,CORAL,'SL',a)}
    const r=exit?(exit==='tp'?2:-1):(px-ENTRY)/RISK*(side==='sell'?-1:1),sgn=r>0?'+':r<0?'−':'';
    line(ENTRY,INK,plan?(side==='buy'?'BUY ':'SELL ')+sgn+Math.abs(r).toFixed(1)+'R':'?',a*.9)}
  ctx.restore();
}
function tick(now){raf=0;const d=Math.min(250,now-last);last=now;if(run<1){run=reduce?1:Math.min(1,run+d/(750+350*Math.abs(target-from)));cur=mix(from,target,ease(run));if(run>=1)cur=target}
  if(side&&out<1){out=reduce?1:Math.min(1,out+d/3200);if(out>=1)finish()}
  draw();if(run<1||(side&&out<1))wake()}
function wake(){if(!raf&&seen)raf=requestAnimationFrame(tick)}
function kick(){if(!raf)last=performance.now();wake()}
function finish(){res.textContent=side==='buy'
  ?tr('Take profit hit: +2R. Absorption helped this time. It is a clue, not a guarantee.','Take profit atins: +2R. Absorbția a ajutat de data asta. E un indiciu, nu o garanție.')
  :tr('Stopped out: −1R. The stop was on the chart before the entry, so the loss stayed small.','Stop loss atins: −1R. Stopul era pe grafic dinainte, așa că pierderea a rămas mică.')}
btns.forEach(b=>b.addEventListener('click',()=>{side=b.dataset.side;out=0;res.textContent='';btns.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));kick()}));
sec.querySelector('[data-sold]').textContent=num(sold);
// hovering the footprint reads one price: its row and its delta
stageEl.addEventListener('pointermove',e=>{if(cur<1||cur>2)return;const y=e.clientY-cv.getBoundingClientRect().top,v=26488.2-(y-14)/(H-28)*(26488.2-26472.8),k=Math.round(FOCUS[1]-v),n=k>=0&&k<ROWS.length?k:-1;if(n!==hover){hover=n;kick()}},{passive:true});
stageEl.addEventListener('pointerleave',()=>{if(hover>=0){hover=-1;kick()}});
new ResizeObserver(()=>{size();if(seen)kick()}).observe(cv);
new IntersectionObserver(es=>{seen=es[0].isIntersecting;if(seen)kick()},{rootMargin:'120px'}).observe(sec);
mark();
})();
