'use strict';
// December only. January shares a catalog ID but has different event rules.
// The reviewed batch can publish zero-dollar rows; positive cash stays held.
const {rules}=require('../tournament-rules.json');
const {leaderboardCoverage,candidateObserved,coversRankBoundary}=require('./verified-partial-page.cjs');
const ID='ch7s1-reload-duos-victory',EVENT='S39_ReloadCashVictoryCup_Dec';
const RULE=rules.find(x=>x.id===ID);
const decline=reason=>({approved:false,reason});
// Owner review 2026-12-18: in these two exact NAC windows, the observed
// qualifier row is independently corroborated by the same duo actually playing
// Round 2. Official §2.2.3 states Round 2 cannot be entered without qualifying.
// This is NOT a general relaxation of the rank-boundary requirement.
const FINAL_PROOF=Object.freeze({
 'auto-s39-0760f48c6e6c':Object.freeze({event:'3',date:'2025-12-14',stats:[192,346,45,2,8],
  finalId:'owner-historical-duos-20261205-s39-nac-e3-r34',finalStats:[34,100,7,1,3,200],
  finalSource:'https://fortnitetracker.com/events/epicgames_S39_ReloadCashVictoryCup_Dec_NAC?window=S39_ReloadCashVictoryCup_Event3Round2_NAC',
  tracker:'https://fortnitetracker.com/events/epicgames_S39_ReloadCashVictoryCup_Dec_NAC?page=0&window=S39_ReloadCashVictoryCup_Event3Round2_NAC'}),
 'auto-s39-70c0dd3b050f':Object.freeze({event:'4',date:'2025-12-15',stats:[106,354,47,1,8],
  finalId:'auto-s39-d60ce4ee0484',finalStats:[146,0,7,0,3,0],
  finalSource:'https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event4Round2_NAC',
  tracker:'https://fortnitetracker.com/events/epicgames_S39_ReloadCashVictoryCup_Dec_NAC?page=1&window=S39_ReloadCashVictoryCup_Event4Round2_NAC'})
});
const DUO_IDS=['c34fb8f4e6da4345a26cd5bf33847f52','ec15b32867e6418cb4db64f1490403bd'];
const isDuo=r=>r?.player==='Asuka / Rabbit'&&Array.isArray(r.players)&&
 r.players.length===2&&r.players[0]==='Asuka'&&r.players[1]==='Rabbit';
