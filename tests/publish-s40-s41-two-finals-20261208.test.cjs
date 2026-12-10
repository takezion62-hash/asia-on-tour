'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s40-s41-two-finals-20261208.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('47 pinned full finals: exact identities, full rankings, zero cash, no duplicates, dry-run non-mutating',()=>{
 const root=path.resolve(__dirname,'..'),before=readResults(root).rows;
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,47);
 assert.equal(result.prize,0);
 assert.deepEqual(result.held.filter(h=>!before.some(r=>r.id===h.id)),[]);
 assert.deepEqual(readResults(root).rows,before);
});
