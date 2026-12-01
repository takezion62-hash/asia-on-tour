// Independent scheduler: never calls Osirion, writes data, or exposes an HTTP trigger.
const REPO='takezion62-hash/asia-on-tour';
const RAW='https://raw.githubusercontent.com/'+REPO+'/main/';
const ACTION='https://api.github.com/repos/'+REPO+'/actions/workflows/live-tracker-sync.yml';
const MIN=60000,HOUR=60*MIN,REGIONS=new Set(['OCE','ME','EU','BR','NAC','NAW']);
export function due(schedule,snapshot,now){
 if(!Array.isArray(schedule?.sessions)||snapshot?.version!==1||!Number.isFinite(now))throw Error('invalid watchdog input');
 const retry=Date.parse(snapshot.providerRateLimitRetryAfter||'');
 // A provider cooldown must not be bypassed by external dispatch.
 if(snapshot.providerRateLimitPaused===true&&Number.isFinite(retry)&&retry>now)return false;
 const requests=Array.isArray(snapshot.requestTimes)?snapshot.requestTimes.filter(t=>Number.isFinite(t)&&t>now-24*HOUR&&t<=now).length:0;
 const active=schedule.sessions.filter(s=>{
  if(!s||!REGIONS.has(s.region)||typeof s.eventId!=='string'||!/^S\d+_[A-Za-z0-9_]+$/.test(s.eventId))return false;
  const start=Date.parse(s.startUtc),end=Date.parse(s.endUtc);
  if(!Number.isFinite(start)||start>now)return false;
  const cached=snapshot.knownWindows?.[JSON.stringify([s.eventId,s.region,start])];
  if(Array.isArray(cached)&&cached.length)return cached.some(w=>w.start<=now&&w.end>now);
  return start>=now-4*HOUR&&(!Number.isFinite(end)||end>now);
 });
 const cleanup=Array.isArray(snapshot.windows)&&snapshot.windows.some(w=>Number.isFinite(w?.end)&&w.end<=now);
 if(cleanup)return true;
 if(!active.length||requests>=48)return false;
 const last=Date.parse(snapshot.checkedAt||'');
 return !Number.isFinite(last)||last>now||now-last>=14*MIN||active.some(s=>Date.parse(s.startUtc)>last);
}
async function json(fetcher,url,headers){
 const res=await fetcher(url,{headers,cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('Watchdog read failed: HTTP '+res.status);
 return res.json();
}
export async function tick(env,{fetcher=fetch,now=Date.now()}={}){
 if(!env?.GITHUB_ACTIONS_TOKEN)throw Error('GITHUB_ACTIONS_TOKEN is missing');
 const publicHeaders={'cache-control':'no-cache','accept':'application/json'};
 const [config,schedule,snapshot]=await Promise.all(['auto-sync-config.json','schedule.json','live-snapshot.json'].map(f=>json(fetcher,RAW+f,publicHeaders)));
 if(config?.enabled!==true||config.provider!=='osirion'||!due(schedule,snapshot,now))return 'not-due';
 const headers={accept:'application/vnd.github+json',authorization:'Bearer '+env.GITHUB_ACTIONS_TOKEN,'x-github-api-version':'2022-11-28','user-agent':'aot-live-watchdog','cache-control':'no-cache'};
 const runs=await json(fetcher,ACTION+'/runs?branch=main&per_page=30',headers);
 if(!Array.isArray(runs.workflow_runs))throw Error('invalid workflow runs');
 // Prevent extra queued jobs while any recent LIVE run is pending or running.
 if(runs.workflow_runs.some(r=>r.status!=='completed'||Date.parse(r.created_at)>now-9*MIN))return 'already-triggered';
 const response=await fetcher(ACTION+'/dispatches',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('LIVE dispatch failed: HTTP '+response.status);
 return 'dispatched';
}
export default {async scheduled(_event,env){console.log('AOT_LIVE_WATCHDOG '+await tick(env));}};
