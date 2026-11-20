// Market-wide daily filings are read once and retained for a rolling 90-day window.
const FEEDS = {
  TWSE: ['證交所重大訊息', 'https://openapi.twse.com.tw/v1/opendata/t187ap04_L'],
  TPEX: ['櫃買中心重大訊息', 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap04_O'],
};

const MASTERS = {
  TWSE: 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L',
  TPEX: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O',
};
const INDUSTRIES = {
  TWSE: 'https://openapi.twse.com.tw/v1/opendata/t187ap05_L',
  TPEX: 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap05_O',
};
const TAX = 'https://eip.fia.gov.tw/OAI/api/businessRegistration/';
const DAY = 86400000;
const BUSINESS = {
  'TWSE:2454': ['設計手機、家庭娛樂裝置及物聯網設備使用的系統單晶片。', '聯發科技公司簡介', 'https://www.mediatek.com/zh-tw/company/discover'],
  'TWSE:3231': ['為客戶設計及製造筆記型電腦、伺服器、儲存與通訊設備，亦提供售後服務。', '緯創企業概況', 'https://www.wistron.com/ch/AboutWistron/CompanyProfile'],
  'TWSE:2382': ['開發及製造筆記型電腦與伺服器，亦供應雲端運算系統。', '廣達公司簡介', 'https://www.quantatw.com/quanta/chinese/about/company.aspx'],
  'TWSE:2408': ['開發及製造動態隨機存取記憶體（DRAM），應用於手機、伺服器及資料中心等設備。', '南亞科技公司簡介', 'https://www.nanya.com/tw/About'],
  'TPEX:5274': ['設計雲端設備的控制晶片，包括可遠端監看及管理伺服器的 BMC。', '信驊公司簡介', 'https://www.aspeedtech.com/tw/about_vision/'],
  'TPEX:8299': ['開發快閃記憶體控制晶片與儲存方案，應用於固態硬碟、記憶卡及 USB 隨身碟。', '群聯公司簡介', 'https://www.phison.com/zh-tw/about/'],
  'TWSE:2330': ['受晶片設計公司委託，提供積體電路製造服務。', '台積公司投資人關係', 'https://investor.tsmc.com/chinese/fundamentals'],
  'TWSE:2317': ['為客戶開發及製造資通訊產品，包括手機、個人電腦等產品的關鍵模組與整機。', '鴻海集團組織與職掌', 'https://www.honhai.com/zh-tw/investor-relations/corporate-governance/organization'],
  'TPEX:6187': ['設計、製造半導體封裝與電子產業的自動化設備，產品涵蓋點膠、貼合與光學檢測。', '萬潤科技產品資訊', 'https://www.allring-tech.com.tw/product.htm'],
};

function calendarDate(value) {
  const text = String(value ?? '').trim();
  const fields = text.match(/^(\d{3,4})[/-](\d{1,2})[/-](\d{1,2})$/)
    ?? text.match(/^(\d{3,4})(\d{2})(\d{2})$/);
  if (!fields) return null;
  const year = Number(fields[1]) + (fields[1].length === 3 ? 1911 : 0);
  const iso = [year, fields[2].padStart(2, '0'), fields[3].padStart(2, '0')].join('-');
  const instant = Date.parse(iso);
  return Number.isFinite(instant) && new Date(instant).toISOString().startsWith(iso) ? iso : null;
}

function publicationTime(value) {
  const s = String(value ?? '').trim().replaceAll(':', '').padStart(6, '0');
  return value && /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(s)
    ? s.slice(0, 2) + ':' + s.slice(2, 4) + ':' + s.slice(4)
    : null;
}

export function parseFiling(row, market) {
  const symbol = String(row['公司代號'] ?? row.SecuritiesCompanyCode ?? '').trim();
  const title = String(row['主旨'] ?? row['主旨 '] ?? '').replace(/\s+/g, ' ').trim();
  const date = calendarDate(row['發言日期']);
  if (!date || !title || !/^[A-Z0-9]{4,6}$/.test(symbol)) return null;
  const body = String(row['說明'] ?? '').trim();
  const conference = /法(?:人)?說明會|法說會/.test(title);
  const kind = conference ? '法說會' : /訂單|簽約|契約|合約|得標/.test(title) ? '合約相關公告' : '公司公告';
  // Quote the named schedule fields verbatim. The publication date and the event date can differ.
  const meetingDate = conference ? body.match(/召開法人說明會(?:之)?日期\s*[:：]\s*([^\r\n]{1,80})/)?.[1]?.trim() : null;
  const meetingTime = conference ? body.match(/召開法人說明會(?:之)?時間\s*[:：]\s*([^\r\n]{1,80})/)?.[1]?.trim() : null;
  return {
    symbol, title, kind, date, time: publicationTime(row['發言時間']),
    source: FEEDS[market][0], url: FEEDS[market][1],
    detail: body.slice(0, 1600), meeting_date: meetingDate || null, meeting_time: meetingTime || null,
  };
}

const refreshing = new Map();
async function cached(env, key, ttl, refresh) {
  const previous = await (await env.BUCKET.get(key))?.json();
  const now = Date.now();
  if (previous && (now - Date.parse(previous.fetched_at) < ttl ||
      now - Date.parse(previous.failed_at) < 60000)) return previous;
  if (refreshing.has(key)) return refreshing.get(key);
  const run = (async () => {
    let result;
    try {
      const data = await refresh(previous, now);
      result = {...data, fetched_at: new Date(now).toISOString(), error: null};
    } catch (e) {
      result = {...previous, fetched_at: previous?.fetched_at ?? null,
        failed_at: new Date(now).toISOString(), error: String(e.message)};
    }
    await env.BUCKET.put(key, JSON.stringify(result));
    return result;
  })();
  refreshing.set(key, run);
  try { return await run; } finally { refreshing.delete(key); }
}

async function readFeed(market, env, remote) {
  return cached(env, 'filings/v2/' + market, 3600000, async (previous, now) => {
    const raw = await (await remote(FEEDS[market][1])).json();
    return mergeFilings(market,raw,previous,now);
  });
}

export function mergeFilings(market,raw,previous,now) {
    if (!Array.isArray(raw)) throw Error('重大訊息來源格式異常');
    const entries = raw.map(row => parseFiling(row, market)).filter(Boolean);
    if (raw.length && !entries.length) throw Error('無法辨識公告格式');
    const cutoff = new Date(now - 90 * DAY).toISOString().slice(0, 10);
    const unique = new Map();
    for (const e of [...(previous?.entries ?? []), ...entries]) {
      if (e.date >= cutoff) unique.set([e.symbol, e.date, e.time, e.title].join('|'), e);
    }
    return {entries: [...unique.values()].sort((a,b) =>
      (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')))};
}

async function lookupBusiness(symbol, market, env, remote) {
  const profile = BUSINESS[market + ':' + symbol];
  if (profile) return {business: {summary: profile[0], source: profile[1],
    url: profile[2], as_of: '2026-11-20', kind: '公司業務簡介'}, sources: []};
  const sources = [];
  const source = (label, url, result) => sources.push({
    label, url, fetched_at: result.fetched_at, error: result.error ?? null,
  });

  // The same dated issuer master is populated by the market ingestion job.
  const marketMaster = await (await env.BUCKET.get('master/' + market))?.json();
  const issuerId = rows => {
    const issuer = rows?.find(r => String(r['公司代號'] ?? r.SecuritiesCompanyCode) === symbol);
    return issuer?.['營利事業統一編號'] ?? issuer?.['UnifiedBusinessNo.'];
  };
  let taxId = issuerId(marketMaster?.rows);
  if (Array.isArray(marketMaster?.rows) && Date.now() - Date.parse(marketMaster.fetched_at) < DAY) {
    source('交易所公司基本資料', MASTERS[market], marketMaster);
  } else {
    const master = await cached(env, 'company/tax-ids/' + market, DAY, async () => {
      const rows = await (await remote(MASTERS[market])).json();
      if (!Array.isArray(rows)) throw Error('公司主檔格式異常');
      const ids = {};
      for (const row of rows) {
        const code = row['公司代號'] ?? row.SecuritiesCompanyCode;
        const id = row['營利事業統一編號'] ?? row['UnifiedBusinessNo.'];
        if (/^[A-Z0-9]{4,6}$/.test(code) && /^\d{8}$/.test(id)) ids[code] = String(id);
      }
      if (!Object.keys(ids).length) throw Error('無可辨識的公司統編');
      return {ids};
    });
    source('交易所公司基本資料', MASTERS[market], master);
    taxId = master.ids?.[symbol] ?? (master.error ? taxId : null);
  }
  if (/^\d{8}$/.test(taxId)) {
    const url = TAX + taxId;
    const label = '財政部財政資訊中心 · 全國營業（稅籍）登記資料';
    const tax = await cached(env, 'company/tax/' + taxId, 7 * DAY, async () => {
      const record = await (await remote(url)).json();
      if (String(record?.ban) !== String(taxId)) throw Error('統一編號不符');
      const activities = [record.industryNm, record.industryNm1, record.industryNm2, record.industryNm3]
        .filter(v => typeof v === 'string' && v.trim()).map(v => v.trim());
      if (!activities.length) throw Error('查無稅籍登記行業');
      return {activities: [...new Set(activities)]};
    });
    source(label, url, tax);
    if (tax.activities?.length) return {business: {
      summary: '稅籍登記的營業項目包括' + tax.activities.join('、') + '。',
      source: label, url, as_of: tax.fetched_at.slice(0,10), kind: '稅籍登記行業',
    }, sources};
  }

  // Monthly revenue disclosures contain human-readable classifications for both exchanges.
  const url = INDUSTRIES[market];
  const label = (market === 'TWSE' ? '證交所' : '櫃買中心') + ' · 每月營業收入彙總表';
  const industry = await cached(env, 'company/industry/' + market, DAY, async () => {
    const raw = await (await remote(url)).json();
    if (!Array.isArray(raw)) throw Error('月營收產業分類格式異常');
    const rows = {};
    for (const r of raw) {
      if (/^[A-Z0-9]{4,6}$/.test(r['公司代號']) && typeof r['產業別'] === 'string' && r['產業別'].trim()) {
        rows[r['公司代號']] = {name: r['產業別'].trim(), date: calendarDate(r['出表日期'])};
      }
    }
    if (!Object.keys(rows).length) throw Error('無可辨識的產業分類');
    return {industries: rows};
  });
  source(label, url, industry);
  const item = industry.industries?.[symbol];
  return {business: item ? {summary: '最近一期月營收申報的產業分類為「' + item.name + '」。',
    source: label, url, as_of: item.date ?? industry.fetched_at.slice(0,10), kind: '交易所產業分類'} : null, sources};
}

export async function getCompanyContext(symbol, market, env, remote) {
  if (!Object.hasOwn(FEEDS, market) || !/^[A-Z0-9]{4,6}$/.test(symbol)) throw Error('無效市場或代碼');
  const [feed, context] = await Promise.all([readFeed(market, env, remote), lookupBusiness(symbol, market, env, remote)]);
  const business = context.business;
  const events = (feed.entries ?? []).filter(e => e.symbol === symbol).slice(0, 25);
  return {symbol, market, business, events,
    sources: [{label: FEEDS[market][0], url: FEEDS[market][1], fetched_at: feed.fetched_at, error: feed.error}, ...context.sources],
    notes: ['顯示已收錄的公司申報公告。法說時間以公告內列示的場次為準；合約分類也可能包括更正與終止。'],
    references: [{label:'公開資訊觀測站 · 法人說明會一覽表',url:'https://mops.twse.com.tw/mops/#/web/t100sb02_1'},
      ...(market==='TWSE' && /^\d{4}$/.test(symbol) ? [{label:'證交所 · 公司與主要經營業務（PDF）',url:'https://www.twse.com.tw/pdf/ch/'+symbol+'_ch.pdf'}] : [])],
  };
}
