'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-unreal-naw-s39-part2-20261129.cjs');
test('ten exact NAW Unreal screenshot teams and $1000 total',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,10);assert.equal(new Set(rows.map(r=>r.id)).size,10);
 assert.equal(new Set(rows.flatMap(r=>r.players)).size,20);assert.equal(new Set(Object.values(V.profiles).map(x=>x[1])).size,20);
 assert.equal(rows.reduce((a,r)=>a+r.prize,0),1000);assert.equal(rows.reduce((a,r)=>a+r.prizePerPlayer*r.players.length,0),1000);
 assert.equal(rows.reduce((a,r)=>a+r.vrs,0),7);assert.equal(rows.reduce((a,r)=>a+r.kills,0),266);
 assert.deepEqual(rows.map(r=>r.rank),[394,396,398,402,425,450,468,476,482,491]);
 for(const x of V.GOLD){const r=V.project(x),a=V.approval(x);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));for(const p of r.profiles)assert.equal(V.uuid(p.url),V.profiles[p.name][1]);for(const patch of [{rank:r.rank+1},{prize:50},{prizePerPlayer:100},{kills:r.kills+1},{players:['different']},{date:'2026-01-10'},{source:r.source+'_mg'},{kind:'wrong'}])assert.equal(V.verifyRow({...r,...patch},a),false);}
});
test('full authoritative data dry-run validates identities, sessions, overlaps and approval ledger',()=>{require('../scripts/apply-unreal-naw-s39-part2-20261129.cjs').run(true);});
