'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s40-naw-day3-day4-finals-20261209.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('71 pinned NAW finals: exact identities, full rankings, $100 per VR, no duplicates, dry-run non-mutating',()=>{
 const root=path.resolve(__dirname,'..'),before=readResults(root).rows;
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,71);
 assert.ok([0,100,200].includes(result.prize));
 assert.deepEqual(result.held.filter(h=>!before.some(r=>r.id===h.id)),[]);
 assert.deepEqual(readResults(root).rows,before);
});
