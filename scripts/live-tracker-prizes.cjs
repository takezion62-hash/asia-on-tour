'use strict';
const {individualRankPrize,payingRank,individualVrPrize,matchCap}=require('./tournament-rule-engine.cjs');
const SIZE={solo:1,duo:2,trio:3,squad:4};
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const SINGLE=new Set(['ch7s5-trios-cash-cup','ch7s5-arenas-cash-cup']);
const FINAL_RANK=new Set(['ch7s5-reload-zero-build-duos-cash-cup','ch7s5-playstation-cup-battle-royale','ch7s5-playstation-cup-zero-build']);
const FINAL_VR=new Set(['ch7s5-squads-victory-cup','ch7s5-performance-evaluation-trios','ch7s5-performance-evaluation-trios-all']);
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
function prizeRule(rules,s,w){
 if(!REGIONS.includes(s.region)||w.region!==s.region||w.fullEventId!=='epicgames_'+s.eventId+'_'+s.region||w.start!==Date.parse(s.startUtc))return null;
 const rs=(rules||[]).filter(r=>r.seasonId===s.seasonId&&r.eventIds?.includes(s.eventId));
 if(rs.length!==1)return null;
 const r=rs[0],prefix=r.windowIdPrefix||s.eventId,suffix='_'+s.region;
 if(typeof w.windowId!=='string')return null;
 // Touch-only session has no Event1 suffix, and is distinct from Mobile Only.
 if(r.id==='ch7s5-touch-only-mobile-test-cup'&&r.noPrizes===true&&s.stage==='単一ラウンド'&&s.round==='Session 1'&&w.windowId===s.eventId+suffix){
  const cap=matchCap(r,'単一ラウンド');
  return cap?{rule:r,kind:'no-cash',cap,limit:null,expected:SIZE[r.team],region:s.region}:null;
 }
 if(!w.windowId.startsWith(prefix+'_')||!w.windowId.endsWith(suffix)||!SIZE[r.team]||typeof r.source!=='string')return null;
 const body=w.windowId.slice(prefix.length+1,-suffix.length);
 const single=body.match(/^Event([1-9][0-9]*)$/),round=body.match(/^Event([1-9][0-9]*)_?Round([12])$/);
 const stage=s.stage,expected=SIZE[r.team];
 let kind=null,cap=null,limit=null;
 if(['ch7s5-zero-build-squads-test-cup','ch7s5-mobile-test-cup'].includes(r.id)&&r.noPrizes===true&&stage==='単一ラウンド'&&body==='Event1'&&s.round==='Event 1'){
  kind='no-cash';cap=matchCap(r,'単一ラウンド');
 }else if(SINGLE.has(r.id)&&stage==='単一ラウンド'&&single&&s.round==='Event '+Number(single[1])&&
  (r.id!=='ch7s5-trios-cash-cup'||Object.hasOwn(r.rankedEligibility||{},String(Number(single[1]))))){
  kind='rank';cap=matchCap(r,'単一ラウンド');
 }else if(FINAL_RANK.has(r.id)||FINAL_VR.has(r.id)){
  if(r.id==='ch7s5-performance-evaluation-trios-all'&&round?.[1]!=='1')return null;
  const named=r.roundWindows;
  const qualifier=named?body===named.qualifier&&s.round===named.qualifier:round?.[2]==='1'&&s.round==='Event '+Number(round[1])+' · Round 1';
  const final=named?body===named.final&&s.round===named.final:round?.[2]==='2'&&s.round==='Event '+Number(round[1])+' · Round 2';
  limit=r.advance?.[s.region];
  if(!Number.isSafeInteger(limit)||limit<1)return null;
  if(stage==='予選'&&qualifier){kind='no-cash';cap=matchCap(r,'予選')||(r.id==='ch7s5-reload-zero-build-duos-cash-cup'?matchCap(r,'単一ラウンド'):null);limit=null;}
  else if(stage==='決勝'&&final){kind=FINAL_VR.has(r.id)?'vr':'rank';cap=matchCap(r,'賞金決勝')||matchCap(r,'Performance決勝')||matchCap(r,'決勝');}
 }
 if(!kind||!cap)return null;
 if(kind==='rank'&&payingRank(r,s.region)===null)return null;
 if(kind==='vr'&&(!Number.isSafeInteger(r.prizePerVictory)||r.prizePerVictory<=0||!Number.isSafeInteger(r.finalWinPoints)||r.finalWinPoints<=0||
   (r.teamPrizePerVictory!==undefined&&r.teamPrizePerVictory!==r.prizePerVictory*expected)))return null;
 return {rule:r,kind,cap,limit,expected,region:s.region};
}
function estimatePrize(row,policy){
 if(!policy||row.teamSize!==policy.expected||!Number.isSafeInteger(row.rank)||row.rank<1||
 !Number.isSafeInteger(row.matches)||row.matches<1||row.matches>policy.cap||
 !nonnegative(row.points)||!nonnegative(row.kills)||!nonnegative(row.vrs)||row.vrs>row.matches||
 (policy.limit!==null&&row.rank>policy.limit)||!Array.isArray(row.players)||!row.players.length||
 row.players.length>row.teamSize||new Set(row.players).size!==row.players.length)return null;
 let perPlayer;
 if(policy.kind==='no-cash')perPlayer=0;
 else if(policy.kind==='rank')perPlayer=individualRankPrize(policy.rule,policy.region,row.rank);
 else {
  if(row.points!==row.vrs*policy.rule.finalWinPoints)return null;
  perPlayer=individualVrPrize(policy.rule,row.vrs);
 }
 const team=perPlayer===null?null:perPlayer*row.teamSize;
 const asia=perPlayer===null?null:perPlayer*row.players.length;
 if(!nonnegative(perPlayer)||!nonnegative(team)||!nonnegative(asia))return null;
 return {perPlayer,team,asia,currency:'USD',basis:policy.kind,ruleId:policy.rule.id,source:policy.rule.source};
}
module.exports={prizeRule,estimatePrize};
