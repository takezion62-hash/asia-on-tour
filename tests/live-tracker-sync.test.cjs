'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {eligibleSchedule,rowsFromPage,rowsFromPages,collect,cooldownReport,MAX_DAY}=require('../scripts/live-tracker-sync.cjs');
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
function fetcher(calls){return async value=>{const u=new URL(value);calls.push(u);if(u.pathname.endsWith('/leaderboard')){const p=page(u.searchParams.get('leaderboardEventId').split('_').at(-1));if(u.searchParams.get('page')!=='0')p.entries=[];return reply({leaderboard:p});}return reply({tournaments:[tournament(u.searchParams.get('region'))]});};}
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
test('five pages per window, twelve requests at most, fair rotation and discovery cache',async()=>{
 const calls=[];const a=await collect({...opts,fetcher:fetcher(calls)});
 assert.equal(calls.length,12);assert.equal(a.windows.length,2);assert.equal(a.windows[0].pagesScanned,5);assert.deepEqual(a.windows.map(w=>w.region),['OCE','ME']);
 const b=await collect({...opts,previous:a,now:()=>NOW+15*60000,fetcher:fetcher(calls)});
 assert.equal(b.requestsThisRun,11);assert.equal(b.windows.length,3);assert.equal(calls[12].searchParams.get('region'),'EU');assert.equal(calls.slice(12).filter(u=>!u.pathname.endsWith('/leaderboard')).length,1);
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

test('no API request before start or after cached official end',async()=>{
 const calls=[],f=fetcher(calls);
 const a=await collect({...opts,schedule:[schedule[0]],fetcher:f});
 assert.equal(a.requestsThisRun,6);
 const b=await collect({...opts,schedule:[schedule[0]],previous:a,now:()=>NOW+3600000,fetcher:f});
 assert.equal(b.requestsThisRun,0);assert.equal(b.windows.length,0);
 const c=await collect({...opts,schedule:[schedule[0]],now:()=>NOW-120000,fetcher:f});
 assert.equal(c.requestsThisRun,0);assert.equal(calls.length,6);
});
test('duplicate account across live pages is excluded, not double counted',()=>{
 const p=page('OCE'),w=win('OCE');
 const result=rowsFromPages([p,{...p,entries:p.entries}],w,accounts);
 assert.equal(result.rows.length,0);assert.equal(result.pagesScanned,2);
});

test('collector enriches same five pages without extra API requests',async()=>{
 const calls=[];
 const r=await collect({...opts,schedule:[{...schedule[0],stage:'予選',seasonId:'S43'}],
 rules:[{id:'fixture',seasonId:'S43',eventIds:['S43_Test'],advance:{OCE:12},source:'https://www.fortnite.com/fixture'}],
 fetcher:async value=>{
  const u=new URL(value);calls.push(u);
  if(!u.pathname.endsWith('/leaderboard')){
   const t=tournament('OCE');t.eventWindows[0].eventWindowId='S43_Test_Event1Round1_OCE';
   return reply({tournaments:[t]});
  }
  const p=page('OCE');p.leaderboardEventWindowId='S43_Test_Event1Round1_OCE';
  if(u.searchParams.get('page')!=='0')p.entries=[];
  else p.entries[0].sessionHistory=[{trackedStats:{MATCH_PLAYED_STAT:1,TEAM_ELIMS_STAT_INDEX:8,VICTORY_ROYALE_STAT:1}}];
  return reply({leaderboard:p});
 }});
 assert.equal(calls.length,6);assert.equal(r.windows[0].cutoff.points,55);
 assert.equal(r.windows[0].history.length,1);
 assert.equal(r.windows[0].rows[0].sessions[0].kills,8);
});

test('finished live discovery survives pruning, without any final provider request or provisional stats',async()=>{
 const calls=[],fetch=fetcher(calls);
 const active=await collect({...opts,schedule:[schedule[0]],fetcher:fetch});
 assert.equal(active.handoff.length,1);
 assert.equal(active.handoff[0].observedPlayers,1);
 assert.equal(active.handoff[0].windowId,win('OCE').windowId);
 assert.equal(JSON.stringify(active.handoff).includes('ASIA Example'),false);
 assert.equal('rank' in active.handoff[0],false);
 const done=await collect({...opts,schedule:[schedule[0]],previous:active,now:()=>NOW+3600000,fetcher:fetch});
 assert.equal(done.windows.length,0);
 assert.deepEqual(done.handoff,active.handoff);
 assert.equal(done.requestsThisRun,0);
 assert.equal(calls.length,6);
});

test('rapid repeat skips already fresh windows and unresolved discovery waits thirty minutes',async()=>{
 const calls=[],f=fetcher(calls);
 const a=await collect({...opts,schedule:[schedule[0]],fetcher:f});
 const b=await collect({...opts,schedule:[schedule[0]],previous:a,now:()=>NOW+5*60000,fetcher:f});
 assert.equal(b.requestsThisRun,0);assert.equal(b.windows[0].fetchedAt,a.windows[0].fetchedAt);
 const missing=async()=>reply({tournaments:[]});
 const c=await collect({...opts,schedule:[schedule[0]],fetcher:missing});
 assert.equal(c.requestsThisRun,1);
 const d=await collect({...opts,schedule:[schedule[0]],previous:c,now:()=>NOW+15*60000,fetcher:missing});
 assert.equal(d.requestsThisRun,0);
 const e=await collect({...opts,schedule:[schedule[0]],previous:d,now:()=>NOW+30*60000,fetcher:missing});
 assert.equal(e.requestsThisRun,1);
});

test('fallback due gate skips duplicate triggers and off-hours, recovers overdue and newly started sessions',()=>{
 const {refreshDue}=require('../scripts/live-tracker-sync.cjs');
 const now=NOW,one=[schedule[0]];
 assert.equal(refreshDue(one,catalog,{checkedAt:null},now),true);
 assert.equal(refreshDue(one,catalog,{checkedAt:new Date(now-1000).toISOString()},now),false);
 assert.equal(refreshDue(one,catalog,{checkedAt:new Date(now-14*60000).toISOString()},now),true);
 assert.equal(refreshDue(one,catalog,{checkedAt:new Date(now-120000).toISOString()},now),true);
 assert.equal(refreshDue([],catalog,{checkedAt:null},now),false);
 assert.equal(refreshDue([] ,catalog,{windows:[{end:now-1}]},now),true);
 assert.equal(refreshDue(one,catalog,{knownWindows:{[JSON.stringify([one[0].eventId,one[0].region,Date.parse(one[0].startUtc)])]:[{start:now-60000,end:now-1}]}},now),false);
});

test('mixed team observations survive the end of LIVE without granting canonical result or ASIA status',async()=>{
 const calls=[],f=fetcher(calls);
 const result=await collect({...opts,schedule:[schedule[0]],fetcher:f});
 assert.equal(result.windows[0].rows[0].players.length,1);
 assert.equal(result.partialTeams.length,1);
 const p=result.partialTeams[0];
 assert.equal(p.players[0],'ASIA Example');
 assert.deepEqual(p.teammates,[{epicId:other,name:null}]);
 assert.equal(p.teamSize,2);
 assert.equal(p.kills,8);
 assert.equal(p.origin,'live');
 const done=await collect({...opts,schedule:[schedule[0]],previous:result,now:()=>NOW+3600000,fetcher:f});
 assert.equal(done.windows.length,0);
 assert.deepEqual(done.partialTeams,result.partialTeams);
 assert.equal(done.requestsThisRun,0);
 assert.equal(calls.length,6);
});

test('collector CLI accepts only explicitly confirmed owner workflow on main',()=>{
 const {manualInvocationAllowed}=require('../scripts/live-tracker-sync.cjs');
 const env={GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_REPOSITORY:'takezion62-hash/asia-on-tour',GITHUB_ACTOR:'takezion62-hash',GITHUB_TRIGGERING_ACTOR:'takezion62-hash',AOT_LIVE_MANUAL_CONFIRMED:'true'};
 assert.equal(manualInvocationAllowed(env),true);
 for(const key of Object.keys(env)){
  assert.equal(manualInvocationAllowed({...env,[key]:'other'}),false,key);
  const missing={...env};delete missing[key];assert.equal(manualInvocationAllowed(missing),false,key);
 }
});
