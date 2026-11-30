'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {prizeRule,estimatePrize}=require('../scripts/live-tracker-prizes.cjs');
const {validPrize,liveLeaders}=require('../live-tracker.js');
const rules=require('../tournament-rules.json').rules;
const startUtc='2026-11-30T07:00:00Z';
function fixture(eventId,region,body,stage,round){
 const s={eventId,region,seasonId:'S43',startUtc,stage,round};
 const prefix=rules.find(r=>r.eventIds.includes(eventId))?.windowIdPrefix||eventId;
 return {s,w:{region,fullEventId:'epicgames_'+eventId+'_'+region,windowId:prefix+'_'+body+'_'+region,start:Date.parse(startUtc)}};
}
const row={players:['A','B'],teamSize:3,rank:1,points:200,kills:15,vrs:2,matches:3};
const policy=(f)=>prizeRule(rules,f.s,f.w);
test('Performance final is $400 per VR per player; overseas teammates are not counted as ASIA',()=>{
 const f=fixture('S43_PerformanceEvaluationTrios','EU','Event1Round2','決勝','Event 1 · Round 2');
 const p=estimatePrize(row,policy(f));
 assert.equal(p.perPlayer,800);assert.equal(p.team,2400);assert.equal(p.asia,1600);assert.equal(p.basis,'vr');
 assert.equal(estimatePrize({...row,points:201},policy(f)),null);
 assert.equal(estimatePrize({...row,vrs:null},policy(f)),null);
 assert.equal(estimatePrize({...row,rank:27},policy(f)),null);
 assert.equal(policy({...f,s:{...f.s,region:'OCE'}}),null);
 assert.equal(policy({...f,s:{...f.s,stage:'予選'}}),null);
});
test('Squads $50 per VR, qualifying round no cash, and exact window required',()=>{
 const f=fixture('S43_SquadsVictoryCup','ME','Event2_Round2','決勝','Event 2 · Round 2');
 assert.equal(estimatePrize({...row,teamSize:4},policy(f)).perPlayer,100);
 const q=fixture('S43_SquadsVictoryCup','ME','Event2_Round1','予選','Event 2 · Round 1');
 assert.equal(estimatePrize({...row,teamSize:4},policy(q)).perPlayer,0);
 assert.equal(policy({...f,w:{...f.w,start:f.w.start+1}}),null);
});
test('rank cash uses registered regional tiers, zero only for verified out-of-prize ranks',()=>{
 const f=fixture('S43_TriosCashCup','EU','Event1','単一ラウンド','Event 1');
 assert.equal(estimatePrize(row,policy(f)).perPlayer,1000);
 assert.equal(estimatePrize({...row,rank:21},policy(f)).perPlayer,0);
 assert.equal(estimatePrize({...row,teamSize:2},policy(f)),null);
 const duo=fixture('S43_ReloadZBDuosCashCup','ME','Event1Round2','決勝','Event 1 · Round 2');
 assert.equal(estimatePrize({...row,teamSize:2},policy(duo)).perPlayer,300);
 const q=fixture('S43_ReloadZBDuosCashCup','ME','Event1Round1','予選','Event 1 · Round 1');
 assert.equal(estimatePrize({...row,teamSize:2},policy(q)).perPlayer,0);
 const ps=fixture('S43_PlayStationCup','EU','Final','決勝','Final');
 assert.equal(estimatePrize({...row,teamSize:1,players:['A']},policy(ps)).perPlayer,4000);
 const unknown=fixture('S43_OnePieceBuggyCup','EU','Event1','単一ラウンド','Event 1');
 assert.equal(policy(unknown),null);
});
test('leaders use team rows once, separate formats and exclude unknown/stale cash and kills',()=>{
 const p={currency:'USD',basis:'rank',perPlayer:100,team:300,asia:200};
 const rows=[{...row,prize:p},{...row,players:['C'],teamSize:1,kills:30,prize:null},{...row,players:['D'],kills:null,prize:null}];
 const w={windowId:'one',region:'EU',name:'Cup',rows,stale:false,fetchedAt:1};
 const result=liveLeaders([w,w,{...w,windowId:'old',stale:true}]);
 assert.equal(result.total,200);assert.equal(result.known,1);assert.equal(result.unknown,2);
 assert.equal(result.groups[1][0].kills,30);assert.equal(result.groups[3].length,1);
 assert.equal(result.prizes.length,1);
 assert.equal(liveLeaders([]).total,null);
 assert.equal(validPrize({...row,prize:{...p,asia:300}}),null);
});

test('registered Zero Build Squads Test Cup is explicitly no cash, with exact event and eleven match cap',()=>{
 const f=fixture('S43_ZeroBuildSquadsTestCup','OCE','Event1','単一ラウンド','Event 1');
 const p=policy(f);
 assert.equal(p.kind,'no-cash');assert.equal(p.cap,11);
 assert.equal(estimatePrize({...row,teamSize:4,matches:11},p).perPlayer,0);
 assert.equal(estimatePrize({...row,teamSize:4,matches:12},p),null);
 assert.equal(policy({...f,s:{...f.s,round:'Event 2'}}),null);
});
