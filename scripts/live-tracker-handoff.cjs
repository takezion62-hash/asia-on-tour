'use strict';
// Scheduling hints only. No live rank, points, prize, account ID or result can
// cross this boundary. The ordinary provider scan must recreate the evidence.
const HOUR=3600000,TTL=21*24*HOUR,MAX_HINTS=128;
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const TEST_EVENT='S43_ZeroBuildSquadsTestCup';
function valid(h,now){
 return Boolean(h&&typeof h.eventId==='string'&&/^S\d+_[A-Za-z0-9_]+$/.test(h.eventId)&&
  REGIONS.includes(h.region)&&h.fullEventId==='epicgames_'+h.eventId+'_'+h.region&&
  typeof h.windowId==='string'&&/^[A-Za-z0-9_]+$/.test(h.windowId)&&h.windowId.endsWith('_'+h.region)&&
  Number.isFinite(h.start)&&Number.isFinite(h.end)&&h.start<h.end&&h.end>now-TTL&&
  Number.isFinite(h.observedAt)&&h.observedAt>=h.start&&h.observedAt<h.end&&h.observedAt<=now&&
  Number.isSafeInteger(h.observedPlayers)&&h.observedPlayers>0);
}
const key=h=>h.fullEventId+'/'+h.windowId;
const clean=h=>({eventId:h.eventId,fullEventId:h.fullEventId,windowId:h.windowId,region:h.region,start:h.start,end:h.end,observedAt:h.observedAt,observedPlayers:h.observedPlayers});
function retainHints(previous,samples,now){
 const map=new Map(),conflicts=new Set();
 const add=h=>{
  if(!valid(h,now))return;
  const k=key(h),old=map.get(k);
  if(old&&(old.start!==h.start||old.end!==h.end)){conflicts.add(k);return;}
  if(!old||h.observedAt>=old.observedAt)map.set(k,clean(h));
 };
 for(const h of Array.isArray(previous)?previous:[])add(h);
 for(const w of Array.isArray(samples)?samples:[]){
  if(!w||!Array.isArray(w.rows))continue;
  const names=new Set(w.rows.flatMap(r=>Array.isArray(r?.players)?r.players.filter(p=>typeof p==='string'&&p.trim()):[]));
  add({...w,observedAt:w.fetchedAt,observedPlayers:names.size});
 }
 return [...map].filter(([k])=>!conflicts.has(k)).map(([,h])=>h).sort((a,b)=>b.observedAt-a.observedAt||key(a).localeCompare(key(b))).slice(0,MAX_HINTS);
}
function eligibleHints(hints,now,lagMinutes=240){
 const lag=Math.max(240,Number.isFinite(lagMinutes)?lagMinutes:240)*60000;
 return retainHints(hints,[],now).filter(h=>h.end<=now-lag);
}
function matchHint(w,h){
 return w.key===key(h)&&w.eventId===h.eventId&&w.region===h.region&&w.fullEventId===h.fullEventId&&
  w.windowId===h.windowId&&Date.parse(w.startUtc)===h.start&&w.end===h.end;
}
function matchedWindows(windows,hints,now,lagMinutes){
 const ready=eligibleHints(hints,now,lagMinutes);
 return windows.filter(w=>ready.some(h=>matchHint(w,h)));
}
// A test cup is opt-in only after live discovery; never widen the general
// historical/recent scope or allow automatic prize approval for this series.
function testCupWindows(all,catalog,config,hints,now,discover){
 const ready=eligibleHints(hints,now,config.minLagMinutes).filter(h=>h.eventId===TEST_EVENT);
 if(!ready.length)return [];
 const exact=catalog.filter(c=>c.id==='ch7s5-zero-build-squads-test-cup'&&c.series==='test-cup'&&c.seasonId==='S43'&&c.team==='squad'&&c.mode==='zero-build'&&c.sourceEventIds?.includes(TEST_EVENT));
 if(exact.length!==1)return [];
 return matchedWindows(discover(all,exact,{...config,reviewSeries:['test-cup'],priorityReview:null},now),ready,now,config.minLagMinutes);
}
module.exports={retainHints,eligibleHints,matchedWindows,testCupWindows,MAX_HINTS,TTL};
