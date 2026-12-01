'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {catalog}=require('../tournaments.json'),{rules}=require('../tournament-rules.json'),{sessions}=require('../schedule.json');
const {prizeRule,estimatePrize}=require('../scripts/live-tracker-prizes.cjs');
const {qualifierRule}=require('../scripts/live-tracker-analysis.cjs');
const {evaluationStage,qualifierCutoff}=require('../scripts/automatic-performance-approval.cjs');
const {eligibleSchedule}=require('../scripts/live-tracker-sync.cjs');
const {discover}=require('../scripts/osirion-sync.cjs');
const regs=['OCE','ME','EU','BR','NAC','NAW'];
const events=['S43_PerformanceEvaluationTriosAll','S43_MobileZeroBuildTestCup','S43_MobileZeroBuildTestCupAll'];
const window=s=>({fullEventId:'epicgames_'+s.eventId+'_'+s.region,windowId:s.sourceWindowId,region:s.region,start:Date.parse(s.startUtc),end:Date.parse(s.endUtc)});
test('24 distinct overseas windows, UTC/JST, durations and overlapping separate mobile pools',()=>{
 const added=sessions.filter(s=>events.includes(s.eventId));assert.equal(added.length,24);
 assert.equal(new Set(added.map(s=>s.id)).size,24);
 for(const region of regs){
  const r=added.filter(s=>s.region===region),p=r.filter(s=>s.eventId===events[0]),m=r.filter(s=>s.eventId!==events[0]);
  assert.equal(p.length,2);assert.equal(m.length,2);
  assert.equal(p[0].stage,'予選');assert.equal(p[1].stage,'決勝');
  assert.equal(Date.parse(p[1].startUtc)-Date.parse(p[0].startUtc),3*3600000);
  assert.equal(m[0].startUtc,m[1].startUtc);
  assert.equal(Date.parse(p[0].startUtc)-Date.parse(m[0].startUtc),3600000);
  for(const s of r){
   const w=window(s);assert.equal(w.end-w.start,(s.eventId===events[0]?120:90)*60000);
   assert.ok(eligibleSchedule(added,catalog,w.start).some(x=>x.id===s.id));
   assert.ok(!eligibleSchedule([s],catalog,w.end).length);
  }
 }
});
test('new Performance event uses exact all-region top26, $400 per VR and existing review gate',()=>{
 for(const region of regs){
  const q=sessions.find(s=>s.eventId===events[0]&&s.region===region&&s.stage==='予選');
  const f=sessions.find(s=>s.eventId===events[0]&&s.region===region&&s.stage==='決勝');
  const w=window(q);
  assert.equal(qualifierRule(rules,q,w).rank,26);
  const v={...w,eventId:q.eventId,tournamentId:'ch7s5-performance-evaluation-trios-all',seasonId:'S43',series:'performance-evaluation',kind:'参加確認'};
  assert.equal(qualifierCutoff(v),26);
  assert.equal(evaluationStage({...v,windowId:v.windowId.replace('Event1','Event2')}),null);
  assert.equal(evaluationStage({...v,eventId:'S43_PerformanceEvaluationTrios'}),null);
  const p=prizeRule(rules,f,window(f));
  assert.equal(p.kind,'vr');assert.equal(p.cap,4);
  const row={rank:1,teamSize:3,players:['A','B'],points:200,kills:10,vrs:2,matches:4};
  assert.equal(estimatePrize(row,p).perPlayer,800);
  assert.equal(estimatePrize(row,p).team,2400);
  assert.equal(estimatePrize(row,p).asia,1600);
  assert.equal(estimatePrize({...row,points:100},p),null);
  assert.equal(estimatePrize({...row,rank:27},p),null);
 }
});
test('both mobile events no-prize, exact separate ID, review discovery after four hours',()=>{
 for(const region of regs)for(const event of events.slice(1)){
  const s=sessions.find(x=>x.eventId===event&&x.region===region),w=window(s);
  const p=prizeRule(rules,s,w);
  assert.equal(p.kind,'no-cash');assert.equal(p.cap,8);
  const row={rank:1,teamSize:1,players:['A'],points:80,kills:3,vrs:1,matches:8};
  assert.equal(estimatePrize(row,p).perPlayer,0);
  assert.equal(estimatePrize({...row,matches:9},p),null);
  assert.equal(prizeRule(rules,s,{...w,windowId:w.windowId.replace(event,event.endsWith('All')?events[1]:events[2])}),null);
  const tournaments=[{eventId:w.fullEventId,eventWindows:[{eventWindowId:w.windowId,beginTime:s.startUtc,endTime:s.endUtc}]}];
  const config={lookbackDays:21,minLagMinutes:240,reviewSeries:['test-cup']};
  assert.equal(discover(tournaments,catalog,config,w.end+4*3600000-1).length,0);
  const matches=discover(tournaments,catalog,config,w.end+4*3600000);
  assert.equal(matches.length,1);assert.equal(matches[0].kind,'参加確認');
 }
});
