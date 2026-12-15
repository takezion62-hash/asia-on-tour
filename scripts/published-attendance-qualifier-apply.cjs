'use strict';
// Phase 2B: explicit, replayable zero-cash qualifier corrections.
// The first publication batch is limited to eliminated qualifiers. Keep the
// original approval ledger intact and never infer a cash or cosmetic award.
const crypto=require('node:crypto');
const {plan}=require('./published-attendance-qualifier-preview.cjs');
const {sourceWindow}=require('./review-recovery-priority.cjs');
const PR=require('../aot-pr.js');
const HISTORY='published-attendance-qualifier-history.json';
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const roster=r=>Array.isArray(r.players)?r.players:[r.player];
function correction(row,p){
 if(p.result!=='eliminated'||p.suggested.kind!=='予選'||p.suggested.prize!==0||
    row.kind!=='参加確認'||row.prize!==null||row.rank<=p.cutoff||
    row.reported===true||row.partial===true||row.participationOnly===true||
    row.teamPrize!==undefined||row.prizePerPlayer!==undefined)return null;
 return {...row,...p.suggested,qualification:'outside-cutoff',status:'通過圏外',
  note:(typeof row.note==='string'&&row.note.trim()?row.note.trim()+' ':'')+
   '公式規則の地域別通過枠は上位'+p.cutoff+'。成熟済み連続順位表の'+row.rank+
   '位を照合し予選通過圏外・予選現金賞金$0に訂正。決勝出場・コスメ報酬は別途確認。規則: '+p.ruleSource};
}
function frozenScans(snapshot,id){
 const scans={};
 for(const [name,doc] of Object.entries(snapshot.scans)){
  for(const [key,cp] of Object.entries(doc.windows||{})){
   const hits=(cp.proposals||[]).filter(x=>x.id===id);
   if(!hits.length)continue;
   if(hits.length!==1||scans[name])return null;
   const {proposals,...metadata}=cp;
   // Only fields consumed by the coverage verifier and exact saved candidate.
   const fields=['rankingOrderValid','nextPage','pages','totalPages','lastSeenRank','complete','lastSuccessAt','lastErrorCode','lastError','retryAfter','emptyAttempts','epicIdsRetained'];
   scans[name]={windows:{[key]:{...Object.fromEntries(fields.filter(k=>Object.hasOwn(metadata,k)).map(k=>[k,metadata[k]])),proposals:hits}}};
  }
 }
 return Object.keys(scans).length?scans:null;
}
function replay(h,entry,context,master){
 try{
  const before=h.beforeRow,now=Date.parse(h.approvedAt);
  if(!before||!Number.isFinite(now)||h.id!==before.id||h.beforeSha256!==hash(before)||
   h.approvalSha256!==hash(entry)||h.proofSha256!==hash(h.proof)||
   entry.policy!=='attendance-only'||entry.decision!=='published'||entry.id!==h.id||
   entry.recordId!==h.id||entry.source!==before.source)return null;
  const rows=context.results.map(r=>r.id===h.id?before:r);
  if(rows.filter(r=>r.id===h.id).length!==1)return null;
  const windows=require('./published-attendance-windows.cjs').buildWindows([before],context.tournaments.catalog,
   context.sessions(before.date.slice(0,7)));
  if(windows.length!==1||!equal(windows[0],h.proof.window))return null;
  const snapshot={data:{results:rows,players:context.players,tournaments:context.tournaments,
    verifiedAccounts:context.verifiedAccounts},scans:h.proof.scans,windows,
   ledger:{entries:[entry]},reviewedIds:[],otherQueue:[],now};
  const p=plan(snapshot,master).proposals.find(x=>x.id===h.id);
  if(!p||p.ruleSha256!==h.ruleSha256||p.proofSha256!==h.candidateProofSha256)return null;
  const after=correction(before,p);
  return after&&hash(after)===h.afterSha256?after:null;
 }catch{return null}
}
function verifyPromotion(row,entry,context,master,history){
 if(history?.version!==1||!Array.isArray(history.entries))return false;
 const hits=history.entries.filter(h=>h.id===row.id);
 return hits.length===1&&equal(replay(hits[0],entry,context,master),row);
}
// Compare actual scoring, not just stage weights. The first batch must not
// change any player's PR points, appearance counts, cash or advancement
// bonuses. Explicit failures may change the documented denominator/status.
function rankGuard(before,after,tournaments){
 const catalog=new Map(tournaments.catalog.map(t=>[t.id,t]));
 const opts={names:roster,classify:r=>catalog.get(r.tournamentId)||{}};
 const affected=new Set(before.filter((r,i)=>r!==after[i]).map(r=>r.region));
 const fields=['score','attendance','placement','eliminations','bonus','qualificationBonus','qualificationCount','appearances'];
 const changed=new Set(),names=new Set(),regions=['all',...affected];
 for(const region of regions){
  const a=PR.calculate(before,{...opts,region}),b=PR.calculate(after,{...opts,region});
  for(const name of new Set([...a.byName.keys(),...b.byName.keys()])){
   names.add(name);
   const x=a.byName.get(name),y=b.byName.get(name);
   if(!x||!y||fields.some(k=>Math.abs((x[k]??0)-(y[k]??0))>1e-7))changed.add(name);
  }
 }
 return {ok:changed.size===0,changedPlayers:[...changed],playersCompared:names.size,regions,version:PR.VERSION};
}
function prepare(snapshot,master,history,context){
 if(history?.version!==1||!Array.isArray(history.entries))throw Error('Invalid qualifier correction history');
 const seen=new Set(history.entries.map(h=>h.id));
 if(seen.size!==history.entries.length)throw Error('Duplicate qualifier correction history');
 const preview=plan(snapshot,master),byId=new Map(snapshot.data.results.map(r=>[r.id,r])),
  changes=[],held=[],replacements=new Map();
 const ledger=new Map(snapshot.ledger.entries.map(e=>[e.recordId,e]));
 for(const p of preview.proposals){
  const row=byId.get(p.id),entry=ledger.get(p.id),next=correction(row,p);
  if(!next||seen.has(p.id)||!entry||entry.policy!=='attendance-only'||entry.id!==p.id||
     entry.decision!=='published'||entry.source!==row.source||hash(entry)!==p.approvalSha256){
   held.push({id:p.id,reason:'outside-initial-apply-policy'});continue;
  }
  const scans=frozenScans(snapshot,p.id),wins=snapshot.windows.filter(w=>w.key===sourceWindow(row));
  if(!scans||wins.length!==1){held.push({id:p.id,reason:'proof-not-freezable'});continue}
  const proof={scans,window:wins[0]};
  const h={id:p.id,beforeRow:row,beforeSha256:hash(row),afterSha256:hash(next),
   approvalSha256:hash(entry),ruleSha256:p.ruleSha256,candidateProofSha256:p.proofSha256,
   proof,proofSha256:hash(proof),approvedAt:new Date(snapshot.now).toISOString()};
  if(!equal(replay(h,entry,context,master),next)){
   held.push({id:p.id,reason:'immutable-replay-failed'});continue;
  }
  replacements.set(p.id,next);changes.push(h);
 }
 const results=snapshot.data.results.map(r=>replacements.get(r.id)||r);
 const ranking=rankGuard(snapshot.data.results,results,snapshot.data.tournaments);
 if(!ranking.ok){
  return {results:snapshot.data.results,changes:[],history,ranking,held:[...held,...changes.map(h=>({id:h.id,reason:'ranking-impact-review-required'}))]};
 }
 if(results.length!==snapshot.data.results.length||results.some((r,i)=>r.id!==snapshot.data.results[i].id))
  throw Error('Qualifier correction changed canonical ID order');
 return {results,changes,held,ranking,history:{version:1,entries:[...changes,...history.entries]}};
}
function verifyAll(history,ledger,context,master){
 if(history?.version!==1||!Array.isArray(history.entries))throw Error('Invalid qualifier correction history');
 const ids=new Set(),rows=new Map(context.results.map(r=>[r.id,r]));
 for(const h of history.entries){
  const r=rows.get(h.id),entries=ledger.entries.filter(e=>e.recordId===h.id);
  if(ids.has(h.id)||!r||entries.length!==1||!verifyPromotion(r,entries[0],context,master,history))
   throw Error('Invalid qualifier correction audit '+h.id);
  ids.add(h.id);
 }
 return ids.size;
}
module.exports={HISTORY,prepare,verifyPromotion,verifyAll,rankGuard,correction,frozenScans};
