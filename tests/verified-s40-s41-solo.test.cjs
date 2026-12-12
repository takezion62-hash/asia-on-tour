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

test('six exact S41 console qualifier proofs keep date, region, identity row and cutoff guards',()=>{
 const entries=[['ME',1,'2026-06-14',166],['ME',2,'2026-06-21',166],['ME',5,'2026-08-02',170],['OCE',2,'2026-06-21',134],['OCE',3,'2026-07-19',139],['OCE',5,'2026-08-02',145]];
 for(const [region,event,date,points] of entries){
  const w={windowId:'S41_ConsoleVCC_SolosZB_Event'+event+'Round1_'+region,dateJst:date,region};
  const row={id:'test',tournamentId:'ch7s3-console-zb-solo-victory',kind:'予選',date,region,rank:100,points:points+1};
  const cp={proposals:[row]},coverage={kind:'partial'};
  const proof=M.cutoffEvidence(row,w,cp,coverage,1000);
  assert.equal(proof?.points,points);
  assert.equal(proof?.source,'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_'+region+'?window='+w.windowId);
  for(const changed of [{...row,points},{...row,points:points-1},{...row,rank:1001},{...row,kind:'賞金決勝'},{...row,date:'2026-08-09'},{...row,region:'EU'},{...row,tournamentId:'ch7s3-solo-victory-cup'}])
   assert.equal(M.cutoffEvidence(changed,w,{proposals:[changed]},coverage,1000),null);
  assert.equal(M.cutoffEvidence(row,{...w,windowId:w.windowId.replace('Round1','Round2')},cp,coverage,1000),null);
  assert.equal(M.cutoffEvidence(row,w,cp,coverage,800),null);
  assert.equal(M.cutoffEvidence(row,w,cp,{kind:'invalid'},1000),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,row]},coverage,1000),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[{...row,points:points+2}]},coverage,1000),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,{id:'conflict',rank:1001,points:points+1}]},coverage,1000),null);
 }
});

test('three additional ME qualifying boundaries are limited to exact historical windows and strict above-cutoff scores',()=>{
 const entries=[
 ['S40_SoloVictoryCup','Round1_Day1','ch7s2-solo-victory','2026-03-21',800,192,41],
 ['S40_SoloVictoryCup','Round1_Day3','ch7s2-solo-victory','2026-04-06',800,172,77],
 ['S41_ConsoleVCC_SolosZB','Event4Round1','ch7s3-console-zb-solo-victory','2026-07-26',1000,167,26]
 ];
 for(const [event,round,tournamentId,date,rank,points,page] of entries){
  const windowId=event+'_'+round+'_ME',w={windowId,dateJst:date,region:'ME'};
  const row={id:'test',tournamentId,kind:'予選',date,region:'ME',rank:rank-1,points:points+1};
  const cp={proposals:[row]},coverage={kind:'partial'};
  const proof=M.cutoffEvidence(row,w,cp,coverage,rank);
  assert.equal(proof?.points,points);
  assert.equal(proof?.source,'https://fortnitetracker.com/events/epicgames_'+event+'_ME?page='+page+'&window='+windowId);
  for(const changed of [{...row,points},{...row,points:points-1},{...row,rank:rank+1},{...row,date:'2026-01-01'},{...row,region:'NAW'},{...row,kind:'賞金決勝'},{...row,tournamentId:'ch7s3-solo-victory-cup'}])
   assert.equal(M.cutoffEvidence(changed,w,{proposals:[changed]},coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,{...w,windowId:windowId.replace('Round1','Round2')},cp,coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,w,cp,{kind:'invalid'},rank),null);
  assert.equal(M.cutoffEvidence(row,w,cp,coverage,rank+1),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,row]},coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,{id:'conflict',rank:rank+1,points:points+1}]},coverage,rank),null);
 }
});

test('17 independently observed final cutoffs use the exact season, region and window, never equal scores',()=>{
 const entries=[['S40','NAW',1,'2026-03-23',800,197,1],['S40','NAW',2,'2026-03-30',800,187,0],['S40','NAW',3,'2026-04-06',800,176,2],['S40','NAW',4,'2026-04-13',800,183,110],['S40','ME',4,'2026-04-13',800,182,60],['S40','NAC',1,'2026-03-23',2000,199,null],['S40','NAC',2,'2026-03-30',2000,188,null],['S40','NAC',4,'2026-04-13',2000,184,1],['S41','NAC',1,'2026-06-14',2000,183,0],['S41','NAC',2,'2026-06-21',2000,164,0],['S41','NAC',4,'2026-07-26',2000,172,21],['C','ME',3,'2026-07-19',1000,162,8],['C','OCE',1,'2026-06-14',1000,129,38],['C','OCE',4,'2026-07-26',1000,143,4],['C','OCE',6,'2026-08-09',1000,150,1],['C','EU',3,'2026-07-19',2000,176,72],['C','EU',5,'2026-08-02',2000,182,79]];
 for(const [type,region,n,date,rank,points,page] of entries){
  const event=type==='C'?'S41_ConsoleVCC_SolosZB':type+'_SoloVictoryCup';
  const tournamentId=type==='C'?'ch7s3-console-zb-solo-victory':type==='S40'?'ch7s2-solo-victory':'ch7s3-solo-victory-cup';
  const windowId=event+'_'+(type==='C'?'Event'+n+'Round1':'Round1_Day'+n)+'_'+region;
  const w={windowId,dateJst:date,region},row={id:'test',tournamentId,kind:'予選',date,region,rank:rank-1,points:points+1};
  const cp={proposals:[row]},coverage={kind:'partial'};
  const proof=M.cutoffEvidence(row,w,cp,coverage,rank);
  assert.equal(proof?.points,points,windowId);
  assert.equal(proof?.source,'https://fortnitetracker.com/events/epicgames_'+event+'_'+region+'?'+(page===null?'':'page='+page+'&')+'window='+windowId);
  for(const changed of [{...row,points},{...row,points:points-1},{...row,rank:rank+1},{...row,date:'2026-01-01'},{...row,region:'ASIA'},{...row,kind:'賞金決勝'},{...row,tournamentId:'unrelated'}])
   assert.equal(M.cutoffEvidence(changed,w,{proposals:[changed]},coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,{...w,windowId:windowId.replace('Round1','Round2')},cp,coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,w,cp,{kind:'invalid'},rank),null);
  assert.equal(M.cutoffEvidence(row,w,cp,coverage,rank+1),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,row]},coverage,rank),null);
  assert.equal(M.cutoffEvidence(row,w,{proposals:[row,{id:'conflict',rank:rank+1,points:points+1}]},coverage,rank),null);
 }
});
