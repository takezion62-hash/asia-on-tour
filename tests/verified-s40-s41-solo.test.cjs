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

test('exact independently observed ME Day2 final cutoff supports strict higher scores only',()=>{
 const row={id:'test',tournamentId:'ch7s2-solo-victory',kind:'予選',date:'2026-03-30',region:'ME',rank:281,points:216};
 const w={windowId:'S40_SoloVictoryCup_Round1_Day2_ME',dateJst:row.date,region:'ME'};
 const cp={proposals:[row]},coverage={kind:'partial'};
 assert.equal(M.cutoffEvidence(row,w,cp,coverage,800)?.points,192);
 for(const changed of [{...row,points:192},{...row,points:191},{...row,rank:801},{...row,date:'2026-03-31'},{...row,region:'NAW'},{...row,tournamentId:'ch7s3-solo-victory-cup'}])
  assert.equal(M.cutoffEvidence(changed,w,{proposals:[changed]},coverage,800),null);
 assert.equal(M.cutoffEvidence(row,{...w,windowId:'S40_SoloVictoryCup_Round1_Day3_ME'},cp,coverage,800),null);
 assert.equal(M.cutoffEvidence(row,w,cp,{kind:'invalid'},800),null);
 assert.equal(M.cutoffEvidence(row,w,{proposals:[row,row]},coverage,800),null);
 assert.equal(M.cutoffEvidence(row,w,{proposals:[row,{id:'conflict',rank:801,points:200}]},coverage,800),null);
 assert.equal(M.cutoffEvidence(row,w,cp,coverage,1000),null);
});
