'use strict';
// Shared official-window reconstruction. Independent of CLI entrypoints.
const {parseStage,parseReviewStage}=require('./osirion-sync.cjs');
const {sourceWindow}=require('./review-recovery-priority.cjs');
function buildWindows(results,catalog,sessions,{allKinds=false}={}){
 const byId=new Map(catalog.map(t=>[t.id,t])),wanted=new Set(results.filter(r=>allKinds||r.kind==='参加確認').map(sourceWindow).filter(Boolean));
 const windows=[];
 for(const s of sessions){
  const t=byId.get(s.tournamentId);
  if(!t||t.name!==s.name||t.seasonId!==s.seasonId||t.series!==s.series||
   !t.sourceEventIds?.includes(s.eventId)||!s.sourceWindowId||
   !s.sourceWindowId.endsWith('_'+s.region))continue;
  const key='epicgames_'+s.eventId+'_'+s.region+'/'+s.sourceWindowId;
  if(!wanted.has(key)||s.url!== 'https://www.fortnite.com/competitive/events/'+s.eventId+'/?region='+s.region+'&round='+s.sourceWindowId)continue;
  const start=Date.parse(s.startUtc),end=Date.parse(s.endUtc);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||
   new Date(start+9*3600000).toISOString().slice(0,10)!==s.dateJst)continue;
  const stage=t.series==='victory-cup'?parseStage(s.sourceWindowId):parseReviewStage(s.sourceWindowId);
  if(!stage)continue;
  windows.push({key,eventId:s.eventId,windowId:s.sourceWindowId,region:s.region,dateJst:s.dateJst,
   tournamentId:t.id,seasonId:t.seasonId,series:t.series,startUtc:s.startUtc,end,...stage});
 }
 return windows;
}
module.exports={buildWindows};
