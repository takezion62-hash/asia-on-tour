'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-mobile-oce-br-s39-s40-s42-20261129.cjs');
test('OCE/BR 11 results from 10 screenshots and 5 windows',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,11);assert.equal(new Set(rows.map(r=>r.id)).size,11);assert.equal(new Set(rows.map(r=>r.source)).size,5);
 assert.equal(rows.reduce((a,r)=>a+r.prize,0),2550);
 for(const [n,total] of Object.entries({Reo:1100,yoru:550,gurabon:600,'あくりあ':250,'れぼりゅーしょん':50}))assert.equal(rows.filter(r=>r.player===n).reduce((a,r)=>a+r.prize,0),total);
 for(const x of V.GOLD){const r=V.project(x),a=V.approval(x);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));assert.equal(V.uuid(r.profileUrl),V.profiles[r.player][1]);for(const patch of [{rank:r.rank+1},{prize:r.prize+50},{kills:r.kills+1},{player:'different'},{date:'2026-01-01'},{source:r.source+'_mg'}])assert.equal(V.verifyRow({...r,...patch},a),false);}
 assert.deepEqual(rows.filter(r=>r.region==='BR').map(r=>[r.kills,r.vrs,r.prize]),[[16,1,50],[10,1,50]]);
});
test('full authoritative data dry-run validates identities, sessions, overlaps and approval ledger',()=>{require('../scripts/apply-mobile-oce-br-s39-s40-s42-20261129.cjs').run(true);});
