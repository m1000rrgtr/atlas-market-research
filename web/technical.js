export function aggregateBars(rows, interval) {
  if(interval==='day')return rows;
  const out=[];
  for(const r of rows){
    const d=new Date(r.date+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
    const key=interval==='week'?d.toISOString().slice(0,10):r.date.slice(0,7);
    const prev=out.at(-1);
    if(prev?.key!==key){out.push({...r,key});continue;}
    prev.high=prev.high==null||r.high==null?null:Math.max(prev.high,r.high);
    prev.low=prev.low==null||r.low==null?null:Math.min(prev.low,r.low);
    prev.volume=prev.volume==null||r.volume==null?null:prev.volume+r.volume;
    prev.close=r.close;prev.date=r.date;
  }
  return out;
}
export function indicators(bars){
  const p=bars.map(x=>x.close);
  const ema=(a,n)=>{let e=null;return a.map(v=>(e=e==null?v:e+(v-e)*2/(n+1)))};
  const fast=ema(p,12),slow=ema(p,26),dif=fast.map((v,i)=>v-slow[i]),signal=ema(dif,9);
  let gain=0,loss=0;
  return bars.map((x,i)=>{
    const ma=n=>i<n-1?null:p.slice(i+1-n,i+1).reduce((s,v)=>s+v,0)/n;
    const delta=i?p[i]-p[i-1]:0;
    if(i<=14){gain+=Math.max(delta,0)/14;loss+=Math.max(-delta,0)/14;}
    else{gain=(gain*13+Math.max(delta,0))/14;loss=(loss*13+Math.max(-delta,0))/14;}
    const rsi=i<14?null:gain+loss===0?50:100*gain/(gain+loss);
    const ma20=ma(20),dev=ma20===null?null:Math.sqrt(p.slice(i-19,i+1).reduce((s,v)=>s+(v-ma20)**2,0)/20);
    return {...x,ma5:ma(5),ma10:ma(10),ma20,rsi,dif:i>=33?dif[i]:null,macdSignal:i>=33?signal[i]:null,upper:dev==null?null:ma20+2*dev,lower:dev==null?null:ma20-2*dev};
  });
}
