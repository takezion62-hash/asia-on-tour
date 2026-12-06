'use strict';
// S44-only approval. No legacy rules, no inferred regions, no mixed-roster cash.
const E=require('./tournament-rule-engine.cjs');
const {matureFullLeaderboard,verifiedRankBoundary,sameScannedCandidate}=require('./verified-partial-page.cjs');
const specs=Object.freeze({
 'ch8s1-performance-evaluation-trios':{event:'S44_PerformanceEvaluationTrios',prefix:'S44_PerformanceEvaluation',mode:'battle-royale',team:'trio',performance:true},
 'ch8s1-trios-cash-cup':{event:'S44_TriosCashCup',prefix:'S44_TriosCashCup',mode:'battle-royale',team:'trio'},
 'ch8s1-reload-duos-cash-cup':{event:'S44_ReloadDuosCashCup',prefix:'S44_ReloadDuosCashCup',mode:'reload',team:'duo',single:true},
 'ch8s1-reload-zero-build-duos-cash-cup':{event:'S44_ReloadZBDuosCashCup',prefix:'S44_ReloadZBDuosCashCup',mode:'reload-zero-build',team:'duo'}
});
const decline=reason=>({approved:false,reason});
function stageFor(rule,win){
 const spec=specs[rule?.id];
 if(!spec||rule.seasonId!=='S44'||rule.team!==spec.team||
  rule.autoApproval!==(spec.performance?'verified-performance-vr':'verified-team-rank')||
  !win||win.tournamentId!==rule.id||win.seasonId!=='S44'||win.eventId!==spec.event||
  win.series!==rule.series||win.kind!=='参加確認'||!['EU','NAE','NAW','ME','BR','OCE'].includes(win.region))return null;
 const cutoff=E.advancementCutoff(rule,win.region);
 if((!spec.single&&cutoff===null)||(!spec.performance&&E.payingRank(rule,win.region)===null))return null;
 const prefix=spec.prefix+'_',suffix='_'+win.region;
 if(typeof win.windowId!=='string'||!win.windowId.startsWith(prefix)||!win.windowId.endsWith(suffix))return null;
 const m=win.windowId.slice(prefix.length,-suffix.length).match(/^Event([1-9][0-9]*)_?Round([12])$/);
 if(!m||!Number.isSafeInteger(Number(m[1]))||(spec.single&&m[2]!=='1'))return null;
 const event=Number(m[1]),round=Number(m[2]),label='Event '+event+' · Round '+round;
 if(win.round!==label+' / 参加確認')return null;
 return {rule,spec,event,round,label,cutoff,qualifier:!spec.single&&round===1};
}
function duplicate(old,row){
 if(old.id===row.id)return true;
 if(old.tournamentId!==row.tournamentId||old.region!==row.region||old.date!==row.date)return false;
 const roster=r=>(Array.isArray(r.players)&&r.players.length?r.players:[r.player]).slice().sort();
 if(JSON.stringify(roster(old))!==JSON.stringify(roster(row)))return false;
 const signature=r=>{
  const m=String(r.round||'').match(/Event\s*([1-9][0-9]*).*Round\s*([12])/i);
  return m?m[1]+'/'+m[2]:null;
 };
 const a=signature(old),b=signature(row);
 // Missing legacy labels must not bypass duplicate protection.
 return !a||!b||a===b;
}
function decide(rule,row,win,cp,data,now=Date.now()){
 const stage=stageFor(rule,win);
 if(!stage)return decline('S44の検証済み大会・地域・ラウンドではありません');
 const {spec,cutoff,qualifier,label}=stage;
 if(row?.verified!==true||row.reviewOnly!==true||row.prize!==null||
  row.tournamentId!==rule.id||row.seasonId!=='S44'||row.region!==win.region||
  row.date!==win.dateJst||row.kind!==win.kind||row.round!==win.round)
  return decline('S44の本人確認済み候補と公式開催枠が不一致');
 if(cp?.proposals?.filter(p=>p.id===row.id).length!==1||
  !cp.proposals.some(p=>sameScannedCandidate(p,row)))return decline('保存済み順位表候補と不一致');
 const full=matureFullLeaderboard(row,win,cp,now);
 // Only qualifiers inside the verified cutoff can use a mature continuous
 // prefix that crosses the cutoff. Finals initially require a full board.
 const prefix=qualifier&&row.rank<=cutoff&&verifiedRankBoundary(row,win,cp,cutoff,
  {now,allowCutoffComplete:true,unique:true});
 if(!full&&!prefix)return decline('終了4時間後の完全順位表または通過境界が未確認');
 const cat=data.tournaments?.catalog?.find(t=>t.id===rule.id);
 if(!cat||cat.seasonId!=='S44'||cat.chapter!==8||cat.season!==1||cat.mode!==spec.mode||
  cat.team!==spec.team||cat.series!==rule.series||cat.name!==row.event||
  !cat.sourceEventIds?.includes(spec.event)||row.chapter!==8||row.season!==1)
  return decline('大会カタログ・モード・シーズンが不一致');
 const scheduleStage=spec.single?'単一ラウンド':qualifier?'予選':'決勝';
 const sessions=data.schedule?.sessions?.filter(s=>s.tournamentId===rule.id&&
  s.eventId===spec.event&&s.seasonId==='S44'&&s.region===win.region&&s.name===cat.name&&
  s.dateJst===win.dateJst&&s.round===label&&s.stage===scheduleStage&&
  Date.parse(s.startUtc)===Date.parse(win.startUtc)&&Date.parse(s.endUtc)===win.end);
 if(sessions?.length!==1||!Number.isFinite(Date.parse(win.startUtc))||win.end<=Date.parse(win.startUtc))
  return decline('公式カレンダーの開始・終了時刻が不一致');
 const size=spec.team==='trio'?3:2;
 const names=row.players;
 if(!Array.isArray(names)||names.length!==size||!Array.isArray(row.teamAccountIds)||
  names.some(n=>!data.players?.candidates?.some(p=>p.name===n))||
  !require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],spec.team))
  return decline('全選手のEpic ID・名鑑・候補ハッシュの照合が未完了');
 const cap=E.matchCap(rule,spec.single?'単一ラウンド':qualifier?'予選':spec.performance?'Performance決勝':'賞金決勝');
 const nn=x=>Number.isSafeInteger(x)&&x>=0;
 if(!nn(row.rank)||row.rank<1||!nn(row.matches)||row.matches<1||cap===null||row.matches>cap||
  !nn(row.points)||!nn(row.kills)||!nn(row.vrs)||row.vrs>row.matches||
  (!qualifier&&!spec.single&&row.rank>cutoff))return decline('順位・試合数・キル・VRが公式範囲外');
 let u;try{u=new URL(row.source)}catch{}
 if(!u||u.protocol!=='https:'||u.hostname!=='www.fortnite.com'||u.username||u.password||u.hash||
  u.pathname!=='/competitive/events/'+spec.event+'/'||u.searchParams.getAll('round').length!==1||
  u.searchParams.getAll('region').length!==1||u.searchParams.get('round')!==win.windowId||
  u.searchParams.get('region')!==win.region)return decline('公式順位表URLが不一致');
 if(data.results?.some(old=>duplicate(old,row)))return decline('同一開催枠・同一チームの掲載済み戦績');
 let share=0,kind='予選',suffix=row.rank<=cutoff?'予選突破':'予選';
 if(qualifier&&spec.performance&&row.rank>cutoff)return decline('Performance予選通過圏外');
 if(!qualifier){
  if(spec.performance){
   if(rule.finalWinPoints!==100||row.points!==row.vrs*rule.finalWinPoints)return decline('決勝VR数とポイントが不一致');
   share=E.individualVrPrize(rule,row.vrs);kind=suffix='Performance決勝';
  }else{
   share=E.individualRankPrize(rule,win.region,row.rank);kind=suffix='賞金決勝';
  }
 }
 if(!nn(share))return decline('公式賞金単価未登録');
 const {reviewOnly,reviewReason,teamAccountIds,note,...base}=row;
 return {approved:true,record:{...base,kind,round:label+' / '+suffix,prize:share*size,
  ...(!qualifier?{prizePerPlayer:share}:{}),
  note:'S44 '+win.region+' '+label+' '+row.rank+'位。'+(qualifier?'公式上位'+cutoff+'組・'+suffix+'・予選賞金0 USD。':'公式個人賞金 USD '+share+'・チーム USD '+share*size+'。')+
  '終了4時間後の'+(full?'完全順位表':'通過境界までの連続順位表')+'・全員Epic ID・開催日時・公式規則を照合。受給資格および実際の支払完了は未確認。規則: '+rule.source},rule:rule.source};
}
module.exports={specs,stageFor,decide};
