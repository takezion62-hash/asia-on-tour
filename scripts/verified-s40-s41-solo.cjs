'use strict';
// Narrow S40/S41 official Solo award gate; never infer a result from an incomplete or unverified identity.
const specs=Object.freeze(Object.fromEntries(Object.entries({"ch7s2-solo-victory":{"id":"ch7s2-solo-victory","seasonId":"S40","event":"S40_SoloVictoryCup","mode":"battle-royale","platform":"cross-platform","major":4000,"nac":2000,"minor":800,"s":2},"ch7s3-solo-victory-cup":{"id":"ch7s3-solo-victory-cup","seasonId":"S41","event":"S41_SoloVictoryCup","mode":"battle-royale","platform":"cross-platform","major":4000,"nac":2000,"minor":800,"s":3},"ch7s3-console-zb-solo-victory":{"id":"ch7s3-console-zb-solo-victory","seasonId":"S41","event":"S41_ConsoleVCC_SolosZB","mode":"zero-build","platform":"console","major":2000,"nac":2000,"minor":1000,"s":3}}).map(([id,s])=>[id,Object.freeze({...s,source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-'+s.s+'-official-rules'})])));
const {leaderboardCoverage,candidateObserved,coversRankBoundary}=require('./verified-partial-page.cjs');
const decline=reason=>({approved:false,reason});
// Exact independently observed FINAL cutoff, not a general relaxation of the rank boundary.
// Each Fortnite Tracker page explicitly states its own final cutoff and qualifying rank.
// Points equal to the cutoff are intentionally excluded (tie breakers).
const trackerProof=Object.freeze({
 'S40_SoloVictoryCup_Round1_Day2_ME':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-30',region:'ME',rank:800,points:192,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?window=S40_SoloVictoryCup_Round1_Day2_ME'}),
 'S41_ConsoleVCC_SolosZB_Event1Round1_ME':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-06-14',region:'ME',rank:1000,points:166,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event1Round1_ME'}),
 'S41_ConsoleVCC_SolosZB_Event2Round1_ME':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-06-21',region:'ME',rank:1000,points:166,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event2Round1_ME'}),
 'S41_ConsoleVCC_SolosZB_Event5Round1_ME':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-08-02',region:'ME',rank:1000,points:170,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event5Round1_ME'}),
 'S41_ConsoleVCC_SolosZB_Event2Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-06-21',region:'OCE',rank:1000,points:134,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event2Round1_OCE'}),
 'S41_ConsoleVCC_SolosZB_Event3Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-07-19',region:'OCE',rank:1000,points:139,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event3Round1_OCE'}),
 'S41_ConsoleVCC_SolosZB_Event5Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-08-02',region:'OCE',rank:1000,points:145,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event5Round1_OCE'}),
 'S40_SoloVictoryCup_Round1_Day1_ME':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-21',region:'ME',rank:800,points:192,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?page=41&window=S40_SoloVictoryCup_Round1_Day1_ME'}),
 'S40_SoloVictoryCup_Round1_Day3_ME':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-04-06',region:'ME',rank:800,points:172,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?page=77&window=S40_SoloVictoryCup_Round1_Day3_ME'}),
 'S41_ConsoleVCC_SolosZB_Event4Round1_ME':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-07-26',region:'ME',rank:1000,points:167,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?page=26&window=S41_ConsoleVCC_SolosZB_Event4Round1_ME'}),
 'S40_SoloVictoryCup_Round1_Day1_NAW':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-23',region:'NAW',rank:800,points:197,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAW?page=1&window=S40_SoloVictoryCup_Round1_Day1_NAW'}),
 'S40_SoloVictoryCup_Round1_Day2_NAW':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-30',region:'NAW',rank:800,points:187,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAW?page=0&window=S40_SoloVictoryCup_Round1_Day2_NAW'}),
 'S40_SoloVictoryCup_Round1_Day3_NAW':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-04-06',region:'NAW',rank:800,points:176,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAW?page=2&window=S40_SoloVictoryCup_Round1_Day3_NAW'}),
 'S40_SoloVictoryCup_Round1_Day4_NAW':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-04-13',region:'NAW',rank:800,points:183,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAW?page=110&window=S40_SoloVictoryCup_Round1_Day4_NAW'}),
 'S40_SoloVictoryCup_Round1_Day4_ME':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-04-13',region:'ME',rank:800,points:182,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?page=60&window=S40_SoloVictoryCup_Round1_Day4_ME'}),
 'S40_SoloVictoryCup_Round1_Day1_NAC':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-23',region:'NAC',rank:2000,points:199,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAC?window=S40_SoloVictoryCup_Round1_Day1_NAC'}),
 'S40_SoloVictoryCup_Round1_Day2_NAC':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-03-30',region:'NAC',rank:2000,points:188,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAC?window=S40_SoloVictoryCup_Round1_Day2_NAC'}),
 'S40_SoloVictoryCup_Round1_Day4_NAC':Object.freeze({tournamentId:'ch7s2-solo-victory',date:'2026-04-13',region:'NAC',rank:2000,points:184,source:'https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAC?page=1&window=S40_SoloVictoryCup_Round1_Day4_NAC'}),
 'S41_SoloVictoryCup_Round1_Day1_NAC':Object.freeze({tournamentId:'ch7s3-solo-victory-cup',date:'2026-06-14',region:'NAC',rank:2000,points:183,source:'https://fortnitetracker.com/events/epicgames_S41_SoloVictoryCup_NAC?page=0&window=S41_SoloVictoryCup_Round1_Day1_NAC'}),
 'S41_SoloVictoryCup_Round1_Day2_NAC':Object.freeze({tournamentId:'ch7s3-solo-victory-cup',date:'2026-06-21',region:'NAC',rank:2000,points:164,source:'https://fortnitetracker.com/events/epicgames_S41_SoloVictoryCup_NAC?page=0&window=S41_SoloVictoryCup_Round1_Day2_NAC'}),
 'S41_SoloVictoryCup_Round1_Day4_NAC':Object.freeze({tournamentId:'ch7s3-solo-victory-cup',date:'2026-07-26',region:'NAC',rank:2000,points:172,source:'https://fortnitetracker.com/events/epicgames_S41_SoloVictoryCup_NAC?page=21&window=S41_SoloVictoryCup_Round1_Day4_NAC'}),
 'S41_ConsoleVCC_SolosZB_Event3Round1_ME':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-07-19',region:'ME',rank:1000,points:162,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?page=8&window=S41_ConsoleVCC_SolosZB_Event3Round1_ME'}),
 'S41_ConsoleVCC_SolosZB_Event1Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-06-14',region:'OCE',rank:1000,points:129,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?page=38&window=S41_ConsoleVCC_SolosZB_Event1Round1_OCE'}),
 'S41_ConsoleVCC_SolosZB_Event4Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-07-26',region:'OCE',rank:1000,points:143,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?page=4&window=S41_ConsoleVCC_SolosZB_Event4Round1_OCE'}),
 'S41_ConsoleVCC_SolosZB_Event6Round1_OCE':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-08-09',region:'OCE',rank:1000,points:150,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?page=1&window=S41_ConsoleVCC_SolosZB_Event6Round1_OCE'}),
 'S41_ConsoleVCC_SolosZB_Event3Round1_EU':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-07-19',region:'EU',rank:2000,points:176,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_EU?page=72&window=S41_ConsoleVCC_SolosZB_Event3Round1_EU'}),
 'S41_ConsoleVCC_SolosZB_Event5Round1_EU':Object.freeze({tournamentId:'ch7s3-console-zb-solo-victory',date:'2026-08-02',region:'EU',rank:2000,points:182,source:'https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_EU?page=79&window=S41_ConsoleVCC_SolosZB_Event5Round1_EU'})
});
function cutoffEvidence(row,win,cp,coverage,cutoff){
 const proof=trackerProof[win?.windowId];
 if(!proof||row.tournamentId!==proof.tournamentId||row.kind!=='予選'||row.date!==proof.date||win.dateJst!==proof.date||row.region!==proof.region||win.region!==proof.region||cutoff!==proof.rank||row.rank>cutoff||!Number.isSafeInteger(row.points)||row.points<=proof.points||coverage.kind!=='partial'||!candidateObserved(row,cp,{unique:true}))return null;
 // A scan inconsistent with the independently observed cutoff cannot use it.
 if(cp.proposals.some(r=>Number.isSafeInteger(r.rank)&&Number.isSafeInteger(r.points)&&((r.rank<=cutoff&&r.points<proof.points)||(r.rank>cutoff&&r.points>proof.points))))return null;
 return proof;
}
function decide(rule,row,win,cp,data,now=Date.now()){
 const s=specs[row?.tournamentId];
 if(!s||!rule||rule.seasonId!==s.seasonId||rule.team!=='solo'||rule.eventIds?.length!==1||rule.eventIds[0]!==s.event||rule.source!==s.source||rule.prizePerVictory!==100||rule.finalWinPoints!==100||
  row.verified!==true||row.reviewOnly===true||row.seasonId!==s.seasonId||row.chapter!==7||row.season!==s.s||win?.tournamentId!==row.tournamentId||win.eventId!==s.event||win.seasonId!==s.seasonId||win.series!=='victory-cup'||row.region!==win.region||row.date!==win.dateJst||row.kind!==win.kind||row.round!==win.round)
  return decline('S40/S41公式大会・候補・開催枠不一致');
 const region=row.region,cutoff=region==='EU'?s.major:region==='NAC'?s.nac:['OCE','ME','BR','NAW'].includes(region)?s.minor:null;
 if(!cutoff||rule.advance?.[region]!==cutoff)return decline('公式地域別通過条件不一致');
 const w=String(win.windowId||''),prefix=s.event+'_',suffix='_'+region;
 if(!w.startsWith(prefix)||!w.endsWith(suffix))return decline('公式ウィンドウ不一致');
 const middle=w.slice(prefix.length,-suffix.length);
 const m=s.platform==='console'?middle.match(/^Event([1-9]\d*)_?Round([12])$/):middle.match(/^Round([12])_Day([1-9]\d*)$/);
 if(!m)return decline('公式ラウンド形式不一致');
 const round=Number(s.platform==='console'?m[2]:m[1]),n=Number(s.platform==='console'?m[1]:m[2]),q=round===1;
 const label=(s.platform==='console'?'Event ':'Day ')+n+' · Round '+round;
 if(row.round!==label+' / '+(q?'予選':'賞金決勝')||row.kind!==(q?'予選':'賞金決勝')||row.prize!==(q?0:null))return decline('候補ステージ不一致');
 const cat=data.tournaments?.catalog?.find(t=>t.id===rule.id);
 if(!cat||cat.name!==row.event||cat.mode!==s.mode||cat.platform!==s.platform||cat.team!=='solo'||cat.seasonId!==s.seasonId||cat.sourceEventIds?.length!==1||cat.sourceEventIds[0]!==s.event||!data.players?.candidates?.some(p=>p.name===row.player))
  return decline('大会・選手名鑑不一致');
 if(row.source!=='https://www.fortnite.com/competitive/events/'+s.event+'/?region='+region+'&round='+w)return decline('公式出典不一致');
 const nn=x=>Number.isSafeInteger(x)&&x>=0;
 if(!nn(row.rank)||row.rank<1||row.rank>cutoff||!nn(row.matches)||row.matches<1||row.matches>(q?8:3)||rule.matchCaps?.[row.kind] !== (q?8:3)||!nn(row.points)||!nn(row.kills)||!nn(row.vrs)||row.vrs>row.matches||(!q&&row.points!==row.vrs*100))
  return decline('通過順位・試合数・決勝VRポイント不一致');
 const coverage=leaderboardCoverage(row,win,cp,now);
 const independent=q?cutoffEvidence(row,win,cp,coverage,cutoff):null;
 if(!candidateObserved(row,cp,{unique:true})||!(coverage.kind==='full'||q&&coversRankBoundary(coverage,cutoff)||independent||!q&&row.vrs>0&&coverage.kind==='partial'&&row.points>0))return decline('確定順位表または通過境界未確認');
 if(!require('./saved-candidate-recheck.cjs').identityProof(row,win,data.verifiedAccounts||[],'solo'))return decline('本人Epic ID・候補ハッシュ未確認');
 if(data.results.some(x=>x.id===row.id||(x.tournamentId===row.tournamentId&&x.region===region&&x.date===row.date&&(x.player===row.player||x.players?.includes(row.player))&&(x.source===row.source||String(x.round||'').startsWith(label)))))return decline('既掲載戦績または重複');
 const {reviewReason,reviewOnly,teamAccountIds,...base}=row;
 return {approved:true,rule:rule.source,record:{...base,round:label+' / '+(q?'予選突破':'賞金決勝'),prize:q?0:row.vrs*100,note:'公式規則・本人Epic ID・終了4時間後以降の'+(coverage.kind==='full'?'完全順位表':'連続順位表')+'を照合。'+(q?'上位'+cutoff+'名の予選突破・賞金$0。':'決勝'+row.vrs+'VR、1VR=$100。資格・実際の支払い未確認。')+(independent?' 独立したTracker最終通過ライン'+independent.points+'ptを上回ることを確認（同点は保留）。出典: '+independent.source:'')+' 規則: '+rule.source}};
}
module.exports={specs,decide,cutoffEvidence};
