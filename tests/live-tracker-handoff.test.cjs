'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {retainHints,eligibleHints,matchedWindows,testCupWindows,MAX_HINTS,TTL}=require('../scripts/live-tracker-handoff.cjs');
const {selectActiveWindows,discover}=require('../scripts/osirion-sync.cjs');
const H=3600000,end=Date.parse('2026-12-01T03:00:00Z'),start=end-3*H;
const eventId='S43_ZeroBuildSquadsTestCup',region='ME',fullEventId='epicgames_'+eventId+'_'+region,windowId=eventId+'_Event1_'+region;
const sample={eventId,region,fullEventId,windowId,start,end,fetchedAt:end-1000,rows:[{players:['A','B'],rank:1,points:200,kills:99,prize:123},{players:['B','C']}]};
const w={eventId,region,fullEventId,windowId,startUtc:new Date(start).toISOString(),end,key:fullEventId+'/'+windowId,series:'test-cup'};
const hint=retainHints([], [sample],end)[0];
test('live observation survives disappearance and end without exporting any personal data or provisional result',()=>{
 assert.deepEqual(hint,{eventId,region,fullEventId,windowId,start,end,observedAt:end-1000,observedPlayers:3});
 assert.deepEqual(retainHints([hint],[{...sample,rows:[],fetchedAt:end-1}],end),[hint]);
 assert.deepEqual(retainHints([hint],[],end+4*H),[hint]);
 assert.deepEqual(retainHints([hint],[],end+TTL),[]);
 assert.deepEqual(retainHints([hint],[{...sample,end:end+1}],end),[]);
 assert.equal(retainHints([], [{...sample,fetchedAt:end}],end).length,0);
});
test('exact identity, end time and four-hour minimum; never bypass longer configured delay',()=>{
 assert.equal(eligibleHints([hint],end+4*H-1).length,0);
 assert.equal(eligibleHints([hint],end+4*H,0).length,1);
 assert.equal(eligibleHints([hint],end+4*H,300).length,0);
 assert.deepEqual(matchedWindows([w,{...w,end:end+1},{...w,startUtc:new Date(start+1).toISOString()},{...w,region:'EU'}],[hint],end+4*H),[w]);
});
test('priority uses existing slot, respects retries, complete checkpoints and scan scope',()=>{
 const ordinary={...w,key:'ordinary',series:'cash-cup',end:end+H};
 const fresh={...w,key:'fresh',series:'cash-cup',end:end+2*H};
 const config={maxWindowsPerRun:1,minLagMinutes:240},time=end+8*H;
 assert.deepEqual(selectActiveWindows([ordinary,fresh,w],{windows:{}},config,time,[hint]),[w]);
 assert.deepEqual(selectActiveWindows([ordinary,fresh,w],{windows:{[w.key]:{complete:true}}},config,time,[hint]),[fresh]);
 assert.deepEqual(selectActiveWindows([ordinary,fresh,w],{windows:{[w.key]:{retryAfter:new Date(time+H).toISOString()}}},config,time,[hint]),[fresh]);
 assert.deepEqual(selectActiveWindows([ordinary,fresh,w],{windows:{ordinary:{retryAfter:new Date(time-H).toISOString()}}},config,time,[hint]),[ordinary]);
 assert.deepEqual(selectActiveWindows([ordinary,fresh],{windows:{}},config,time,[hint]),[fresh]);
});
test('exact user-requested Test Cup is discovered only from mature live hint, review-only, no new API',()=>{
 const t={id:'ch7s5-zero-build-squads-test-cup',seasonId:'S43',series:'test-cup',team:'squad',mode:'zero-build',sourceEventIds:[eventId]};
 const other='S43_SoloReloadTestCup';
 const all=[{eventId:fullEventId,eventWindows:[{eventWindowId:windowId,beginTime:new Date(start).toISOString(),endTime:new Date(end).toISOString()}]},
 {eventId:'epicgames_'+other+'_ME',eventWindows:[{eventWindowId:other+'_Event1_ME',beginTime:new Date(start).toISOString(),endTime:new Date(end).toISOString()}]}];
 const config={minLagMinutes:240,lookbackDays:21,reviewSeries:['cash-cup']};
 assert.equal(discover(all,[t],config,end+4*H).length,0);
 assert.equal(testCupWindows(all,[t],config,[],end+4*H,discover).length,0);
 assert.equal(testCupWindows(all,[t],config,[hint],end+H,discover).length,0);
 const rows=testCupWindows(all,[t,{...t,id:'other',sourceEventIds:[other]}],config,[hint],end+4*H,discover);
 assert.equal(rows.length,1);assert.equal(rows[0].key,w.key);assert.equal(rows[0].kind,'参加確認');
});
test('hint retention has a hard maximum',()=>{
 const hints=Array.from({length:MAX_HINTS+10},(_,i)=>({...hint,windowId:eventId+'_Event'+(i+1)+'_ME'}));
 assert.equal(retainHints(hints,[],end).length,MAX_HINTS);
});
