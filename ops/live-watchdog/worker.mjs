// Manual-only mode: no automatic dispatch; pure due diagnostics retained.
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
// Retain due() for diagnostics; manual mode must never dispatch or read tokens.
export async function tick(){return 'manual-only';}
export default {async scheduled(_event,env){console.log('AOT_LIVE_WATCHDOG '+await tick(env));}};
