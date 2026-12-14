'use strict';
// Phase 1: evidence inventory for already-published attendance, including
// ledger-protected rows. Read-only; never authorizes a change or a reward.
const crypto=require('node:crypto');
const {sourceWindow}=require('./review-recovery-priority.cjs');
const {checkpointIndex}=require('./review-batch-index.cjs');
const {leaderboardCoverage}=require('./verified-partial-page.cjs');
const {collision,collisionKey}=require('./manual-approval-core.cjs');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const roster=r=>Array.isArray(r.players)?r.players:[r.player];
const stage=r=>String(r.round||'').split(' / ')[0];
const fields=['id','date','region','player','event','rank','points','kills','vrs','matches','seasonId','tournamentId','source','verified'];
function exactFacts(a,b){
 return !!b&&fields.every(k=>eq(a[k],b[k]))&&eq(roster(a),roster(b))&&stage(a)===stage(b);
}
function append(map,k,v){if(!map.has(k))map.set(k,[]);map.get(k).push(v)}
function officialRule(rule,row,win){
 if(!rule||rule.id!==row.tournamentId||rule.seasonId!==row.seasonId||
    rule.series!==win.series||!rule.eventIds?.includes(win.eventId))return false;
 try{const u=new URL(rule.source);return u.origin==='https://www.fortnite.com'&&!u.username&&!u.password&&!u.hash}
 catch{return false}
}
function inventory(snapshot,rules){
 const {data,scans,windows,ledger,reviewedIds,otherQueue=[],now}=snapshot;
 if(!Array.isArray(data?.results)||!Array.isArray(data?.verifiedAccounts)||!Array.isArray(windows)||
    !Array.isArray(ledger?.entries)||!Array.isArray(reviewedIds)||!Array.isArray(otherQueue)||
    !Array.isArray(rules)||!scans||!Number.isFinite(now))throw Error('Attendance inventory incomplete inputs');
 const rows=data.results,aliases=data.players?.confirmedAliases,ids=new Map(),buckets=new Map(),ledgerById=new Map(),
  wins=new Map(),accounts=new Map(),accountsByName=new Map(),ruleById=new Map(),queue=new Map();
 const protectedSet=new Set(reviewedIds);
 for(const r of rows){append(ids,r.id,r);append(buckets,collisionKey(r,aliases),r)}
 for(const e of ledger.entries){for(const id of new Set([e.id,e.recordId]))if(id)append(ledgerById,id,e)}
 for(const w of windows)append(wins,w.key,w);
 for(const a of data.verifiedAccounts){if(a.confirmed===true){append(accounts,a.epicAccountId,a);append(accountsByName,a.player,a)}}
 for(const r of rules)append(ruleById,r.id,r);
 for(const q of otherQueue)append(queue,q.id,q);
 const index=checkpointIndex(scans);
 const entries=[];
 for(const r of rows.filter(x=>x.kind==='参加確認')){
  const approvals=ledgerById.get(r.id)||[];
  const entry=approvals.length===1?approvals[0]:null;
  const base={id:r.id,seasonId:r.seasonId,tournamentId:r.tournamentId,region:r.region,
   round:r.round,ledgerPolicy:entry?.policy??null,protected:approvals.length>0||protectedSet.has(r.id)};
  const hold=reason=>entries.push({...base,status:'held',reason});
  if(ids.get(r.id).length!==1||r.verified!==true||r.reviewOnly===true||
     ![null,0].includes(r.prize)||!int(r.rank)||r.rank<1||
     !['points','kills','vrs','matches'].every(k=>int(r[k]))||r.matches<1||r.vrs>r.matches){
   hold('invalid-published-record');continue;
  }
  // Preserve immutable approvals. Only the existing attendance-only policy
  // is routed to generic evidence review. Other legacy policies need their own
  // replay verifier; never silently remove their protection.
  if(protectedSet.has(r.id)){hold('prior-review-protected');continue}
  if(approvals.length>1){hold('ambiguous-approval');continue}
  if(entry&&(entry.policy!=='attendance-only'||entry.decision!=='published'||
    entry.id!==r.id||entry.recordId!==r.id||entry.source!==r.source)){
   hold('policy-specific-replay-required');continue;
  }
  const key=sourceWindow(r),matchingWins=wins.get(key)||[];
  if(!key||matchingWins.length!==1){hold('missing-or-ambiguous-window');continue}
  const w=matchingWins[0];
  if(w.tournamentId!==r.tournamentId||w.seasonId!==r.seasonId||w.region!==r.region||
     w.dateJst!==r.date||stage(w)!==stage(r)){hold('window-mismatch');continue}
  if((buckets.get(collisionKey(r,aliases))||[]).some(x=>x.id!==r.id&&collision(x,r,aliases))){
   hold('published-collision');continue;
  }
  const proofs=index.get(r.id)||[];
  if(!proofs.length){hold('missing-checkpoint');continue}
  if(proofs.some(p=>p.key!==key||!exactFacts(r,p.row))){
   hold('conflicting-checkpoint');continue;
  }
  const names=roster(r);
  if(!names.length||names.some(n=>typeof n!=='string'||!n)||new Set(names).size!==names.length){
   hold('invalid-roster');continue;
  }
  const catalog=data.tournaments?.catalog?.filter(t=>t.id===r.tournamentId)||[];
  if(catalog.length!==1||catalog[0].name!==r.event||catalog[0].seasonId!==r.seasonId||
     ({solo:1,duo:2,trio:3,squad:4}[catalog[0].team]!==names.length)){
   hold('catalog-roster-mismatch');continue;
  }
  const expectedId=ids=>'auto-'+r.seasonId.toLowerCase()+'-'+hash([w.eventId+'/'+w.windowId,ids]).slice(0,12);
  const proofIds=p=>{
   if(Array.isArray(p.row.teamAccountIds))return p.row.teamAccountIds;
   // Legacy solo checkpoints may omit the UUID. Require a unique confirmed
   // account whose deterministic candidate ID matches the saved row.
   if(names.length!==1)return null;
   const matches=(accountsByName.get(names[0])||[]).filter(a=>expectedId([a.epicAccountId])===r.id);
   return matches.length===1?[matches[0].epicAccountId]:null;
  };
  const sets=proofs.map(proofIds),team=sets[0];
  if(!Array.isArray(team)||team.length!==names.length||new Set(team).size!==team.length||
     team.some((id,i)=>typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id)||
      (accounts.get(id)||[]).length!==1||accounts.get(id)[0].player!==names[i])||
     expectedId(team)!==r.id||sets.some(s=>!eq(s,team))||
     (r.teamAccountIds!==undefined&&!eq(r.teamAccountIds,team))){
   hold('identity-proof-missing-or-conflicting');continue;
  }
  if((queue.get(r.id)||[]).some(q=>!exactFacts(r,q)||
       (q.teamAccountIds!==undefined&&!eq(q.teamAccountIds,team)))){
   hold('conflicting-queue');continue;
  }
  const covered=proofs.map(p=>({p,coverage:leaderboardCoverage(p.row,w,p.checkpoint,now)}))
    .filter(p=>p.coverage.kind!=='invalid')
    .sort((a,b)=>(b.coverage.kind==='full')-(a.coverage.kind==='full')||
      b.coverage.lastSeenRank-a.coverage.lastSeenRank);
  if(!covered.length){hold('mature-ranking-proof-missing');continue}
  const {p,coverage}=covered[0];
  const matches=ruleById.get(r.tournamentId)||[];
  const rule=matches.length===1&&officialRule(matches[0],r,w)?matches[0]:null;
  // The ready state means evidence can be replayed, not that a particular
  // classification, payout, or qualifying boundary has been proven.
  entries.push({...base,status:'evidence-ready',reason:rule?'rule-registered':'rule-review-required',
   windowKey:key,coverage,ruleSource:rule?.source??null,
   recordSha256:hash(r),approvalSha256:entry?hash(entry):null,
   proofSha256:hash({key,row:p.row,coverage,team,window:w})});
 }
 const counts=Object.create(null),bySeason=Object.create(null);
 for(const e of entries){
  counts[e.reason]=(counts[e.reason]||0)+1;
  const s=bySeason[e.seasonId]??={total:0,ready:0};
  s.total++;if(e.status==='evidence-ready')s.ready++;
 }
 return {version:1,mode:'read-only',total:entries.length,
  evidenceReady:entries.filter(e=>e.status==='evidence-ready').length,
  protected:entries.filter(e=>e.protected).length,counts,bySeason,entries,
  changesAuthorized:0,additionalProviderRequests:0};
}
module.exports={inventory,exactFacts};
