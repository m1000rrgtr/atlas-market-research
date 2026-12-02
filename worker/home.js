import {parseFinMind,parseGoogleNews} from './headlines.js';

const INDEX_URL = 'https://www.twse.com.tw/rwd/zh/afterTrading/FMTQIK?response=json&date=';
const newsUrl = query => 'https://news.google.com/rss/search?q=' + encodeURIComponent(query + ' when:2d') + '&hl=en-US&gl=US&ceid=US:en';
const HOME_NEWS = [newsUrl('Taiwan stock'), newsUrl('TSMC AI semiconductor'), newsUrl('tariff Federal Reserve technology')];

const number = value => {
  const parsed = Number(String(value ?? '').replaceAll(',', ''));
  return Number.isFinite(parsed) ? parsed : null;
};

export function parseIndex(payload) {
  if (payload?.stat !== 'OK' || !Array.isArray(payload.data)) throw Error('加權指數來源格式異常');
  return payload.data.map(row => {
    const roc = String(row[0]).match(/^(\d{3})\/(\d{2})\/(\d{2})$/);
    if (!roc) throw Error('加權指數日期格式異常');
    return {date: String(Number(roc[1]) + 1911) + '-' + roc[2] + '-' + roc[3], close: number(row[4]), change: number(row[5]), volume: number(row[1])};
  }).filter(row => row.close > 0);
}

function themeFor(title) {
  if (/AI|NVIDIA|chip|semiconductor|TSMC|科技|半導體/i.test(title)) return {label: '科技與 AI', impact: '可能透過科技資本支出、半導體需求與供應鏈評價影響台股電子權值股。'};
  if (/tariff|trade|Fed|rate|inflation|dollar|bond|關稅|利率|通膨/i.test(title)) return {label: '政經與利率', impact: '可能透過出口成本、匯率、資金成本與股票估值倍數影響台股。'};
  if (/war|oil|Israel|Ukraine|China|geopolit|能源|戰爭|地緣/i.test(title)) return {label: '地緣與能源', impact: '可能透過能源成本、供應鏈風險與市場避險情緒影響企業獲利和資金流向。'};
  return {label: '全球市場', impact: '需觀察事件是否改變企業訂單、成本、風險偏好或市場估值。'};
}

function marketSnapshot(markets) {
  return markets.filter(Boolean).map(market => {
    const tradable = market.items.filter(item => Number.isFinite(item.change));
    return {market: market.market, date: market.date, count: tradable.length,
      advances: tradable.filter(item => item.change > 0).length,
      declines: tradable.filter(item => item.change < 0).length,
      unchanged: tradable.filter(item => item.change === 0).length,
      source: market.source, stale: Boolean(market.error), error: market.error ?? null};
  });
}

export function buildView(index, markets, headlines, fetchedAt) {
  const latest = index.at(-1), previous = index.at(-2);
  const breadth = marketSnapshot(markets);
  const totalUp = breadth.reduce((sum, row) => sum + row.advances, 0);
  const totalDown = breadth.reduce((sum, row) => sum + row.declines, 0);
  const change = latest?.change ?? (previous ? latest.close - previous.close : null);
  const bias = change > 0 && totalUp > totalDown ? '偏多' : change < 0 && totalDown > totalUp ? '偏空' : '多空分歧';
  const themes = headlines.slice(0, 8).map(item => ({...themeFor(item.title), headline: item}));
  return {index, latest, breadth, headlines, themes, bias, fetched_at: fetchedAt,
    bull: [
      change > 0 ? '加權指數當日上漲 ' + change.toLocaleString('zh-TW') + ' 點，市場價格動能支持多方。' : '若加權指數重新轉強，短線風險偏好才會改善。',
      totalUp > totalDown ? '上漲家數高於下跌家數，漲勢具有較廣泛的個股參與。' : '若上漲家數回到下跌家數之上，反彈的市場廣度會更可靠。',
      '科技與 AI 相關消息若持續帶動資本支出，台灣半導體與伺服器供應鏈可能受惠。',
    ],
    bear: [
      change < 0 ? '加權指數當日下跌 ' + Math.abs(change).toLocaleString('zh-TW') + ' 點，短線承受賣壓。' : '若指數轉弱並跌破近期低點，市場風險偏好可能惡化。',
      totalDown > totalUp ? '下跌家數高於上漲家數，壓力並非只集中在少數權值股。' : '若市場廣度轉差，權值股支撐的指數可能掩蓋個股風險。',
      '關稅、利率、匯率與地緣事件若推高成本或壓縮估值，電子出口與高本益比族群會較敏感。',
    ]};
}

export async function getHome(markets, env, remote) {
  const object = await env.BUCKET.get('home/v3'), old = object ? await object.json() : null;
  if (old && Date.now() - Date.parse(old.fetched_at) < 20 * 60 * 1000) return old;
  const now = Date.now(), month = new Date(now + 8 * 3600000).toISOString().slice(0, 7).replace('-', '') + '01';
  const start = new Date(now - 48 * 3600000).toISOString().slice(0,10);
  const stockNews = ['2330','2317','2454'].map(symbol => 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockNews&data_id=' + symbol + '&start_date=' + start);
  const results = await Promise.allSettled([remote(INDEX_URL + month).then(response => response.json()).then(parseIndex),
    ...HOME_NEWS.map(url => remote(url).then(response => response.text()).then(xml => parseGoogleNews(xml, now))),
    ...stockNews.map((url,index) => remote(url).then(response => response.json()).then(data => parseFinMind(data,['2330','2317','2454'][index],now)))]);
  const index = results[0].status === 'fulfilled' ? results[0].value : old?.index ?? [];
  const seen = new Set();
  const fetchedHeadlines = results.slice(1).flatMap(result => result.status === 'fulfilled' ? result.value : []).filter(item => {
    const key = item.title.toLowerCase().replace(/\W/g, '').slice(0, 80);
    if (!key || seen.has(key)) return false;
    seen.add(key);return true;
  }).sort((a,b)=>b.published_at.localeCompare(a.published_at)).slice(0,12);
  const headlines = fetchedHeadlines.length ? fetchedHeadlines : old?.headlines ?? [];
  if (!index.length) throw Error('目前無法取得加權指數，請稍後再試');
  const data = {...buildView(index, markets, headlines, new Date(now).toISOString()),
    source_url: INDEX_URL + month, news_source_url: HOME_NEWS[0],
    errors: results.flatMap(result => result.status === 'rejected' ? [String(result.reason?.message ?? result.reason)] : [])};
  await env.BUCKET.put('home/v3', JSON.stringify(data));
  return data;
}
