'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const now=Date.parse('2026-12-01T08:45:00Z'),min=60000,hour=60*min;
const schedule={sessions:[{region:'OCE',eventId:'S43_Test',startUtc:new Date(now-hour).toISOString(),endUtc:new Date(now+hour).toISOString()}]};
const snapshot={version:1,checkedAt:new Date(now-45*min).toISOString(),requestTimes:[],windows:[]};
const root=path.resolve(__dirname,'..');
test('background provider scans retain the shared queue but LIVE priority hook cannot call API',()=>{
 for(const file of ['auto-sync.yml','history-sync.yml','participation-sync.yml','calendar-history.yml']){
  const y=fs.readFileSync(path.join(root,'.github/workflows',file),'utf8');
  assert.match(y,/group: aot-provider-results-main/);
 }
 const script=fs.readFileSync(path.join(root,'scripts/live-priority-refresh.sh'),'utf8');
 assert.match(script,/manual-only/);
 assert.doesNotMatch(script,/node |curl |git push|--check-due/);
 const watchdog=fs.readFileSync(path.join(root,'scripts/auto-update-launch-watchdog.cjs'),'utf8');
 assert.match(watchdog,/const liveDue=false/);
 assert.match(watchdog,/'live-tracker-sync.yml':false/);
 assert.match(watchdog,/result.target==='live-tracker-sync.yml'\)return \{action:'manual-only'/);
});
test('watchdog only dispatches stale active work or expired snapshot cleanup',async()=>{
 const {due}=await import('../ops/live-watchdog/worker.mjs');
 assert.equal(due(schedule,snapshot,now),true);
 assert.equal(due(schedule,{...snapshot,checkedAt:new Date(now-min).toISOString()},now),false);
 assert.equal(due({sessions:[]},snapshot,now),false);
 assert.equal(due(schedule,{...snapshot,requestTimes:Array(48).fill(now-hour)},now),false);
 assert.equal(due(schedule,{...snapshot,providerRateLimitPaused:true,providerRateLimitRetryAfter:new Date(now+hour).toISOString()},now),false);
 assert.equal(due({sessions:[]},{...snapshot,windows:[{end:now-1}]},now),true);
 assert.equal(due(schedule,{...snapshot,knownWindows:{[JSON.stringify(['S43_Test','OCE',now-hour])]:[{start:now-hour,end:now-1}]}},now),false);
});
test('external watchdog manual mode never requests or dispatches anything',async()=>{
 const {tick}=await import('../ops/live-watchdog/worker.mjs');
 let calls=0;
 const fetcher=async()=>{calls++;throw Error('unexpected network request');};
 assert.equal(await tick({GITHUB_ACTIONS_TOKEN:'fixture-secret'},{fetcher,now}),'manual-only');
 assert.equal(calls,0);
});
