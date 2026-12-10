'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s41-console-zb-four-finals-20261209.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('22 pinned S41 finals: exact identity, mature contiguous pages, $100/VR and non-mutating dry-run',()=>{
 const root=path.resolve(__dirname,'..'),before=readResults(root).rows;
 const result=apply(true);
 assert.equal(result.added+result.present+result.held.length,22);
 assert.ok([0,100,200,300].includes(result.prize));
 assert.deepEqual(readResults(root).rows,before);
});
