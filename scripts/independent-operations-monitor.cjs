'use strict';
const fs = require('node:fs');
const path = require('node:path');
const H = 3600000, M = 60000;
const REPO = 'takezion62-hash/asia-on-tour', ISSUE = 296;
const MARK = '<!-- AOT-INDEPENDENT-OPERATIONS-V1 -->';
const ROLES = [
 ['operations',7406839330,Date.parse('2026-12-04T08:46:00Z'),H],
 ['scout',7406840000,Date.parse('2026-12-05T06:00:00Z'),24*H],
 ['research',7406840659,Date.parse('2026-12-05T09:00:00Z'),24*H],
 ['quality',7406841626,Date.parse('2026-12-04T12:00:00Z'),24*H],
 ['integration',7406842364,Date.parse('2026-12-04T14:00:00Z'),24*H]
];
const ACTIVE = new Set(['queued','in_progress','pending','waiting','requested']);
const iso = t => Number.isFinite(t) ? new Date(t).toISOString() : 'unknown';
function field(body,key) {
 return (String(body).match(new RegExp('^\\s*-\\s*'+key+'\\s*[:：]\\s*([^\\r\\n]*)','m'))||[])[1]?.trim()||'';
}
function jst(s) {
 const m = String(s).match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?\s*JST(?:台)?(?:\s*[（(][^（）()\r\n]*[）)])?$/);
 return m ? Date.parse(m[1]+'T'+m[2]+':'+(m[3]||'00')+'+09:00') : NaN;
}
function expected(first,period,cutoff) {
 return cutoff<first ? null : first+Math.floor((cutoff-first)/period)*period;
}
function heartbeat(comments,now) {
 return ROLES.map(([role,id,first,period])=>{
  const c=comments.find(x=>x.id===id&&x.user?.login==='takezion62-hash');
  if(!c)return {role,code:'missing-record',start:null,end:null};
  const state=field(c.body,'状態'),start=jst(field(c.body,'今回開始')),end=jst(field(c.body,'今回完了'));
  const normal=jst(field(c.body,'最終正常完了'));
  const result={role,start:iso(start),end:iso(end),normal:iso(normal)};
  const due=expected(first,period,now-2*H),finishDue=expected(first,period,now-3*H);
  const validStart=Number.isFinite(start)&&start<=now+5*M;
  const validEnd=Number.isFinite(end)&&end<=now+5*M&&validStart&&end>=start;
  let code='ok';
  if(Number.isFinite(start)&&!validStart||Number.isFinite(end)&&!validEnd)code='invalid-timestamp';
  else if(state==='BLOCKED'||state==='FAILED')code=state.toLowerCase();
  else if(state==='RUNNING'&&validStart&&now-start>=2*H)code='unfinished';
  else if(due!==null&&(!validStart||start<due-5*M))code='late-start';
  else if(finishDue!==null&&(!validStart||start<finishDue-5*M||!validEnd)&&!(state==='RUNNING'&&validStart&&now-start<2*H))code='unfinished';
  else if(state==='RUNNING')code='running';
  else if(state==='PARTIAL'&&validEnd)code='partial';
  else if(state==='OK'&&validEnd)code='ok';
  else if(!validStart&&due===null)code='waiting';
  else code='unverified';
  return {...result,code};
 });
}
function workflow(runs,now,{enabled=true,required=true,staleAfter=6*H,maxActive=90*M}={}) {
 if(!Array.isArray(runs))throw Error('Invalid run history');
 const valid=runs.filter(r=>Number.isSafeInteger(r.id)&&typeof r.status==='string'&&Number.isFinite(Date.parse(r.created_at)))
  .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 if(valid.length!==runs.length)throw Error('Invalid run entry');
 const latest=valid[0],success=valid.find(r=>r.status==='completed'&&r.conclusion==='success');
 const meaningful=valid.find(r=>r.status==='completed'&&!['skipped','neutral','cancelled'].includes(r.conclusion));
 const active=valid.find(r=>ACTIVE.has(r.status));
 const lastSuccess=success?Date.parse(success.updated_at):NaN;
 const detail={latest:latest?.id||null,status:latest?.status||'unknown',conclusion:latest?.conclusion||null,success:iso(lastSuccess),successId:success?.id||null};
 if(!enabled)return {...detail,code:'disabled'};
 if(active&&now-Date.parse(active.created_at)>maxActive)return {...detail,code:'long-running'};
 if(meaningful&&['failure','timed_out','action_required','startup_failure','stale'].includes(meaningful.conclusion))
  return {...detail,code:'failed',failureId:meaningful.id};
 if(!required)return {...detail,code:active?'running':'not-required'};
 if(!success||!Number.isFinite(lastSuccess)||lastSuccess>now+5*M)return {...detail,code:'success-unverified'};
 if(now-lastSuccess>staleAfter)return {...detail,code:'stale-success'};
 return {...detail,code:active?'running':'ok'};
}
function liveFreshness({due,paused,snapshot,previousDue,now}) {
 const checked=Date.parse(snapshot?.checkedAt);
 if(!due)return {code:'not-due',due:false,checked:iso(checked)};
 if(paused)return {code:'provider-paused',due:false,checked:iso(checked)};
 // One newly-due window or cleanup is not proof of a broken collector.
 // Require two consecutive observations and a stale snapshot.
 return {code:previousDue&&(!Number.isFinite(checked)||checked>now+5*M||now-checked>45*M)?'stale-due':'due',due:true,checked:iso(checked)};
}
function incidentCodes(roles,flows,fresh,history) {
 const out=[];
 for(const r of roles)if(!['ok','running','waiting','partial'].includes(r.code))out.push('ai:'+r.role+':'+r.code);
 for(const [key,r] of Object.entries(flows))if(!['ok','running','not-required','disabled'].includes(r.code))out.push('workflow:'+key+':'+r.code);
 if(fresh.code==='stale-due'||fresh.code==='read-error')out.push('live:'+fresh.code);
 if(history.code==='stale'||history.code==='unverified'||history.code==='read-error')out.push('history:'+history.code);
 return [...new Set(out)].sort();
}
function previousState(body) {
 const m=String(body||'').match(/<!-- AOT-STATE (\{[^\n]*\}) -->/);
 if(!m)return {incidents:[],liveDue:false};
 try{
  const v=JSON.parse(m[1]);
  if(Array.isArray(v.incidents)&&v.incidents.every(x=>typeof x==='string'&&/^[a-z:-]{1,100}$/.test(x)))
   return {incidents:[...new Set(v.incidents)].sort(),liveDue:v.liveDue===true};
 }catch{}
 return {incidents:[],liveDue:false};
}
function changes(prev,next) {
 return {added:next.filter(x=>!prev.includes(x)),resolved:prev.filter(x=>!next.includes(x))};
}
async function main(){
 if(process.env.GITHUB_REPOSITORY!==REPO||process.env.GITHUB_REF!=='refs/heads/main'||!process.env.GH_TOKEN)throw Error('Trusted main and token required');
 const now=Date.now(),base='https://api.github.com/repos/'+REPO;
 const headers={authorization:'Bearer '+process.env.GH_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','user-agent':'aot-independent-operations-monitor'};
 async function api(endpoint,method='GET',body){
  const r=await fetch(base+endpoint,{method,headers:{...headers,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('GitHub '+method+' failed: HTTP '+r.status);
  return r.json();
 }
 const comments=[];
 for(let page=1;page<=5;page++){
  const batch=await api('/issues/'+ISSUE+'/comments?per_page=100&page='+page);
  if(!Array.isArray(batch))throw Error('Invalid issue comment response');
  comments.push(...batch);
  if(batch.length<100)break;
  if(page===5)throw Error('Comment pagination incomplete; refuse duplicate status comment');
 }
 const own=comments.filter(c=>c.user?.login==='github-actions[bot]'&&String(c.body).startsWith(MARK));
 if(own.length>1)throw Error('Duplicate monitor status comments; manual review required');
 const prev=previousState(own[0]?.body);
 const read=f=>JSON.parse(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'));
 let fresh={code:'read-error',due:false,checked:'unknown'},history={code:'read-error',checked:'unknown'};
 let liveEnabled=true,historyEnabled=true;
 try{
  const recent=read('auto-sync-config.json'),historical=read('history-sync-config.json'),participation=read('participation-config.json');
  const snapshot=read('live-snapshot.json'),schedule=read('schedule.json').sessions,catalog=read('tournaments.json').catalog;
  if(!Array.isArray(schedule)||!Array.isArray(catalog))throw Error('Invalid schedule/catalog');
  const {trafficPlan,liveCooldownReport}=require('./osirion-traffic-policy.cjs');
  const {refreshDue,MAX_DAY}=require('./live-tracker-sync.cjs');
  liveEnabled=recent.enabled===true&&recent.provider==='osirion';
  historyEnabled=historical.enabled===true&&historical.provider==='osirion';
  const hs=read('history-sync-status.json');
  const traffic=trafficPlan({historical:false,config:recent,historyStatus:hs,recentStatus:read('auto-sync-status.json'),participationStatus:read('participation-status.json'),liveStatus:liveCooldownReport(snapshot),now});
  const requests=(snapshot.requestTimes||[]).filter(t=>Number.isFinite(t)&&t>now-24*H&&t<=now).length;
  const cleanup=(snapshot.windows||[]).some(w=>Number.isFinite(w.end)&&w.end<=now);
  const due=liveEnabled&&refreshDue(schedule,catalog,snapshot,now);
  fresh=liveFreshness({due,paused:traffic.skip||traffic.recovering||(!cleanup&&requests>=MAX_DAY),snapshot,previousDue:prev.liveDue,now});
  const h=Date.parse(hs.checkedAt);
  history={checked:iso(h),code:!historyEnabled?'disabled':!Number.isFinite(h)||h>now+5*M?'unverified':now-h>6*H?'stale':'ok'};
 }catch(e){console.warn('::warning::Unable to evaluate snapshot freshness');}
 const specs=[
  ['live','live-tracker-sync.yml',{enabled:liveEnabled,required:fresh.due,staleAfter:90*M}],
  ['history','history-sync.yml',{enabled:historyEnabled,staleAfter:6*H}],
  ['auto-sync','auto-sync.yml',{staleAfter:6*H}],
  ['watchdog','auto-update-launch-watchdog.yml',{staleAfter:2*H}],
 ];
 const flows={};
 await Promise.all(specs.map(async ([key,file,opts])=>{
  try{const j=await api('/actions/workflows/'+file+'/runs?branch=main&per_page=20');flows[key]=workflow(j.workflow_runs,now,opts);}
  catch{flows[key]={code:'read-error',success:'unknown'};}
 }));
 try{
  const j=await api('/actions/runs?branch=main&per_page=50');
  if(!Array.isArray(j.workflow_runs))throw Error('Invalid repository run list');
  const runs=j.workflow_runs.filter(r=>r.name==='pages build and deployment'||r.path==='dynamic/pages/pages-build-deployment');
  // Deployments are event-driven, not expected on an hourly schedule.
  flows.pages=runs.length?workflow(runs,now,{required:false}):{code:'not-required',success:'not in latest 50'};
 }catch{flows.pages={code:'read-error',success:'unknown'};}
 const roles=heartbeat(comments,now),incidents=incidentCodes(roles,flows,fresh,history),delta=changes(prev.incidents,incidents);
 const lines=[MARK,'### Independent GitHub operations monitor','Checked (UTC): '+iso(now),
  'Read-only monitoring of main; no provider requests, dispatches, merges or repository file writes.',
  '| AI task | State | Start (UTC) | End (UTC) | Last normal (UTC) |','|---|---|---|---|---|',
  ...roles.map(r=>'| '+[r.role,r.code,r.start||'unknown',r.end||'unknown',r.normal||'unknown'].join(' | ')+' |'),
  '', '| Workflow | State | Last success (UTC) | Latest run |','|---|---|---|---|',
  ...Object.entries(flows).sort().map(([k,v])=>'| '+[k,v.code,v.success,v.latest?'[run '+v.latest+'](https://github.com/'+REPO+'/actions/runs/'+v.latest+')':'unknown'].join(' | ')+' |'),
  '', 'LIVE snapshot: '+fresh.code+'; checked '+fresh.checked,
  'Historical status: '+history.code+'; checked '+history.checked,
  'These are main-branch data checks, not proof of public-site rendering or leaderboard freshness.',
  '', 'Active findings: '+(incidents.join(', ')||'none'),
  'New findings: '+(delta.added.join(', ')||'none'),
  'Cleared findings: '+(delta.resolved.join(', ')||'none'),
  '<!-- AOT-STATE '+JSON.stringify({incidents,liveDue:fresh.due})+' -->'];
 const report=lines.join('\n');
 if(own.length)await api('/issues/comments/'+own[0].id,'PATCH',{body:report});
 else await api('/issues/'+ISSUE+'/comments','POST',{body:report});
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
 // Only state changes produce separate comments/notifications; unchanged
 // incidents remain visible in the fixed report. GitHub delivery depends on subscriptions.
 if(delta.added.length||delta.resolved.length){
  await api('/issues/'+ISSUE+'/comments','POST',{body:'Independent monitor '+iso(now)+'\n\nNew: '+(delta.added.join(', ')||'none')+'\n\nCleared: '+(delta.resolved.join(', ')||'none')+'\n\nSee the fixed monitor report and [Actions run](https://github.com/'+REPO+'/actions/runs/'+String(process.env.GITHUB_RUN_ID||'')+').'});
 }
 if(delta.added.length){console.error('::error::New operations findings: '+delta.added.join(', '));process.exitCode=1;}
 else if(incidents.length)console.warn('::warning::Existing operations findings remain: '+incidents.join(', '));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={ROLES,jst,expected,heartbeat,workflow,liveFreshness,incidentCodes,previousState,changes};
