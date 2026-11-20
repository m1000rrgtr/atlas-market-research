import {day,num} from './core.js';

export const quoteSource = 'https://mis.twse.com.tw/stock/index.jsp';

export function parseQuote(payload,symbol,market) {
  const exchange = market === 'TWSE' ? 'tse' : 'otc';
  const row = payload.msgArray?.find(r => r.c === symbol && r.ex === exchange);
  if (!row) throw Error('官方行情暫無此檔報價');
  const date = day(row.d);
  const price = num(row.z);
  const time = row.t;
  const previous = num(row.y);
  if (!(price > 0) || !/^\d{2}:\d{2}:\d{2}$/.test(time)) throw Error('此份行情無有效成交價或時間');
  const levels = (prices, sizes) => {
    const volume = String(sizes ?? '').split('_');
    return String(prices ?? '').split('_').slice(0,5).map((p,i) => ({price:num(p),lots:num(volume[i])})).filter(x => x.price > 0 && x.lots >= 0 && x.lots !== null);
  };
  return {symbol,market,date,time,price,previous,change_pct:previous>0?(price/previous-1)*100:null,
    bids:levels(row.b,row.g),asks:levels(row.a,row.f),source:'證交所基本市況報導',source_url:quoteSource,
    fetched_at:new Date().toISOString()};
}

export async function getQuote(symbol,market,env,remote) {
  const key = 'quote-v1/'+market+'/'+symbol;
  const file = await env.BUCKET.get(key);
  const old = file ? await file.json() : null;
  if (old && Date.now()-Date.parse(old.fetched_at)<45000) return old;
  const channel = (market==='TWSE'?'tse':'otc')+'_'+symbol+'.tw';
  try {
    const base = 'https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch='+channel;
    let fresh;
    try { fresh=parseQuote(await (await remote(base+'&json=1&delay=0')).json(),symbol,market); }
    catch { fresh=parseQuote(await (await remote(base)).json(),symbol,market); }
    if (old && old.date+' '+old.time>fresh.date+' '+fresh.time) return old;
    await env.BUCKET.put(key,JSON.stringify(fresh));
    return fresh;
  } catch(e) {
    return {...(old || {symbol,market,source_url:quoteSource}),error:String(e.message)};
  }
}
