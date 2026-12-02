const FINMIND_SOURCE = 'https://finmind.github.io/tutor/TaiwanMarket/News/';
const GOOGLE_NEWS = 'https://news.google.com/rss/search';
const TWO_DAYS = 48 * 60 * 60 * 1000;
const aliases = {
  '2330': 'TSMC', '2317': 'Foxconn', '2454': 'MediaTek', '2382': 'Quanta Computer',
  '3231': 'Wistron', '2408': 'Nanya Technology', '5274': 'ASPEED Technology',
  '8299': 'Phison', '6187': 'All Ring Tech',
};

const decode = text => String(text ?? '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();

function exactTime(value) {
  const raw = String(value);
  const suffix = /Z|[+-]\d\d:?\d\d$/.test(raw) || /GMT$/.test(raw) ? '' : '+08:00';
  const normalized = /^\d{4}-\d{2}-\d{2} /.test(raw) ? raw.replace(' ', 'T') : raw;
  const parsed = Date.parse(normalized + suffix);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function parseFinMind(raw, symbol, now = Date.now()) {
  if (raw.status !== 200 || !Array.isArray(raw.data)) throw Error('新聞索引暫無回應');
  return raw.data.flatMap(row => {
    if (String(row.stock_id) !== symbol) throw Error('新聞代碼與個股不符');
    const published_at = exactTime(row.date);
    if (!published_at || now - Date.parse(published_at) < 0 || now - Date.parse(published_at) > TWO_DAYS) return [];
    let url;
    try { url = new URL(row.link); } catch { return []; }
    if (!['https:', 'http:'].includes(url.protocol) || !row.title || !row.source) return [];
    return [{title: String(row.title), publisher: String(row.source), published_at, url: url.href, language: 'zh-TW'}];
  });
}

export function parseGoogleNews(xml, now = Date.now()) {
  const items = [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)];
  return items.flatMap(match => {
    const field = name => decode(match[1].match(new RegExp('<' + name + '(?: [^>]*)?>([\\s\\S]*?)</' + name + '>'))?.[1]);
    const published_at = exactTime(field('pubDate'));
    if (!published_at || now - Date.parse(published_at) < 0 || now - Date.parse(published_at) > TWO_DAYS) return [];
    const title = field('title'), publisher = field('source'), href = field('link');
    try {
      const url = new URL(href);
      return title && publisher && url.protocol === 'https:' ? [{title, publisher, published_at, url: url.href, language: 'international'}] : [];
    } catch { return []; }
  });
}

function uniqueRecent(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = item.title.toLowerCase().replace(/\W/g, '').slice(0, 80);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => b.published_at.localeCompare(a.published_at)).slice(0, 16);
}

async function issuerName(symbol, market, env) {
  const object = await env.BUCKET.get('master/' + market);
  const rows = object ? (await object.json()).rows : [];
  const company = rows?.find(row => String(row['公司代號'] ?? row.SecuritiesCompanyCode) === symbol);
  return String(company?.['公司簡稱'] ?? company?.CompanyName ?? company?.['公司名稱'] ?? symbol).trim();
}

export async function getHeadlines(symbol, market, env, remote) {
  const key = 'headlines/v2/' + market + '/' + symbol;
  const object = await env.BUCKET.get(key), old = object ? await object.json() : null;
  if (old && Date.now() - Date.parse(old.fetched_at) < 20 * 60 * 1000) return old;
  const now = Date.now(), start = new Date(now - TWO_DAYS).toISOString().slice(0, 10);
  const name = await issuerName(symbol, market, env);
  const query = '"' + (aliases[symbol] ?? name) + '" OR "' + name + '" when:2d';
  const googleUrl = GOOGLE_NEWS + '?q=' + encodeURIComponent(query) + '&hl=en-US&gl=US&ceid=US:en';
  const finmindUrl = 'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockNews&data_id=' + symbol + '&start_date=' + start;
  const results = await Promise.allSettled([
    remote(finmindUrl).then(response => response.json()).then(data => parseFinMind(data, symbol, now)),
    remote(googleUrl).then(response => response.text()).then(xml => parseGoogleNews(xml, now)),
  ]);
  const items = uniqueRecent(results.flatMap(result => result.status === 'fulfilled' ? result.value : []));
  const errors = results.flatMap(result => result.status === 'rejected' ? [String(result.reason?.message ?? result.reason)] : []);
  if (!items.length && old) return {...old, stale: true, errors, last_attempt: new Date(now).toISOString()};
  const data = {symbol, market, window_hours: 48, items, fetched_at: new Date(now).toISOString(),
    sources: [{label: 'FinMind 新聞索引', url: FINMIND_SOURCE}, {label: 'Google News 國際媒體索引', url: googleUrl}], errors};
  await env.BUCKET.put(key, JSON.stringify(data));
  return data;
}
