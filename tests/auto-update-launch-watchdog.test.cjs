'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {TARGETS,slot,plan,inspect}=require('../scripts/auto-update-launch-watchdog.cjs');
const now=Date.parse('2026-12-01T15:00:00Z'),min=60000,hour=60*min;
const live='live-tracker-sync.yml',recent='auto-sync.yml',history='history-sync.yml',participation='participation-sync.yml',calendar='calendar-history.yml';
const run=(file,at,status='completed',conclusion='success',id=1)=>({id,name:TARGETS.find(t=>t.file===file).name,path:'.github/workflows/'+file,status,conclusion,created_at:new Date(at).toISOString()});
const enabled=Object.fromEntries(TARGETS.map(t=>[t.file,true]));
const fresh=()=>Object.fromEntries(TARGETS.map((t,i)=>[t.file,[run(t.file,now-5*min,'completed','success',i+1)]]));
const choose=(overrides={})=>plan({now,runs:fresh(),enabled,...overrides});
test('normal successful or failed attempts are not retried; disabled scanners stay disabled',()=>{
 assert.equal(choose().action,'not-due');
 const runs=fresh();runs[history]=[run(history,now-hour,'completed','failure')];
 assert.equal(choose({runs}).action,'not-due');
 runs[history]=[run(history,now-7*hour)];
 assert.equal(choose({runs,enabled:{...enabled,[history]:false}}).action,'not-due');
 assert.equal(choose({runs,cooldown:true}).action,'provider-cooldown');
});
test('missed slots are recovered after grace, respecting each original UTC cadence',()=>{
 for(const file of [recent,history,participation,calendar]){
  const t=TARGETS.find(t=>t.file===file),runs=fresh();
  runs[file]=[run(file,now-2*t.interval)];
  assert.deepEqual(choose({runs}),{action:'dispatch',target:file});
  const expected=slot(t,now);
  assert.ok(expected<=now-30*min);
  assert.ok(expected>now-30*min-t.interval);
 }
 const t=TARGETS.find(t=>t.file===calendar);
 assert.equal(new Date(slot(t,Date.parse('2026-12-01T00:01:00Z'))).toISOString(),'2026-11-30T02:29:00.000Z');
 const r=fresh();r[recent]=[run(recent,now-2*hour)];
 assert.equal(choose({runs:r}).action,'not-due');
});
test('LIVE takes precedence only when due and no recent attempt exists',()=>{
 const runs=fresh();runs[live]=[run(live,now-45*min)];runs[history]=[run(history,now-8*hour)];
 assert.equal(choose({runs,liveDue:true}).target,live);
 assert.equal(choose({runs,liveDue:false}).target,history);
 assert.equal(choose({liveDue:true}).action,'not-due');
});
test('a pending or running scanner is reported, never canceled, displaced or duplicated',()=>{
 for(const status of ['queued','pending','in_progress','waiting','requested']){
  const active=[run(history,now-45*min,status,null,987)];
  const result=choose({active,liveDue:true});
  assert.equal(result.action,'busy');assert.equal(result.target,null);
  assert.equal(result.waiting[0].id,987);assert.equal(result.waiting[0].ageMinutes,45);
 }
});
test('Actions-only inspection dispatches one allowlisted main workflow, skips busy and fails closed',async()=>{
 const runs=fresh();runs[history]=[run(history,now-8*hour)];
 const make=({busy=false,race=false,paged=false,hiddenBusy=false,repeated=false,post=204}={})=>{
  const calls=[];let statusReads=0;
  return {calls,fetcher:async(url,opts)=>{
   calls.push({url,opts});
   if(opts.method==='POST')return new Response(null,{status:post});
   if(url.includes('/actions/runs?')){
    statusReads++;
    const page=Number(new URL(url).searchParams.get('page'));
    const unrelated={...run(history,now-hour,'pending',null,88),name:'Other job',path:'.github/workflows/other.yml'};
    const entries=busy||(race&&statusReads>5)||(hiddenBusy&&page===2)?[run(history,now-hour,'pending',null,33)]:
     repeated||((paged||hiddenBusy)&&page===1)?[unrelated]:[];
    const more=(hiddenBusy||paged)&&page===1;
    return Response.json({total_count:paged||hiddenBusy||repeated?101:entries.length,workflow_runs:entries},
      {headers:more?{link:'<https://api.github.com/example?page=2>; rel="next"'}:{}});
   }
   const t=TARGETS.find(t=>url.includes('/workflows/'+t.file+'/runs?'));
   if(!t)throw Error('unexpected endpoint');
   return Response.json({total_count:runs[t.file].length,workflow_runs:runs[t.file]});
  }};
 };
 const args={token:'fixture-token',repo:'takezion62-hash/asia-on-tour',now,enabled,liveDue:false,cooldown:false};
 const good=make();assert.deepEqual(await inspect({...args,fetcher:good.fetcher}),{action:'dispatched',target:history});
 const posts=good.calls.filter(c=>c.opts.method==='POST');assert.equal(posts.length,1);
 assert.match(posts[0].url,/\/workflows\/history-sync\.yml\/dispatches$/);
 assert.deepEqual(JSON.parse(posts[0].opts.body),{ref:'main'});
 assert.ok(good.calls.every(c=>c.url.startsWith('https://api.github.com/repos/takezion62-hash/asia-on-tour/actions/')));
 for(const mode of [{busy:true},{race:true},{hiddenBusy:true}]){
  const m=make(mode);assert.equal((await inspect({...args,fetcher:m.fetcher})).action,'busy');
  assert.equal(m.calls.filter(c=>c.opts.method==='POST').length,0);
 }
 const paged=make({paged:true});assert.equal((await inspect({...args,fetcher:paged.fetcher})).action,'dispatched');
 const incomplete=make({repeated:true});await assert.rejects(inspect({...args,fetcher:incomplete.fetcher}),/Invalid active run pagination/);
 assert.equal(incomplete.calls.filter(c=>c.opts.method==='POST').length,0);
 const fail=make({post:403});await assert.rejects(inspect({...args,fetcher:fail.fetcher}),/HTTP 403/);
 const other=make();await assert.rejects(inspect({...args,repo:'other/repo',fetcher:other.fetcher}),/trusted repository/);
 assert.equal(other.calls.length,0);
});
test('watchdog runs only trusted main code, no data publication or scanner safety changes',()=>{
 const root=path.resolve(__dirname,'..'),workflow=fs.readFileSync(path.join(root,'.github/workflows/auto-update-launch-watchdog.yml'),'utf8');
 assert.match(workflow,/actions: write/);assert.match(workflow,/contents: read/);
 assert.match(workflow,/persist-credentials: false/);assert.match(workflow,/ref: main/);
 assert.match(workflow,/head_repository.full_name == github.repository/);
 assert.match(workflow,/cron: '13,43 \* \* \* \*'/);
 assert.doesNotMatch(workflow,/contents: write|pull_request:|git push|osirion-sync\.cjs/);
 for(const t of TARGETS){
  const original=fs.readFileSync(path.join(root,'.github/workflows',t.file),'utf8');
  assert.match(original,/group: aot-provider-results-main/);
  assert.match(original,/cancel-in-progress: false/);
 }
});

