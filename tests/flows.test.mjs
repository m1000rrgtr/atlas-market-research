import {test} from 'node:test';
import assert from 'node:assert/strict';
import {institutionRows,holdingRows,getFlows} from '../worker/flows.js';

const institutionPayload={status:200,data:Array.from({length:5},(_,i)=>({stock_id:'2330',date:'2026-11-'+(10+i),name:'Foreign_Investor',buy:2000,sell:3000}))};
const tdcc='資料日期,證券代號,持股分級,人數,股數,占集保庫存數比例%\n'+[...Array(15)].map((_,i)=>'20261113,2330  ,'+(i+1)+',1,10000,6.66').join('\n')+'\n20261113,2330  ,16,0,-100,0.00\n20261113,2330  ,17,15,149900,100.00';
test('flow adapter uses latest dated observation and independent five-day signed net',()=>{
  assert.deepEqual(institutionRows(institutionPayload,'2330'),{date:'2026-11-14',rows:[['外陸資（不含外資自營商）','2,000','3,000','-1,000','-5,000']]});
  assert.throws(()=>institutionRows(institutionPayload,'6187'));
  assert.throws(()=>institutionRows({...institutionPayload,data:[...institutionPayload.data,institutionPayload.data[1]]},'2330'));
});
test('flow adapter aggregates real share-level cohorts; adjustment and total rows do not count as holders',()=>{
  const result=holdingRows(tdcc,'2330');
  assert.equal(result.date,'2026-11-13');
  assert.deepEqual(result.rows.at(-1),['1,000,001 股以上','1','10,000','6.67%']);
  assert.deepEqual(holdingRows(tdcc,'6187'),{date:null,rows:[]});
  assert.throws(()=>holdingRows(tdcc.replace('2330  ,13','6187  ,13'),'2330'));
});
test('separate providers fail independently and last successful retrieval is preserved',async()=>{
  const data=new Map(),env={BUCKET:{get:async k=>data.has(k)?{json:async()=>JSON.parse(data.get(k))}:null,put:async(k,v)=>data.set(k,v)}};
  const remote=async url=>url.includes('tdcc.com.tw')?new Response(tdcc):Response.json(institutionPayload);
  const live=await getFlows('2330','TWSE',env,remote);
  assert.equal(live.holders.status,'ok');assert.equal(live.institutions.status,'ok');assert.equal(live.brokers.status,'unavailable');
  const old='2020-01-01T00:00:00.000Z';
  for(const [key,v] of data)data.set(key,JSON.stringify({...JSON.parse(v),fetched_at:old}));
  const fail=async()=>{throw Error('來源逾時')};
  const stale=await getFlows('2330','TWSE',env,fail);
  assert.equal(stale.institutions.status,'stale');assert.equal(stale.holders.status,'stale');assert.equal(stale.holders.fetched_at,old);
});
