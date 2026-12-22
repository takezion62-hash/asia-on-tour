'use strict';
// Eight specifically reviewed S30 NAC ZB Solo Round 1 records.
// Original Epic ID hashes and full mature saved scoreboards are required.
// Do not expand the automatic rule or infer a cash award.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,matureFullLeaderboard,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof,legacySoloAccount}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY='verified-s30-nac-eight-20261207';
const RULE='https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-3-official-rules';
const EVENT='S30_SoloZBVictoryCashCup',TOURNAMENT='ch5s3-zb-solo-victory',CUTOFF=5000;
const AT='2026-12-07T04:11:01Z';
const PROOF=[
  {
    "account": "e9e5aea3b0964bc494b228870f06cbb4",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event1Round1_NAC",
    "row": {
      "id": "auto-s30-d6f8573f77e5",
      "date": "2024-06-04",
      "region": "NAC",
      "player": "さえぎと申します",
      "playerRaw": "さえぎてぃんたーぱん",
      "event": "ZB Solo Victory Cup",
      "round": "Event 1 · Round 1 / 予選",
      "rank": 9402,
      "points": 35,
      "kills": 5,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 4,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event1Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "6e8019afc2594664b5e17273c365d316",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-2f5f953cb570",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "とまと",
      "playerRaw": "helix r7chay4",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 4311,
      "points": 106,
      "kills": 7,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 7,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "785d03c5ef7840f7a92357df654adee1",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-2ace8e9ae8d8",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "78123819",
      "playerRaw": "78123819",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 8164,
      "points": 82,
      "kills": 16,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 7,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "14a8951ca9814234aacbd496b88008e3",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-cbaa9e0a9023",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "けーじぇー",
      "playerRaw": "AXIS けーじぇーマンEX",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 8826,
      "points": 79,
      "kills": 5,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 7,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "2512ed089c99409fb69d2cc3de7c35c6",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-f37436103c4b",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "ちからV2",
      "playerRaw": "NEXUS ちからV2ǃ",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 8937,
      "points": 78,
      "kills": 14,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 5,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "0b7c8bade740430b83e63edf333e64cb",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-3ad4d3e76fe5",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "ぷりなの",
      "playerRaw": "dyd シンプル編集のぷりなの",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 9199,
      "points": 77,
      "kills": 7,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 6,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "b5bd955909bf4487b1601c7cd4734c0f",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-386bcf2495e7",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "市原愛弓No.1",
      "playerRaw": "市原愛弓No.1",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 9351,
      "points": 76,
      "kills": 13,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 7,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  },
  {
    "account": "b1c907cc3e7a4891bf99c7155fed87b1",
    "key": "epicgames_S30_SoloZBVictoryCashCup_NAC/S30_SoloZBVictoryCashCup_Event9Round1_NAC",
    "row": {
      "id": "auto-s30-9994f0e104e1",
      "date": "2024-08-13",
      "region": "NAC",
      "player": "R10 ⒶⓁⓅⒽⒶ",
      "playerRaw": "R10 ⒶⓁⓅⒽⒶ",
      "event": "ZB Solo Victory Cup",
      "round": "Event 9 · Round 1 / 予選",
      "rank": 9623,
      "points": 75,
      "kills": 7,
      "vrs": 0,
      "prize": 0,
      "kind": "予選",
      "matches": 7,
      "seasonId": "S30",
      "chapter": 5,
      "season": 3,
      "tournamentId": "ch5s3-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S30_SoloZBVictoryCashCup/?region=NAC&round=S30_SoloZBVictoryCashCup_Event9Round1_NAC",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。"
    }
  }
];
const must=(ok,msg)=>{if(!ok)throw Error('S30_NAC_EIGHT '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
function expectedWindow(s){
 const eventNo=s.date==='2024-06-04'?1:s.date==='2024-08-13'?9:0;
 must(eventNo>0,'unexpected date');
 return EVENT+'_Event'+eventNo+'Round1_NAC';
}
function proofValid(p){
 try{
  const s=p.row,w=expectedWindow(s);
  return /^[0-9a-f]{32}$/.test(p.account)&&
   s.id==='auto-s30-'+hash([EVENT+'/'+w,[p.account]]).slice(0,12)&&
   p.key==='epicgames_'+EVENT+'_NAC/'+w&&
   s.source==='https://www.fortnite.com/competitive/events/'+EVENT+'/?region=NAC&round='+w&&
   s.region==='NAC'&&s.seasonId==='S30'&&s.chapter===5&&s.season===3&&s.tournamentId===TOURNAMENT&&
   s.kind==='予選'&&s.round==='Event '+(s.date==='2024-06-04'?1:9)+' · Round 1 / 予選'&&
   s.verified===true&&s.prize===0&&s.reviewOnly!==true&&
   Number.isSafeInteger(s.rank)&&s.rank>0&&s.rank<=10000&&
   [s.points,s.kills,s.vrs,s.matches].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   s.matches>=1&&s.matches<=7&&s.vrs<=s.matches;
 }catch{return false}
}
function project(p){
 const {reviewReason,reviewOnly,...s}=p.row,advanced=s.rank<=CUTOFF;
 return {...s,round:advanced?s.round.replace(/\/ 予選$/u,'/ 予選突破'):s.round,
  note:'保存済みOsirion順位表100/100ページ・本人プロフィールEpic IDと候補ハッシュを照合。2024 S30 ZB Solo Victory Cup NAの公式突破条件は上位5000名。'+(advanced?'予選突破。':'通過圏外・予選参加のみ。')+'予選賞金$0。規則: '+RULE};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
  approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:RULE,
  originalHash:hash(p),recordHash:hash(r),evidence:'Exact saved complete mature 100-page ranking, official calendar and Epic account ID hash; NA top 5000, no qualifying-round cash.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&
  e.policy===POLICY&&e.source===r.source&&e.rule===RULE&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&
  JSON.stringify(r)===JSON.stringify(project(p));
}
// One exact qualifier was also independently reviewed on Nov 28. If that
// earlier publisher wins, accept its immutable proof rather than rewriting it.
function validPriorPublication(r,e){
 if(validRow(r,e))return true;
 if(r?.id!=='auto-s30-2f5f953cb570')return false;
 const p=PROOF.find(x=>x.row.id===r.id),V=require('./verified-pending-20261128.cjs');
 if(!p||!proofValid(p)||!V.verifyPublished(r,e)||p.row.rank>CUTOFF)return false;
 const projected=project(p);
 return Object.keys(projected).filter(k=>k!=='note').every(k=>JSON.stringify(r[k])===JSON.stringify(projected[k]));
}
function apply(dry){
 must(PROOF.length===8&&new Set(PROOF.map(x=>x.row.id)).size===8&&PROOF.every(proofValid)&&
  PROOF.filter(x=>x.row.rank<=CUTOFF).length===1,'locked proof invalid');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const catalog=db.tournaments.catalog.find(t=>t.id===TOURNAMENT);
 must(catalog?.team==='solo'&&catalog.seasonId==='S30'&&catalog.sourceEventIds.includes(EVENT),'catalog mismatch');
 const accounts=linkedAccounts({results:db.results,players:db.players}).accounts;
 const cash=rs=>rs.reduce((n,r)=>n+Math.round((r.prize||0)*100),0);
 const personal=rs=>rs.reduce((n,r)=>n+personalCents(r)*roster(r).length,0);
 const before=db.results.length,oldCash=cash(db.results),oldPersonal=personal(db.results);
 const added=[],present=[],held=[],remove=new Set();
 for(const p of PROOF){
  const s=p.row,old=db.results.filter(r=>r.id===s.id);
  must(old.length<=1,'duplicate result '+s.id);
  const pending=db.reviews.history.proposals.filter(x=>x.id===s.id);
  if(old.length){
   const entry=db.ledger.entries.filter(e=>e.recordId===s.id);
   must(entry.length===1&&validPriorPublication(old[0],entry[0]),'prior publication differs '+s.id);
   if(pending.length){must(pending.length===1&&sameScannedCandidate(pending[0],s),'stale candidate differs');remove.add(s.id)}
   present.push(s.id);continue;
  }
  if(pending.length!==1||!sameScannedCandidate(pending[0],s)){held.push({id:s.id,reason:'pending source missing or changed'});continue}
  must(!db.ledger.entries.some(e=>e.recordId===s.id||e.id===s.id)&&!reviewed.entries.some(e=>e.id===s.id),'orphan approval '+s.id);
  const w=expectedWindow(s);
  const slots=read('calendar-history/'+s.date.slice(0,7)+'.json').sessions.filter(x=>x.sourceWindowId===w&&
   x.dateJst===s.date&&x.region==='NAC'&&x.eventId===EVENT&&x.tournamentId===TOURNAMENT&&x.seasonId==='S30');
  must(slots.length===1&&slots[0].stage==='予選'&&slots[0].url===s.source,'calendar mismatch '+s.id);
  const slot=slots[0],win={...slot,windowId:w,end:Date.parse(slot.endUtc),kind:'予選',round:s.round};
  const cp=db.scans.history.windows[p.key];
  // For the shared qualifier the pinned proof names the exact account.
  // Require a unique event/account match and retain all competing owners.
  const selected=s.id==='auto-s30-2f5f953cb570'&&s.teamAccountIds===undefined&&
   legacySoloAccount(s,win,accounts,s.player)===p.account
   ?accounts.filter(a=>a.player!==s.player||a.epicAccountId===p.account):accounts;
  if(!cp||cp.pages!==100||cp.totalPages!==100||cp.lastSeenRank!==10000||
   !matureFullLeaderboard(s,win,cp)||!candidateObserved(s,cp,{unique:true})||
   !identityProof(s,win,selected,'solo')||
   accounts.filter(a=>a.player===s.player&&a.confirmed===true&&a.epicAccountId===p.account).length!==1){
   held.push({id:s.id,reason:'full mature source or exact Epic ID no longer verified'});continue;
  }
  validateOriginal(s,cp,slot,catalog,db.players);
  const other=Object.entries(db.scans.history.windows).filter(([key,c])=>key!==p.key&&c.proposals?.some(x=>x.id===s.id));
  const conflictingAuto=Object.entries(db.scans.auto.windows||{}).some(([key,c])=>c.proposals?.some(x=>x.id===s.id&&(key!==p.key||!sameScannedCandidate(x,s))));
  if(other.length||conflictingAuto||db.results.some(x=>collision(x,s,db.players.confirmedAliases||{}))){
   held.push({id:s.id,reason:'potential same-window or identity collision'});continue;
  }
  const r=project(p),e=approval(p,r);must(validRow(r,e),'invalid projected row');
  db.results.push(r);db.ledger.entries.push(e);
  reviewed.entries.push({id:s.id,decision:'published',recordId:s.id,policy:POLICY,source:s.source,rule:RULE,reviewedAt:AT});
  added.push(r);remove.add(s.id);
 }
 must(added.length+present.length+held.length===8&&db.results.length===before+added.length&&
  cash(db.results)===oldCash&&personal(db.results)===oldPersonal,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;
  db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'2024年NAC ZB Solo Victory Cup 予選戦績追加',
   description:'保存済み全100ページの順位表・本人Epic ID・公式NA上位5000名通過条件を照合。予選突破と通過圏外を区別し賞金$0で掲載。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,
   ...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),
   ...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,advanced:added.filter(x=>x.rank<=CUTOFF).length,prize:0,remaining:db.reviews.history.proposals.length};
 console.log('S30_NAC_EIGHT '+JSON.stringify(out));return out;
}
module.exports={validRow,validPriorPublication,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