test('history recovery is limited to one unexecuted scheduled startup failure in the current slot',()=>{
 const runs=fresh();
 const failed={...run(history,now-60*min,'completed','startup_failure',80),
  event:'schedule',run_attempt:1,updated_at:new Date(now-55*min).toISOString()};
 runs[history]=[failed];
 assert.deepEqual(choose({runs}),{action:'dispatch',target:history,recoveryRunId:80});
 for(const variant of [{conclusion:'timed_out'},{conclusion:'cancelled'},
  {conclusion:'skipped'},{event:'workflow_dispatch'},{run_attempt:2},{run_attempt:undefined},
  {updated_at:new Date(now-10*min).toISOString()}]){
  assert.equal(choose({runs:{...runs,[history]:[{...failed,...variant}]}}).action,'not-due');
 }
 for(const opts of [{liveDue:true},{recovering:true},{cooldown:true},{enabled:{...enabled,[history]:false}}])
  assert.notEqual(choose({runs,...opts}).recoveryRunId,80);
 const prior={...run(history,now-65*min,'completed','startup_failure',81),event:'workflow_dispatch'};
 assert.equal(choose({runs:{...runs,[history]:[failed,prior]}}).action,'not-due');
 const newer={...run(history,now-5*min,'completed','failure',82),event:'workflow_dispatch'};
 assert.equal(choose({runs:{...runs,[history]:[failed,newer]}}).action,'not-due');
});
test('startup recovery requires an empty job list and rechecks run history before dispatch',async()=>{
 const runs=fresh();
 runs[history]=[{...run(history,now-60*min,'completed','startup_failure',80),
  event:'schedule',run_attempt:1,updated_at:new Date(now-55*min).toISOString()}];
 const args={token:'fixture-token',repo:'takezion62-hash/asia-on-tour',now,enabled,liveDue:false,cooldown:false};
 const mock=({jobs=0,race=false,status=200}={})=>{
  let posts=0,reads=0;
  return {posts:()=>posts,fetcher:async(url,opts)=>{
   if(opts.method==='POST'){posts++;return new Response(null,{status:204})}
   if(url.includes('/runs/80/jobs?'))return status===200?Response.json({total_count:jobs,jobs:jobs?[{id:3}]:[]}):new Response(null,{status});
   if(url.includes('/actions/runs?'))return Response.json({total_count:0,workflow_runs:[]});
   const t=TARGETS.find(t=>url.includes('/workflows/'+t.file+'/runs?'));
   if(!t)throw Error('unexpected endpoint');
   const entries=t.file===history&&++reads>1&&race?[run(history,now-min)]:runs[t.file];
   return Response.json({total_count:entries.length,workflow_runs:entries});
  }};
 };
 const good=mock();assert.equal((await inspect({...args,fetcher:good.fetcher})).action,'dispatched');assert.equal(good.posts(),1);
 for(const opts of [{jobs:1},{race:true}]){
  const m=mock(opts);assert.equal((await inspect({...args,fetcher:m.fetcher})).action,'startup-recovery-held');assert.equal(m.posts(),0);
 }
 const denied=mock({status:403});await assert.rejects(inspect({...args,fetcher:denied.fetcher}),/job check failed/);assert.equal(denied.posts(),0);
});

