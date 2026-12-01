'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const now=Date.parse('2026-12-01T08:45:00Z'),min=60000,hour=60*min;
const schedule={sessions:[{region:'OCE',eventId:'S43_Test',startUtc:new Date(now-hour).toISOString(),endUtc:new Date(now+hour).toISOString()}]};
const snapshot={version:1,checkedAt:new Date(now-45*min).toISOString(),requestTimes:[],windows:[]};
const root=path.resolve(__dirname,'..');
test('due live refresh precedes every background provider scan with existing serialized writer queue',()=>{
 for(const [file,next] of [['auto-sync.yml','Snapshot pre-scan public data'],['history-sync.yml','Resolve exact source-verified triage'],['participation-sync.yml','Scan confirmed Epic-ID players'],['calendar-history.yml','Validate historical date extraction rules']]){
  const y=fs.readFileSync(path.join(root,'.github/workflows',file),'utf8');
  const priority=y.indexOf('run: bash scripts/live-priority-refresh.sh');
  assert.ok(priority>y.indexOf("node-version: '24'")&&priority<y.indexOf(next),file);
  assert.match(y,/group: aot-provider-results-main/);
 }
 const script=fs.readFileSync(path.join(root,'scripts/live-priority-refresh.sh'),'utf8');
 assert.ok(script.indexOf('--check-due')<script.indexOf('node --test'));
 assert.ok(script.indexOf('git add -- live-snapshot.json')<script.indexOf('git push origin HEAD:main'));
 assert.match(script,/git diff --cached --name-only/);
 assert.doesNotMatch(script,/git add -A|git push[^\n]*--force/);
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
test('external trigger uses only GitHub, suppresses queued/recent jobs and never logs token',async()=>{
 const {tick}=await import('../ops/live-watchdog/worker.mjs');
 const env={GITHUB_ACTIONS_TOKEN:'fixture-secret'};
 const make=({runs=[],config={enabled:true,provider:'osirion'},current=snapshot,post=204}={})=>{
  const calls=[];
  const fetcher=async(url,opts)=>{
   calls.push({url,opts});
   if(url.endsWith('auto-sync-config.json'))return Response.json(config);
   if(url.endsWith('schedule.json'))return Response.json(schedule);
   if(url.endsWith('live-snapshot.json'))return Response.json(current);
   if(url.includes('/runs?'))return Response.json({workflow_runs:runs});
   if(url.endsWith('/dispatches'))return new Response(null,{status:post});
   throw Error('unexpected endpoint');
  };return {calls,fetcher};
 };
 const good=make();assert.equal(await tick(env,{fetcher:good.fetcher,now}),'dispatched');
 assert.equal(good.calls.length,5);assert.equal(good.calls.filter(c=>c.opts.method==='POST').length,1);
 assert.ok(good.calls.slice(0,3).every(c=>!c.opts.headers.authorization));
 assert.equal(JSON.parse(good.calls.at(-1).opts.body).ref,'main');
 const busy=make({runs:[{status:'pending',created_at:new Date(now-hour).toISOString()}]});
 assert.equal(await tick(env,{fetcher:busy.fetcher,now}),'already-triggered');
 assert.equal(busy.calls.length,4);
 const recent=make({runs:[{status:'completed',created_at:new Date(now-min).toISOString()}]});
 assert.equal(await tick(env,{fetcher:recent.fetcher,now}),'already-triggered');
 const fresh=make({current:{...snapshot,checkedAt:new Date(now-min).toISOString()}});
 assert.equal(await tick(env,{fetcher:fresh.fetcher,now}),'not-due');
 assert.equal(fresh.calls.length,3);
 const off=make({config:{enabled:false,provider:'osirion'}});
 assert.equal(await tick(env,{fetcher:off.fetcher,now}),'not-due');
 const failed=make({post:403});
 await assert.rejects(tick(env,{fetcher:failed.fetcher,now}),/HTTP 403/);
});
