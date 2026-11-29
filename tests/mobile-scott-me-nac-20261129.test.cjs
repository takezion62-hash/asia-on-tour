'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-mobile-scott-me-nac-20261129.cjs');
test('six exact screenshot records, 3 windows, cash and cosmetics separate',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,6);assert.equal(new Set(rows.map(r=>r.id)).size,6);assert.equal(new Set(rows.map(r=>r.source)).size,3);
 assert.equal(rows.reduce((a,r)=>a+r.prize,0),1000);
 assert.deepEqual(rows.slice(2).map(r=>[r.rank,r.kind,r.prize,r.players.length]),[[36,'スキン大会',0,2],[61,'参加確認',0,2],[77,'参加確認',0,2],[91,'参加確認',0,2]]);
 for(const x of V.GOLD){const r=V.project(x),a=V.approval(x);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));for(const p of r.profiles)assert.equal(V.uuid(p.url),V.profiles[p.name][1]);for(const patch of [{rank:r.rank+1},{prize:r.prize+50},{kills:r.kills+1},{player:'different'},{date:'2026-01-01'},{source:r.source+'_mg'},{kind:'wrong'}])assert.equal(V.verifyRow({...r,...patch},a),false);}
});
test('full authoritative data dry-run validates identities, sessions, overlaps and approval ledger',()=>{require('../scripts/apply-mobile-scott-me-nac-20261129.cjs').run(true);});
