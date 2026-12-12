'use strict';
// The watchdog schedules existing workflows only; no provider calls, file
// writes, publishing or cancellation of queued work. Only an unexecuted startup
// failure or an explicitly marked transient history merge failure may recover once.
const MIN=60000,HOUR=60*MIN;
const TARGETS=Object.freeze([
 {file:'live-tracker-sync.yml',name:'AOT LIVE TRACKER bounded refresh',interval:30*MIN},
 {file:'auto-sync.yml',name:'AOT safe results auto-sync',hours:[0,4,8,12,16,20],minute:17,interval:4*HOUR},
 {file:'history-sync.yml',name:'AOT historical rule-verified result approval',hours:[1,5,9,13,17,21],minute:41,interval:4*HOUR},
 {file:'participation-sync.yml',name:'AOT verified participation archive',hours:[2,8,14,20],minute:53,interval:6*HOUR},
 {file:'calendar-history.yml',name:'AOT historical tournament calendar discovery',hours:[2],minute:29,interval:24*HOUR}
].map(Object.freeze));
const GRACE=30*MIN;
const ACTIVE=['queued','in_progress','pending','waiting','requested'];
function slot(target,now){
 const day=Math.floor((now-GRACE)/(24*HOUR))*24*HOUR;
 return Math.max(...[day-24*HOUR,day].flatMap(d=>target.hours.map(h=>d+h*HOUR+target.minute*MIN)).filter(t=>t<=now-GRACE));
}
function targetOf(r){return TARGETS.find(t=>r.path==='.github/workflows/'+t.file||r.name===t.name);}
function startupRecovery(entries,now){
 const target=TARGETS.find(t=>t.file==='history-sync.yml');
 const sorted=[...entries].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const latest=sorted[0];
 const scheduledSlot=slot(target,now+GRACE);
 if(!latest||!['startup_failure','failure'].includes(latest.conclusion)||latest.event!=='schedule'||
    latest.run_attempt!==1||!Number.isSafeInteger(latest.id))return null;
 const created=Date.parse(latest.created_at),ended=Date.parse(latest.updated_at);
 // At most one extra attempt in a native slot, only after a cool-off.
 // Never retry a manual/previous recovery, or compete with the next cron.
 if(created<scheduledSlot||!Number.isFinite(ended)||ended<created||
    now-ended<GRACE||now-created>=target.interval||
    scheduledSlot+target.interval-now<GRACE)return null;
 if(sorted.some(r=>r.id!==latest.id&&Date.parse(r.created_at)>=scheduledSlot&&
     (r.event==='workflow_dispatch'||r.conclusion==='startup_failure')))return null;
 return {action:'dispatch',target:target.file,recoveryRunId:latest.id,...(latest.conclusion==='failure'?{recoveryKind:'transient-merge'}:{})};
}
function plan({now,runs,active=[],enabled,liveDue=false,cooldown=false,recovering=false}){
 if(!Number.isFinite(now)||!runs||!Array.isArray(active)||!enabled)throw Error('Invalid watchdog inputs');
 const busy=[...active,...Object.values(runs).flat()].filter(r=>targetOf(r)&&r.status!=='completed');
 if(busy.length){
  const ids=new Set();
  return {action:'busy',target:null,waiting:busy.filter(r=>!ids.has(r.id)&&ids.add(r.id)).map(r=>({
   id:r.id,name:targetOf(r).name,status:r.status,ageMinutes:Math.max(0,Math.floor((now-Date.parse(r.created_at))/MIN))
  }))};
 }
 if(cooldown)return {action:'provider-cooldown',target:null};
 const candidates=[];
 for(const t of TARGETS){
  if(enabled[t.file]!==true)continue;
  const entries=runs[t.file];
  if(!Array.isArray(entries)||entries.some(r=>r.status!=='completed'||!Number.isFinite(Date.parse(r.created_at))||Date.parse(r.created_at)>now+5*MIN))
   throw Error('Invalid run history for '+t.file);
  const last=Math.max(0,...entries.map(r=>Date.parse(r.created_at)));
  // A recent failed run counts as an attempt; do not loop on an executed failure.
  if(t.file==='live-tracker-sync.yml'){
   if(liveDue&&now-last>=t.interval)candidates.push({file:t.file,delay:Infinity});
  }else{
   const expected=slot(t,now);
   // Preserve normal cadence even if an intervening push did the work.
   if(last<expected&&now-last>=t.interval-GRACE)candidates.push({file:t.file,delay:(expected-last)/t.interval});
  }
 }
 candidates.sort((a,b)=>b.delay-a.delay||TARGETS.findIndex(t=>t.file===a.file)-TARGETS.findIndex(t=>t.file===b.file));
 if(candidates.length)return {action:'dispatch',target:candidates[0].file};
 if(!liveDue&&!recovering&&enabled['history-sync.yml']===true){
  const recovery=startupRecovery(runs['history-sync.yml'],now);
  if(recovery)return recovery;
 }
 return {action:'not-due',target:null};
}
async function inspect({fetcher=fetch,token,repo,now=Date.now(),enabled,liveDue,cooldown,recovering=false}){
 if(repo!=='takezion62-hash/asia-on-tour'||!token)throw Error('Watchdog requires trusted repository and Actions token');
 const base='https://api.github.com/repos/'+repo+'/actions/';
 const headers={authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','user-agent':'aot-launch-watchdog','cache-control':'no-cache'};
 const get=async path=>{
  const r=await fetcher(base+path,{headers,signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('Actions read failed: HTTP '+r.status);
  const j=await r.json();
  if(!Array.isArray(j.workflow_runs)||!Number.isSafeInteger(j.total_count)||j.total_count<0||
    j.workflow_runs.some(run=>!run||!Number.isSafeInteger(run.id)||typeof run.status!=='string'||!Number.isFinite(Date.parse(run.created_at))))
   throw Error('Invalid Actions run list');
  return {...j,nextPage:/(?:^|,)\s*<[^>]+>;\s*rel="next"/.test(r.headers.get('link')||'')};
 };
 // GitHub's filtered total_count is not a stable pagination boundary. Follow
 // pagination using fixed allowlisted URLs and confirm even a short first page
 // when the reported count disagrees. Never treat a capped scan as idle.
 async function busyRuns(){
  for(const status of ACTIVE){
   const seen=new Set();
   for(let page=1;page<=10;page++){
    const j=await get('runs?branch=main&status='+status+'&per_page=100&page='+page);
    const active=j.workflow_runs.filter(r=>targetOf(r)&&r.status!=='completed');
    if(active.length)return active;
    if(j.workflow_runs.length>100||j.workflow_runs.some(r=>seen.has(r.id)))
     throw Error('Invalid active run pagination; refuse dispatch');
    for(const r of j.workflow_runs)seen.add(r.id);
    // Empty terminal pages are authoritative for the filtered result, even
    // when total_count reflects a larger or concurrently changing history.
    if(!j.nextPage&&(j.workflow_runs.length===0||
      (j.workflow_runs.length<100&&j.total_count<=seen.size)))break;
    if(page===10)throw Error('Incomplete active run listing; refuse dispatch');
   }
  }
  return [];
 }
 const active=await busyRuns();
 if(active.length)return plan({now,runs:{},active,enabled,liveDue,cooldown});
 if(cooldown)return {action:'provider-cooldown',target:null};
 const runs={};
 for(const t of TARGETS){
  if(enabled[t.file]!==true)continue;
  const j=await get('workflows/'+t.file+'/runs?branch=main&per_page=30');
  if(j.total_count>0&&!j.workflow_runs.length)throw Error('Missing run history');
  runs[t.file]=j.workflow_runs;
 }
 const result=plan({now,runs,enabled,liveDue,cooldown,recovering});
 if(result.action!=='dispatch')return result;
 if(result.target==='live-tracker-sync.yml')return {action:'manual-only',target:null};
 // Recheck immediately before the single allowlisted dispatch to reduce races
 // with a native cron or the completion-triggered LIVE workflow.
 const newer=await busyRuns();
 if(newer.length)return plan({now,runs:{},active:newer,enabled,liveDue,cooldown});
 if(result.recoveryRunId){
  // For an executed failure, require the exact trusted workflow's success
  // marker and successful scan/validation/snapshot steps. Unknown failures stay held.
  const jobsResponse=await fetcher(base+'runs/'+result.recoveryRunId+'/jobs?filter=all&per_page=2',{
   headers,signal:AbortSignal.timeout(12000)});
  if(!jobsResponse.ok)throw Error('Startup recovery job check failed: HTTP '+jobsResponse.status);
  const jobs=await jobsResponse.json();
  const transient=result.recoveryKind==='transient-merge';
  const held={action:transient?'execution-recovery-held':'startup-recovery-held',target:null};
  if(!Array.isArray(jobs.jobs)||/rel="next"/.test(jobsResponse.headers.get('link')||''))return held;
  if(transient){
   if(jobs.total_count!==1||jobs.jobs.length!==1)return held;
   const job=jobs.jobs[0],steps=job.steps||[];
   const exact=(name,conclusion)=>steps.filter(s=>s.name===name).length===1&&steps.some(s=>s.name===name&&s.status==='completed'&&s.conclusion===conclusion);
   if(job.name!=='review-history'||job.status!=='completed'||job.conclusion!=='failure'||
    !exact('Scan historical Osirion tournaments and approve verified results','success')||
    !exact('Validate unchanged public data and tests','success')||
    !exact('Preserve the verified scan output before refreshing main','success')||
    !exact('Reconcile and commit verified history onto newest main (conflict-safe)','failure')||
    !exact('History recovery eligible after transient Git failure','success')||
    steps.filter(s=>s.conclusion==='failure').length!==1)return held;
  }else if(jobs.total_count!==0||jobs.jobs.length!==0)return held;
  const latest=await get('workflows/'+result.target+'/runs?branch=main&per_page=30');
  if(latest.total_count>0&&!latest.workflow_runs.length)throw Error('Missing recovery history');
  const check=plan({now,runs:{...runs,[result.target]:latest.workflow_runs},enabled,liveDue,cooldown,recovering});
  if(check.recoveryRunId!==result.recoveryRunId||check.recoveryKind!==result.recoveryKind)return held;
  const finalBusy=await busyRuns();
  if(finalBusy.length)return plan({now,runs:{},active:finalBusy,enabled,liveDue,cooldown});
 }
 const response=await fetcher(base+'workflows/'+result.target+'/dispatches',{
  method:'POST',headers:{...headers,'content-type':'application/json'},
  body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(12000)
 });
 if(!response.ok)throw Error('Actions dispatch failed: HTTP '+response.status);
 return {...result,action:'dispatched'};
}
async function main(){
 const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const recent=read('auto-sync-config.json'),historical=read('history-sync-config.json'),participation=read('participation-config.json');
 const enabledConfig=c=>c.enabled===true&&c.provider==='osirion';
 const snapshot=read('live-snapshot.json'),now=Date.now();
 const {trafficPlan,liveCooldownReport}=require('./osirion-traffic-policy.cjs');
 const traffic=trafficPlan({historical:false,config:recent,historyStatus:read('history-sync-status.json'),
  recentStatus:read('auto-sync-status.json'),participationStatus:read('participation-status.json'),liveStatus:liveCooldownReport(snapshot),now});
 // LIVE is owner-initiated only; continue all other normal recovery work.
 const liveDue=false;
 const enabled={'live-tracker-sync.yml':false,'auto-sync.yml':enabledConfig(recent),
  'history-sync.yml':enabledConfig(historical),'participation-sync.yml':enabledConfig(participation),'calendar-history.yml':true};
 const result=await inspect({token:process.env.GH_TOKEN,repo:process.env.GITHUB_REPOSITORY,now,enabled,liveDue,cooldown:traffic.skip,recovering:traffic.recovering});
 console.log('AOT_LAUNCH_WATCHDOG '+JSON.stringify(result));
 if(result.action==='busy'&&result.waiting.some(x=>x.ageMinutes>=30))
  console.log('::warning::Provider workflow has waited or run for at least 30 minutes; preserve existing queue, do not duplicate.');
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  '### AOT launch watchdog\n\n'+JSON.stringify(result,null,2)+'\n');
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={TARGETS,slot,plan,inspect};
