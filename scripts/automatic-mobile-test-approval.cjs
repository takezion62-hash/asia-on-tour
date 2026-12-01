'use strict';
// Only the two exact, officially no-prize December S43 Mobile events.
// A review-only candidate is never a publication without this independent gate.
const {rules}=require('../tournament-rules.json');
const {prizeRule,estimatePrize}=require('./live-tracker-prizes.cjs');
const {leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const SPECS=Object.freeze({
 'ch7s5-mobile-test-cup':{event:'S43_MobileZeroBuildTestCup',name:'Mobile Test Cup (Mobile Only)',suffix:'_Event1_',round:'Event 1 / 参加確認'},
 'ch7s5-touch-only-mobile-test-cup':{event:'S43_MobileZeroBuildTestCupAll',name:'Mobile Test Cup (Touch Only)',suffix:'_',round:'単一開催枠 / 参加確認'}
});
const isMobile=id=>Object.hasOwn(SPECS,id);
const deny=reason=>({approved:false,reason});
function sessionFor(win,schedule){
 const spec=SPECS[win?.tournamentId];
 if(!spec||win.eventId!==spec.event||win.seasonId!=='S43'||win.series!=='test-cup'||win.kind!=='参加確認'||
 !['ME','EU','NAC','NAW','OCE','BR'].includes(win.region)||win.windowId!==spec.event+spec.suffix+win.region||
 win.round!==spec.round||win.key!=='epicgames_'+spec.event+'_'+win.region+'/'+win.windowId)return null;
 const matches=(schedule?.sessions||[]).filter(s=>s.eventId===spec.event&&s.sourceWindowId===win.windowId&&s.region===win.region&&
 s.seasonId==='S43'&&s.name===spec.name&&s.series==='test-cup'&&s.mode==='reload-zero-build'&&s.stage==='単一ラウンド'&&
 s.rewardType==='none'&&s.dateJst===win.dateJst&&Date.parse(s.startUtc)===Date.parse(win.startUtc)&&Date.parse(s.endUtc)===win.end);
 if(matches.length!==1||win.end-Date.parse(win.startUtc)!==90*60000)return null;
 return matches[0];
}
function overlaps(old,row,aliases={}){
 if(old.id===row.id)return true;
 if(old.tournamentId!==row.tournamentId||old.date!==row.date||old.region!==row.region)return false;
 const names=r=>new Set([r.player,...(r.players||[])].flatMap(n=>[n,...(aliases[n]||[])]));
 const a=names(old),b=names(row);
 // One exact solo window per day/region/department: same rank or alias is a conflict.
 return old.rank===row.rank||[...a].some(n=>b.has(n))||require('./manual-approval-core.cjs').collision(old,row,aliases);
}
function decide(row,win,cp,data,now=Date.now()){
 const spec=SPECS[row?.tournamentId],session=sessionFor(win,data.schedule);
 if(!spec||!session||row.tournamentId!==win.tournamentId||row.seasonId!=='S43'||row.date!==win.dateJst||
 row.region!==win.region||row.kind!==win.kind||row.round!==win.round||row.event!==spec.name||
 row.verified!==true||row.reviewOnly!==true||row.prize!==null||row.prizePerPlayer!==undefined)
 return deny('Mobile Test Cupの無賞金・公式開催枠が未照合');
 const cat=data.tournaments?.catalog?.find(t=>t.id===row.tournamentId);
 if(!cat||cat.name!==spec.name||cat.seasonId!=='S43'||cat.team!=='solo'||cat.series!=='test-cup'||
 cat.mode!=='reload-zero-build'||cat.platform!=='mobile'||cat.sourceEventIds?.length!==1||cat.sourceEventIds[0]!==spec.event)
 return deny('大会カタログ不一致');
 const rule=rules.find(r=>r.id===row.tournamentId);
 if(rule?.autoApproval!=='verified-mobile-test-attendance'||rule.noPrizes!==true||rule.team!=='solo'||
 rule.matchCaps?.['単一ラウンド']!==8||rule.sessionMinutes!==90||
 ['cashPrizes','cosmeticRanks','cosmeticPrizes','prizePerVictory','teamPrizePerVictory','advance'].some(k=>rule[k]!==undefined))
 return deny('公式無賞金ルール不一致');
 const source='https://www.fortnite.com/competitive/events/'+spec.event+'/?region='+row.region+'&round='+win.windowId;
 if(row.source!==source||!data.players?.candidates?.some(p=>p.name===row.player)||
 !require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo')||
 require('./generic-review-only-core.cjs').MANIFEST.held?.some(x=>x.id===row.id))
 return deny('本人Epic ID・候補ID・出典の再照合が必要');
 const policy=prizeRule(rules,session,{fullEventId:'epicgames_'+spec.event+'_'+win.region,region:win.region,windowId:win.windowId,start:Date.parse(win.startUtc)});
 if(policy?.kind!=='no-cash'||estimatePrize({...row,teamSize:1,players:[row.player]},policy)?.perPlayer!==0)
 return deny('成績または試合数上限不一致');
 const coverage=leaderboardCoverage(row,win,cp,now);
 if(!['full','partial'].includes(coverage.kind)||!candidateObserved(row,cp,{unique:true}))
 return deny('成熟した連続順位表の取得が完了していません');
 if(data.results.some(r=>overlaps(r,row,data.players.confirmedAliases)))return deny('既存成績との重複疑い');
 const {reviewOnly,reviewReason,teamAccountIds,...record}=row;
 record.prize=0;
 record.note='公式無賞金Mobile Test Cup。終了4時間後以降の'+(coverage.kind==='full'?'完全順位表':'連続順位表（全ページ未取得）')+'・本人Epic ID・開催枠を照合。参加確認のみ、賞金$0。規則: '+rule.source;
 return {approved:true,record};
}
function evaluate(rows,windows,checkpoints,data,now=Date.now()){
 const byKey=new Map(windows.map(w=>[w.key,w])),approved=[],held=[],results=[...data.results];
 for(const row of rows.filter(r=>isMobile(r.tournamentId))){
  const matches=Object.entries(checkpoints||{}).filter(([,cp])=>cp?.proposals?.some(p=>p.id===row.id));
  if(matches.length!==1){held.push({id:row.id,reason:'保存開催枠が重複または欠落'});continue;}
  const [key,cp]=matches[0],out=decide(row,byKey.get(key),cp,{...data,results},now);
  if(out.approved){approved.push(out.record);results.push(out.record);}
  else held.push({id:row.id,reason:out.reason});
 }
 return {approved,held,participationIds:approved.map(r=>r.id)};
}
function verifyPublished(candidate,checkpoints,data,now=Date.now()){
 if(!isMobile(candidate?.tournamentId)||!data?.schedule||!Array.isArray(data.verifiedAccounts))return false;
 const matches=Object.entries(checkpoints||{}).filter(([,cp])=>cp?.proposals?.some(p=>p.id===candidate.id));
 if(matches.length!==1)return false;
 const [key,cp]=matches[0],original=cp.proposals.find(p=>p.id===candidate.id),spec=SPECS[candidate.tournamentId];
 const sessions=(data.schedule.sessions||[]).filter(s=>s.eventId===spec.event&&s.region===candidate.region&&s.dateJst===candidate.date&&key==='epicgames_'+spec.event+'_'+s.region+'/'+s.sourceWindowId);
 if(sessions.length!==1)return false;
 const s=sessions[0],win={key,eventId:spec.event,windowId:s.sourceWindowId,region:s.region,dateJst:s.dateJst,startUtc:s.startUtc,end:Date.parse(s.endUtc),seasonId:'S43',tournamentId:candidate.tournamentId,series:'test-cup',kind:'参加確認',round:spec.round};
 const verdict=decide(original,win,cp,data,now);
 return verdict.approved===true&&JSON.stringify(verdict.record)===JSON.stringify(candidate);
}
module.exports={isMobile,sessionFor,overlaps,decide,evaluate,verifyPublished};
