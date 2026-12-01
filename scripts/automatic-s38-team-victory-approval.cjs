'use strict';
// S38 Chapter 6 Mini Season 2 only. A team award must never use the solo payout path.
const {rules}=require('../tournament-rules.json');
const {advancementCutoff,validMatchCount,individualVrPrize}=require('./tournament-rule-engine.cjs');
const {sameScannedCandidate,verifiedQualifierPrefix,verifiedVrFinal,matureFullLeaderboard}=require('./verified-partial-page.cjs');
const SOURCE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cash-cups-november-2025-official-rules';
const SPECS=Object.freeze({
 'ch6mini2-duos-victory-cash-cup':{event:'S38_DuosVictoryCup',name:'Duos Victory Cash Cup',team:'duo',size:2,major:400,minor:200},
 'ch6mini2-squads-victory-cash-cup':{event:'S38_SquadsVictoryCup',name:'Squads Victory Cash Cup',team:'squad',size:4,major:200,minor:100}
});
const isS38=id=>Object.hasOwn(SPECS,id);
const RULES=Object.freeze(Object.fromEntries(rules.filter(r=>isS38(r.id)).map(r=>[r.id,r])));
const decline=reason=>({approved:false,reason});
const roster=r=>Array.isArray(r?.players)&&r.players.length?r.players:[r?.player];
function stageFor(win){
 const spec=SPECS[win?.tournamentId],rule=RULES[win?.tournamentId];
 if(!spec||!rule||win.seasonId!=='S38'||win.series!=='victory-cup'||win.eventId!==spec.event||
  rule.seasonId!=='S38'||rule.series!=='victory-cup'||rule.team!==spec.team||rule.source!==SOURCE||
  rule.autoApproval!=='verified-s38-team-vr'||rule.eventIds?.length!==1||rule.eventIds[0]!==spec.event||
  rule.prizePerVictory!==100||rule.teamPrizePerVictory!==spec.size*100||rule.finalWinPoints!==100||
  rule.matchCaps?.['予選']!==7||rule.matchCaps?.['賞金決勝']!==3||
  !['EU','NAC','NAW','OCE','ME','BR'].includes(win.region))return null;
 const round=win.kind==='予選'?1:win.kind==='賞金決勝'?2:null;
 const day=String(win.windowId||'').match(/^S38_(?:Duos|Squads)VictoryCup_Round[12]_Day([123])_(?:EU|NAC|NAW|OCE|ME|BR)$/)?.[1];
 if(!round||!day||win.windowId!==spec.event+'_Round'+round+'_Day'+day+'_'+win.region)return null;
 const label='Day '+day+' · Round '+round;
 if(win.round!==label+' / '+win.kind||win.key!=='epicgames_'+spec.event+'_'+win.region+'/'+win.windowId)return null;
 const cutoff=advancementCutoff(rule,win.region);
 if(cutoff!==(['EU','NAC'].includes(win.region)?spec.major:spec.minor))return null;
 return {rule,spec,round,day:Number(day),label,cutoff};
}
function sessionFor(win,sessions){
 const s=stageFor(win);if(!s)return null;
 const source='https://www.fortnite.com/competitive/events/'+win.eventId+'/?region='+win.region+'&round='+win.windowId;
 const matches=(sessions||[]).filter(x=>x.id===win.key&&x.sourceWindowId===win.windowId&&
  x.tournamentId===win.tournamentId&&x.seasonId==='S38'&&x.eventId===win.eventId&&
  x.name===s.spec.name&&x.series==='victory-cup'&&x.mode==='battle-royale'&&x.region===win.region&&
  x.dateJst===win.dateJst&&x.round===s.label&&x.stage===(s.round===1?'予選':'決勝')&&x.url===source);
 if(matches.length!==1)return null;
 const x=matches[0],start=Date.parse(x.startUtc),end=Date.parse(x.endUtc);
 return Number.isFinite(start)&&Number.isFinite(end)&&end-start===(s.round===1?120:60)*60000&&
  Date.parse(win.startUtc)===start&&win.end===end?x:null;
}
function overlaps(old,row,aliases={}){
 if(old.id===row.id)return true;
 if(!isS38(row.tournamentId)||old.tournamentId!==row.tournamentId||old.date!==row.date||old.region!==row.region)return false;
 const stage=r=>String(r.round||'').match(/Day\s*([123]).*Round\s*([12])/i);
 const a=stage(old),b=stage(row);
 if(a&&b&&(a[1]!==b[1]||a[2]!==b[2]))return false;
 if(require('./manual-approval-core.cjs').collision(old,row,aliases))return true;
 const owners=new Map();
 for(const [n,values] of Object.entries(aliases||{}))for(const v of values||[]){
  if(!owners.has(v))owners.set(v,new Set());owners.get(v).add(n);
 }
 const names=r=>new Set([...roster(r),...(r.teamPlayers||[])].flatMap(n=>[n,...(owners.get(n)||[])]));
 const left=names(old),right=names(row);
 return old.rank===row.rank||[...right].some(n=>left.has(n))||
  (old.teamAccountIds||[]).some(id=>(row.teamAccountIds||[]).includes(id));
}
function identity(row,win,data,s){
 return (s.spec.team!=='duo'||Array.isArray(row.teamAccountIds))&&
  require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],s.spec.team);
}
function qualificationEvidence(row,win,cp,data,now=Date.now()){
 const s=stageFor(win);
 return !!(s?.round===1&&row?.kind==='予選'&&row.prize===0&&row.reviewOnly!==true&&
  verifiedQualifierPrefix(row,win,cp,s.cutoff,now)&&identity(row,win,data,s));
}
function vrPrefixEvidence(row,win,cp,data,now=Date.now()){
 const s=stageFor(win);
 return !!(s?.round===2&&row?.kind==='賞金決勝'&&row.reviewOnly!==true&&row.rank<=s.cutoff&&
  verifiedVrFinal(row,win,cp,s.rule,{now,requirePoints:true})&&identity(row,win,data,s));
}
function decide(row,win,cp,data,now=Date.now()){
 const s=stageFor(win);
 if(!s||!row||row.tournamentId!==win.tournamentId||row.seasonId!=='S38'||row.verified!==true||
  row.reviewOnly===true||row.kind!==win.kind||row.round!==win.round||row.date!==win.dateJst||row.region!==win.region)
  return decline('S38公式開催枠・ラウンド不一致');
 if(require('./generic-review-only-core.cjs').MANIFEST.held?.some(x=>x.id===row.id))return decline('明示保留中の本人確認');
 const cat=data.tournaments?.catalog?.find(x=>x.id===row.tournamentId);
 if(!cat||cat.name!==row.event||cat.name!==s.spec.name||cat.team!==s.spec.team||cat.seasonId!=='S38'||
  cat.series!=='victory-cup'||cat.mode!=='battle-royale'||!cat.sourceEventIds?.includes(win.eventId))
  return decline('大会カタログ不一致');
 if(!sessionFor(win,data.consoleCalendarSessions))return decline('保存公式カレンダーの開催日時・ラウンド未照合');
 if(row.source!=='https://www.fortnite.com/competitive/events/'+win.eventId+'/?region='+win.region+'&round='+win.windowId)
  return decline('公式開催枠URL不一致');
 if(!Array.isArray(row.players)||row.players.length!==s.spec.size||
  row.players.some(n=>!data.players?.candidates?.some(p=>p.name===n))||!identity(row,win,data,s))
  return decline('元Epic ID・候補IDの再照合が必要');
 if(!Number.isSafeInteger(row.rank)||row.rank<1||!['points','kills','vrs'].every(k=>Number.isSafeInteger(row[k])&&row[k]>=0)||
  !validMatchCount(s.rule,row.kind,row.matches)||row.vrs>row.matches)return decline('順位・試合数・成績の不一致');
 if(!Array.isArray(cp?.proposals)||cp.proposals.filter(x=>x.id===row.id).length!==1||
  !cp.proposals.some(x=>sameScannedCandidate(x,row)))return decline('保存済み順位表と候補が完全一致しない');
 const prefix=qualificationEvidence(row,win,cp,data,now)||vrPrefixEvidence(row,win,cp,data,now);
 if(!matureFullLeaderboard(row,win,cp,now)&&!prefix)return decline('成熟した連続順位表の取得が完了していません');
 if(data.results.some(old=>overlaps(old,row,data.players.confirmedAliases)))return decline('同一開催枠の既掲載チーム・混成チームとの重複疑い');
 const {reviewReason,reviewOnly,teamAccountIds,...record}=row;
 const evidence=prefix?'終了4時間後以降の連続順位表':'完全順位表';
 if(s.round===1){
  if(row.prize!==0)return decline('予選賞金は$0である必要があります');
  const qualified=row.rank<=s.cutoff;
  record.round=s.label+' / '+(qualified?'予選突破':'予選');
  record.prize=0;record.prizePerPlayer=0;
  record.note='S38 本人Epic ID'+s.spec.size+'名・公式開催枠・'+evidence+'を照合。上位'+s.cutoff+'組進出。'+
   (qualified?'予選突破。':'突破圏外の予選順位。通過実績に加算しない。')+' 予選賞金$0。規則: '+SOURCE;
 }else{
  if(row.prize!==null||row.rank>s.cutoff||row.points!==row.vrs*s.rule.finalWinPoints)
   return decline('決勝順位・100pt/VR・未確認賞金の整合性不足');
  const perPlayer=individualVrPrize(s.rule,row.vrs);
  if(perPlayer===null||perPlayer*s.spec.size!==s.rule.teamPrizePerVictory*row.vrs)return decline('公式チーム賞金配分が不一致');
  record.prize=perPlayer*s.spec.size;record.prizePerPlayer=perPlayer;
  record.note='S38 本人Epic ID'+s.spec.size+'名・公式開催枠・'+evidence+'で'+row.vrs+'VRを照合。個人$'+perPlayer+'、チーム合計$'+record.prize+'。公式規則上の賞金、受給資格・支払完了は未確認。規則: '+SOURCE;
 }
 return {approved:true,record,rule:SOURCE};
}
module.exports={isS38,stageFor,sessionFor,overlaps,qualificationEvidence,vrPrefixEvidence,decide};
