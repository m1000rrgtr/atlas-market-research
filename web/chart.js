let bars=[], offset=0, cursor=null, pointerX=0, pointerY=0;
function resetBars(){
  bars=indicators(aggregateBars(state.history?.rows||[],$('period').value));offset=0;cursor=null;draw();
}
function visibleBars(){
  const end=bars.length-offset;
  return bars.slice(Math.max(0,end-Number($('window').value)),end);
}
function draw(){
  const canvas=$('plot'),ctx=canvas.getContext('2d'),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=window.devicePixelRatio||1;
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.scale(ratio,ratio);
  const a=visibleBars();ctx.font='11px system-ui';ctx.lineWidth=1;
  const text=(s,x,y,color='#adbacb')=>{ctx.fillStyle=color;ctx.fillText(s,x,y)};
  if(!a.length){text('尚無可顯示的歷史行情',20,50);$('legend').textContent='—';$('chartdate').textContent='';return}
  const left=4,right=w-55,top=14,bottom=h*.68,subTop=bottom+18,subEnd=h-25,step=(right-left)/a.length;
  const x=i=>left+step*(i+.5);
  const candle=$('mode').value==='candle';
  const overlays=[['ma5','#f8cb73'],['ma10','#82b8fc'],['ma20','#d7a3ed']].filter(([key])=>$(key).checked);
  if($('band').checked)overlays.push(['upper','#90a7a7'],['lower','#90a7a7']);
  const values=a.flatMap(r=>[r.close,...(candle?[r.low,r.high]:[]),...overlays.map(([k])=>r[k])]).filter(Number.isFinite);
  let lo=Math.min(...values),hi=Math.max(...values),pad=(hi-lo)*.06||.1;lo-=pad;hi+=pad;
  const y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
  function line(x1,y1,x2,y2,color){ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  function series(key,color,scale){ctx.strokeStyle=color;ctx.beginPath();let move=true;
    a.forEach((r,i)=>{if(!Number.isFinite(r[key])){move=true;return}const yy=scale(r[key]);if(move)ctx.moveTo(x(i),yy);else ctx.lineTo(x(i),yy);move=false});ctx.stroke()}
  for(let i=0;i<5;i++){const val=hi-i*(hi-lo)/4;line(left,y(val),right,y(val),'#293443');text(fmt(val),right+3,y(val)+3)}
  if(candle){a.forEach((r,i)=>{if(r.low==null||r.high==null||r.open==null)return;
    const color=r.close>=r.open?'#e7898f':'#62c5aa';line(x(i),y(r.low),x(i),y(r.high),color);ctx.fillStyle=color;
    ctx.fillRect(x(i)-step*.31,Math.min(y(r.close),y(r.open)),Math.max(1,step*.62),Math.max(1,Math.abs(y(r.close)-y(r.open))))})}
  else series('close','#8ee3d0',y);
  for(const [key,color] of overlays)series(key,color,y);
  const sub=$('sub').value;
  if(sub==='volume'){
    const max=Math.max(...a.map(r=>r.volume||0),1);
    a.forEach((r,i)=>{if(r.volume==null)return;ctx.fillStyle=r.close>=r.open?'#985d68':'#3c8678';const ht=r.volume/max*(subEnd-subTop);ctx.fillRect(x(i)-step*.3,subEnd-ht,Math.max(1,step*.6),ht)});
    text('量（股）',right+2,subTop+8);
  }else if(sub==='rsi'){
    const sy=v=>subEnd-v/100*(subEnd-subTop);
    for(const n of [30,70]){line(left,sy(n),right,sy(n),'#3a4454');text(String(n),right+3,sy(n))}
    series('rsi','#bc9bea',sy);
  }else{
    const m=Math.max(.001,...a.flatMap(r=>[Math.abs(r.dif||0),Math.abs(r.macdSignal||0),Math.abs((r.dif||0)-(r.macdSignal||0))]));
    const sy=v=>(subTop+subEnd)/2-v/m*(subEnd-subTop)/2;
    line(left,sy(0),right,sy(0),'#394759');
    a.forEach((r,i)=>{if(r.dif==null)return;const v=r.dif-r.macdSignal;ctx.fillStyle=v>0?'#985d68':'#3c8678';ctx.fillRect(x(i)-step*.3,Math.min(sy(0),sy(v)),Math.max(1,step*.6),Math.abs(sy(v)-sy(0)))});
    series('dif','#fcce7d',sy);series('macdSignal','#82b8fc',sy);
  }
  text(a[0].date,left,h-6);text(a.at(-1).date,Math.max(left,right-64),h-6);
  const idx=Math.min(a.length-1,Math.max(0,cursor??a.length-1)),r=a[idx];
  if(cursor!==null){ctx.setLineDash([3,3]);line(x(idx),top,x(idx),subEnd,'#aac4ca');line(left,y(r.close),right,y(r.close),'#677c8c');ctx.setLineDash([]);ctx.beginPath();ctx.arc(x(idx),y(r.close),4,0,Math.PI*2);ctx.fillStyle='#e6edf5';ctx.fill()}
  $('legend').textContent=r.date+'　開 '+fmt(r.open)+'　高 '+fmt(r.high)+'　低 '+fmt(r.low)+'　收 '+fmt(r.close)+'　量 '+fmt(r.volume)+' 股'+(sub==='rsi'?'　RSI '+fmt(r.rsi):sub==='macd'?'　DIF '+fmt(r.dif)+'　訊號 '+fmt(r.macdSignal):'')+overlays.filter(([k])=>k.startsWith('ma')).map(([k])=>'　'+k.toUpperCase()+' '+fmt(r[k])).join('');
  $('chartdate').textContent=state.symbol+'　'+a[0].date+' – '+a.at(-1).date;
  const tip=$('charttip');
  if(cursor!==null){
    tip.hidden=false;
    tip.replaceChildren(el('b',r.date),el('span','開 '+fmt(r.open)+'　高 '+fmt(r.high)+'　低 '+fmt(r.low)),el('span','收 '+fmt(r.close)+'　量 '+fmt(r.volume)+' 股'),el('span','MA5 '+fmt(r.ma5)+'　MA10 '+fmt(r.ma10)));
    const tipWidth=190,tipHeight=92;
    tip.style.left=Math.max(8,Math.min(w-tipWidth-8,pointerX+14))+'px';
    tip.style.top=Math.max(8,Math.min(h-tipHeight-8,pointerY+14))+'px';
  }else tip.hidden=true;
}
function setupChart(){
  for(const id of ['mode','window','ma5','ma10','ma20','band','sub'])$(id).onchange=()=>{cursor=null;draw()};
  $('period').onchange=resetBars;
  $('older').onclick=()=>{offset=Math.min(Math.max(0,bars.length-Number($('window').value)),offset+Math.ceil(Number($('window').value)/2));cursor=null;draw()};
  $('latest').onclick=()=>{offset=0;cursor=null;draw()};
  const canvas=$('plot');
  canvas.onpointermove=e=>{const rect=canvas.getBoundingClientRect();pointerX=e.clientX-rect.left;pointerY=e.clientY-rect.top;cursor=Math.max(0,Math.min(visibleBars().length-1,Math.floor((pointerX-4)/(rect.width-59)*visibleBars().length)));draw()};
  canvas.onpointerleave=()=>{cursor=null;$('charttip').hidden=true;draw()};
  canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();cursor=Math.max(0,Math.min(visibleBars().length-1,(cursor??visibleBars().length-1)+(e.key==='ArrowLeft'?-1:1)));draw()}};
  new ResizeObserver(draw).observe(canvas);
}
