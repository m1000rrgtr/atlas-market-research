import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseIndex,buildView} from '../worker/home.js';
import {tpexRows} from '../worker/market.js';

test('official TWSE index rows retain date, close and point change',()=>{
 const rows=parseIndex({stat:'OK',data:[['115/12/02','1,000','2,000','300','41,252.01','-288.03']]});
 assert.deepEqual(rows,[{date:'2026-12-02',close:41252.01,change:-288.03,volume:1000}]);
});

test('official TPEx nested daily table maps into the existing normalizer schema',()=>{
 const payload={stat:'ok',date:'20261202',tables:[{title:'上櫃股票行情',fields:['代號','名稱','收盤','漲跌','開盤','最高','最低','成交股數','成交金額(元)'],data:[['6187','萬潤','625','+10','615','630','610','1,234','770,000']]}]};
 const [row]=tpexRows(payload);
 assert.equal(row.SecuritiesCompanyCode,'6187');assert.equal(row.TradingShares,'1,234');assert.equal(row.Date,'20261202');
});

test('home view balances market breadth with political and technology headlines',()=>{
 const markets=[{market:'TWSE',date:'2026-12-02',source:'official',items:[{change:3},{change:-1}]},{market:'TPEX',date:'2026-12-02',source:'official',items:[{change:2}]}];
 const headlines=[{title:'AI chip investment expands',publisher:'News',published_at:'2026-12-02T01:00:00Z',url:'https://example.com'}];
 const view=buildView([{date:'2026-12-02',close:100,change:2}],markets,headlines,'2026-12-02T02:00:00Z');
 assert.equal(view.bias,'偏多');assert.equal(view.themes[0].label,'科技與 AI');assert.equal(view.bull.length,3);assert.equal(view.bear.length,3);
});
