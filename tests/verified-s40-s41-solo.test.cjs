'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../scripts/verified-s40-s41-solo.cjs');
const rules=require('../tournament-rules.json').rules;
test('S40/S41 three exact Solo rules are registered and do not approve missing evidence',()=>{
 for(const [id,s] of Object.entries(M.specs)){
 const r=rules.find(r=>r.id===id);assert.ok(r);assert.equal(r.advance.EU,s.major);assert.equal(r.advance.NAC,s.nac);assert.equal(r.advance.OCE,s.minor);assert.equal(r.prizePerVictory,100);assert.deepEqual(r.matchCaps,{'予選':8,'賞金決勝':3});
 assert.equal(M.decide(r,{tournamentId:id},null,null,{}).approved,false);
 }
});
