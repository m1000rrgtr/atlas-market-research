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
  'TWSE:2330': {summary:'台積電是專業積體電路製造服務公司，替全球晶片設計客戶生產邏輯晶片，並提供先進封裝與相關製造服務。', profit_model:'主要依晶圓製造與先進封裝的出貨量、製程組合和平均售價取得收入。先進製程利用率、產品良率及美元計價收入會影響獲利能力。', focus:'近期布局以先進製程、特殊製程及先進封裝產能為主；實際投資進度以公司董事會、法說與重大訊息為準。', outlook:'AI 與高效能運算需求是中長期成長動能，需持續觀察資本支出、海外廠成本、客戶庫存與地緣政治風險。', source:'台積公司投資人關係', url:'https://investor.tsmc.com/chinese/fundamentals'},
  'TWSE:2317': {summary:'鴻海提供電子產品設計、零組件與整機製造服務，涵蓋消費電子、雲端網路、電腦終端與相關平台。', profit_model:'收入主要來自大型品牌客戶的產品製造與供應鏈服務。獲利受產品組合、規模效率、零組件成本、匯率及新事業投資影響。', focus:'近期布局可從 AI 伺服器、雲端網路產品、電動車與零組件相關公告追蹤，投資金額以公司申報為準。', outlook:'AI 伺服器需求可能改善產品組合，消費電子景氣、客戶集中、價格競爭及新事業投入仍是主要變數。', source:'鴻海集團組織與職掌', url:'https://www.honhai.com/zh-tw/investor-relations/corporate-governance/organization'},
  'TWSE:2454': {summary:'聯發科是無晶圓廠 IC 設計公司，產品涵蓋手機、智慧家庭、連網裝置、車用與資料中心等系統單晶片。', profit_model:'透過銷售晶片與平台方案取得收入，獲利取決於產品組合、晶圓成本、研發投入與高階產品滲透率。', focus:'持續投入高階行動運算、連網技術、車用與資料中心晶片，實際進度以公司法說與公告為準。', outlook:'高階手機、邊緣 AI 與新市場是成長來源，終端需求、同業競爭和先進製程成本是風險。', source:'聯發科技公司簡介', url:'https://www.mediatek.com/zh-tw/company/discover'},
  'TWSE:2382': {summary:'廣達是資訊產品設計與製造服務商，主要供應筆記型電腦、伺服器、雲端運算及企業級解決方案。', profit_model:'以大量製造、供應鏈管理與客製化設計服務取得收入，伺服器比重、零組件成本與產能效率影響毛利。', focus:'近期布局以雲端資料中心和 AI 伺服器產能為重點，實際擴產與資本支出以公司公告為準。', outlook:'雲端業者資本支出是主要動能，零組件供應、客戶集中及伺服器專案時程可能造成波動。', source:'廣達公司簡介', url:'https://www.quantatw.com/quanta/chinese/about/company.aspx'},
  'TWSE:3231': {summary:'緯創提供筆電、伺服器、儲存與通訊設備的設計製造及售後服務，客戶以全球科技品牌為主。', profit_model:'主要依客戶委託製造量、產品組合及供應鏈效率賺取收入，伺服器比重與新產能利用率會影響獲利。', focus:'近期布局集中於 AI 伺服器與相關海外產能，投資進度以重大訊息和董事會公告為準。', outlook:'AI 基礎建設需求提供機會，擴產執行、客戶集中、原料與匯率仍需追蹤。', source:'緯創企業概況', url:'https://www.wistron.com/ch/AboutWistron/CompanyProfile'},
  'TWSE:2408': {summary:'南亞科技開發及製造 DRAM，產品用於伺服器、行動裝置、消費電子與工業設備。', profit_model:'透過記憶體晶片出貨取得收入，售價、供需循環、製程成本與產能利用率直接影響毛利。', focus:'持續投入新世代 DRAM 製程與產能建置，實際資本支出與量產時程以公司公告為準。', outlook:'AI 伺服器可能帶動記憶體需求，產業供給擴張、價格循環和量產良率是主要風險。', source:'南亞科技公司簡介', url:'https://www.nanya.com/tw/About'},
  'TPEX:5274': {summary:'信驊設計伺服器遠端管理晶片，核心產品 BMC 用於資料中心伺服器的監控與管理。', profit_model:'透過銷售高附加價值伺服器管理晶片取得收入，伺服器平台滲透、產品單價與研發投入影響獲利。', focus:'持續開發新一代 BMC 與資料中心相關晶片，實際進度以公司法說及公告為準。', outlook:'AI 資料中心建置是需求動能，平台轉換、競爭與客戶採用時程是主要變數。', source:'信驊公司簡介', url:'https://www.aspeedtech.com/tw/about_vision/'},
  'TPEX:8299': {summary:'群聯開發 NAND 快閃記憶體控制晶片與儲存解決方案，應用於 SSD、記憶卡與嵌入式設備。', profit_model:'收入來自控制晶片及整合儲存方案，NAND 價格、產品組合、客製化服務及庫存評價影響獲利。', focus:'近期布局以企業級與高效能 SSD、車用及嵌入式儲存為主，實際投資以公告為準。', outlook:'AI 與資料中心儲存需求提供機會，記憶體價格循環、庫存與同業競爭仍是風險。', source:'群聯公司簡介', url:'https://www.phison.com/zh-tw/about/'},
  'TPEX:6187': {summary:'萬潤設計與製造半導體封裝和電子產業自動化設備，產品涵蓋點膠、貼合、搬運與光學檢測。', profit_model:'透過設備銷售、客製化整合與售後服務取得收入，訂單認列時程、設備組合及客戶資本支出影響獲利。', focus:'近期布局可從先進封裝、自動化設備擴充及重大設備訂單公告追蹤，實際金額以公司申報為準。', outlook:'先進封裝擴產可能帶動設備需求，客戶資本支出遞延、訂單集中與驗收時程是主要風險。', source:'萬潤科技產品資訊', url:'https://www.allring-tech.com.tw/product.htm'},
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
  if (profile) return {business: {...profile, as_of: new Date().toISOString().slice(0,10), kind: '公司業務與獲利模式'}, sources: []};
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
      profit_model: '公司透過已登記的產品或服務取得收入；各業務收入比重、定價方式與毛利結構需以公司最新年報或法說資料確認。',
      focus: '近期投資與擴產以公司重大訊息、董事會公告及法說資料為準，ATLAS 會在下方列出已取得的相關公告。',
      outlook: '後續可觀察所屬產業需求、營收成長、毛利率、資本支出與訂單能見度；資料不足時不推測未公開的業務占比。',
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
    profit_model: '目前能確認所屬產業分類，實際產品、服務與獲利來源需以公司年報、法說及公開資訊觀測站申報為準。',
    focus: '近期投資與重大布局請以下方公司公告為準，未取得公司來源時不推測投資內容或金額。',
    outlook: '可持續觀察產業景氣、營收、毛利率與資本支出變化，並核對公司後續公開說明。',
    source: label, url, as_of: item.date ?? industry.fetched_at.slice(0,10), kind: '交易所產業分類'} : null, sources};
}

