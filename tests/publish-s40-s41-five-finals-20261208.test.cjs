'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply,validRow}=require('../scripts/publish-s40-s41-five-finals-20261208.cjs');
const {loadReviewDb}=require('../scripts/reviewed-publication-core.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('136 pinned full finals: identity, rules, cash, no duplicates, dry run non-mutating',()=>{
 const root=path.resolve(__dirname,'..'),before=readResults(root).rows;
 const deferredId='auto-s40-a30c603afba7';
 const pendingBefore=loadReviewDb(root).reviews.history.proposals.filter(r=>r.id===deferredId);
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,136);
 assert.ok(result.prize>=0&&result.prize<=400);
 assert.deepEqual(result.held.filter(h=>!before.some(r=>r.id===h.id)),[]);
 assert.equal(readResults(root).rows.length,before.length);
 assert.deepEqual(loadReviewDb(root).reviews.history.proposals.filter(r=>r.id===deferredId),pendingBefore);
 assert.equal(result.held.some(r=>r.id===deferredId),false);
 assert.equal(validRow({id:deferredId},{id:deferredId,recordId:deferredId,decision:'published',policy:'verified-s40-s41-five-finals-20261208'}),false);
});
