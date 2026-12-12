'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../scripts/publish-s30-nac-eight-20261207.cjs');
const V=require('../scripts/verified-pending-20261128.cjs');
test('earlier independently verified Tomat qualifier is an exact replay, not a new publication',()=>{
 const item=V.ITEMS.find(x=>x.row.id==='auto-s30-2f5f953cb570');
 assert.ok(item);
 const row=V.project(item),entry=V.approval(item,'2026-12-12T00:00:00Z');
 assert.equal(M.validPriorPublication(row,entry),true);
 for(const changed of [{...row,rank:4312},{...row,points:107},{...row,prize:100},{...row,kind:'参加確認'},{...row,player:'Other'}])assert.equal(M.validPriorPublication(changed,entry),false);
 assert.equal(M.validPriorPublication(row,{...entry,recordHash:'invalid'}),false);
 assert.equal(M.validPriorPublication(row,{...entry,policy:'verified-rule'}),false);
 const other=V.ITEMS.find(x=>x.row.id!==row.id&&x.decision==='advance');
 assert.ok(other);
 assert.equal(M.validPriorPublication(V.project(other),V.approval(other,'2026-12-12T00:00:00Z')),false);
});
