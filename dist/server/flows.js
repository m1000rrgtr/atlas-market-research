// FinMind personal, noncommercial single-symbol requests. TDCC's public file
// is dataset 11452 under the Open Government Data License v1.
const TDCC_URL = 'https://opendata.tdcc.com.tw/getOD.ashx?id=1-5';
const HOUR = 3600000;
const numberFormat = new Intl.NumberFormat('zh-TW', {maximumFractionDigits: 2});
const format = n => numberFormat.format(n);
const signed = n => n > 0 ? '+' + format(n) : format(n);
const institutions = {
  label: '三大法人進出',
  source: 'FinMind · TaiwanStockInstitutionalInvestorsBuySell',
  source_url: 'https://finmind.github.io/tutor/TaiwanMarket/Chip/',
  columns: ['法人別', '買進（股）', '賣出（股）', '買賣超（股）', '近五交易日淨額（股）'],
  note: '外陸資與外資自營商分列。五日欄使用來源最近五個有紀錄的交易日，缺一日即留白。'
};
const holders = {
  label: '大戶與持股分布',
  source: '集保結算所 · 集保戶股權分散表',
  source_url: 'https://data.gov.tw/dataset/11452',
  columns: ['持股級距', '人數', '股數', '占集保庫存'],
  note: '按集保歸戶餘額統計。比例以級距股數除以當期集保總股數，四捨五入至小數兩位。庫存變化不能直接解讀為交易流量。'
};
const groups = {
  Foreign_Investor: '外陸資（不含外資自營商）',
  Foreign_Dealer_Self: '外資自營商',
  Investment_Trust: '投信',
  Dealer_self: '自營商（自行買賣）',
  Dealer_Hedging: '自營商（避險）',
  Dealer: '自營商（來源合計）'
};
function integer(value) {
  if (value === null || value === undefined || String(value).trim() === '') throw Error('股數或人數缺漏');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw Error('數值格式異常');
  return parsed;
}
function dateString(value) {
  const text = String(value).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(Date.parse(text)) ||
      new Date(text).toISOString().slice(0,10) !== text) throw Error('來源日期異常');
  return text;
}
export function institutionRows(data, symbol) {
  if (data.status !== 200 || !Array.isArray(data.data)) throw Error('法人資料來源未提供可辨識報表');
  const dates = new Map();
  for (const r of data.data) {
    if (String(r.stock_id) !== symbol) throw Error('法人資料代碼不符');
    const day = dateString(r.date);
    if (!Object.hasOwn(groups, r.name)) throw Error('未知的法人分類');
    if (!dates.has(day)) dates.set(day, new Map());
    const group = dates.get(day);
    if (group.has(r.name)) throw Error('法人資料重複');
    group.set(r.name, {buy: integer(r.buy), sell: integer(r.sell)});
  }
  const latest = [...dates.keys()].sort().slice(-5);
  const date = latest.at(-1) ?? null;
  const rows = Object.entries(groups).flatMap(([key,label]) => {
    const today = dates.get(date)?.get(key);
    if (!today) return [];
    const series = latest.map(d => dates.get(d).get(key));
    const fiveDays = series.length === 5 && series.every(Boolean)
      ? signed(series.reduce((sum, v) => sum + v.buy - v.sell, 0)) : '—';
    return [[label,format(today.buy),format(today.sell),signed(today.buy-today.sell),fiveDays]];
  });
  return {date,rows};
}

