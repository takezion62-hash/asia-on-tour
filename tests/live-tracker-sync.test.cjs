'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {eligibleSchedule,rowsFromPage,collect,cooldownReport,MAX_DAY}=require('../scripts/live-tracker-sync.cjs');
const {trafficPlan}=require('../scripts/osirion-traffic-policy.cjs');
const NOW=Date.parse('2026-11-30T07:30:00Z');
const id='a'.repeat(32),other='b'.repeat(32);
const accounts=new Map([[id,'ASIA Example']]);
const catalog=[{seasonId:'S43',sourceEventIds:['S43_Test'],team:'duo',series:'cash-cup'}];
const schedule=['OCE','ME','EU'].map(region=>({region,eventId:'S43_Test',name:'Cup',startUtc:new Date(NOW-60000).toISOString()}));
function win(region){return {fullEventId:'epicgames_S43_Test_'+region,windowId:'S43_Test_Event1_'+region,region,start:NOW-60000,end:NOW+3600000};}
function tournament(region){const w=win(region);return {eventId:w.fullEventId,eventWindows:[{eventWindowId:w.windowId,beginTime:new Date(w.start).toISOString(),endTime:new Date(w.end).toISOString()}]};}
function page(region){const w=win(region);return {leaderboardEventId:w.fullEventId,leaderboardEventWindowId:w.windowId,totalPages:20,entries:[{rank:12,pointsEarned:55,players:[{accountId:id},{accountId:other}],sessionHistory:[{trackedStats:{MATCH_PLAYED_STAT:2,TEAM_ELIMS_STAT_INDEX:8,VICTORY_ROYALE_STAT:1}}]}]};}
const reply=(body,status=200,headers={})=>new Response(JSON.stringify(body),{status,headers});
function fetcher(calls){return async value=>{const u=new URL(value);calls.push(u);if(u.pathname.endsWith('/leaderboard'))return reply({leaderboard:page(u.searchParams.get('leaderboardEventId').split('_').at(-1))});return reply({tournaments:[tournament(u.searchParams.get('region'))]});};}
const opts={schedule,catalog,accounts,traffic:{skip:false,recovering:false},now:()=>NOW,sleep:async()=>{}};
test('live scan only starts for catalogued overseas scheduled windows, not ASIA or locked FNCS',()=>{
 assert.equal(eligibleSchedule([...schedule,{...schedule[0],region:'ASIA'}],catalog,NOW).length,3);
 assert.equal(eligibleSchedule(schedule,[{...catalog[0],series:'fncs',subtype:'major'}],NOW).length,0);
 assert.equal(eligibleSchedule(schedule,catalog,NOW+5*3600000).length,0);
});
test('strict leaderboard identity, team statistics, missing values and no unverified IDs published',()=>{
 const p=page('OCE'),w=win('OCE'),r=rowsFromPage(p,w,accounts);
 assert.deepEqual(r.rows,[{players:['ASIA Example'],teamSize:2,rank:12,points:55,matches:2,kills:8,vrs:1}]);
 assert.equal(r.partial,true);assert.equal(r.pagesScanned,1);assert.equal(JSON.stringify(r).includes(id),false);
 assert.throws(()=>rowsFromPage({...p,leaderboardEventWindowId:'wrong'},w,accounts));
 p.entries[0].unscoredSessions=['pending'];
 assert.equal(rowsFromPage(p,w,accounts).rows[0].kills,null);
 p.entries.push({...p.entries[0],rank:13});
 assert.equal(rowsFromPage(p,w,accounts).rows.length,0);
});
test('four requests at most, two regions in one run, fair rotation and partial coverage',async()=>{
 const calls=[];const a=await collect({...opts,fetcher:fetcher(calls)});
 assert.equal(calls.length,4);assert.equal(a.windows.length,2);assert.deepEqual(a.windows.map(w=>w.region),['OCE','ME']);
 const b=await collect({...opts,previous:a,fetcher:fetcher(calls)});
 assert.equal(b.requestsThisRun,4);assert.equal(b.windows.length,3);assert.equal(calls[4].searchParams.get('region'),'EU');
});
test('no schedule, cooldown, recovery or exhausted rolling budget uses zero requests',async()=>{
 const calls=[],f=fetcher(calls);
 for(const extra of [{schedule:[]},{traffic:{skip:true}},{traffic:{recovering:true}},{previous:{requestTimes:Array(MAX_DAY).fill(NOW-1000)}}]){
  const r=await collect({...opts,...extra,fetcher:f});assert.equal(r.requestsThisRun,0);
 }
 assert.equal(calls.length,0);
});
test('429 stops immediately and participates in existing provider cooldown',async()=>{
 let calls=0;
 const r=await collect({...opts,fetcher:async()=>{calls++;return reply({},429,{'retry-after':'1800'});}});
 assert.equal(calls,1);assert.equal(r.state,'rate-limited');assert.equal(r.providerRateLimitPaused,true);
 const p=trafficPlan({historical:true,config:{maxPagesPerRun:50},liveStatus:cooldownReport(r),now:NOW+1000});
 assert.equal(p.skip,true);
});
test('wrong provider window is not published and errors do not erase other active snapshots',async()=>{
 const previous={windows:[{...win('EU'),fetchedAt:NOW-1000,rows:[]}],requestTimes:[]};
 let calls=0;
 const r=await collect({...opts,previous,fetcher:async()=>++calls===1?reply({tournaments:[tournament('OCE')]}):reply({leaderboard:page('ME')})});
 assert.equal(calls,2);assert.equal(r.state,'provider-error');assert.deepEqual(r.windows.map(w=>w.region),['EU']);
});
