'use strict';
// Locked seven S33 NAW PlayStation final rows, from full mature saved provider pages.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY="verified-s33-naw-ps-seven-20261207",AT='2026-12-07T09:41:52Z';
const SPECS=[
  {
    "event": "S33_PlaystationCup",
    "w": "S33_PlaystationCupFinal_NAW",
    "region": "NAW",
    "date": "2024-12-09",
    "round": "ラウンド詳細未確認",
    "season": "S33",
    "tour": "ch6s1-playstation-cup",
    "cap": 100,
    "n": 7,
    "key": "epicgames_S33_PlaystationCup_NAW/S33_PlaystationCupFinal_NAW",
    "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
    "rule": "https://www.fortnite.com/news/playstation-cup-chapter-6-season-1-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S33_PlaystationCup_NAW?window=S33_PlaystationCupFinal_NAW"
  }
];
const PROOF=[
  {
    "account": "2afccdfc1f6a402aa5d3a5024332d8ef",
    "row": {
      "id": "auto-s33-05dc8b20ff25",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "めいる",
      "playerRaw": "ＭGApusheensyaaz",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 35,
      "points": 113,
      "kills": 6,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "2afccdfc1f6a402aa5d3a5024332d8ef"
      ]
    }
  },
  {
    "account": "c47247e8accd4555b63589ba77751afe",
    "row": {
      "id": "auto-s33-c11b566b934a",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "seek",
      "playerRaw": "REL KID SEEK",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 50,
      "points": 86,
      "kills": 4,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "c47247e8accd4555b63589ba77751afe"
      ]
    }
  },
  {
    "account": "765aceaeb41b44f79d8bdd28fa6f6367",
    "row": {
      "id": "auto-s33-5f1243549017",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "ろみぃ",
      "playerRaw": "INNMU Reo",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 52,
      "points": 76,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "765aceaeb41b44f79d8bdd28fa6f6367"
      ]
    }
  },
  {
    "account": "801068c3cddd4d658d568722a9d253e4",
    "row": {
      "id": "auto-s33-ec15c92a86a4",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "なずな",
      "playerRaw": "TsV なずねぎ",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 59,
      "points": 66,
      "kills": 4,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "801068c3cddd4d658d568722a9d253e4"
      ]
    }
  },
  {
    "account": "bc21e86cc3cf4761a52906a8e4fd910b",
    "row": {
      "id": "auto-s33-2f05edcd0eaf",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "3peace",
      "playerRaw": "NEXUS 3peace",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 65,
      "points": 55,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "bc21e86cc3cf4761a52906a8e4fd910b"
      ]
    }
  },
  {
    "account": "facede25f8fd4f47be4decb0796abd33",
    "row": {
      "id": "auto-s33-c8d3be5e3815",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "モバイル勢のまかろん",
      "playerRaw": "BRN 916GonLuck",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 71,
      "points": 45,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "facede25f8fd4f47be4decb0796abd33"
      ]
    }
  },
  {
    "account": "b8ee0fe8a5744c3ca37bb746388064ec",
    "row": {
      "id": "auto-s33-065015215ea5",
      "date": "2024-12-09",
      "region": "NAW",
      "player": "ふぃる",
      "playerRaw": "Halika na諦めちゃだめだ",
      "event": "PlayStation Cup",
      "round": "単一開催枠 / 参加確認",
      "rank": 77,
      "points": 35,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "参加確認",
      "matches": 6,
      "seasonId": "S33",
      "chapter": 6,
      "season": 1,
      "tournamentId": "ch6s1-playstation-cup",
      "source": "https://www.fortnite.com/competitive/events/S33_PlaystationCup/?region=NAW&round=S33_PlaystationCupFinal_NAW",
      "verified": true,
      "note": "参加データのみ自動照合。通過・賞金・スキン報酬の確定情報なし。",
      "reviewOnly": true,
      "teamAccountIds": [
        "b8ee0fe8a5744c3ca37bb746388064ec"
      ]
    }
  }
];
const must=(ok,msg)=>{if(!ok)throw Error('S33_NAW_PS_SEVEN '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
const group=p=>SPECS.find(g=>g.source===p.row.source);
function proofValid(p){
 const s=p.row,g=group(p);
 return !!g&&/^[0-9a-f]{32}$/.test(p.account)&&s.id==='auto-'+g.season.toLowerCase()+'-'+hash([g.event+'/'+g.w,[p.account]]).slice(0,12)&&
 s.date===g.date&&s.region===g.region&&s.seasonId===g.season&&s.chapter===6&&s.season===1&&s.tournamentId===g.tour&&
 s.kind==='参加確認'&&s.round==='単一開催枠 / 参加確認'&&s.verified===true&&s.prize===null&&s.reviewOnly===true&&s.teamAccountIds?.length===1&&s.teamAccountIds[0]===p.account&&
 Number.isSafeInteger(s.rank)&&s.rank>=1&&s.rank<=g.cap&&[s.points,s.kills,s.vrs,s.matches].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 s.matches>=1&&s.matches<=6&&s.vrs<=s.matches&&s.rank>=35;
}
function project(p){
 const {reviewReason,reviewOnly,...r}=p.row,g=group(p);
 const prize=r.rank<=40?500:0;
 return {...r,kind:'賞金決勝',round:'Final / 賞金決勝',prize,note:'保存済みの成熟した全順位表・本人Epic ID・公式NAW決勝順位別賞金を照合。規則上の賞金
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:group(p).rule,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature full saved ranking; official NAW Finals 6th–40th $500, 41st onward $0. Actual payment not verified.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===group(p).rule&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===7&&new Set(PROOF.map(p=>p.row.id)).size===7&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===0,'locked proof');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const accounts=linkedAccounts({results:db.results,players:db.players}).accounts;
 const cash=rs=>rs.reduce((n,r)=>n+Math.round((r.prize||0)*100),0);
 const personal=rs=>rs.reduce((n,r)=>n+personalCents(r)*roster(r).length,0);
 const before=db.results.length,oldCash=cash(db.results),oldPersonal=personal(db.results);
 const added=[],present=[],held=[],remove=new Set();
 for(const p of PROOF){
  const s=p.row,g=group(p),KEY=g.key,RULE=g.rule,old=db.results.filter(r=>r.id===s.id);
  const catalog=db.tournaments.catalog.find(t=>t.id===g.tour);
  must(catalog?.team==='solo'&&catalog.seasonId===g.season&&catalog.sourceEventIds.includes(g.event),'catalog mismatch');
  const slots=read('calendar-history/'+g.date.slice(0,7)+'.json').sessions.filter(x=>x.id===KEY&&x.sourceWindowId===g.w&&x.eventId===g.event&&x.region===g.region&&x.tournamentId===g.tour&&x.seasonId===g.season&&x.dateJst===g.date&&x.stage==='単一ラウンド'&&x.round===g.round&&x.url===g.source);
  must(slots.length===1&&Date.parse(slots[0].endUtc)-Date.parse(slots[0].startUtc)===10800000,'calendar mismatch');
  const slot=slots[0],win={...slot,key:KEY,windowId:g.w,end:Date.parse(slot.endUtc),kind:'参加確認',round:s.round};
  must(old.length<=1,'duplicate result '+s.id);
  const pending=db.reviews.history.proposals.filter(x=>x.id===s.id);
  if(old.length){
   const entries=db.ledger.entries.filter(e=>e.recordId===s.id);
   if(entries.length!==1||!validRow(old[0],entries[0])){held.push({id:s.id,reason:'already published by another policy; do not overwrite'});continue}
   if(pending.length){must(pending.length===1&&sameScannedCandidate(pending[0],s),'stale pending changed');remove.add(s.id)}
   present.push(s.id);continue;
  }
  if(pending.length!==1||!sameScannedCandidate(pending[0],s)){held.push({id:s.id,reason:'pending evidence missing or changed'});continue}
  must(!db.ledger.entries.some(e=>e.recordId===s.id||e.id===s.id)&&!reviewed.entries.some(e=>e.id===s.id),'orphan approval '+s.id);
  const cp=db.scans.history.windows[KEY];
  if(!cp||leaderboardCoverage(s,win,cp).kind!=='full'||cp.epicIdsRetained!==true||!candidateObserved(s,cp,{unique:true})||
     !identityProof(s,win,accounts,'solo')||accounts.filter(a=>a.player===s.player&&a.confirmed===true&&a.epicAccountId===p.account).length!==1){
   held.push({id:s.id,reason:'original mature rank or exact Epic ID unavailable'});continue;
  }
  validateOriginal(s,cp,slot,catalog,db.players);
  const other=Object.entries(db.scans.history.windows).some(([key,c])=>key!==KEY&&c.proposals?.some(x=>x.id===s.id));
  const conflictingAuto=Object.entries(db.scans.auto.windows||{}).some(([key,c])=>c.proposals?.some(x=>x.id===s.id&&(key!==KEY||!sameScannedCandidate(x,s))));
  if(other||conflictingAuto||db.reviews.auto.proposals.some(x=>x.id===s.id)||db.results.some(x=>collision(x,s,db.players.confirmedAliases||{})||collision(x,project(p),db.players.confirmedAliases||{})||(x.date===s.date&&x.region===s.region&&x.tournamentId===s.tournamentId&&x.rank===s.rank&&x.kind==='賞金決勝'))){
   held.push({id:s.id,reason:'possible duplicate/collision'});continue;
  }
  const r=project(p),e=approval(p,r);must(validRow(r,e),'invalid projection');
  db.results.push(r);db.ledger.entries.push(e);reviewed.entries.push({id:s.id,decision:'published',recordId:s.id,policy:POLICY,source:s.source,rule:RULE,reviewedAt:AT});
  added.push(r);remove.add(s.id);
 }
 const delta=added.reduce((n,r)=>n+r.prize*100,0);
 must(added.length+present.length+held.length===7&&db.results.length===before+added.length&&[0,50000].includes(delta)&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'S33 NAW PlayStation Cup決勝7件',description:'公式順位賞金・保存済み全順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S33_NAW_PS_SEVEN '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
+prize+'（受領済みかは未確認）。規則: '+g.rule+' Tracker: '+g.tracker};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:group(p).rule,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature contiguous saved ranking; official Round 2 $100 per VR; zero VR and points. No claim of full leaderboard.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===group(p).rule&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===36&&new Set(PROOF.map(p=>p.row.id)).size===36&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===0,'locked proof');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const accounts=linkedAccounts({results:db.results,players:db.players}).accounts;
 const cash=rs=>rs.reduce((n,r)=>n+Math.round((r.prize||0)*100),0);
 const personal=rs=>rs.reduce((n,r)=>n+personalCents(r)*roster(r).length,0);
 const before=db.results.length,oldCash=cash(db.results),oldPersonal=personal(db.results);
 const added=[],present=[],held=[],remove=new Set();
 for(const p of PROOF){
  const s=p.row,g=group(p),KEY=g.key,RULE=g.rule,old=db.results.filter(r=>r.id===s.id);
  const catalog=db.tournaments.catalog.find(t=>t.id===g.tour);
  must(catalog?.team==='solo'&&catalog.seasonId===g.season&&catalog.sourceEventIds.includes(g.event),'catalog mismatch');
  const slots=read('calendar-history/'+g.date.slice(0,7)+'.json').sessions.filter(x=>x.id===KEY&&x.sourceWindowId===g.w&&x.eventId===g.event&&x.region===g.region&&x.tournamentId===g.tour&&x.seasonId===g.season&&x.dateJst===g.date&&x.stage==='決勝'&&x.round===g.round&&x.url===g.source);
  must(slots.length===1&&Date.parse(slots[0].endUtc)-Date.parse(slots[0].startUtc)===3600000,'calendar mismatch');
  const slot=slots[0],win={...slot,key:KEY,windowId:g.w,end:Date.parse(slot.endUtc),kind:'賞金決勝',round:s.round};
  must(old.length<=1,'duplicate result '+s.id);
  const pending=db.reviews.history.proposals.filter(x=>x.id===s.id);
  if(old.length){
   const entries=db.ledger.entries.filter(e=>e.recordId===s.id);
   if(entries.length!==1||!validRow(old[0],entries[0])){held.push({id:s.id,reason:'already published by another policy; do not overwrite'});continue}
   if(pending.length){must(pending.length===1&&sameScannedCandidate(pending[0],s),'stale pending changed');remove.add(s.id)}
   present.push(s.id);continue;
  }
  if(pending.length!==1||!sameScannedCandidate(pending[0],s)){held.push({id:s.id,reason:'pending evidence missing or changed'});continue}
  must(!db.ledger.entries.some(e=>e.recordId===s.id||e.id===s.id)&&!reviewed.entries.some(e=>e.id===s.id),'orphan approval '+s.id);
  const cp=db.scans.history.windows[KEY];
  if(!cp||!['partial','full','cutoff-complete'].includes(leaderboardCoverage(s,win,cp).kind)||
     leaderboardCoverage(s,win,cp).kind==='cutoff-complete'||!candidateObserved(s,cp,{unique:true})||
     !identityProof(s,win,accounts,'solo')||accounts.filter(a=>a.player===s.player&&a.confirmed===true&&a.epicAccountId===p.account).length!==1){
   held.push({id:s.id,reason:'original mature rank or exact Epic ID unavailable'});continue;
  }
  validateOriginal(s,cp,slot,catalog,db.players);
  const other=Object.entries(db.scans.history.windows).some(([key,c])=>key!==KEY&&c.proposals?.some(x=>x.id===s.id));
  const conflictingAuto=Object.entries(db.scans.auto.windows||{}).some(([key,c])=>c.proposals?.some(x=>x.id===s.id&&(key!==KEY||!sameScannedCandidate(x,s))));
  if(other||conflictingAuto||db.reviews.auto.proposals.some(x=>x.id===s.id)||db.results.some(x=>collision(x,s,db.players.confirmedAliases||{}))){
   held.push({id:s.id,reason:'possible duplicate/collision'});continue;
  }
  const r=project(p),e=approval(p,r);must(validRow(r,e),'invalid projection');
  db.results.push(r);db.ledger.entries.push(e);reviewed.entries.push({id:s.id,decision:'published',recordId:s.id,policy:POLICY,source:s.source,rule:RULE,reviewedAt:AT});
  added.push(r);remove.add(s.id);
 }
 const delta=added.reduce((n,r)=>n+r.prize*100,0);
 must(added.length+present.length+held.length===36&&db.results.length===before+added.length&&delta===0&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'S40/S41 ME・OCE 4開催枠の決勝戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S33_NAW_PS_SEVEN '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
