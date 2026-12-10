'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {apply}=require('../scripts/publish-s33-naw-ps-seven-20261207.cjs');
const {readResults}=require('../scripts/source-results-store.cjs');
const path=require('node:path');
test('S33 NAW PlayStation seven pinned finals pass dry-run checks',()=>{const before=readResults(path.resolve(__dirname,'..')).rows;const r=apply(true);assert.equal(r.added+r.present+r.held.length,7);assert.ok([0,500].includes(r.prize));assert.deepEqual(r.held.filter(h=>!before.some(x=>x.id===h.id)),[]);assert.equal(readResults(path.resolve(__dirname,'..')).rows.length,before.length);});