const sameIds=ids=>Array.isArray(ids)&&ids.length===2&&DUO_IDS.every(id=>ids.includes(id));
const statsMatch=(r,values,fields)=>fields.every((k,i)=>r[k]===values[i]);
function confirmedRound2Proof(row,event,cutoff,coverage,results){
 const proof=FINAL_PROOF[row?.id];
 const fields=['rank','points','kills','vrs','matches'];
 if(!proof||proof.event!==event||row.date!==proof.date||row.region!=='NAC'||
  row.seasonId!=='S39'||row.tournamentId!==ID||row.event!=='Reload Duos Victory Cup'||
  row.verified!==true||row.reviewOnly===true||row.kind!=='予選'||row.prize!==0||
  row.round!=='Event '+event+' · Round 1 / 予選'||!isDuo(row)||!sameIds(row.teamAccountIds)||
  !statsMatch(row,proof.stats,fields)||cutoff!==300||row.rank>cutoff||
  !['partial','cutoff-complete'].includes(coverage?.kind)||!Number.isSafeInteger(coverage.lastSeenRank)||coverage.lastSeenRank<row.rank||
  !Array.isArray(results))return null;
 const finals=results.filter(r=>r.id===proof.finalId);
 if(finals.length!==1)return null;
 const f=finals[0];
 if(!isDuo(f)||f.date!==proof.date||f.region!=='NAC'||f.seasonId!=='S39'||
  f.tournamentId!==ID||f.event!==row.event||f.verified!==true||
  f.kind!=='賞金決勝'||f.round!=='Event '+event+' · Round 2 / 賞金決勝'||
  f.source!==proof.finalSource||!statsMatch(f,proof.finalStats,[...fields,'prize'])||
  (f.teamAccountIds!==undefined&&!sameIds(f.teamAccountIds))||
  (event==='3'&&!sameIds(f.teamAccountIds))||
  (event==='4'&&f.playerRaw!==row.playerRaw))return null;
 return proof.tracker;
}
function decide(row,win,cp,data,now=Date.now()){
 const rule=RULE,session=data.reviewSession;
 if(!rule||!row||!win||!session||row.tournamentId!==ID||win.tournamentId!==ID||
  row.seasonId!=='S39'||win.seasonId!=='S39'||win.eventId!==EVENT||
  row.date!==win.dateJst||!/^2025-12-\d{2}$/.test(row.date)||row.region!==win.region||
  !['EU','NAC','NAW','OCE','ME','BR'].includes(win.region))
  return decline('S39 12月の公式開催枠のみ個別承認');
 const m=String(win.windowId).match(/^S39_ReloadCashVictoryCup_Event([1-6])Round([12])_(EU|NAC|NAW|OCE|ME|BR)$/);
 if(!m||m[3]!==win.region||win.key!=='epicgames_'+EVENT+'_'+win.region+'/'+win.windowId)
  return decline('12月の通常開催枠以外（振替・1月を含む）は保留');
 const [,event,round]=m,qualifier=round==='1',kind=qualifier?'予選':'賞金決勝';
 const label='Event '+event+' · Round '+round,cutoff=rule.advance[win.region];
 const source='https://www.fortnite.com/competitive/events/'+EVENT+'/?region='+win.region+'&round='+win.windowId;
 if(win.region==='OCE'&&event==='1')return decline('OCE Event 1の短縮・振替開催枠は個別確認');
 const start=Date.parse(session.startUtc),end=Date.parse(session.endUtc);
 if(session.id!==win.key||session.eventId!==EVENT||session.sourceWindowId!==win.windowId||
  session.tournamentId!==ID||session.seasonId!=='S39'||session.region!==win.region||
  session.dateJst!==row.date||session.name!=='Reload Duos Victory Cup'||session.mode!=='reload'||
  session.series!=='victory-cup'||session.round!==label||session.stage!==(qualifier?'予選':'決勝')||
  session.url!==source||row.source!==source||!Number.isFinite(start)||end!==win.end||
  end-start!==(qualifier?120:60)*60000||row.kind!==kind||win.kind!==kind||
  row.round!==label+' / '+kind||win.round!==row.round||row.reviewOnly===true||row.verified!==true)
  return decline('公式日程・通常開催時間・ラウンド不一致');
 const cat=data.tournaments?.catalog?.find(x=>x.id===ID);
 if(!cat||cat.team!=='duo'||cat.mode!=='reload'||cat.seasonId!=='S39'||cat.series!=='victory-cup'||
  cat.name!==row.event||cat.name!==session.name||!cat.sourceEventIds?.includes(EVENT))
  return decline('大会カタログ不一致');
 if(require('./generic-review-only-core.cjs').MANIFEST.held?.some(x=>x.id===row.id))
  return decline('明示保留中の本人確認');
 if(!Array.isArray(row.players)||row.players.length!==2||new Set(row.players).size!==2||
  row.player!==row.players.join(' / ')||!row.players.every(n=>data.players.candidates.some(p=>p.name===n))||
  !Array.isArray(row.teamAccountIds)||row.teamAccountIds.length!==2)
  return decline('2名の名鑑・Epic IDが必要');
 const accounts=data.verifiedAccounts||require('./osirion-sync.cjs').linkedAccounts(data).accounts;
 if(!require('./saved-candidate-recheck.cjs').identityProof(row,win,accounts,'duo'))
  return decline('本人Epic IDまたは決定的候補ID不一致');
 if(!Number.isSafeInteger(row.rank)||row.rank<1||
  !['points','kills','vrs'].every(k=>Number.isSafeInteger(row[k])&&row[k]>=0)||
  !Number.isSafeInteger(row.matches)||row.matches<1||row.matches>rule.matchCaps[kind]||row.vrs>row.matches)
  return decline('順位・試合数・スコア不一致');
 const coverage=leaderboardCoverage(row,win,cp,now);
 const finalProof=qualifier?confirmedRound2Proof(row,event,cutoff,coverage,data.results):null;
 if(!candidateObserved(row,cp,{unique:true})||
  !['full','partial','cutoff-complete'].includes(coverage.kind)||
  (qualifier&&coverage.kind!=='full'&&!coversRankBoundary(coverage,cutoff)&&!finalProof))
  return decline('成熟した連続順位表または突破ラインの証拠不足');
 // A partial final may prove a zero-VR row, but a cutoff-stopped scan cannot.
 if(!qualifier&&coverage.kind==='cutoff-complete')return decline('決勝順位表の取得範囲不足');
 const aliases=data.players.confirmedAliases||{};
 const names=r=>new Set((r.players||[r.player]).flatMap(n=>[n,...(aliases[n]||[]),
  ...Object.entries(aliases).filter(([,v])=>Array.isArray(v)&&v.includes(n)).map(([k])=>k)]));
 const right=names(row);
 if(data.results.some(old=>{
  if(old.id===row.id)return true;
  if(old.date!==row.date||old.region!==row.region||old.tournamentId!==ID)return false;
  const oldRound=String(old.round).match(/Event\s*(\d+).*Round\s*([12])/i);
  if(oldRound&&(oldRound[1]!==event||oldRound[2]!==round))return false;
  return old.rank===row.rank||[...names(old)].some(n=>right.has(n))||
   (old.teamAccountIds||[]).some(id=>row.teamAccountIds.includes(id));
 }))return decline('同一開催枠の既掲載・混成チームとの重複疑い');
 const {reviewReason,reviewOnly,teamAccountIds,...record}=row;
 if(qualifier){
  if(row.prize!==0)return decline('予選賞金は$0のみ');
  record.round=label+' / '+(row.rank<=cutoff?'予選突破':'予選');
  record.prize=0;record.prizePerPlayer=0;
  record.note='S39 12月の公式規則・成熟順位表・本人Epic ID2名を照合。上位'+cutoff+'組進出。'+
   (row.rank<=cutoff?'予選突破。':'突破圏外の順位記録。通過実績に加算しない。')+' 予選賞金$0。規則: '+rule.source+(finalProof?' 決勝実出場を独立照合: '+finalProof:'');
 }else{
  if(row.prize!==null||row.rank>cutoff||row.points!==row.vrs*rule.finalWinPoints||row.vrs!==0)
   return decline('決勝の100pt/VR・順位・未確認賞金を個別確認（正の賞金は別審査）');
  record.prize=0;record.prizePerPlayer=0;
  record.note='S39 12月の公式決勝・本人Epic ID2名・成熟順位表で0VRを確認。現金賞金$0。規則: '+rule.source;
 }
 return {approved:true,record,rule:rule.source};
}
module.exports={ID,EVENT,decide,confirmedRound2Proof};
