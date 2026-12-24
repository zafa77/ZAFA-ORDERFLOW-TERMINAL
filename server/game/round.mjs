// One leaderboard round. The price is made here step by step and each step is sent when its time comes, so the page never knows a future price;
// orders are filled here at the last price sent. The result is therefore the server's own, not something the page claims.
export const STEPS=200,STEP_MS=100,POINT=20,MAX_ORDERS=60;
const cents=x=>Math.round(x*100)/100;
/** send(object) writes to the page, finish({score,hold}) is called once at the end, stop(reason) when the round is broken off. */
export function startRound({send,finish,stop,now=()=>Date.now(),later=(f,ms)=>setTimeout(f,ms),random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/2**32}){
  let i=0,v=0,price=0,side=0,entry=0,sum=0,orders=0,start=0,over=false;
  const fill=()=>{sum+=(price-entry)*side*POINT};
  const next=()=>{v=v*.86+(random()-.5)*2.6;price=cents(price+v+(random()-.5)*1.6);i++;return price};
  const beat=()=>{if(over)return;const due=Math.min(STEPS,Math.floor((now()-start)/STEP_MS)),from=i+1,p=[];while(i<due)p.push(next());if(p.length)send({i:from,p});
    if(i>=STEPS){fill();over=true;finish({score:Math.round(sum),hold:Math.round(price*POINT)});return}
    later(beat,Math.max(5,start+(i+1)*STEP_MS-now()))};
  return {
    order(text){if(over)return;const d={'1':1,'-1':-1,'0':0}[text];if(d===undefined||++orders>MAX_ORDERS){over=true;stop('orders');return}
      const first=!start;if(first&&!d)return;if(d===side)return;
      fill();side=d;entry=price;if(first)start=now();send({f:[i,price,d,sum]});if(first)later(beat,STEP_MS)},
    end(){over=true},get started(){return start>0}}}
