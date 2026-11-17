import {test} from 'node:test';import assert from 'node:assert/strict';import {normalize,day,num,research} from '../worker/core.js';
test('number preserves missing and rejects infinity',()=>{assert.equal(num('--'),null);assert.equal(num('1,234'),1234);assert.equal(num('Infinity'),null)});
test('ROC calendar and invalid dates',()=>{assert.equal(day('1151106'),'2026-11-06');assert.throws(()=>day('1150230'))});
const row={Code:'2330',Name:'測試',Date:'1151106',ClosingPrice:'100',Change:'2',HighestPrice:'101',LowestPrice:'99'};
test('classification, date and percentage',()=>{let d=normalize([row],'TWSE',[{'公司代號':'2330'}]);assert.equal(d.matched,1);assert.equal(d.items[0].pct,100*2/98)});
test('reject mixed dates and duplicate symbols',()=>{assert.throws(()=>normalize([row,row],'TWSE',[]));assert.throws(()=>normalize([row,{...row,Code:'1101',Date:'1151105'}],'TWSE',[]))});
test('invalid OHLC cannot silently publish',()=>assert.throws(()=>normalize([{...row,ClosingPrice:'105'}],'TWSE',[])));
test('horizons and insufficient data',()=>{assert.equal(research([],5).status,'insufficient');for(let h of [1,5,21,63,252]){const rows=Array.from({length:500},(_,i)=>({date:String(i),close:100+i}));const d=research(rows,h);assert.ok(d.backtest.samples>=0);assert.equal(d.status,'historical_only');assert.equal(d.probability,undefined)}});
test('future perturbations do not alter earlier forecast predictions',()=>{let a=Array.from({length:500},(_,i)=>({date:String(i),close:100+i}));let b=a.slice(0,200);assert.equal(research(b,252).backtest.samples,0);assert.ok(research(a,5).backtest.samples>0)});
