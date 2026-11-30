'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {trafficPlan}=require('./osirion-traffic-policy.cjs');
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const BASE='https://fnapi.osirion.gg/v1/tournaments';
const INTERVAL_MS=60000;
const MAX_REQUESTS=3;
function activeWindows(tournaments,catalog,region,now){
 const found=new Map(),conflicts=new Set();
 for(const t of tournaments){
  const full=t.eventId;
  if(typeof full!=='string'||!/^epicgames_S\d+_[A-Za-z0-9_]+$/.test(full)||!full.endsWith('_'+region))continue;
  const base=full.slice(10,-region.length-1);
  const mapped=catalog.filter(c=>c.seasonId===base.split('_')[0]&&c.sourceEventIds?.includes(base));
  if(mapped.length!==1)continue;
  const c=mapped[0];
  if(!['solo','duo','trio','squad'].includes(c.team))continue;
  if(c.series==='fncs'&&!/^fncs-division-1(?:-practice)?$/.test(c.subtype||''))continue;
  for(const w of t.eventWindows||[]){
   const id=w.eventWindowId,start=Date.parse(w.beginTime),end=Date.parse(w.endTime);
   if(typeof id!=='string'||!id.endsWith('_'+region)||!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now)continue;
   const key=full+'/'+id;
   if(found.has(key))conflicts.add(key);
   found.set(key,{fullEventId:full,windowId:id,region,start,end,series:c.series});
  }
 }
 return [...found].filter(([k])=>!conflicts.has(k)).map(([,v])=>v).sort((a,b)=>a.end-b.end||a.windowId.localeCompare(b.windowId));
}
function inspectPage(l,w,known){
 if(!l||l.leaderboardEventId!==w.fullEventId||l.leaderboardEventWindowId!==w.windowId||!Array.isArray(l.entries)||!Number.isSafeInteger(l.totalPages)||l.totalPages<1||l.totalPages>2000)throw Error('Invalid leaderboard identity or schema');
 let knownEntries=0,knownPlayers=new Set(),statsReady=0,unscored=0;
 const digest=[];
 for(const e of l.entries){
  const ids=(Array.isArray(e.players)?e.players:[]).map(p=>String(p.accountId||'').toLowerCase()).filter(id=>/^[0-9a-f]{32}$/.test(id)).sort();
  const hits=ids.filter(id=>known.has(id));
  if(hits.length){knownEntries++;hits.forEach(id=>knownPlayers.add(id));}
  const history=Array.isArray(e.sessionHistory)?e.sessionHistory:[];
  const totals=[0,0,0];let valid=history.length>0;
  for(const h of history){
   const s=h.trackedStats||{};
   ['MATCH_PLAYED_STAT','TEAM_ELIMS_STAT_INDEX','VICTORY_ROYALE_STAT'].forEach((k,i)=>{
    if(!Number.isSafeInteger(s[k])||s[k]<0)valid=false;else totals[i]+=s[k];
   });
  }
  if(e.unscoredSessions?.length){unscored++;valid=false;}
  if(valid&&totals[0]>0)statsReady++;
  digest.push([ids,e.rank,e.pointsEarned,valid?totals:null]);
 }
 const hash=crypto.createHash('sha256').update(JSON.stringify(digest.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))).digest('hex');
 return {entries:l.entries.length,totalPages:l.totalPages,knownEntries,knownPlayers:knownPlayers.size,statsReady,unscored,fingerprint:hash,partial:true};
}
async function runProbe({region,catalog,known,traffic,fetcher=fetch,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 if(!REGIONS.includes(region))throw Error('Invalid overseas region');
 const result={version:1,region,startedAt:new Date(now()).toISOString(),requestCap:MAX_REQUESTS,intervalMs:INTERVAL_MS,requests:[],samples:[],state:'running'};
 if(traffic.skip||traffic.recovering){result.state='shared-cooldown-or-recovery';result.retryAfter=traffic.retryAfter;return result;}
 async function request(url){
  if(result.requests.length>=MAX_REQUESTS)throw Error('Probe request cap reached');
  const record={endpoint:new URL(url).pathname,requestedAt:new Date(now()).toISOString()};result.requests.push(record);
  const start=now();
  try{
   const r=await fetcher(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(25000)});
   record.status=r.status;
   record.retryAfter=r.headers.get('retry-after');
   record.age=r.headers.get('age');
   record.lastModified=r.headers.get('last-modified');
   record.responseDate=r.headers.get('date');
   if(!r.ok)throw Error('HTTP '+r.status);
   const body=await r.text();record.bytes=Buffer.byteLength(body);
   const j=JSON.parse(body);
   if(j?.success===false)throw Error('Provider unsuccessful');
   return j;
  }finally{record.elapsedMs=now()-start;record.completedAt=new Date(now()).toISOString();}
 }
 try{
  const j=await request(BASE+'?'+new URLSearchParams({region,includeHistoricData:'false'}));
  if(!Array.isArray(j.tournaments))throw Error('Invalid tournament list');
  const windows=activeWindows(j.tournaments,catalog,region,now());
  result.activeWindows=windows.length;
  // One exact, catalogued window only; leave other active windows untouched.
  const w=windows.find(x=>x.end>now()+INTERVAL_MS+30000);
  if(!w){result.state='no-eligible-active-window';return result;}
  result.window=w;
  const url=BASE+'/leaderboard?'+new URLSearchParams({leaderboardEventId:w.fullEventId,leaderboardEventWindowId:w.windowId,page:'0'});
  for(let i=0;i<2;i++){
   if(i)await sleep(INTERVAL_MS);
   if(now()>=w.end){result.state='window-ended';return result;}
   const j=await request(url);
   result.samples.push({at:new Date(now()).toISOString(),...inspectPage(j.leaderboard,w,known)});
  }
  result.changed=result.samples[0].fingerprint!==result.samples[1].fingerprint;
  result.state='sampled';
 }catch(e){
  result.state=result.requests.at(-1)?.status===429?'rate-limited':'failed';
  result.error=String(e.message||e).slice(0,160);
 }
 return result;
}
async function main(){
 const root=path.resolve(__dirname,'..');
 const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const config=read('auto-sync-config.json');
 if(!config.enabled||config.provider!=='osirion')throw Error('Provider disabled');
 const traffic=trafficPlan({historical:false,config,historyStatus:read('history-sync-status.json'),recentStatus:read('auto-sync-status.json'),participationStatus:read('participation-status.json'),liveStatus:require('./osirion-traffic-policy.cjs').liveCooldownReport(read('live-snapshot.json'))});
 // Use the exact same verified-account resolution as regular sync, not aliases guessed from live names.
 const {linkedAccounts}=require('./osirion-sync.cjs');
 const accounts=linkedAccounts({players:read('players.json'),results:require('./source-results-store.cjs').readResults(root).rows}).accounts;
 const result=await runProbe({region:process.env.AOT_LIVE_REGION,catalog:read('tournaments.json').catalog,known:new Set(accounts.map(x=>x.epicAccountId)),traffic});
 console.log('AOT_LIVE_PROBE '+JSON.stringify(result));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Live probe (page 0 only)\n\n```json\n'+JSON.stringify(result,null,2)+'\n```\n');
 if(['failed','rate-limited'].includes(result.state))process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={activeWindows,inspectPage,runProbe,MAX_REQUESTS,INTERVAL_MS};
