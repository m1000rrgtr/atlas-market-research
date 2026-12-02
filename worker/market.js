import {normalize} from './core.js';

export const TPEX_DAILY_URL = 'https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?response=json';

export function tpexRows(payload) {
  const table = payload?.tables?.find(item => item.title === '上櫃股票行情');
  if (payload?.stat !== 'ok' || !/^\d{8}$/.test(String(payload.date)) || !Array.isArray(table?.data)) {
    throw Error('櫃買中心行情格式異常');
  }
  const fields = table.fields ?? [];
  const index = name => fields.indexOf(name);
  const required = ['代號', '名稱', '收盤', '漲跌', '開盤', '最高', '最低', '成交股數', '成交金額(元)'];
  if (required.some(name => index(name) < 0)) throw Error('櫃買中心行情欄位異常');
  return table.data.map(row => ({
    Date: payload.date,
    SecuritiesCompanyCode: row[index('代號')],
    CompanyName: row[index('名稱')],
    Close: row[index('收盤')],
    Change: row[index('漲跌')],
    Open: row[index('開盤')],
    High: row[index('最高')],
    Low: row[index('最低')],
    TradingShares: row[index('成交股數')],
    TransactionAmount: row[index('成交金額(元)')],
  }));
}

export async function loadMarket(market, master, remote, urls) {
  if (market === 'TWSE') {
    const rows = await (await remote(urls.TWSE)).json();
    return {...normalize(rows, market, master), source: urls.TWSE};
  }
  const payload = await (await remote(TPEX_DAILY_URL)).json();
  return {...normalize(tpexRows(payload), market, master), source: TPEX_DAILY_URL};
}
