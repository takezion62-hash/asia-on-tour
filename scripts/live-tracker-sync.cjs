'use strict';
const fs=require('node:fs'),path=require('node:path');
const {activeWindows}=require('./live-tracker-probe.cjs');
const {qualifierRule,cutoffFromPages,sessionDetails,updateHistory}=require('./live-tracker-analysis.cjs');
const {retainHints}=require('./live-tracker-handoff.cjs');
const mixed=require('./partial-team-discovery.cjs');
const {prizeRule,estimatePrize}=require('./live-tracker-prizes.cjs');
const {trafficPlan,createPacer}=require('./osirion-traffic-policy.cjs');
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const HOUR=3600000,DAY=24*HOUR,MAX_RUN=12,MAX_DAY=48,MAX_PAGES=5;
const MIN_REFRESH=10*60000,DISCOVERY_RETRY=30*60000;
const BASE='https://fnapi.osirion.gg/v1/tournaments';
const iso=n=>new Date(n).toISOString();
const idKey=w=>w.fullEventId+'/'+w.windowId;
const num=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const scheduleKey=s=>JSON.stringify([s.eventId,s.region,Date.parse(s.startUtc)]);
function eligibleSchedule(schedule,catalog,now,known={}){
 return (schedule||[]).filter(s=>{
  if(!s||!REGIONS.includes(s.region)||typeof s.eventId!=='string')return false;
  const start=Date.parse(s.startUtc),end=Date.parse(s.endUtc);
  const cached=known[scheduleKey(s)];
  const verified=Array.isArray(cached)&&cached.length>0;
  if(!Number.isFinite(start)||start>now)return false;
  if(verified){if(!cached.some(w=>w.start<=now&&w.end>now))return false;}
  else if(start<now-4*HOUR||(Number.isFinite(end)&&end<=now))return false;
  const c=catalog.filter(x=>x.seasonId===s.eventId.split('_')[0]&&x.sourceEventIds?.includes(s.eventId));
  return c.length===1&&['solo','duo','trio','squad'].includes(c[0].team)&&
   (c[0].series!=='fncs'||/^fncs-division-1(?:-practice)?$/.test(c[0].subtype||''));
 });
}
// Recovery triggers use the same current schedule and persisted state.
// They never open a second provider path or force a refresh outside a window.
function refreshDue(schedule,catalog,previous,now){
 const p=previous||{},active=eligibleSchedule(schedule,catalog,now,p.knownWindows||{});
 if((p.windows||[]).some(w=>Number.isFinite(w.end)&&w.end<=now))return true;
 if(retainHints(p.handoff,[],now).length!==(p.handoff||[]).length)return true;
 if(mixed.retain(p.partialTeams,[],now).length!==(p.partialTeams||[]).length)return true;
 if(!active.length)return false;
 const last=Date.parse(p.checkedAt);
 if(!Number.isFinite(last)||last>now||now-last>=14*60000)return true;
 // A newly started event must not wait behind a check of a different region.
 return active.some(s=>Date.parse(s.startUtc)>last);
}
function rowsFromPage(l,w,accounts){return rowsFromPages([l],w,accounts);}
function validatePage(l,w){
 if(!l||l.leaderboardEventId!==w.fullEventId||l.leaderboardEventWindowId!==w.windowId||
 !Array.isArray(l.entries)||!Number.isSafeInteger(l.totalPages)||l.totalPages<1||l.totalPages>2000)
  throw Error('Invalid leaderboard identity or schema');
}
function rowsFromPages(pages,w,accounts){
 if(!pages.length||pages.length>MAX_PAGES)throw Error('Invalid page count');
 for(const l of pages)validatePage(l,w);
 const entries=pages.flatMap(p=>p.entries);
 const totalPages=Math.max(...pages.map(p=>p.totalPages));
 const candidates=[],counts=new Map();
 for(const entry of entries){
  if(!Array.isArray(entry.players)||!entry.players.length)continue;
  const ids=entry.players.map(p=>typeof p.accountId==='string'?p.accountId.toLowerCase():'');
  if(ids.some(id=>!/^[0-9a-f]{32}$/.test(id))||new Set(ids).size!==ids.length)continue;
  const hits=ids.filter(id=>accounts.has(id));
  if(!hits.length)continue;
  for(const id of hits)counts.set(id,(counts.get(id)||0)+1);
  const rank=num(entry.rank),points=num(entry.pointsEarned);
  if(!rank||points===null)continue;
  const totals=[0,0,0];let complete=Array.isArray(entry.sessionHistory)&&entry.sessionHistory.length>0&&!entry.unscoredSessions?.length;
  for(const h of Array.isArray(entry.sessionHistory)?entry.sessionHistory:[]){
   ['MATCH_PLAYED_STAT','TEAM_ELIMS_STAT_INDEX','VICTORY_ROYALE_STAT'].forEach((k,i)=>{
    const v=num(h?.trackedStats?.[k]);if(v===null)complete=false;else totals[i]+=v;
   });
  }
  if(!totals.every(Number.isSafeInteger)||!totals[0])complete=false;
  const sessions=sessionDetails(entry);
  candidates.push({hits,row:{players:[...new Set(hits.map(id=>accounts.get(id)))].sort(),teamSize:ids.length,rank,points,
   matches:complete?totals[0]:null,kills:complete?totals[1]:null,vrs:complete?totals[2]:null,...(sessions?{sessions}:{})}});
 }
 return {totalPages,entriesScanned:entries.length,pagesScanned:pages.length,partial:totalPages>pages.length,
  rows:candidates.filter(c=>c.hits.every(id=>counts.get(id)===1)).map(c=>c.row).sort((a,b)=>a.rank-b.rank)};
}
function initial(previous,now){
 const start=previous||{};
 const requests=Array.isArray(start.requestTimes)?start.requestTimes.filter(t=>Number.isFinite(t)&&t>now-DAY&&t<=now):[];
 const knownWindows=Object.fromEntries(Object.entries(start.knownWindows||{}).filter(([,ws])=>Array.isArray(ws)&&ws.length&&ws.every(w=>Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>w.start)&&Math.max(...ws.map(w=>w.end))>now-DAY));
 const windows=Array.isArray(start.windows)?start.windows.filter(w=>Number.isFinite(w.end)&&w.end>now&&Number.isFinite(w.fetchedAt)&&w.fetchedAt<=now):[];
 return {version:1,checkedAt:iso(now),state:'idle',requestTimes:requests,regionAttempts:start.regionAttempts||{},windows,knownWindows,discoveryAttempts:Object.fromEntries(Object.entries(start.discoveryAttempts||{}).filter(([,t])=>Number.isFinite(t)&&t<=now&&t>now-DISCOVERY_RETRY)),handoff:retainHints(start.handoff,start.windows,now),partialTeams:mixed.retain(start.partialTeams,[],now),
  providerRateLimitPaused:start.providerRateLimitPaused===true,providerRateLimitRetryAfter:start.providerRateLimitRetryAfter||null,
  rateLimitCheckedAt:start.rateLimitCheckedAt||null,requestsThisRun:0,maxRun:MAX_RUN,maxRolling24h:MAX_DAY};
}
function cooldownReport(snapshot){
 return {checkedAt:snapshot.rateLimitCheckedAt,providerRateLimitPaused:snapshot.providerRateLimitPaused,providerRateLimitRetryAfter:snapshot.providerRateLimitRetryAfter};
}
async function collect({schedule,catalog,accounts,previous,traffic,rules=[],now=Date.now,fetcher=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 const started=now(),out=initial(previous,started);
 if(accounts.size)out.partialTeams=mixed.retain(out.partialTeams,[],started,accounts);
 if(traffic.skip||traffic.recovering){out.state='shared-cooldown-or-recovery';return out;}
 const planned=eligibleSchedule(schedule,catalog,started,out.knownWindows);
 const regions=[...new Set(planned.map(s=>s.region))].sort((a,b)=>(out.regionAttempts[a]||0)-(out.regionAttempts[b]||0)||REGIONS.indexOf(a)-REGIONS.indexOf(b));
 if(!regions.length){out.state='no-scheduled-window';return out;}
 if(out.requestTimes.length>=MAX_DAY){out.state='daily-budget';return out;}
 const pacer=createPacer({intervalMs:1500,now,sleep});
 const remaining=()=>Math.min(MAX_RUN-out.requestsThisRun,MAX_DAY-out.requestTimes.length);
 async function request(url,end=Infinity){
  if(remaining()<1)throw Error('Budget exhausted');
  await pacer.beforeRequest();
  if(now()>=end)throw Object.assign(Error('Window ended'),{windowEnded:true});
  out.requestTimes.push(now());out.requestsThisRun++;
  const r=await fetcher(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(25000)});
  if(r.status===429){
   const t=now(),h=r.headers.get('retry-after');
   const seconds=h!==null&&/^\d+$/.test(h)?Number(h)*1000:Date.parse(h||'')-t;
   const delay=Math.max(6*HOUR,Number.isFinite(seconds)?seconds:0);
   out.providerRateLimitPaused=true;out.rateLimitCheckedAt=iso(t);
   // Shared traffic policy supports up to 24h. Longer waits remain locally enforced.
   out.providerRateLimitRetryAfter=iso(t+Math.min(DAY,delay));
   throw Object.assign(Error('Provider 429'),{rateLimited:true});
  }
  if(!r.ok)throw Error('Provider HTTP '+r.status);
  const j=await r.json();if(j?.success===false)throw Error('Provider unsuccessful');return j;
 }
 out.state='checked';
 for(const region of regions){
  if(remaining()<2)break;
  out.regionAttempts[region]=now();
  try{
   const regional=planned.filter(s=>s.region===region);
   // Discover exact windows once, including already-ended windows, then stop
   // polling them after their provider-confirmed end. No guessed duration.
   const unknown=regional.filter(s=>!out.knownWindows[scheduleKey(s)]&&!Object.hasOwn(out.discoveryAttempts,scheduleKey(s)));
   if(unknown.length){
    const j=await request(BASE+'?'+new URLSearchParams({region,includeHistoricData:'false'}));
    if(!Array.isArray(j.tournaments))throw Error('Invalid tournament list');
    for(const s of unknown){
     const start=Date.parse(s.startUtc);
     const wins=activeWindows(j.tournaments,catalog,region,start).filter(w=>
      w.fullEventId==='epicgames_'+s.eventId+'_'+region&&w.start===start);
     if(wins.length)out.knownWindows[scheduleKey(s)]=wins;
     else out.discoveryAttempts[scheduleKey(s)]=now();
    }
   }
   const wins=[...new Map(regional.flatMap(s=>out.knownWindows[scheduleKey(s)]||[]).map(w=>[idKey(w),w])).values()]
    .filter(w=>w.start<=now()&&w.end>now()&&!out.windows.some(p=>idKey(p)===idKey(w)&&now()-p.fetchedAt<MIN_REFRESH));
   wins.sort((a,b)=>(out.windows.find(w=>idKey(w)===idKey(a))?.fetchedAt||0)-(out.windows.find(w=>idKey(w)===idKey(b))?.fetchedAt||0)||a.end-b.end);
   const w=wins[0];if(!w)continue;
   const pages=[];
   for(let page=0;page<MAX_PAGES&&remaining()>0&&now()<w.end;page++){
    const data=await request(BASE+'/leaderboard?'+new URLSearchParams({leaderboardEventId:w.fullEventId,leaderboardEventWindowId:w.windowId,page:String(page)}),w.end);
    const l=data.leaderboard;
    // Validate each page before proceeding. No stale page merge or duplicate team count.
    validatePage(l,w);
    pages.push(l);
    if(page+1>=l.totalPages)break;
   }
   if(!pages.length||now()>=w.end)continue;
   const s=regional.find(s=>w.fullEventId==='epicgames_'+s.eventId+'_'+region&&w.start===Date.parse(s.startUtc));
   const at=now(),data=rowsFromPages(pages,w,accounts);
   const rule=qualifierRule(rules,s,w),cutoff=cutoffFromPages(pages,rule);
   const policy=prizeRule(rules,s,w);
   if(policy)data.rows=data.rows.map(row=>({...row,prize:estimatePrize(row,policy)}));
   const prior=out.windows.find(x=>idKey(x)===idKey(w));
   const sample={...w,eventId:s.eventId,name:s.name,round:s.round||'ラウンド未確認',stage:s.stage||null,fetchedAt:at,...data,
    cutoff,history:updateHistory(prior?.history,data.rows,at,cutoff)};
   out.windows=out.windows.filter(x=>idKey(x)!==idKey(w));out.windows.push(sample);
   out.handoff=retainHints(out.handoff,[sample],at);
   const cat=catalog.find(c=>c.sourceEventIds?.includes(s.eventId)&&c.seasonId===s.eventId.split('_')[0]);
   const size={solo:1,duo:2,trio:3,squad:4}[cat?.team];
   if(size){
    const normalized=new Map(data.rows.map(r=>[JSON.stringify([r.rank,r.players]),r]));
    const normalize=e=>{
     const names=e.players.map(p=>accounts.get(String(p.accountId).toLowerCase())).filter(Boolean).sort();
     const r=normalized.get(JSON.stringify([e.rank,names]));
     return r&&Number.isSafeInteger(r.matches)&&Number.isSafeInteger(r.kills)&&Number.isSafeInteger(r.vrs)&&r.vrs<=r.matches?r:null;
    };
    out.partialTeams=mixed.retain(out.partialTeams,mixed.observations(pages.flatMap(p=>p.entries),sample,accounts,at,{size,normalize}),at,accounts);
   }
  }catch(e){if(e.windowEnded)continue;out.state=e.rateLimited?'rate-limited':'provider-error';out.error=String(e.message||e).slice(0,120);break;}
 }
 out.checkedAt=iso(now());return out;
}
function manualInvocationAllowed(env=process.env){
 return env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_REF==='refs/heads/main'&&
  env.GITHUB_REPOSITORY==='takezion62-hash/asia-on-tour'&&env.GITHUB_ACTOR==='takezion62-hash'&&
  env.GITHUB_TRIGGERING_ACTOR==='takezion62-hash'&&env.AOT_LIVE_MANUAL_CONFIRMED==='true';
}
async function main(){
 if(!manualInvocationAllowed()){
  if(process.argv.includes('--check-due')&&process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'due=false\n');
  console.log('AOT_LIVE_SYNC manual-only; no API request');
  return;
 }
 const root=path.resolve(__dirname,'..');
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const previous=read('live-snapshot.json');
 const config=read('auto-sync-config.json');
 const schedule=read('schedule.json').sessions,catalog=read('tournaments.json').catalog;
 if(process.argv.includes('--check-due')){
  const due=config.enabled&&config.provider==='osirion'&&refreshDue(schedule,catalog,previous,Date.now());
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'due='+Boolean(due)+'\n');
  console.log('AOT_LIVE_DUE '+JSON.stringify({due:Boolean(due),lastCheckedAt:previous.checkedAt}));
  return;
 }
 if(!config.enabled||config.provider!=='osirion')return;
 if(!refreshDue(schedule,catalog,previous,Date.now()))return;
 const traffic=trafficPlan({historical:false,config,historyStatus:read('history-sync-status.json'),recentStatus:read('auto-sync-status.json'),participationStatus:read('participation-status.json'),liveStatus:cooldownReport(previous)});
 const active=eligibleSchedule(schedule,catalog,Date.now(),previous.knownWindows||{}).length>0;
 if(!active&&!previous.windows.length&&!previous.handoff?.length&&!previous.partialTeams?.length)return;
 // Off-hours cleanup requires neither player resolution nor canonical results.
 // Shared cooldowns also need no expensive identity load.
 let accounts=[],rules=[];
 const usable=active&&!traffic.skip&&!traffic.recovering;
 if(usable){
  const {linkedAccounts}=require('./osirion-sync.cjs');
  accounts=linkedAccounts({players:read('players.json'),results:require('./source-results-store.cjs').readResults(root).rows}).accounts;
  rules=read('tournament-rules.json').rules;
 }
 const result=await collect({schedule:active?schedule:[],catalog,accounts:new Map(accounts.map(x=>[x.epicAccountId,x.player])),previous,traffic,rules});
 // Avoid a commit on every no-op schedule. Never modify any canonical result file.
 const heartbeatDue=active&&(!Number.isFinite(Date.parse(previous.checkedAt))||Date.now()-Date.parse(previous.checkedAt)>=30*60000);
 if(!heartbeatDue&&!result.requestsThisRun&&result.windows.length===previous.windows.length&&result.state===previous.state&&JSON.stringify(result.handoff)===JSON.stringify(previous.handoff||[])&&JSON.stringify(result.partialTeams)===JSON.stringify(previous.partialTeams||[]))return;
 fs.writeFileSync(path.join(root,'live-snapshot.json'),JSON.stringify(result,null,2)+'\n');
 console.log('AOT_LIVE_SYNC '+JSON.stringify({state:result.state,requests:result.requestsThisRun,rolling24h:result.requestTimes.length,windows:result.windows.length}));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={manualInvocationAllowed,refreshDue,eligibleSchedule,rowsFromPage,rowsFromPages,collect,cooldownReport,MAX_RUN,MAX_DAY,MAX_PAGES,MIN_REFRESH,DISCOVERY_RETRY};
