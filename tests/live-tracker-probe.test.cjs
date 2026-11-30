'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {activeWindows,inspectPage,runProbe}=require('../scripts/live-tracker-probe.cjs');
const now=Date.parse('2026-11-30T07:30:00Z');
const eventId='epicgames_S43_Example_OCE',windowId='S43_Example_Event1_OCE';
const catalog=[{seasonId:'S43',sourceEventIds:['S43_Example'],team:'solo',series:'cash-cup'}];
const tournament={eventId,eventWindows:[{eventWindowId:windowId,beginTime:'2026-11-30T07:00:00Z',endTime:'2026-11-30T09:00:00Z'}]};
const id='a'.repeat(32);
function page(points=20){return {leaderboardEventId:eventId,leaderboardEventWindowId:windowId,totalPages:20,entries:[{rank:1,pointsEarned:points,players:[{accountId:id}],sessionHistory:[{trackedStats:{MATCH_PLAYED_STAT:1,TEAM_ELIMS_STAT_INDEX:2,VICTORY_ROYALE_STAT:0}}]}]};}
const opts={region:'OCE',catalog,known:new Set([id]),traffic:{skip:false,recovering:false},now:()=>now,sleep:async()=>{}};
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'retry-after':'3600'}});
test('selects only active, uniquely mapped overseas windows; rejects ambiguity',()=>{
 assert.equal(activeWindows([tournament],catalog,'OCE',now).length,1);
 assert.equal(activeWindows([tournament,tournament],catalog,'OCE',now).length,0);
 assert.equal(activeWindows([tournament],[...catalog,...catalog],'OCE',now).length,0);
 assert.equal(activeWindows([tournament],catalog,'EU',now).length,0);
 assert.equal(activeWindows([tournament],catalog,'OCE',now+3*3600000).length,0);
});
test('strict window identity and partial page metrics',()=>{
 const w=activeWindows([tournament],catalog,'OCE',now)[0];
 const m=inspectPage(page(),w,new Set([id]));
 assert.equal(m.knownPlayers,1);assert.equal(m.statsReady,1);assert.equal(m.partial,true);
 assert.throws(()=>inspectPage({...page(),leaderboardEventWindowId:'wrong'},w,new Set()));
 assert.notEqual(inspectPage(page(21),w,new Set()).fingerprint,m.fingerprint);
});
test('two samples, three requests maximum, one wait; no raw account ID in report',async()=>{
 let calls=0,waits=[];
 const r=await runProbe({...opts,sleep:async ms=>waits.push(ms),fetcher:async()=>++calls===1?response({tournaments:[tournament]}):response({leaderboard:page(calls)})});
 assert.equal(r.state,'sampled');assert.equal(r.changed,true);assert.equal(calls,3);assert.deepEqual(waits,[60000]);
 assert.equal(JSON.stringify(r).includes(id),false);
});
test('no active window only uses discovery; existing cooldown uses zero requests',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return response({tournaments:[]});};
 const r=await runProbe({...opts,fetcher});assert.equal(r.state,'no-eligible-active-window');assert.equal(calls,1);
 for(const traffic of [{skip:true},{recovering:true}]){
  const q=await runProbe({...opts,traffic,fetcher});assert.equal(q.requests.length,0);
 }
 assert.equal(calls,1);
});
test('429 stops immediately with no retry or second sample',async()=>{
 let calls=0;
 const r=await runProbe({...opts,fetcher:async()=>++calls===1?response({tournaments:[tournament]}):response({},429)});
 assert.equal(r.state,'rate-limited');assert.equal(calls,2);assert.equal(r.requests.at(-1).retryAfter,'3600');
});
test('malformed response stops without further requests',async()=>{
 let calls=0;
 const r=await runProbe({...opts,fetcher:async()=>{calls++;return response({invalid:true});}});
 assert.equal(r.state,'failed');assert.equal(calls,1);
});