const sizes = [[1,1,'1–999 股'],[2,11,'1,000–400,000 股'],[12,14,'400,001–1,000,000 股'],[15,15,'1,000,001 股以上']];
export function holdingRows(csv, symbol) {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines.shift().replace(/^\uFEFF/,'').trim();
  if (header !== '資料日期,證券代號,持股分級,人數,股數,占集保庫存數比例%') throw Error('集保欄位已變更');
  let date;
  const levels = new Map();
  for (const line of lines) {
    const fields = line.split(',');
    if (fields[1]?.trim() !== symbol) continue;
    const nextDate = dateString(fields[0].trim());
    if (date && date !== nextDate) throw Error('同一標的出現混合日期');
    date = nextDate;
    const level = integer(fields[2]);
    if (levels.has(level)) throw Error('集保級距重複');
    if (level === 16) continue; // Differences adjustment can be signed.
    levels.set(level,{people:integer(fields[3]),shares:integer(fields[4])});
  }
  if (!date) return {date:null,rows:[]};
  const total = levels.get(17);
  if (!total || total.shares === 0) throw Error('集保合計資料不足');
  const rows = sizes.map(([from,to,label]) => {
    let people=0,shares=0;
    for(let k=from;k<=to;k++) {
      const v=levels.get(k);
      if(!v)throw Error('集保級距不完整');
      people+=v.people;shares+=v.shares;
    }
    return [label,format(people),format(shares),(100*shares/total.shares).toFixed(2)+'%'];
  });
  return {date,rows};
}

const inFlight = new Map();
async function cached(env,key,ttl,load) {
  const object = await env.BUCKET.get(key);
  const old = object ? await object.json() : null;
  if (old && Date.now()-Date.parse(old.fetched_at)<ttl) return old;
  if (inFlight.has(key)) return inFlight.get(key);
  const pending = (async()=>{
    try {
      const value = {...await load(), fetched_at:new Date().toISOString()};
      await env.BUCKET.put(key,JSON.stringify(value));
      return value;
    } catch(error) {
      if (old) return {...old,error:error.message};
      throw error;
    }
  })();
  inFlight.set(key,pending);
  try { return await pending; } finally { inFlight.delete(key); }
}
async function loadSection(base, load) {
  try {
    const result=await load();
    return {...base,...result,status:result.error?'stale':result.rows.length?'ok':'empty'};
  } catch(error) {
    return {...base,status:'unavailable',error:error.message,date:null,fetched_at:null,rows:[]};
  }
}
export async function getFlows(symbol,market,env,remote) {
  if (!/^[A-Z0-9]{4,6}$/.test(symbol) || !['TWSE','TPEX'].includes(market)) throw Error('無效市場或代碼');
  const [institutionData,holderData] = await Promise.all([
    loadSection(institutions,()=>cached(env,'flows/v1/institutions/'+market+'/'+symbol,6*HOUR,async()=>{
      const start=new Date(Date.now()-22*86400000).toISOString().slice(0,10);
      const url='https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockInstitutionalInvestorsBuySell&data_id='+symbol+'&start_date='+start;
      return institutionRows(await (await remote(url)).json(),symbol);
    })),
    loadSection(holders,async()=>{
      const file=await cached(env,'flows/v1/tdcc.csv',12*HOUR,async()=>{
        const csv=await (await remote(TDCC_URL)).text();
        if(!csv.trimStart().startsWith('資料日期,證券代號,持股分級,人數,股數,占集保庫存數比例%') || !/\n\d{8},/.test(csv)) throw Error('集保來源未回傳資料表');
        return {csv};
      });
      return {...holdingRows(file.csv,symbol),fetched_at:file.fetched_at,error:file.error};
    })
  ]);
  return {
    symbol,market,institutions:institutionData,holders:holderData,
    brokers:{
      label:'券商分點進出',status:'unavailable',date:null,fetched_at:null,rows:[],columns:[],
      source:market==='TWSE'?'證交所 · 券商買賣證券日報表':'櫃買中心 · 券商買賣證券日報表',
      source_url:market==='TWSE'?'https://bsr.twse.com.tw/bshtm/bsWelcome.aspx':'https://www.tpex.org.tw/zh-tw/mainboard/trading/info/brokerBS.html',
      note:'免費整合來源未提供個股分點逐筆明細。可前往交易所日報表，輸入「'+symbol+'」查詢券商買賣。分點成交含客戶委託，與自營商交易口徑不同。'
    }
  };
}
