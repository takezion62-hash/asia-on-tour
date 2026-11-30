'use strict';
const fs=require('node:fs'),path=require('node:path');
const {activeWindows}=require('./live-tracker-probe.cjs');
const {trafficPlan,createPacer}=require('./osirion-traffic-policy.cjs');
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const HOUR=3600000,DAY=24*HOUR,MAX_RUN=4,MAX_DAY=24;
const BASE='https://fnapi.osirion.gg/v1/tournaments';
const iso=n=>new Date(n).toISOString();
const idKey=w=>w.fullEventId+'/'+w.windowId;
const num=n=>Number.isSafeInteger(n)&&n>=0?n:null;
function eligibleSchedule(schedule,catalog,now){
 return (schedule||[]).filter(s=>{
  if(!s||!REGIONS.includes(s.region)||typeof s.eventId!=='string')return false;
  const start=Date.parse(s.startUtc),end=Date.parse(s.endUtc);
  if(!Number.isFinite(start)||start>now||start<now-4*HOUR||(Number.isFinite(end)&&end<=now))return false;
  const c=catalog.filter(x=>x.seasonId===s.eventId.split('_')[0]&&x.sourceEventIds?.includes(s.eventId));
  return c.length===1&&['solo','duo','trio','squad'].includes(c[0].team)&&
   (c[0].series!=='fncs'||/^fncs-division-1(?:-practice)?$/.test(c[0].subtype||''));
 });
}
function rowsFromPage(l,w,accounts){
 if(!l||l.leaderboardEventId!==w.fullEventId||l.leaderboardEventWindowId!==w.windowId||
 !Array.isArray(l.entries)||!Number.isSafeInteger(l.totalPages)||l.totalPages<1||l.totalPages>2000)
  throw Error('Invalid leaderboard identity or schema');
 const candidates=[],counts=new Map();
 for(const entry of l.entries){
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
  candidates.push({hits,row:{players:[...new Set(hits.map(id=>accounts.get(id)))].sort(),teamSize:ids.length,rank,points,
   matches:complete?totals[0]:null,kills:complete?totals[1]:null,vrs:complete?totals[2]:null}});
 }
 return {totalPages:l.totalPages,entriesScanned:l.entries.length,pagesScanned:1,partial:l.totalPages>1,
  rows:candidates.filter(c=>c.hits.every(id=>counts.get(id)===1)).map(c=>c.row).sort((a,b)=>a.rank-b.rank)};
}
function initial(previous,now){
 const start=previous||{};
 const requests=Array.isArray(start.requestTimes)?start.requestTimes.filter(t=>Number.isFinite(t)&&t>now-DAY&&t<=now):[];
 const windows=Array.isArray(start.windows)?start.windows.filter(w=>Number.isFinite(w.end)&&w.end>now&&Number.isFinite(w.fetchedAt)&&w.fetchedAt<=now):[];
 return {version:1,checkedAt:iso(now),state:'idle',requestTimes:requests,regionAttempts:start.regionAttempts||{},windows,
  providerRateLimitPaused:start.providerRateLimitPaused===true,providerRateLimitRetryAfter:start.providerRateLimitRetryAfter||null,
  rateLimitCheckedAt:start.rateLimitCheckedAt||null,requestsThisRun:0,maxRun:MAX_RUN,maxRolling24h:MAX_DAY};
}
function cooldownReport(snapshot){
 return {checkedAt:snapshot.rateLimitCheckedAt,providerRateLimitPaused:snapshot.providerRateLimitPaused,providerRateLimitRetryAfter:snapshot.providerRateLimitRetryAfter};
}
async function collect({schedule,catalog,accounts,previous,traffic,now=Date.now,fetcher=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 const started=now(),out=initial(previous,started);
 if(traffic.skip||traffic.recovering){out.state='shared-cooldown-or-recovery';return out;}
 const planned=eligibleSchedule(schedule,catalog,started);
 const regions=[...new Set(planned.map(s=>s.region))].sort((a,b)=>(out.regionAttempts[a]||0)-(out.regionAttempts[b]||0)||REGIONS.indexOf(a)-REGIONS.indexOf(b));
 if(!regions.length){out.state='no-scheduled-window';return out;}
 if(out.requestTimes.length>=MAX_DAY){out.state='daily-budget';return out;}
 const pacer=createPacer({intervalMs:1500,now,sleep});
 const remaining=()=>Math.min(MAX_RUN-out.requestsThisRun,MAX_DAY-out.requestTimes.length);
 async function request(url){
  if(remaining()<1)throw Error('Budget exhausted');
  await pacer.beforeRequest();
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
   const j=await request(BASE+'?'+new URLSearchParams({region,includeHistoricData:'false'}));
   if(!Array.isArray(j.tournaments))throw Error('Invalid tournament list');
   const wins=activeWindows(j.tournaments,catalog,region,now()).filter(w=>planned.some(s=>
    s.region===region&&w.fullEventId==='epicgames_'+s.eventId+'_'+region&&w.start===Date.parse(s.startUtc)));
   wins.sort((a,b)=>(out.windows.find(w=>idKey(w)===idKey(a))?.fetchedAt||0)-(out.windows.find(w=>idKey(w)===idKey(b))?.fetchedAt||0)||a.end-b.end);
   const w=wins[0];if(!w)continue;
   const data=await request(BASE+'/leaderboard?'+new URLSearchParams({leaderboardEventId:w.fullEventId,leaderboardEventWindowId:w.windowId,page:'0'}));
   if(now()>=w.end)continue;
   const s=planned.find(s=>s.region===region&&w.fullEventId==='epicgames_'+s.eventId+'_'+region&&w.start===Date.parse(s.startUtc));
   const sample={...w,eventId:s.eventId,name:s.name,round:s.round||'ラウンド未確認',fetchedAt:now(),...rowsFromPage(data.leaderboard,w,accounts)};
   out.windows=out.windows.filter(x=>idKey(x)!==idKey(w));out.windows.push(sample);
  }catch(e){out.state=e.rateLimited?'rate-limited':'provider-error';out.error=String(e.message||e).slice(0,120);break;}
 }
 out.checkedAt=iso(now());return out;
}
async function main(){
 const root=path.resolve(__dirname,'..');
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const previous=read('live-snapshot.json');
 const config=read('auto-sync-config.json');
 if(!config.enabled||config.provider!=='osirion')return;
 const traffic=trafficPlan({historical:false,config,historyStatus:read('history-sync-status.json'),recentStatus:read('auto-sync-status.json'),participationStatus:read('participation-status.json'),liveStatus:cooldownReport(previous)});
 const schedule=read('schedule.json').sessions;
 if(!eligibleSchedule(schedule,read('tournaments.json').catalog,Date.now()).length&&!previous.windows.length)return;
 const {linkedAccounts}=require('./osirion-sync.cjs');
 const accounts=linkedAccounts({players:read('players.json'),results:require('./source-results-store.cjs').readResults(root).rows}).accounts;
 const result=await collect({schedule,catalog:read('tournaments.json').catalog,accounts:new Map(accounts.map(x=>[x.epicAccountId,x.player])),previous,traffic});
 // Avoid a commit on every no-op schedule. Never modify any canonical result file.
 if(!result.requestsThisRun&&result.windows.length===previous.windows.length&&result.state===previous.state)return;
 fs.writeFileSync(path.join(root,'live-snapshot.json'),JSON.stringify(result,null,2)+'\n');
 console.log('AOT_LIVE_SYNC '+JSON.stringify({state:result.state,requests:result.requestsThisRun,rolling24h:result.requestTimes.length,windows:result.windows.length}));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={eligibleSchedule,rowsFromPage,collect,cooldownReport,MAX_RUN,MAX_DAY};
