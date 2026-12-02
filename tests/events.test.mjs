import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFiling,getCompanyContext} from '../worker/events.js';

const fixture={'公司代號':'2345','主旨 ':'召開法人說明會','發言日期':'1151119','發言時間':'64821','說明':'1.召開法人說明會之日期：115/11/20\r\n2.召開法人說明會之時間：13 時 30 分'};
test('filings retain actual publication time separately from conference date',()=>{
  const event=parseFiling(fixture,'TWSE');
  assert.equal(event.date,'2026-11-19');assert.equal(event.time,'06:48:21');
  assert.equal(event.meeting_date,'115/11/20');assert.equal(event.meeting_time,'13 時 30 分');
  assert.equal(event.symbol,'2345');
  assert.equal(parseFiling({...fixture,'發言日期':'1150231'},'TWSE'),null);
});
test('both market schemas supported without inferring orders',()=>{
  const row={SecuritiesCompanyCode:'3489','主旨':'終止委託契約','發言日期':'1151119','說明':'公告終止'};
  const event=parseFiling(row,'TPEX'); assert.equal(event.symbol,'3489');assert.equal(event.kind,'合約相關公告');
});
test('provider failure preserves already retrieved filings and timestamps',async()=>{
  const last={entries:[parseFiling(fixture,'TWSE')],fetched_at:'2026-01-01T00:00:00Z',error:null};
  const bucket={get:async()=>({json:async()=>last}),put:async()=>{}};
  const context=await getCompanyContext('2345','TWSE',{BUCKET:bucket},async()=>{throw Error('timeout')});
  assert.equal(context.events.length,1);assert.equal(context.sources[0].fetched_at,last.fetched_at);assert.equal(context.sources[0].error,'timeout');assert.equal(context.business,null);
});

function memoryBucket() {
  const values = new Map();
  return {
    get: async key => values.has(key) ? {json: async () => JSON.parse(values.get(key))} : null,
    put: async (key, value) => values.set(key, value),
  };
}

test('TPEx public issuer master joins the tax registry by eight-digit tax ID', async () => {
  const env = {BUCKET: memoryBucket()};
  const calls = [];
  const remote = async url => {
    calls.push(url);
    if (url.includes('t187ap04')) return Response.json([]);
    if (url.includes('t187ap03')) return Response.json([{
      SecuritiesCompanyCode: '1240', 'UnifiedBusinessNo.': '18795706',
    }]);
    assert.equal(url, 'https://eip.fia.gov.tw/OAI/api/businessRegistration/18795706');
    return Response.json({ban: '18795706', industryNm: '動物飼品製造', industryNm1: '畜牧服務', industryNm2: '', industryNm3: ''});
  };
  const first = await getCompanyContext('1240','TPEX',env,remote);
  assert.equal(first.business.kind, '稅籍登記行業');
  assert.match(first.business.summary, /動物飼品製造、畜牧服務/);
  assert.ok(first.business.as_of);
  const next = await getCompanyContext('1240','TPEX',env,remote);
  assert.deepEqual(next,first);
  assert.equal(calls.length, 3);
});

test('rejects cross-company tax response and falls back to the official sector of the selected issuer', async () => {
  const env = {BUCKET: memoryBucket()};
  const remote = async url => {
    if (url.includes('t187ap04')) return Response.json([]);
    if (url.includes('t187ap03')) return Response.json([{'公司代號':'1101','營利事業統一編號':'11913502'}]);
    if (url.includes('eip.fia')) return Response.json({ban:'22099131',industryNm:'其他積體電路製造'});
    return Response.json([{'公司代號':'1101','產業別':'水泥工業','出表日期':'1151117'}]);
  };
  const result = await getCompanyContext('1101','TWSE',env,remote);
  assert.equal(result.business.kind, '交易所產業分類');
  assert.match(result.business.summary,/水泥工業/);
  assert.equal(result.business.as_of, '2026-11-17');
  assert.equal(result.sources.find(s=>s.url.includes('eip.fia')).error, '統一編號不符');
});

import {parseFinMind,parseGoogleNews} from '../worker/headlines.js';
test('news indexing enforces a strict 48-hour timestamp and keeps attribution',()=>{
 const now=Date.parse('2026-12-02T08:00:00Z');
 const article={stock_id:'2330',title:'測試標題',source:'測試來源',date:'2026-12-02 13:00:00',link:'https://example.org/report'};
 const read=data=>parseFinMind({status:200,data},'2330',now);
 assert.equal(read([article]).length,1);
 assert.equal(read([{...article,date:'2026-11-29 13:00:00'}]).length,0);
 assert.throws(()=>read([{...article,stock_id:'2317'}]));
 const xml='<item><title>Global report</title><link>https://news.example/report</link><pubDate>Tue, 01 Dec 2026 12:00:00 GMT</pubDate><source>Example News</source></item>';
 assert.equal(parseGoogleNews(xml,now)[0].publisher,'Example News');
});
