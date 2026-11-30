'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {qualifierRule,cutoffFromPages,sessionDetails,updateHistory,MAX_OBSERVATIONS}=require('../scripts/live-tracker-analysis.cjs');
const {playerHistory,borderGap}=require('../live-tracker.js');
const rules=require('../tournament-rules.json').rules;
const s={seasonId:'S43',eventId:'S43_PerformanceEvaluationTrios',region:'EU',stage:'予選'};
const w={windowId:'S43_PerformanceEvaluation_Event1Round1_EU'};
test('exact event, region, qualifier and source-specific rule are required',()=>{
 const r=qualifierRule(rules,s,w);
 assert.equal(r.rank,26);
 assert.match(r.source,/fortnitetracker/);
 assert.equal(qualifierRule(rules,{...s,stage:'決勝'},w),null);
 assert.equal(qualifierRule(rules,s,{windowId:'S43_PerformanceEvaluation_Event1Round2_EU'}),null);
 assert.equal(qualifierRule(rules,{...s,region:'OCE'},w),null);
 assert.equal(qualifierRule(rules,{...s,eventId:'S43_Unrelated'},w),null);
 const ps={seasonId:'S43',eventId:'S43_PlayStationCup',region:'OCE',stage:'予選'};
 assert.equal(qualifierRule(rules,ps,{windowId:'S43_PlayStationCup_Qualifier_OCE'}).rank,80);
});
test('cutoff score is an observed exact rank, never extrapolated from absent or duplicate ranks',()=>{
 const rule=qualifierRule(rules,s,w);
 const entries=[{rank:25,pointsEarned:80},{rank:26,pointsEarned:75},{rank:27,pointsEarned:75}];
 assert.equal(cutoffFromPages([{entries}],rule).points,75);
 assert.equal(cutoffFromPages([{entries:entries.slice(0,1)}],rule).points,null);
 assert.equal(cutoffFromPages([{entries},{entries:[entries[1]]}],rule).points,null);
 assert.equal(cutoffFromPages([{entries}],null),null);
 assert.deepEqual(borderGap({rank:27,points:75},{rank:26,points:75}),{inside:false,rankGap:1,pointGap:0});
 assert.equal(borderGap({rank:26,points:75},{rank:26,points:null}).pointGap,null);
});
test('per-match breakdown only for individually scored matches; unscored or aggregated records stay unknown',()=>{
 const single={trackedStats:{MATCH_PLAYED_STAT:1,TEAM_ELIMS_STAT_INDEX:4,VICTORY_ROYALE_STAT:0}};
 const win={trackedStats:{MATCH_PLAYED_STAT:1,TEAM_ELIMS_STAT_INDEX:8,VICTORY_ROYALE_STAT:1}};
 assert.deepEqual(sessionDetails({sessionHistory:[single,win]}),[{index:1,kills:4,vr:0},{index:2,kills:8,vr:1}]);
 assert.equal(sessionDetails({sessionHistory:[single],unscoredSessions:['pending']}),null);
 assert.equal(sessionDetails({sessionHistory:[{trackedStats:{...single.trackedStats,MATCH_PLAYED_STAT:2}}]}),null);
 assert.equal(sessionDetails({sessionHistory:[{trackedStats:{MATCH_PLAYED_STAT:1}}]}),null);
});
test('rank history is bounded and gaps are not fabricated',()=>{
 let h=[];
 for(let i=0;i<40;i++)h=updateHistory(h,i===38?[]:[{players:['Example'],rank:40-i,points:i}],1000+i,{points:i});
 assert.equal(h.length,MAX_OBSERVATIONS);
 const samples=playerHistory(h,'Example');
 assert.deepEqual(samples.at(-2),{at:1038,rank:null,points:null});
 assert.deepEqual(samples.at(-1),{at:1039,rank:1,points:39});
 assert.equal(h.at(-1).cutoffPoints,39);
});
