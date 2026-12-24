'use strict';
const {selectRules}=require('./tournament-approval-policy.cjs');
const s38Team=require('./automatic-s38-team-victory-approval.cjs');
const {advancementCutoff,validMatchCount,individualVrPrize}=require('./tournament-rule-engine.cjs');
// Narrow, rule-backed auto approval. Only allow-listed historical events qualify.
// A zero-VR final can be recorded as $0 because the rules pay per final-round VR.
// Positive cash requires a season-specific verified payout rule; unknown events remain in manual review.
// Single source of truth: the same versioned official rules shown under SOURCES.
const {verifiedPartialPage,sameScannedCandidate,verifiedVrFinal,verifiedQualification}=require('./verified-partial-page.cjs');
const RULES=Object.freeze(Object.fromEntries(Object.entries(selectRules('verified')).map(([id,rule])=>[id,Object.freeze(rule)])));
const roundId=x=>{
 const match=String(x||'').match(/(?:Event\s*(\d+)|Day\s*(\d+)).*Round\s*([12])/i);
 return match?(match[1]?'event'+Number(match[1]):'day'+Number(match[2]))+'/round'+match[3]:String(x||'');
};
const participants=r=>Array.isArray(r.players)&&r.players.length?r.players:[r.player];
const identity=r=>[r.date,r.region,r.tournamentId,roundId(r.round),participants(r).slice().sort().join('|')].join('::');
const decline=reason=>({approved:false,reason});
function vrPrefixEvidence(row,win,cp,data,now=Date.now()){
 if(s38Team.isS38(row?.tournamentId))return s38Team.vrPrefixEvidence(row,win,cp,data,now);
 const rule=RULES[row?.tournamentId];
 if(!rule||rule.team!=='solo'||row.kind!=='賞金決勝'||row.reviewOnly===true||row.vrs<=0||
  win?.series!=='victory-cup'||!/Round2(?:_|$)/.test(win.windowId||'')||
  !win.windowId.endsWith('_'+win.region)||!win.round.includes('Round 2')||
  !Number.isSafeInteger(advancementCutoff(rule,win.region))||row.rank>advancementCutoff(rule,win.region)||
  row.points<=0||!verifiedVrFinal(row,win,cp,rule,{now}))return false;
 return require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo');
}
function legacyNacQualifier(row,win,rule){
 return [rule.verifiedLegacyNacWindow,...(rule.verifiedLegacyNacExtraWindows||[])].filter(Boolean).find(w=>
  row.region==='NAC'&&row.kind==='予選'&&win.region==='NAC'&&win.kind==='予選'&&
  w.dateJst===row.date&&w.dateJst===win.dateJst&&w.windowId===win.windowId);
}
function qualificationEvidence(row,win,cp,data,now=Date.now()){
 const solo=require('./verified-s40-s41-solo.cjs');
 if(solo.specs[row?.tournamentId])return row.kind==='予選'&&solo.decide(RULES[row.tournamentId],row,win,cp,data,now).approved===true;
 if(s38Team.isS38(row?.tournamentId))return s38Team.qualificationEvidence(row,win,cp,data,now);
 const rule=RULES[row?.tournamentId];
 if(!rule||!['solo','squad'].includes(rule.team)||rule.id==='ch7s5-squads-victory-cup'||
  rule.autoApproval==='verified-duo-qualifier-only'||row.kind!=='予選'||row.reviewOnly===true||
  row.prize!==0||win?.series!=='victory-cup'||typeof win.windowId!=='string')return false;
 const event=win.windowId.match(/Event([1-9][0-9]*)_?Round1_(ME|EU|NAC|NAW|OCE|BR)$/);
 const day=win.windowId.match(/_Round1_Day([1-9][0-9]*)_(ME|EU|NAC|NAW|OCE|BR)$/);
 const stage=event||day;
 if(!stage||stage[2]!==win.region||
  win.round!==(event?'Event ':'Day ')+Number(stage[1])+' · Round 1 / 予選')return false;
 const cutoff=advancementCutoff(rule,row.region)??legacyNacQualifier(row,win,rule)?.cutoff;
 return verifiedQualification(row,win,cp,rule,cutoff,{now})&&
  require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],rule.team);
}
// Event 4 only. An observed non-qualifier must never enter the qualifier route.
function zbAttendance(row,win,cp,data,now){
 if(row?.tournamentId!=='ch5s3-zb-solo-victory'||win?.series!=='victory-cup'||
    win.eventId!=='S30_SoloZBVictoryCashCup'||win.windowId!=='S30_SoloZBVictoryCashCup_Event4Round1_NAC'||
    win.round!=='Event 4 · Round 1 / 予選'||row.round!==win.round||
    row.event!=='ZB Solo Victory Cup'||row.prize!==0||row.verified!==true)return false;
 const slot=legacyNacQualifier(row,win,RULES[row.tournamentId]);
 if(!slot?.allowOutOfCutoffAttendance||row.rank<=slot.cutoff)return false;
 const {leaderboardCoverage,candidateObserved,coversRankBoundary}=require('./verified-partial-page.cjs');
 const coverage=leaderboardCoverage(row,win,cp,now);
 return ['partial','full'].includes(coverage.kind)&&coversRankBoundary(coverage,slot.cutoff)&&
  candidateObserved(row,cp,{unique:true})&&
  require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo');
}
function decide(row,win,checkpoint,data,now=Date.now()){
 const solo=require('./verified-s40-s41-solo.cjs');
 if(solo.specs[row?.tournamentId])return solo.decide(RULES[row.tournamentId],row,win,checkpoint,data,now);
 if(row?.tournamentId==='ch7s1-reload-duos-victory')return require('./verified-s39-reload-dec.cjs').decide(row,win,checkpoint,data,now);
 if(s38Team.isS38(row?.tournamentId))return s38Team.decide(row,win,checkpoint,data,now);
 if(row?.reviewOnly===true||row?.kind==='参加確認'||win?.kind==='参加確認'||(win?.series&&win.series!=='victory-cup'))return decline('確認専用大会は自動承認不可');
 // A verified 0-VR final has $0 under official VR-only rules. Its observed
 // rows need not wait for thousands of unrelated leaderboard pages.
 // Positive solo VR cash and verified in-cutoff qualifiers can use mature saved prefixes.
 // Manual batch review may accept a qualifier actually seen in a mature,
 // contiguous saved prefix, but only with a verified official regional rule.
 // Scheduled auto-approval keeps its existing, stricter default.
 const observedQualifier=win?.allowPartialQualifier===true&&row?.kind==='予選'&&
   row.prize===0&&verifiedPartialPage(row,win,checkpoint);
 const vrPrefix=vrPrefixEvidence(row,win,checkpoint,data,now);
 const attendance=zbAttendance(row,win,checkpoint,data,now);
 const qualifierPrefix=qualificationEvidence(row,win,checkpoint,data,now);
 if(!checkpoint?.complete&&!(row.kind==='賞金決勝'&&row.vrs===0&&row.prize===null&&
      verifiedPartialPage(row,win,checkpoint,now))&&!observedQualifier&&!vrPrefix&&!qualifierPrefix&&!attendance)
  return decline('順位表の取得が完了していません');
 const rule=RULES[row.tournamentId];
 if(!rule)return decline('未検証のシーズンまたは大会');
  // Generic VR approval credits one record. An S43 squad record represents
  // four people, and needs $200/team/VR, not $50/record/VR.
  // Keep qualification in the dedicated verified-squad workflow and final
  // awards in the separately screenshot-verified squad import workflow.
  if(rule.id==='ch7s5-squads-victory-cup')
   return decline('S43 Squadsは個人$50・チーム$200を区別する専用検証フローのみ掲載');
 if(rule.id==='ch6s4-console-duos-victory'&&row.date==='2025-08-25'&&
    row.region==='NAW'&&row.kind==='賞金決勝')
  return require('./verified-s37-20250825-zero-final.cjs').decide(row,win,checkpoint,data,rule);
 if(rule.autoApproval==='verified-duo-qualifier-only')return decline('デュオ予選は公式Round1専用検証で判定');
 const catalog=data.tournaments.catalog.find(x=>x.id===row.tournamentId);
 if(!catalog||catalog.team!==(rule.team||'solo')||catalog.series!=='victory-cup'||catalog.seasonId!==rule.seasonId)return decline('大会カタログ不一致');
 if(win.tournamentId!==row.tournamentId||win.seasonId!==rule.seasonId||row.seasonId!==rule.seasonId||!rule.eventIds.includes(win.eventId)||!catalog.sourceEventIds.includes(win.eventId))return decline('公式イベントID不一致');
 // Historical NA qualifier cutoffs cannot be mapped broadly to NAC.
 // Allow only exact, source-backed tournament date and Round1 window.
 const verifiedNacWindow=legacyNacQualifier(row,win,rule);
 const exactLegacyNacQualifier=Boolean(verifiedNacWindow);
 const qualifierCutoff=advancementCutoff(rule,row.region)||
  (exactLegacyNacQualifier?verifiedNacWindow.cutoff:undefined);
 const oldNacZeroFinal=['S30','S31'].includes(rule.seasonId)&&rule.team==='solo'&&
  row.region==='NAC'&&row.kind==='賞金決勝'&&row.vrs===0&&row.prize===null;
 // S32 (Chapter 2 Remix) pays cash only for final-round VRs.
 // Exact four NAC Round 2 windows were independently checked against the
 // 2024-11 archived Epic calendar and Fortnite Tracker event schedule.
 // Never infer an NAC Round 1 qualification cutoff from this allowlist.
 const s32ZeroFinalWindow=rule.seasonId==='S32'&&rule.team==='solo'&&
  row.region==='NAC'&&row.kind==='賞金決勝'&&row.vrs===0&&row.prize===null&&
  (['2024-11-09|S32_SoloVictoryCashCup_Event1Round2_NAC',
    '2024-11-16|S32_SoloVictoryCashCup_Event2Round2_NAC',
    '2024-11-23|S32_SoloVictoryCashCup_Event3Round2_NAC',
    '2024-11-26|S32_SoloVictoryCashCup_Event4Round2_NAC']
   .includes(row.date+'|'+win.windowId));
 if(row.date!==win.dateJst||row.region!==win.region||
  (qualifierCutoff===undefined&&!oldNacZeroFinal&&!s32ZeroFinalWindow)||
  row.round!==win.round||row.kind!==win.kind)
  return decline('開催日・地域・ラウンド不一致');
 if((oldNacZeroFinal||s32ZeroFinalWindow)&&(row.points!==0||checkpoint.rankingOrderValid!==true||
  !checkpoint.proposals.some(x=>sameScannedCandidate(x,row))))
  return decline('2024 NAC 0VR決勝の保存済み順位表・ポイント整合性が未確認');
 if(!row.id?.startsWith('auto-'+rule.seasonId.toLowerCase()+'-')||row.verified!==true||!Array.isArray(checkpoint.proposals)||!checkpoint.proposals.some(x=>x.id===row.id))return decline('照合済み候補ではありません');
 const lineup=participants(row),teamSize=rule.team==='squad'?4:1;
 if(lineup.length!==teamSize||new Set(lineup).size!==lineup.length
    ||lineup.some(name=>!data.players.candidates.some(x=>x.name===name))
    ||lineup.join(' / ')!==row.player)return decline('名鑑と照合できない選手');
 if(!Number.isSafeInteger(row.rank)||row.rank<1||!Number.isSafeInteger(row.points)||row.points<0||!Number.isSafeInteger(row.kills)||row.kills<0||!Number.isSafeInteger(row.vrs)||row.vrs<0||!Number.isSafeInteger(row.matches)||row.matches<1||row.vrs>row.matches)return decline('不正または未確定の成績');
 if(!validMatchCount(rule,row.kind,row.matches))return decline('公式試合数上限との矛盾');
 try{
  const source=new URL(row.source);
  const path='/competitive/events/'+encodeURIComponent(win.eventId)+'/';
  if(source.protocol!=='https:'||source.hostname!=='www.fortnite.com'||source.pathname!==path||source.searchParams.get('region')!==win.region||source.searchParams.get('round')!==win.windowId)return decline('出典・ラウンドURL不一致');
 }catch{return decline('出典URLを確認できません')}
 if(data.results.some(x=>x.id===row.id||identity(x)===identity(row)))return decline('既存の戦績');
 // S39 normal Day 1/2 windows only; never reinterpret the ME makeup window.
 if(rule.id==='ch7s1-solo-victory'){
  const stage=win.windowId.match(/^S39_SoloVictoryCup_Round([12])_Day([12])_(EU|NAC|NAW|OCE|ME|BR)$/);
  const round=stage?.[1],day=stage?.[2],kind=round==='1'?'予選':'賞金決勝';
  const date=day==='1'?(win.region==='OCE'?'2026-03-08':'2026-03-09'):(win.region==='OCE'?'2026-03-15':'2026-03-16');
  if(!stage||stage[3]!==win.region||win.dateJst!==date||win.kind!==kind||
     win.round!=='Day '+day+' · Round '+round+' / '+kind)
   return decline('S39 Solo通常開催枠・日付・ラウンド不一致');
  const {matureFullLeaderboard,candidateObserved}=require('./verified-partial-page.cjs');
  const full=matureFullLeaderboard(row,win,checkpoint,now)&&candidateObserved(row,checkpoint,{unique:true});
  if(!require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo')||
     !(full||(kind==='予選'&&qualifierPrefix)))
   return decline('S39 Solo本人Epic ID・成熟済み順位表を再確認');
  if(row.rank>qualifierCutoff)return decline('S39 Solo地域別通過枠外');
  if(kind==='賞金決勝'&&row.points!==row.vrs*rule.finalWinPoints)
   return decline('S39 Solo決勝VR・ポイント不一致');
 }
 const rec={...row};
 if(row.kind==='予選'){
  if(qualifierCutoff===undefined||row.prize!==0)
   return decline('予選通過条件または賞金値不一致');
  if(rule.id==='ch5s3-zb-solo-victory'&&exactLegacyNacQualifier){
   const {matureFullLeaderboard,candidateObserved}=require('./verified-partial-page.cjs');
   if(row.rank>qualifierCutoff?!attendance:(!qualifierPrefix&&!(matureFullLeaderboard(row,win,checkpoint,now)&&
    candidateObserved(row,checkpoint,{unique:true})&&
    require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo'))))
    return decline('S30 ZB NAC予選の本人ID・成熟済み順位表を再確認');
  }
  rec.prize=0;
  if(row.rank>qualifierCutoff){
   // Only registered attendance rules or individual verified windows can count an
   // out-of-cutoff Round 1 finish as participation without false qualification.
   // This award-free Round 1 row is never an earned prize or a Round 2 entry.
   if(rule.autoApproval!=='verified-qualifier-participation'&&
      verifiedNacWindow?.allowOutOfCutoffAttendance!==true)
    return decline('予選突破圏外の参加記録は個別検証された開催枠のみに限定');
   rec.round=win.round.replace(/\/ 予選$/,'/ 参加確認');
   rec.kind='参加確認';
   rec.note='Epic公式規則で'+row.region+'の予選突破は上位'+qualifierCutoff+
    '名。保存済みEpic順位表で'+row.rank+'位のアカウントとRound 1出場を確認。突破圏外につき「参加確認」のみ記録し、賞金$0。規則: '+rule.source+
    (verifiedNacWindow?.allowOutOfCutoffAttendance===true?' 当該NA Central開催枠: '+verifiedNacWindow.source:'');
  }else{
   rec.round=win.round.replace(/\/ 予選$/,'/ 予選突破');
   rec.kind='予選';
   const legacyEvidence=exactLegacyNacQualifier?
    ' 当該2024年NA Central開催枠の予選通過順位を別途照合: '+verifiedNacWindow.source:'';
   rec.note='Epic公式規則の予選突破条件に基づき'+row.region+'上位'+qualifierCutoff+
    '名が突破。Osirion順位表'+row.rank+'位のEpic IDと照合。'+(qualifierPrefix&&checkpoint.complete!==true?'終了4時間後以降の連続順位表で通過ライン超過を確認（'+checkpoint.pages+'/'+checkpoint.totalPages+'ページ、全ページ未取得）。':'')+'予選賞金$0。規則: '+rule.source+
    legacyEvidence;
  }

 }else if(row.kind==='賞金決勝'){
  if(row.prize!==null)return decline('APIの賞金額は未確認のまま照合する必要があります');
  // Newly enabled historical solo cash must replay an exact mature saved
  // result with deterministic verified identity, even for a complete scan.
  if(['ch5s3-solo-victory-cup','ch5s3-zb-solo-victory','ch5s4-solo-victory-cup','ch5s4-zb-solo-victory'].includes(rule.id)&&row.vrs>0){
   const {matureFullLeaderboard,candidateObserved}=require('./verified-partial-page.cjs');
   const expected=win.eventId+'_Event'+String(win.round).match(/^Event ([1-9][0-9]*) · Round 2 \/ 賞金決勝$/u)?.[1]+'Round2_'+win.region;
   if(win.windowId!==expected||row.rank>qualifierCutoff||row.points<=0||
    (!vrPrefix&&!(matureFullLeaderboard(row,win,checkpoint,now)&&candidateObserved(row,checkpoint,{unique:true})&&
      require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo'))))
    return decline('2024 Solo決勝の本人ID・成熟済み順位表・開催枠を再確認');
  }
  // Never guess dollars for a season without a verified payout rule.
  const amount=individualVrPrize(rule,row.vrs,{allowUnknownZero:true});
  if(amount===null)
   return decline('正確なVRごとの賞金規則が未登録');
  rec.round=win.round;
  rec.kind='賞金決勝';
  rec.prize=amount;
  rec.note=row.vrs>0?
   'Epic公式規則で決勝VR1回あたり$'+rule.prizePerVictory+'。Osirionの'+row.vrs+
   'VRから規則上の獲得賞金$'+rec.prize+'を算定。'+(vrPrefix?'終了4時間後以降の連続順位表・本人Epic IDを照合（'+checkpoint.nextPage+'/'+checkpoint.totalPages+'ページ、全ページ未取得）。':'')+'本人資格審査・支払完了までは未確認。規則: '+rule.source:
   'Epic公式規則は決勝のVRごとに賞金を付与。Osirionで決勝0VRを確認したため現金賞金$0。規則: '+rule.source;
 }else return decline('対象外ラウンド');
 return {approved:true,record:rec,rule:rule.source};
}
function evaluate(proposals,windows,checkpoints,data){
 const lookup=new Map(windows.map(w=>[w.key,w]));
 const approved=[],held=[],seen=new Set();
 for(const x of proposals){
  let window=null,checkpoint=null;
  for(const [key,state] of Object.entries(checkpoints)){
   if(state?.proposals?.some(r=>r.id===x.id)){window=lookup.get(key);checkpoint=state;break}
  }
  if(!window){held.push({id:x.id,reason:'大会ウィンドウが見つかりません'});continue}
  if(s38Team.isS38(x.tournamentId)&&Object.values(checkpoints).filter(cp=>cp?.proposals?.some(r=>r.id===x.id)).length!==1){
   held.push({id:x.id,reason:'保存開催枠が重複または欠落'});continue;
  }
  const choice=decide(x,window,checkpoint,s38Team.isS38(x.tournamentId)?{...data,results:[...data.results,...approved]}:data);
  if(!choice.approved){held.push({id:x.id,reason:choice.reason});continue}
  const key=identity(choice.record);
  if(seen.has(key)){held.push({id:x.id,reason:'自動承認内の重複'});continue}
  seen.add(key);approved.push(choice.record);
 }
 return {approved,held};
}
module.exports={RULES,identity,vrPrefixEvidence,qualificationEvidence,decide,evaluate};
