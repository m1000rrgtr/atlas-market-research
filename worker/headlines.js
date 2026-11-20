const source_url='https://finmind.github.io/tutor/TaiwanMarket/News/';
export function parseHeadlines(raw,symbol){
  if(raw.status!==200||!Array.isArray(raw.data))throw Error('新聞索引暫無回應');
  const items=new Map();
  for(const row of raw.data){
    if(String(row.stock_id)!==symbol)throw Error('新聞代碼與個股不符');
    if(!row.title||!row.source||!/^\d{4}-\d{2}-\d{2}/.test(row.date))continue;
    let url;
    try{url=new URL(row.link)}catch{continue}
    if(!['https:','http:'].includes(url.protocol))continue;
    items.set(url.href,{title:String(row.title),publisher:String(row.source),date:String(row.date).slice(0,10),url:url.href});
  }
  return [...items.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12);
}
export async function getHeadlines(symbol,market,env,remote){
  const key='headlines/v1/'+market+'/'+symbol;
  const object=await env.BUCKET.get(key),old=object?await object.json():null;
  if(old&&Date.now()-Date.parse(old.fetched_at)<3600000)return old;
  try{
    const start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
    const url='https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockNews&data_id='+symbol+'&start_date='+start;
    const items=parseHeadlines(await (await remote(url)).json(),symbol);
    const data={symbol,market,items,source_url,fetched_at:new Date().toISOString()};
    await env.BUCKET.put(key,JSON.stringify(data));return data;
  }catch(e){return {...(old||{symbol,market,items:[],source_url}),error:e.message};}
}
