'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s40-me-final-seven-20261207.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('S40 ME seven pinned candidates pass dry-run identity, source, cash and duplicate checks',()=>{
 const before=readResults(path.resolve(__dirname,'..')).rows;
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,7);
 assert.ok(result.prize===0||result.prize===100);
 // Existing legitimate publications are never overwritten.
 assert.deepEqual(result.held.filter(h=>!before.some(r=>r.id===h.id)),[]);
 assert.equal(readResults(path.resolve(__dirname,'..')).rows.length,before.length);
});
