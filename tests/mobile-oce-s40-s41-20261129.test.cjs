'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/verified-mobile-oce-s40-s41-20261129.cjs');
test('Nov29 S40/S41 OCE mobile ten exact screenshot results in seven distinct windows',()=>{
 const rows=V.GOLD.map(V.project);
 assert.equal(rows.length,10);assert.equal(new Set(rows.map(r=>r.id)).size,10);assert.equal(new Set(rows.map(r=>r.source)).size,7);
 for(const [key,total] of Object.entries({"points":1247,"matches":58,"kills":142,"vrs":12,"prize":3050}))assert.equal(rows.reduce((n,r)=>n+r[key],0),total,key);
 assert.equal(rows.filter(r=>r.player==='Reo').reduce((n,r)=>n+r.prize,0),2600);
 const silent=rows.find(r=>r.player==='gurabon');assert.deepEqual([silent.kills,silent.vrs,silent.prize],[0,0,250]);
 for(const x of V.GOLD){
  const r=V.project(x),a=V.approval(x);
  assert.equal(V.uuid(r.profileUrl),V.profiles[r.player][1]);assert.ok(V.awardValid(x));assert.ok(V.verifyRow(r,a));
  for(const patch of [{rank:r.rank+1},{prize:r.prize+50},{kills:r.kills+1},{player:'different'},{date:'2026-01-01'},{source:r.source+'_mg'}])assert.equal(V.verifyRow({...r,...patch},a),false);
 }
 assert.equal(rows[0].tournamentId,'ch7s3-mobile-reload-elite-stronghold-victory-cup');
 assert.equal(rows[4].tournamentId,'ch7s3-mobile-battle-royale-victory-cup');
 assert.equal(rows[3].tournamentId,'ch7s3-mobile-series-heats');
});
