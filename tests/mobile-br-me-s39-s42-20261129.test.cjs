'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-mobile-br-me-s39-s42-20261129.cjs');
test('BR/ME 10 exact screenshot records across 7 event windows',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,10);assert.equal(new Set(rows.map(r=>r.id)).size,10);assert.equal(new Set(rows.map(r=>r.source)).size,7);
 assert.equal(rows.reduce((a,r)=>a+r.prize,0),2000);
 for(const [n,total] of Object.entries({Reo:1800,'MMC KAAN BABA':100,gurabon:50,Grape:50}))assert.equal(rows.filter(r=>r.player===n).reduce((a,r)=>a+r.prize,0),total);
 for(const x of V.GOLD){const r=V.project(x),a=V.approval(x);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));assert.equal(V.uuid(r.profileUrl),V.profiles[r.player][1]);for(const patch of [{rank:r.rank+1},{prize:r.prize+50},{kills:r.kills+1},{player:'different'},{date:'2026-01-01'},{source:r.source+'_mg'}])assert.equal(V.verifyRow({...r,...patch},a),false);}
 assert.equal(rows.filter(r=>r.event==='Mobile Series Heats').length,2);
 assert.equal(rows.filter(r=>r.region==='ME').reduce((a,r)=>a+r.vrs,0),4);
});
test('full authoritative data dry-run validates identities, sessions, overlaps and approval ledger',()=>{require('../scripts/apply-mobile-br-me-s39-s42-20261129.cjs').run(true);});
