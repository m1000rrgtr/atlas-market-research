import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBar} from '../worker/bars.js';
import {aggregateBars,indicators} from '../web/technical.js';
test('candles retain true OHLCV and reject incorrect symbols or inverted bounds',()=>{
 const src={stock_id:'2330',date:'2026-11-17',open:95,max:104,min:94,close:102,Trading_Volume:452000};
 assert.deepEqual(normalizeBar(src,'2330'),{date:src.date,open:95,high:104,low:94,close:102,volume:452000});
 assert.throws(()=>normalizeBar(src,'2317'));assert.equal(normalizeBar({...src,max:99},'2330').open,null);
});
test('weekly and monthly volume, high low and last close match trading bars',()=>{
 const a=[{date:'2026-11-16',open:10,low:9,high:11,close:11,volume:5},{date:'2026-11-17',open:11,low:10,high:13,close:12,volume:9}];
 for(const interval of ['week','month']){const [b]=aggregateBars(a,interval);assert.equal(b.open,10);assert.equal(b.close,12);assert.equal(b.volume,14);assert.equal(b.high,13);assert.equal(b.low,9)}
});
test('indicators use known prices and enforce minimum observations',()=>{
 const bars=Array.from({length:40},(_,i)=>({close:i+1}));const a=indicators(bars);
 assert.equal(a[3].ma5,null);assert.equal(a[4].ma5,3);assert.equal(a[9].ma10,5.5);assert.equal(a[14].rsi,100);assert.equal(a[32].dif,null);assert.ok(a[39].dif>0);assert.ok(a[39].upper>a[39].ma20);
});

import {parseQuote} from '../worker/quote.js';
test('MIS matches ticker and exchange, preserves trade clock and missing price',()=>{
 const row={c:'6187',ex:'otc',d:'20261120',t:'13:30:00',z:'105',y:'100',b:'104_-_',g:'7_0_',a:'106_',f:'3_'};
 const data={msgArray:[row]},q=parseQuote(data,'6187','TPEX');
 assert.deepEqual(q.bids,[{price:104,lots:7}]);assert.equal(q.time,'13:30:00');assert.ok(Math.abs(q.change_pct-5)<1e-10);
 assert.throws(()=>parseQuote(data,'6187','TWSE'));assert.throws(()=>parseQuote({msgArray:[{...row,z:'-'}]},'6187','TPEX'));
});