export async function getCompanyContext(symbol, market, env, remote) {
  if (!Object.hasOwn(FEEDS, market) || !/^[A-Z0-9]{4,6}$/.test(symbol)) throw Error('無效市場或代碼');
  const [feed, context] = await Promise.all([readFeed(market, env, remote), lookupBusiness(symbol, market, env, remote)]);
  const business = context.business;
  const events = (feed.entries ?? []).filter(e => e.symbol === symbol).slice(0, 25);
  const recent_updates = events.filter(event => /投資|擴產|資本支出|取得|處分|建廠|設備|合資|訂單|合約/.test(event.title)).slice(0, 4);
  return {symbol, market, business, events, recent_updates,
    sources: [{label: FEEDS[market][0], url: FEEDS[market][1], fetched_at: feed.fetched_at, error: feed.error}, ...context.sources],
    notes: ['顯示已收錄的公司申報公告。法說時間以公告內列示的場次為準；合約分類也可能包括更正與終止。'],
    references: [{label:'公開資訊觀測站 · 法人說明會一覽表',url:'https://mops.twse.com.tw/mops/#/web/t100sb02_1'},
      ...(market==='TWSE' && /^\d{4}$/.test(symbol) ? [{label:'證交所 · 公司與主要經營業務（PDF）',url:'https://www.twse.com.tw/pdf/ch/'+symbol+'_ch.pdf'}] : [])],
  };
}
