'use strict';
const MAX_OBSERVATIONS=32,MAX_SESSIONS=30;
const int=n=>Number.isSafeInteger(n)&&n>=0?n:null;
function qualifierRule(rules,s,w){
 if(s.stage!=='予選'||typeof w.windowId!=='string'||!/(?:Round_?1|Qualifier)(?:_|$)/i.test(w.windowId))return null;
 const matches=(rules||[]).filter(r=>r.seasonId===s.seasonId&&r.eventIds?.includes(s.eventId)&&
  (!r.windowIdPrefix||w.windowId.startsWith(r.windowIdPrefix))&&Number.isSafeInteger(r.advance?.[s.region])&&r.advance[s.region]>0);
 if(matches.length!==1)return null;
 const rule=matches[0];
 // Regional exceptions must be explicitly resolved rather than extrapolated.
 if(rule.verifiedLegacyNacWindow&&s.region==='NAC')return null;
 return {rank:rule.advance[s.region],ruleId:rule.id,source:rule.advanceSource||(rule.series==='performance-evaluation'&&rule.evidence?.[0]?.url)||rule.source};
}
function cutoffFromPages(pages,rule){
 if(!rule)return null;
 const entries=pages.flatMap(p=>p.entries);
 const matches=entries.filter(e=>e.rank===rule.rank);
 const points=matches.length===1?int(matches[0].pointsEarned):null;
 return {...rule,points,state:points===null?'unobserved':'observed'};
}
function sessionDetails(entry){
 const sessions=entry.sessionHistory;
 if(!Array.isArray(sessions)||!sessions.length||entry.unscoredSessions?.length||sessions.length>MAX_SESSIONS)return null;
 const rows=[];
 for(let i=0;i<sessions.length;i++){
  const s=sessions[i]?.trackedStats;
  // Only a one-match record is eligible; aggregate records are not individual games.
  if(!s||s.MATCH_PLAYED_STAT!==1)return null;
  const kills=int(s.TEAM_ELIMS_STAT_INDEX),vr=int(s.VICTORY_ROYALE_STAT);
  if(kills===null||vr===null||vr>1)return null;
  rows.push({index:i+1,kills,vr});
 }
 return rows;
}
function updateHistory(previous,rows,at,cutoff){
 const prior=Array.isArray(previous)?previous:[];
 const clean=prior.filter(p=>p&&Number.isFinite(p.at)&&p.at<at&&Array.isArray(p.rows)).slice(-(MAX_OBSERVATIONS-1));
 // Store exact observations, never insert zero or a last-known rank for absent players.
 return [...clean,{at,cutoffPoints:cutoff?.points??null,rows:rows.map(r=>({players:r.players,rank:r.rank,points:r.points}))}];
}
module.exports={qualifierRule,cutoffFromPages,sessionDetails,updateHistory,MAX_OBSERVATIONS};
