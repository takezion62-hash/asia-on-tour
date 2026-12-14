'use strict';
// Phase 2A: qualification classification preview only. Do not change the
// published record, existing approval, cash total or ranking interpretation.
const crypto=require('node:crypto');
const {inventory}=require('./published-attendance-evidence.cjs');
const {coversRankBoundary}=require('./verified-partial-page.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ROOT='https://www.fortnite.com/competitive/rules-guidelines/rules-library/';
const oldRegions=['EU','NAC','NAW','ME','OCE','BR'];
const newRegions=['EU','NAE','NAW','ME','OCE','BR'];
// Deliberately scoped to published, ordinary Event 1 windows for the first
// batch. Rules for other historical events and exceptional windows are not
// inferred. Registry and PR evidence policies are read, never modified.
const POLICIES=Object.freeze({
 'ch7s2-playstation-clix-cup-br':{season:'S40',event:'S40_PlayStationCupClix',series:'playstation-cup',team:'solo',format:'qualifier',cutoff:100,cap:11,regions:oldRegions,source:ROOT+'playstation-clix-cup-official-rules',registry:'pr',from:'2026-04-30',to:'2026-05-03'},
 'ch7s4-reload-zero-build-duos-cash-cup':{season:'S42',event:'S42_ReloadCashCup_DuosZB',series:'cash-cup',team:'duo',format:'event',cutoff:20,cap:12,regions:oldRegions,source:ROOT+'fortnite-zero-build-reload-cash-cups-chapter-7-season-4-official-rules',registry:'pr',from:'2026-08-30',to:'2026-09-01'},
 'ch8s1-trios-cash-cup':{season:'S44',event:'S44_TriosCashCup',series:'cash-cup',team:'trio',format:'event',cutoff:33,cap:11,regions:newRegions,source:ROOT+'fortnite-trios-cash-cups-fortnite-infinite-season-1-official-rules',registry:'official',from:'2026-12-05',to:'2026-12-14'},
 'ch8s1-reload-zero-build-duos-cash-cup':{season:'S44',event:'S44_ReloadZBDuosCashCup',series:'cash-cup',team:'duo',format:'event',cutoff:20,cap:12,regions:newRegions,source:ROOT+'fortnite-zero-build-reload-cash-cups-fortnite-infinite-season-1-official-rules',registry:'official',from:'2026-12-05',to:'2026-12-14'}
});
function rulePath(source){
 try{const u=new URL(source);return u.origin==='https://www.fortnite.com'&&!u.username&&!u.password&&!u.hash?u.origin+u.pathname.replace(/\/$/,''):null}catch{return null}
}
function ruleMatches(master,p,r){
 if(p.registry==='official'){
  const hits=master.rules.filter(x=>x.id===r.tournamentId);
  if(hits.length!==1)return false;
  const v=hits[0];
  return v.seasonId===p.season&&v.series===p.series&&v.team===p.team&&
   v.eventIds?.length===1&&v.eventIds[0]===p.event&&v.advance?.[r.region]===p.cutoff&&
   v.matchCaps?.['予選']===p.cap&&rulePath(v.source)===p.source;
 }
 const v=master.aotPrEvidence?.policies?.[r.tournamentId];
 return v?.season===p.season&&v.advance?.[r.region]===p.cutoff&&rulePath(v.source)===p.source;
}
function plan(snapshot,master){
 if(!Array.isArray(master?.rules))throw Error('Invalid qualification rule master');
 // Re-run the Phase 1 gate directly from the same trusted snapshot. Never
 // consume a user-provided "ready" flag or a previous report.
 const evidence=inventory(snapshot,master.rules);
 const byId=new Map(snapshot.data.results.map(r=>[r.id,r]));
 const windows=new Map(snapshot.windows.map(w=>[w.key,w]));
 const proposals=[],holds=[],counts={qualified:0,eliminated:0};
 for(const e of evidence.entries){
  const r=byId.get(e.id),p=POLICIES[e.tournamentId];
  const hold=reason=>holds.push({id:e.id,seasonId:e.seasonId,tournamentId:e.tournamentId,region:e.region,reason});
  if(!p){hold('rule-not-in-initial-batch');continue}
  const label=p.format==='qualifier'?'Qualifier':'Event 1 · Round 1';
  if(r.round!==label+' / 参加確認'){hold('not-supported-qualifier-window');continue}
  if(r.seasonId!==p.season||!p.regions.includes(r.region)||r.date<p.from||r.date>p.to){
   hold('rule-scope-mismatch');continue;
  }
  if(!ruleMatches(master,p,r)){hold('rule-registry-mismatch');continue}
  if(e.status!=='evidence-ready'){hold(e.reason);continue}
  const w=windows.get(e.windowKey);
  const windowId=p.event+(p.format==='qualifier'?'_Qualifier_':'_Event1Round1_')+r.region;
  const expected='https://www.fortnite.com/competitive/events/'+p.event+'/?region='+r.region+'&round='+windowId;
  if(!w||w.series!==p.series||w.eventId!==p.event||w.windowId!==windowId||r.source!==expected||
    w.dateJst!==r.date||w.tournamentId!==r.tournamentId||r.matches>p.cap){
   hold('qualifier-window-or-match-cap-mismatch');continue;
  }
  // Require a mature continuous prefix that crosses the qualifying cutoff,
  // or the complete board. A cutoff stop marker alone is not proof.
  if(!coversRankBoundary(e.coverage,p.cutoff)){hold('qualifier-boundary-unproven');continue}
  // Detect direct contradictions: same team listed in the corresponding
  // final despite an out-of-cutoff rank, including alternate player labels.
  // Any uncertainty about actual qualification remains a separate review.
  const result=r.rank<=p.cutoff?'qualified':'eliminated';
  if(result==='eliminated'){
   const roster=r.players||[r.player];
   const finalWindow=p.event+(p.format==='qualifier'?'_Final_':'_Event1Round2_')+r.region;
   const finalSource='https://www.fortnite.com/competitive/events/'+p.event+'/?region='+r.region+'&round='+finalWindow;
   const finalConflict=snapshot.data.results.some(x=>x.id!==r.id&&x.tournamentId===r.tournamentId&&x.region===r.region&&
    x.source===finalSource&&((x.players||[x.player]).some(n=>roster.includes(n))||
      (Array.isArray(x.teamAccountIds)&&Array.isArray(r.teamAccountIds)&&x.teamAccountIds.some(id=>r.teamAccountIds.includes(id)))));
   if(finalConflict){hold('contradictory-final-record');continue}
  }
  counts[result]++;
  proposals.push({id:r.id,player:r.player,date:r.date,region:r.region,tournamentId:r.tournamentId,
   rank:r.rank,cutoff:p.cutoff,source:r.source,ruleSource:p.source,ruleSha256:hash(p),result,
   before:{kind:r.kind,round:r.round,prize:r.prize},
   suggested:{kind:'予選',round:label+' / '+(result==='qualified'?'予選突破':'予選敗退'),prize:0},
   recordSha256:e.recordSha256,approvalSha256:e.approvalSha256,proofSha256:e.proofSha256,
   coverage:e.coverage});
 }
 if(proposals.length+holds.length!==evidence.total)throw Error('Incomplete qualification inventory');
 return {version:1,mode:'preview-only',total:evidence.total,proposed:proposals.length,counts,proposals,holds,
   changesAuthorized:0,additionalProviderRequests:0,rankingImpactVerified:false};
}
module.exports={plan,POLICIES};
