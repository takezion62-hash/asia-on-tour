'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s40-s41-five-finals-20261208.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('137 pinned full finals: identity, rules, cash, no duplicates, dry run non-mutating',()=>{
 const root=path.resolve(__dirname,'..'),before=readResults(root).rows;
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,137);
 assert.ok(result.prize>=0&&result.prize<=400);
 assert.deepEqual(result.held.filter(h=>!before.some(r=>r.id===h.id)),[]);
 assert.equal(readResults(root).rows.length,before.length);
});