test('executed history failure recovers only with a trusted transient merge marker and successful validation',async()=>{
 const runs=fresh();
 const failed={...run(history,now-60*min,'completed','failure',80),event:'schedule',run_attempt:1,updated_at:new Date(now-55*min).toISOString()};
 runs[history]=[failed];
 assert.deepEqual(choose({runs}),{action:'dispatch',target:history,recoveryRunId:80,recoveryKind:'transient-merge'});
 const names=['Scan historical Osirion tournaments and approve verified results','Validate unchanged public data and tests',
  'Preserve the verified scan output before refreshing main','Reconcile and commit verified history onto newest main (conflict-safe)',
  'History recovery eligible after transient Git failure'];
 const jobs=[{name:'review-history',status:'completed',conclusion:'failure',steps:names.map((name,i)=>({name,status:'completed',conclusion:i===3?'failure':'success'}))}];
 const args={token:'fixture-token',repo:'takezion62-hash/asia-on-tour',now,enabled,liveDue:false,cooldown:false};
 function mock({jobList=jobs,race=false,pagination=false}={}){
  let posts=0,historyReads=0;
  return {posts:()=>posts,fetcher:async(url,opts)=>{
   if(opts.method==='POST'){posts++;return new Response(null,{status:204})}
   if(url.includes('/runs/80/jobs?'))return Response.json({total_count:jobList.length,jobs:jobList},{headers:pagination?{link:'<https://api.github.com/example?page=2>; rel="next"'}:{}});
   if(url.includes('/actions/runs?'))return Response.json({total_count:0,workflow_runs:[]});
   const t=TARGETS.find(t=>url.includes('/workflows/'+t.file+'/runs?'));
   if(!t)throw Error('unexpected endpoint');
   const entries=t.file===history&&++historyReads>1&&race?[run(history,now-min)]:runs[t.file];
   return Response.json({total_count:entries.length,workflow_runs:entries});
  }};
 }
 const good=mock();assert.equal((await inspect({...args,fetcher:good.fetcher})).action,'dispatched');assert.equal(good.posts(),1);
 for(const i of [0,1,2,4]){
  const copy=structuredClone(jobs);copy[0].steps[i].conclusion='skipped';
  const m=mock({jobList:copy});assert.equal((await inspect({...args,fetcher:m.fetcher})).action,'execution-recovery-held');assert.equal(m.posts(),0);
 }
 for(const options of [{jobList:[]},{jobList:[...jobs,...jobs]},{race:true},{pagination:true}]){
  const m=mock(options);assert.equal((await inspect({...args,fetcher:m.fetcher})).action,'execution-recovery-held');assert.equal(m.posts(),0);
 }
 for(const opts of [{cooldown:true},{recovering:true},{liveDue:true},{enabled:{...enabled,[history]:false}}]){
  assert.notEqual(choose({runs,...opts}).recoveryRunId,80);
 }
 const manual={...failed,event:'workflow_dispatch'};
 assert.equal(choose({runs:{...runs,[history]:[manual]}}).action,'not-due');
 const recovered={...run(history,now-40*min,'completed','failure',81),event:'workflow_dispatch'};
 assert.equal(choose({runs:{...runs,[history]:[failed,recovered]}}).action,'not-due');
});
