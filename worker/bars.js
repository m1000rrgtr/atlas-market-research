export function normalizeBar(r, symbol) {
  if (String(r.stock_id) !== symbol || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) throw Error('歷史日期或代碼無效');
  const read = x => x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x);
  const [open, high, low, close, volume] = [r.open,r.max,r.min,r.close,r.Trading_Volume].map(read);
  if (close == null || close <= 0) return null;
  const valid = [open,high,low].every(x => x != null && x > 0) && low <= Math.min(open,close) && high >= Math.max(open,close);
  return {date:r.date, open:valid?open:null, high:valid?high:null, low:valid?low:null, close, volume:volume!=null&&volume>=0?volume:null};
}
