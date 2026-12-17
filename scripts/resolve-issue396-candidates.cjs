'use strict';
// Owner-approved, bounded review of issue #396. Never changes results or awards.
const {candidateObserved,leaderboardCoverage}=require('./verified-partial-page.cjs');
const {sourceWindow}=require('./candidate-triage-core.cjs');
const {isDeepStrictEqual}=require('node:util');
const SCOTT='S43_ScottPilgrimCup';
const RELOAD='S39_ReloadCashVictoryCup_Dec';
const VOID_URL='https://fortnitetracker.com/events/epicgames_S39_ReloadCashVictoryCup_Dec_OCE?window=S39_ReloadCashVictoryCup_Event1Round2_OCE';
const SPECS=Object.freeze({
 'auto-s43-c9a6c9fdac23':{region:'ME',rank:36,existing:'owner-mobile-scott-me-nac-20261129-03',stats:[453,32,1,9],ids:['070c85dc6fa04c6590bbfa309839c9db','5ce51f7c155546fca8fbd8aa296175b2']},
 'auto-s43-f590483da611':{region:'NAW',rank:39,existing:'owner-scott-naw-20261129-r39',stats:[461,52,3,10],ids:['288db70fbb014304bf6be172b8c0ef34','cafc613fd4ba4b7c9b43c5acd743b576']},
 'auto-s39-278d26d6abb4':{region:'OCE',rank:644},
 'auto-s39-41b5c09c5979':{region:'OCE',rank:443},
 'auto-s39-4782c773dfc8':{region:'OCE',rank:205},
 'auto-s39-8cf1ec947954':{region:'OCE',rank:176}
});
const fields=['points','kills','vrs','matches'];
const scopes=['auto','history'];
const check=(ok,message)=>{if(!ok)throw Error(message)};
function verify(db,id,spec,rows,now){
 const cosmetic=!!spec.existing,region=spec.region,event=cosmetic?SCOTT:RELOAD;
 const date=cosmetic?'2026-11-26':'2025-12-05',season=cosmetic?'S43':'S39';
 const tournament=cosmetic?'ch7s5-scott-pilgrim-cup-battle-royale':'ch7s1-reload-duos-victory';
 const window=cosmetic?event+'_'+region:'S39_ReloadCashVictoryCup_Event1Round1_OCE';
 const key='epicgames_'+event+'_'+region+'/'+window;
 const source='https://www.fortnite.com/competitive/events/'+event+'/?region='+region+'&round='+window;
 const cat=db.tournaments.catalog.filter(x=>x.id===tournament);
 check(cat.length===1&&cat[0].team==='duo'&&cat[0].seasonId===season&&cat[0].sourceEventIds.includes(event),'catalog mismatch');
 const sessions=(db.calendar[date.slice(0,7)]||[]).filter(s=>s.sourceWindowId===window&&s.eventId===event&&s.region===region&&s.dateJst===date&&s.tournamentId===tournament&&s.seasonId===season&&s.url===source);
 check(sessions.length===1,'calendar mismatch');
 const session=sessions[0],end=Date.parse(session.endUtc);
 check(Number.isFinite(end)&&Date.parse(session.startUtc)<end,'invalid schedule');
 check(!db.results.some(x=>x.id===id)&&!db.ledger.entries.some(x=>x.id===id),'already published or approved by candidate ID');
 check(rows.length===new Set(rows.map(x=>x.scope)).size,'duplicate queue IDs');
 const first=rows[0].row;
 for(const {scope,row} of rows){
  check(row.id===id&&row.verified===true&&row.date===date&&row.region===region&&row.seasonId===season&&row.tournamentId===tournament&&row.event===cat[0].name&&row.source===source&&sourceWindow(row)===key&&row.rank===spec.rank,'candidate identity/window/rank mismatch');
  check(row.player===first.player&&fields.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0&&row[k]===first[k])&&row.matches>0&&row.vrs<=row.matches,'candidate score conflict');
  check(isDeepStrictEqual(row.teamAccountIds,first.teamAccountIds),'candidate account conflict');
  const cp=db.scans[scope].windows[key];
  check(candidateObserved(row,cp,{unique:true})&&leaderboardCoverage(row,{end},cp,now).kind!=='invalid','saved mature leaderboard mismatch');
  if(cosmetic){
   check(row.kind==='参加確認'&&row.reviewOnly===true&&row.prize===null&&row.round==='単一開催枠 / 参加確認','cosmetic candidate type mismatch');
   check(isDeepStrictEqual(row.teamAccountIds,spec.ids)&&isDeepStrictEqual(fields.map(k=>row[k]),spec.stats),'original roster/score mismatch');
  }else check(row.kind==='予選'&&row.round==='Event 1 · Round 1 / 予選'&&row.prize===0,'voided qualifier type mismatch');
 }
 // Check all stored versions, including a feed with no pending row.
 for(const scope of scopes){
  for(const [k,cp] of Object.entries(db.scans[scope].windows)){
   const matches=(cp.proposals||[]).filter(x=>x.id===id);
   if(!matches.length)continue;
   check(k===key&&matches.length===1&&matches[0].rank===first.rank&&matches[0].player===first.player&&fields.every(f=>matches[0][f]===first[f])&&isDeepStrictEqual(matches[0].teamAccountIds,first.teamAccountIds),'conflicting saved feed');
  }
 }
 if(cosmetic){
  const olds=db.results.filter(x=>x.id===spec.existing);
  check(olds.length===1,'published result missing or not unique');
  const old=olds[0];
  check(old.verified===true&&old.kind==='スキン大会'&&old.prize===0&&old.date===date&&old.region===region&&old.seasonId===season&&old.tournamentId===tournament&&old.event===first.event&&old.player===first.player&&old.rank===spec.rank&&fields.every(k=>old[k]===first[k]),'published record mismatch');
  check(Array.isArray(first.players)&&first.players.length===2&&new Set(first.players).size===2&&first.player===first.players.join(' / ')&&isDeepStrictEqual(old.players,first.players),'published roster mismatch');
  const profiles=first.players.map(n=>{
   const p=(old.profiles||[]).filter(x=>x.name===n);
   check(p.length===1,'profile not unique');
   const u=new URL(p[0].url);
   check(u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&u.searchParams.getAll('id').length===1,'profile source mismatch');
   return u.searchParams.get('id').replace(/-/g,'').toLowerCase();
  });
  check(isDeepStrictEqual(profiles,spec.ids),'published profile IDs mismatch');
  const u=new URL(old.source);
  check(u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname==='/events/epicgames_'+event+'_'+region&&u.searchParams.get('window')===window,'published source mismatch');
  return {id,decision:'already-published',existingId:old.id,source,reviewedAt:new Date(now).toISOString(),evidence:{windowKey:key,teamAccountIds:spec.ids,rank:spec.rank,stats:spec.stats},note:'Issue #396: exact cosmetic record already published; rank, cash and rewards unchanged.'};
 }
 const replacement=(db.calendar['2025-12']||[]).filter(s=>s.eventId===event&&s.region==='OCE'&&s.sourceWindowId==='S39_ReloadCashVictoryCup_Event1Round1_mg_OCE'&&s.dateJst==='2025-12-06'&&s.tournamentId===tournament&&s.seasonId===season&&s.startUtc==='2025-12-06T02:00:00.000Z'&&s.endUtc==='2025-12-06T04:00:00.000Z');
 check(session.startUtc==='2025-12-05T07:00:00.000Z'&&session.endUtc==='2025-12-05T07:20:00.000Z'&&replacement.length===1,'void/replacement window mismatch');
 // Do not silently dismiss a collision with any already published row from the voided session.
 check(!db.results.some(x=>x.date===date&&x.region===region&&x.tournamentId===tournament),'published record in voided window needs manual review');
 return {id,decision:'voided-not-published',event:'2025-12-05 OCE Reload Duos Victory Cup Event 1 Round 1',source,voidEvidence:VOID_URL,reviewedAt:new Date(now).toISOString(),evidence:'Tracker lists the exact 07:00–07:20 UTC session as VOIDED; saved official calendar shows the separate 2025-12-06 replacement. No publication, award or transfer to replacement.'};
}
function planIssue396(db,{now=Date.now()}={}){
 const next={reviews:structuredClone(db.reviews),statuses:structuredClone(db.statuses),reviewed:structuredClone(db.reviewed)},resolved=[],held=[];
 const done=new Set(next.reviewed.entries.map(x=>x.id));
 for(const [id,spec] of Object.entries(SPECS)){
  const rows=scopes.flatMap(scope=>db.reviews[scope].proposals.filter(x=>x.id===id).map(row=>({scope,row})));
  if(!rows.length)continue;
  try{
   check(!done.has(id),'previously reviewed ID still pending');
   const record=verify(db,id,spec,rows,now);
   next.reviewed.entries.push(record);resolved.push(record);
  }catch(e){held.push({id,reason:String(e.message||e)})}
 }
 if(resolved.length){
  const ids=new Set(resolved.map(x=>x.id)),time=new Date(now).toISOString();
  next.reviewed.reviewedAt=time;
  for(const scope of scopes){
   const q=next.reviews[scope],removed=q.proposals.filter(x=>ids.has(x.id));
   if(!removed.length)continue;
   q.proposals=q.proposals.filter(x=>!ids.has(x.id));q.manualReviewedAt=time;
   const s=next.statuses[scope];
   s.found=q.proposals.length;s.manualReviewCandidates=q.proposals.length;s.reviewOnlyCandidates=q.proposals.filter(x=>x.reviewOnly===true).length;
   s.manuallyResolvedDuplicates=(s.manuallyResolvedDuplicates||0)+removed.filter(x=>SPECS[x.id].existing).length;
   s.lastReviewedBatchAt=time;s.message='Issue #396: 既掲載・無効開催枠の確認待ちを'+removed.length+'件整理。戦績・賞金は変更なし。残り'+q.proposals.length+'件。';
  }
 }
 return {resolved,held,next};
}
module.exports={planIssue396,SPECS};
