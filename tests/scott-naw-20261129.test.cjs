'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-scott-naw-20261129.cjs');
test('ten NAW screenshot teams, 19 eligible players, one skin team and zero cash',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,10);assert.equal(new Set(rows.map(r=>r.id)).size,10);
 assert.equal(new Set(rows.flatMap(r=>r.players)).size,19);assert.equal(new Set(Object.values(V.profiles).map(x=>x[1])).size,19);
 assert.equal(rows.reduce((a,r)=>a+r.prize,0),0);assert.equal(rows.reduce((a,r)=>a+r.vrs,0),16);
 assert.deepEqual(rows.filter(r=>r.kind==='スキン大会').map(r=>r.rank),[39]);assert.equal(rows.filter(r=>r.kind==='参加確認').length,9);
 assert.deepEqual(rows.find(r=>r.rank===39).players,['MGAVarietÿ','dyd モクローの羽']);
 assert.deepEqual(rows.find(r=>r.rank===170).players,['arim','くどう そうた']);
 assert.deepEqual(rows.find(r=>r.rank===225).players,['luxa_su','らむだってばよǃǃ']);
 assert.deepEqual(V.confirmedNames,{'どらちぐ':'MGAVarietÿ',merua:'くどう そうた',ramu6x:'らむだってばよǃǃ'});
 const mixed=rows.find(r=>r.rank===183);assert.deepEqual(mixed.players,['ピヨピヨブレイド']);assert.deepEqual(mixed.teamPlayers,['ピヨピヨブレイド','skyrv72']);assert.equal(mixed.profiles.length,1);
 for(const x of V.GOLD){const r=V.project(x),a=V.approval(x);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));for(const p of r.profiles)assert.equal(V.uuid(p.url),V.profiles[p.name][1]);for(const patch of [{rank:r.rank+1},{prize:50},{kills:r.kills+1},{players:['different']},{teamPlayers:['different','skyrv72']},{date:'2026-01-01'},{source:r.source+'_mg'},{kind:'wrong'}])assert.equal(V.verifyRow({...r,...patch},a),false);}
});
test('full authoritative data dry-run validates identities, sessions, overlaps and approval ledger',()=>{require('../scripts/apply-scott-naw-20261129.cjs').run(true);});
