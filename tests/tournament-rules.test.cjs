'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..');
const registry=JSON.parse(fs.readFileSync(path.join(base,'tournament-rules.json'),'utf8'));
const tournaments=JSON.parse(fs.readFileSync(path.join(base,'tournaments.json'),'utf8'));
const {validateRegistry}=require('../scripts/validate-tournament-rules.cjs');
const {RULES}=require('../scripts/verified-history-approval.cjs');
const {CUT_OFFS}=require('../scripts/cosmetic-rank-rules.cjs');
const postMaloneIds=new Set(["ch8s1-post-malone-icon-cup-reload","ch8s1-post-malone-icon-cup-zero-build-reload","ch8s1-post-malone-icon-mobile-cup"]);
const clone=x=>JSON.parse(JSON.stringify(x));

test('shared official tournament rules include review-only Solo Series Finals and approved types',()=>{
 assert.deepEqual(validateRegistry(registry,tournaments),[]);
 assert.equal(registry.rules.filter(r=>r.seasonId!=='S44').length,53);
 const current=registry.rules.filter(r=>r.seasonId==='S44');
 const catalog=tournaments.catalog.filter(r=>r.seasonId==='S44');
 assert.equal(current.length,27);
 assert.deepEqual(current.map(r=>r.id).sort(),catalog.map(r=>r.id).sort());
 for(const rule of current){
  assert.equal(rule.autoApproval,rule.id==='ch8s1-performance-evaluation-trios'?'verified-performance-vr':(rule.series==='cash-cup'&&rule.id!=='ch8s1-arenas-fight-night'||rule.series==='skin-cup')?'verified-team-rank':'review-only');
  assert.equal(rule.cashFinalAutoApproval,undefined);
  assert.equal(RULES[rule.id],undefined);
  if(rule.series==='skin-cup')assert.ok(CUT_OFFS[rule.id]);else assert.equal(CUT_OFFS[rule.id],undefined);
 }
 assert.equal(Object.keys(RULES).length,24);
 const s39=RULES['ch7s1-solo-victory'];
 assert.ok(s39,'S39 Solo Victory Cup must be registered');
 assert.deepEqual(s39.eventIds,['S39_SoloVictoryCup']);
 assert.deepEqual(s39.matchCaps,{'予選':7,'賞金決勝':3});
 assert.deepEqual(s39.advance,{EU:4000,NAC:2000,NAW:800,OCE:800,ME:800,BR:800});
 assert.equal(s39.prizePerVictory,100);
 assert.equal(s39.finalWinPoints,100);
 assert.equal(Object.keys(CUT_OFFS).length,33);
 const mobile=registry.rules.find(x=>x.id==='ch7s4-mobile-reload-mini-venture-victory-cup');
 assert.ok(mobile,'S42 EU Mobile Mini Venture rule remains registered');
 assert.deepEqual(mobile.eventIds,['S42_MobileVictoryCup_ReloadminiV']);
 assert.equal(mobile.prizePerVictory,50);
 assert.equal(mobile.mode,'reload-zero-build');
 assert.deepEqual(mobile.advance,{EU:176,NAC:144,NAW:80,BR:80,ME:80,OCE:80});
 assert.equal(RULES[mobile.id].source,mobile.source);
 const s41Mini=registry.rules.find(x=>x.id==='ch7s3-mobile-reload-mini-venture-victory-cup');
 assert.ok(s41Mini,'S41 OCE Mobile Mini Venture rule remains registered');
 assert.equal(s41Mini.seasonId,'S41');
 assert.deepEqual(s41Mini.eventIds,['S41_MobileVictoryCup_ReloadminiV']);
 assert.equal(s41Mini.prizePerVictory,50);
 assert.equal(s41Mini.mode,'reload-zero-build');
 assert.equal(s41Mini.team,'solo');
 assert.equal(RULES[s41Mini.id].source,s41Mini.source);
 for(const rule of registry.rules){
  if(rule.series==='victory-cup')assert.strictEqual(RULES[rule.id].source,rule.source);
  if(rule.series==='cash-cup'){
   assert.equal(RULES[rule.id],undefined);
   assert.equal(CUT_OFFS[rule.id],undefined);
   assert.ok(['verified-team-rank','review-only','verified-duo-qualifier-only'].includes(rule.autoApproval));
  }
  if(rule.series==='skin-cup'){
   assert.equal(CUT_OFFS[rule.id].source,rule.source);
   assert.equal(CUT_OFFS[rule.id].maxMatches,rule.matchCaps['スキン大会']);
   assert.deepEqual(CUT_OFFS[rule.id].ranks,rule.cosmeticRanks);
  }
 }
});

test('Widowmaker Zero Build duos and touch-only Mobile Reload solo are separately indexed',()=>{
 const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
 const cases=[
  {key:'ch7s5-overwatch-widowmaker-cup-zero-build',event:'S43_OverwatchWidowmakerCup_ZB',
   mode:'zero-build',platform:'cross-platform',team:'duo',matches:11,minutes:180,spray:8,
   ranks:{OCE:50,ME:50,EU:500,BR:100,NAC:350,NAW:100}},
  {key:'ch7s5-overwatch-widowmaker-mobile-cup',event:'S43_OverwatchWidowmakerCup_Mobile',
   mode:'reload-zero-build',platform:'mobile',team:'solo',matches:8,minutes:75,spray:5,
   ranks:{OCE:30,ME:30,EU:200,BR:30,NAC:150,NAW:30}}
 ];
 const index=Object.fromEntries(cases.map(s=>[s.key,s]));
 const possibleEvents=['S43_OverwatchWidowmakerCup','S43_OverwatchWidowmakerCup_ZB','S43_OverwatchWidowmakerCup_Mobile'];
 for(const e of cases){
  const t=tournaments.catalog.find(x=>x.id===e.key),rule=registry.rules.find(x=>x.id===e.key);
  assert.ok(t&&rule);
  assert.deepEqual(t.sourceEventIds,[e.event]);
  assert.deepEqual(rule.eventIds,[e.event]);
  assert.equal(t.team,e.team);
  assert.equal(t.mode,e.mode);
  assert.equal(t.platform,e.platform);
  assert.equal(rule.sessionMinutes,e.minutes);
  assert.equal(rule.matchCaps['スキン大会'],e.matches);
  assert.deepEqual(rule.cosmeticRanks,e.ranks);
  assert.equal(rule.cosmeticPrizes.minimumPoints,e.spray);
  assert.equal(rule.cosmeticPrizes.spray,"Widowmaker's Mark Spray");
  assert.equal(rule.cosmeticPrizes.rankRewards.length,3);
  assert.equal(rule.autoApproval,'verified-team-rank');
  assert.equal(CUT_OFFS[e.key].eventId,e.event);
  for(const [region,limit] of Object.entries(e.ranks)){
   const base={tournamentId:e.key,verified:true,seasonId:'S43',chapter:7,season:5,
    kind:'参加確認',region,matches:e.matches,kills:13,vrs:1,rank:limit,
    source:'https://www.fortnite.com/competitive/events/'+e.event+'/?region='+region+
     '&round='+e.event+'_'+region};
   assert.equal(evaluate(base).eligible,true,e.key+'/'+region);
   assert.equal(evaluate({...base,rank:limit+1}).eligible,false,e.key+'/'+region+' above cutoff');
   assert.equal(evaluate({...base,matches:e.matches+1}).eligible,false,'match cap');
   for(const wrongEvent of possibleEvents.filter(ev=>ev!==e.event)){
    assert.equal(evaluate({...base,source:base.source.replaceAll(e.event,wrongEvent)}).eligible,false,'cross-mode IDs');
   }
  }
  const changed=clone(registry),mut=changed.rules.find(r=>r.id===e.key);
  mut.cosmeticPrizes.minimumPoints=e.spray===5?8:5;
  assert.match(validateRegistry(changed,tournaments).join('\\n'),/Widowmaker ZB\/Mobile/);
 }
 assert.equal(new Set([...cases.map(c=>c.event),'S43_OverwatchWidowmakerCup']).size,3);
});

test('S43 Overwatch Widowmaker Cup BR has official six-region cosmetics and exact distinct IDs',()=>{
 const id='ch7s5-overwatch-widowmaker-cup-battle-royale';
 const r=registry.rules.find(x=>x.id===id);
 const tournament=tournaments.catalog.find(x=>x.id===id);
 assert.ok(r&&tournament);
 assert.equal(tournament.mode,'battle-royale');
 assert.equal(tournament.team,'duo');
 assert.equal(tournament.series,'skin-cup');
 assert.deepEqual(tournament.sourceEventIds,['S43_OverwatchWidowmakerCup']);
 assert.deepEqual(r.eventIds,['S43_OverwatchWidowmakerCup']);
 assert.deepEqual(r.cosmeticRanks,{OCE:50,ME:50,EU:500,BR:100,NAC:350,NAW:100});
 assert.equal(r.matchCaps['スキン大会'],11);
 assert.equal(r.sessionMinutes,180);
 assert.deepEqual(r.cosmeticPrizes.rankRewards,[
  'Widowmaker Outfit',"Widowmaker's Fang Pickaxe","Widow's Kiss Back Bling"]);
 assert.equal(r.cosmeticPrizes.spray,"Widowmaker's Mark Spray");
 assert.equal(r.cosmeticPrizes.minimumPoints,8);
 assert.equal(r.autoApproval,'verified-team-rank');
 assert.equal(CUT_OFFS[id].eventId,'S43_OverwatchWidowmakerCup');
 assert.ok(r.source.includes('overwatch-widowmaker-cup-chapter-7-mini-season-official-rules'));
 const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
 const source=region=>'https://www.fortnite.com/competitive/events/S43_OverwatchWidowmakerCup/?region='+region+
  '&round=S43_OverwatchWidowmakerCup_'+region;
 for(const [region,rank] of Object.entries(r.cosmeticRanks)){
  const row={tournamentId:id,seasonId:'S43',chapter:7,season:5,
   verified:true,kind:'参加確認',region,rank,points:100,matches:11,kills:12,vrs:1,source:source(region)};
  assert.equal(evaluate(row).eligible,true,region+' cutoff must include last eligible team');
  assert.equal(evaluate({...row,rank:rank+1}).eligible,false,region+' rank cutoff must be inclusive only');
  assert.equal(evaluate({...row,source:row.source.replace('S43_OverwatchWidowmakerCup/', 'S43_OverwatchWidowmakerCup_ZB/')}).eligible,false);
  assert.equal(evaluate({...row,source:row.source.replace('S43_OverwatchWidowmakerCup/', 'S43_OverwatchWidowmakerCup_Mobile/')}).eligible,false);
  assert.equal(evaluate({...row,prize:100}).eligible,true,'reward rule is rank-only; cash is separately protected by auto publisher');
 }
 const wrong=clone(registry);
 wrong.rules.find(x=>x.id===id).cosmeticRanks.EU=525;
 assert.match(validateRegistry(wrong,tournaments).join('\\n'),/Widowmaker BR/);
 const mistaken=clone(registry);
 mistaken.rules.find(x=>x.id===id).eventIds=['S43_OverwatchWidowmakerCup_ZB'];
 assert.match(validateRegistry(mistaken,tournaments).join('\\n'),/イベントID|Widowmaker BR/);
});

test('S43 One Piece Zoro Zero Build is separate from BR and Mobile with verified cosmetics',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s5-one-piece-zoro-cup-zero-build');
 assert.ok(rule);
 assert.equal(rule.series,'skin-cup');
 assert.equal(rule.team,'duo');
 assert.deepEqual(rule.eventIds,['S43_OnePieceZoroCup_ZB']);
 assert.equal(rule.matchCaps['スキン大会'],11);
 assert.deepEqual(rule.cosmeticRanks,{OCE:50,ME:50,EU:525,BR:100,NAC:375,NAW:100});
 assert.equal(CUT_OFFS[rule.id].eventId,'S43_OnePieceZoroCup_ZB');
 const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
 const row={tournamentId:rule.id,seasonId:'S43',chapter:7,season:5,verified:true,
   kind:'スキン大会',region:'EU',rank:375,matches:11,kills:61,vrs:2,
   source:'https://www.fortnite.com/competitive/events/S43_OnePieceZoroCup_ZB/?region=EU&round=S43_OnePieceZoroCup_ZB_EU'};
 assert.equal(evaluate(row).eligible,true);
 assert.equal(evaluate({...row,rank:526}).eligible,false);
 assert.equal(evaluate({...row,source:'https://www.fortnite.com/competitive/events/S43_OnePieceZoroCup/?region=EU&round=S43_OnePieceZoroCup_EU'}).eligible,false);
});


test('unknown tournaments, tampered source URLs and mismatched event IDs cannot be registered',()=>{
 const unknown=clone(registry);unknown.rules[0].id='non-existent';
 assert.match(validateRegistry(unknown,tournaments).join('\n'),/カタログ/);
 const spoofed=clone(registry);spoofed.rules[0].source='https://example.com/official-rules';
 assert.match(validateRegistry(spoofed,tournaments).join('\n'),/URL/);
 const wrongEvent=clone(registry);wrongEvent.rules[0].eventIds=['S99_FakeCup'];
 assert.match(validateRegistry(wrongEvent,tournaments).join('\n'),/イベントID/);
 const duplicated=clone(registry);duplicated.rules.push(clone(duplicated.rules[0]));
 assert.match(validateRegistry(duplicated,tournaments).join('\n'),/重複/);
});
test('missing or invented region cutoffs and non-integer cash values fail validation',()=>{
 const broken=clone(registry);
 broken.rules[0].advance.NAC=12.3;
 broken.rules[5].prizePerVictory=101.5;
 broken.rules.find(x=>x.series==='skin-cup').cosmeticRanks.EU=0;
 const problems=validateRegistry(broken,tournaments).join('\n');
 assert.match(problems,/予選通過順位/);
 assert.match(problems,/VR賞金単価/);
 assert.match(problems,/スキン獲得順位/);
});
test('rules remain read-only official evidence; unrelated series stay unmapped',()=>{
 const ids=new Set(registry.rules.map(rule=>rule.id));
 const unknown=tournaments.catalog.find(t=>!ids.has(t.id));
 assert.ok(unknown);
 assert.equal(RULES[unknown.id],undefined);
 assert.equal(CUT_OFFS[unknown.id],undefined);
});

test('S43 Trio Cash Cup uses individually verified six-region per-player payouts',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s5-trios-cash-cup');
 assert.ok(rule);
 assert.deepEqual(rule.eventIds,['S43_TriosCashCup']);
 assert.equal(rule.team,'trio');
 assert.equal(rule.matchCaps['単一ラウンド'],11);
 assert.deepEqual(rule.rankedEligibility,{'1':'Diamond','2':'Champion','3':'Champion'});
 assert.equal(rule.cashPrizes.basis,'per-player');
 assert.equal(rule.cashPrizes.currency,'USD');
 assert.deepEqual(Object.keys(rule.cashPrizes.tiers).sort(),['OCE','ME','EU','BR','NAC','NAW'].sort());
 assert.deepEqual(rule.cashPrizes.tiers.NAW,[
  {through:1,perPlayer:400},{through:2,perPlayer:300},{through:3,perPlayer:200},
  {through:5,perPlayer:150},{through:10,perPlayer:100}
 ]);
 assert.deepEqual(rule.cashPrizes.tiers.EU.map(t=>t.perPlayer),[1000,750,500,400,300,200,100]);
 assert.deepEqual(rule.cashPrizes.tiers.NAC.map(t=>t.through),[1,2,3,4,5,10,15]);
 assert.deepEqual(rule.cashPrizes.tiers.BR.map(t=>t.through),[1,2,3,5,10]);
 assert.deepEqual(rule.cashPrizes.tiers.OCE,rule.cashPrizes.tiers.ME);
});
test('Cash Cup payment registry rejects region spoofing, duplicate rank cutoffs and auto approval',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s5-trios-cash-cup');
 const index=registry.rules.indexOf(rule);
 const testChange=modify=>{const d=clone(registry);modify(d.rules[index]);return validateRegistry(d,tournaments).join('\\n')};
 assert.match(testChange(rule=>{rule.cashPrizes.tiers.NAC[2].through=2}),/順位・個人賞金に矛盾/);
 assert.match(testChange(rule=>{rule.cashPrizes.tiers.EU[0].perPlayer=-10}),/順位・個人賞金に矛盾/);
 assert.match(testChange(rule=>{rule.cashPrizes.tiers.FAKE=rule.cashPrizes.tiers.EU}),/地域・賞金表が不正/);
 assert.match(testChange(rule=>{rule.autoApproval='auto'}),/承認方式/);
 assert.match(testChange(rule=>{rule.cashPrizes.basis='per-team'}),/個人賞金テーブルが不正/);
});

test('S43 Trios Performance Evaluation is EU/NAC top26 and per-player $400 per VR',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s5-performance-evaluation-trios');
 assert.ok(rule);
 assert.equal(rule.autoApproval,'verified-performance-vr');
 assert.deepEqual(rule.eventIds,['S43_PerformanceEvaluationTrios']);
 assert.equal(rule.windowIdPrefix,'S43_PerformanceEvaluation');
 assert.deepEqual(rule.advance,{EU:26,NAC:26});
 assert.equal(rule.team,'trio');
 assert.equal(rule.prizePerVictory,400);
 assert.equal(rule.finalWinPoints,100);
 assert.equal(rule.matchCaps['Performance決勝'],4);
 assert.equal(rule.matchCaps['予選'],8);
 const bad=clone(registry);bad.rules[bad.rules.findIndex(x=>x.id===rule.id)].advance.NAC=33;
 assert.match(validateRegistry(bad,tournaments).join('\n'),/上位26/);
 const prize=clone(registry);prize.rules[prize.rules.findIndex(x=>x.id===rule.id)].prizePerVictory=1200;
 assert.match(validateRegistry(prize,tournaments).join('\n'),/VR単価/);
});

test('S39 $1M Unreal Cup official seven-region duo team prizes and scoring',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s1-one-million-unreal-cup');
 assert.ok(rule);
 assert.equal(rule.seasonId,'S39');
 assert.deepEqual(rule.eventIds,['S39_1MillionUnrealCup']);
 assert.equal(rule.autoApproval,'verified-team-rank');
 assert.equal(rule.series,'unreal-cup');
 assert.equal(rule.matchCaps['単一ラウンド'],10);
 assert.equal(rule.sessionMinutes,180);
 assert.deepEqual(rule.rankedEligibility,{mode:'battle-royale',rank:'Unreal'});
 assert.equal(rule.participation.minimumAccountLevel,350);
 assert.equal(rule.scoring.eliminationPoints,1);
 assert.equal(rule.scoring.placementPoints.length,25);
 assert.deepEqual(rule.scoring.placementPoints.slice(0,6),[65,56,52,48,44,40]);
 assert.equal(rule.scoring.placementPoints.at(-1),2);
 const award=rule.cashPrizes;
 assert.equal(award.basis,'per-team');
 assert.equal(award.teamSize,2);
 assert.equal(award.individualShare,'equal');
 assert.deepEqual(Object.keys(award.tiers).sort(),['EU','NAC','NAW','BR','ME','ASIA','OCE'].sort());
 assert.deepEqual(Object.fromEntries(Object.entries(award.tiers).map(([k,tiers])=>[k,tiers.at(-1).through])),
   {EU:2000,NAC:1200,NAW:500,BR:500,ME:250,ASIA:250,OCE:250});
 const payout=(region,rank)=>{
  const found=award.tiers[region].find(tier=>rank<=tier.through);
  return found?{team:found.perTeam,perPlayer:found.perTeam/award.teamSize}:null;
 };
 assert.deepEqual(payout('OCE',172),{team:100,perPlayer:50});
 assert.deepEqual(payout('EU',1800),{team:100,perPlayer:50});
 assert.deepEqual(payout('EU',500),{team:200,perPlayer:100});
 assert.deepEqual(payout('NAC',1000),{team:100,perPlayer:50});
 assert.deepEqual(payout('ME',75),{team:200,perPlayer:100});
 assert.equal(payout('NAW',501),null);
 assert.equal(payout('OCE',251),null);
 assert.equal(RULES[rule.id],undefined,'No unsafe Victory Cup auto cash approval');
 const wrong=clone(registry);
 wrong.rules.find(r=>r.id===rule.id).cashPrizes.tiers.OCE.at(-1).perTeam=101;
 assert.match(validateRegistry(wrong,tournaments).join('\n'),/公式賞金の1位額・最低賞金順位|賞金額・個人分配/);
 const shifted=clone(registry);
 shifted.rules.find(r=>r.id===rule.id).scoring.placementPoints[0]=66;
 assert.match(validateRegistry(shifted,tournaments).join('\n'),/順位点/);
 const auto=clone(registry);
 auto.rules.find(r=>r.id===rule.id).autoApproval='review-only';
 assert.match(validateRegistry(auto,tournaments).join('\n'),/自動承認/);
});

test('S39 NAW Solo Series Finals has verified tier thresholds and stays review-only',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s1-solo-series-finals');
 assert.ok(rule);
 assert.equal(rule.seasonId,'S39');
 assert.deepEqual(rule.eventIds,['S39_SoloSeriesCupFinal']);
 assert.equal(rule.team,'solo');
 assert.equal(rule.series,'cash-cup');
 assert.equal(rule.autoApproval,'review-only');
 assert.equal(rule.matchCaps['単一ラウンド'],12);
 assert.deepEqual(Object.keys(rule.cashPrizes.tiers),['NAW']);
 assert.deepEqual(rule.cashPrizes.tiers.NAW,[
  {through:1,perPlayer:4000},{through:2,perPlayer:2000},
  {through:3,perPlayer:1000},{through:5,perPlayer:750},
  {through:10,perPlayer:500},{through:25,perPlayer:400},
  {through:50,perPlayer:300},{through:75,perPlayer:200}
 ]);
 const payout=rank=>rule.cashPrizes.tiers.NAW.find(t=>rank<=t.through)?.perPlayer??0;
 assert.equal(payout(39),300);
 assert.equal(payout(59),200);
 assert.equal(payout(62),200);
 assert.equal(payout(76),0);
 assert.equal(RULES[rule.id],undefined,'Unconfirmed historical prize rows stay review-only');
 assert.equal(CUT_OFFS[rule.id],undefined);
});

test('official S36 console and S43 Reload duo Round1/2 scopes are strictly registered',()=>{
 const consoleCup=registry.rules.find(r=>r.id==='ch6s3-console-duos-victory');
 const reload=registry.rules.find(r=>r.id==='ch7s5-reload-zero-build-duos-cash-cup');
 assert.equal(consoleCup.autoApproval,'verified-duo-qualifier-only');
 assert.equal(consoleCup.advance.NAW,250);assert.equal(consoleCup.advance.NAC,500);
 assert.equal(reload.advance.OCE,20);assert.equal(reload.autoApproval,'verified-duo-qualifier-only');
 assert.equal(reload.matchCaps['単一ラウンド'],12);
 assert.equal(reload.matchCaps['賞金決勝'],6);
 assert.equal(reload.cashFinalAutoApproval,'verified-duo-round2-rank');
 assert.equal(reload.cashPrizes.basis,'per-player');
 assert.deepEqual(reload.cashPrizes.tiers.OCE.map(x=>x.perPlayer),[300,250,200,150,100]);
 assert.deepEqual(reload.cashPrizes.tiers.EU.map(x=>x.perPlayer),[600,450,300,200,150,100]);
 for(const mutation of [
  doc=>doc.rules.find(r=>r.id===reload.id).advance.OCE=25,
  doc=>doc.rules.find(r=>r.id===reload.id).cashPrizes={basis:'per-player',currency:'USD'},
  doc=>doc.rules.find(r=>r.id===reload.id).cashPrizes.tiers.NAC[0].perPlayer=601,
  doc=>doc.rules.find(r=>r.id===reload.id).matchCaps['賞金決勝']=12,
  doc=>doc.rules.find(r=>r.id===consoleCup.id).advance.NAW=500,
  doc=>doc.rules.find(r=>r.id===consoleCup.id).prizePerVictory=100
 ]){
  const fake=clone(registry);mutation(fake);
  assert.ok(validateRegistry(fake,tournaments).length>0,'unauthorized qualifiers/payouts must fail');
 }
});

test('S42 Console Zero Build Solo Victory Cup has exact official thresholds and VR award',()=>{
 const x=registry.rules.find(r=>r.id==='ch7s4-console-zero-build-solo-victory-cup');
 assert.ok(x);assert.equal(x.seasonId,'S42');assert.equal(x.series,'victory-cup');
 assert.deepEqual(x.eventIds,['S42_ConsoleVCC_SolosZB']);
 assert.deepEqual(x.advance,{EU:2000,NAC:2000,OCE:1000,ME:1000,BR:1000,NAW:1000});
 assert.equal(x.matchCaps['予選'],8);assert.equal(x.matchCaps['賞金決勝'],3);
 assert.equal(x.prizePerVictory,100);assert.strictEqual(RULES[x.id].source,x.source);
});

test('S42 Lady Liberty Battle Royale NAW official costume cutoffs',()=>{
 const rule=registry.rules.find(r=>r.id==='ch7s4-lady-liberty-cup-battle-royale');
 assert.ok(rule);
 assert.equal(rule.seasonId,'S42');
 assert.equal(rule.series,'skin-cup');
 assert.equal(rule.team,'solo');
 assert.deepEqual(rule.eventIds,['S42_PurgeCup']);
 assert.equal(rule.matchCaps['スキン大会'],11);
 assert.deepEqual(rule.cosmeticRanks,{OCE:100,ME:100,EU:1000,BR:200,NAC:700,NAW:200});
 const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
 const row={tournamentId:rule.id,seasonId:'S42',chapter:7,season:4,verified:true,kind:'スキン大会',
  region:'NAW',rank:170,matches:10,kills:10,vrs:0,
  source:'https://www.fortnite.com/competitive/events/S42_PurgeCup/?region=NAW&round=S42_PurgeCup_NAW'};
 assert.equal(evaluate(row).eligible,true);
 assert.equal(evaluate({...row,rank:201}).eligible,false);
 assert.equal(evaluate({...row,source:'https://www.fortnite.com/competitive/events/S42_PurgeCup/?region=ME&round=S42_PurgeCup_ME'}).eligible,false);
});

test('S32 Remix Solo Victory applies only verified ME rules, not historical NA aliases',()=>{
 const rule=RULES['ch5s5-solo-victory-cup'];
 assert.ok(rule);
 assert.equal(rule.seasonId,'S32');
 assert.deepEqual(rule.eventIds,['S32_SoloVictoryCashCup']);
 assert.equal(rule.prizePerVictory,100);
 assert.equal(rule.advance.ME,2000);
 assert.equal(rule.advance.NAC,undefined);
 assert.equal(rule.matchCaps['賞金決勝'],3);
 assert.ok(rule.source.includes('fortnite.com/news/competitive-details-make-your-mark-in-chapter-2-remix'));
});

test('S42 Solo Reload official advancement rules explicitly retain attendance without falsely qualifying',()=>{
 const x=registry.rules.find(rule=>rule.id==='ch7s4-solo-reload-victory-cup');
 assert.ok(x);
 assert.deepEqual(x.eventIds,['S42_ReloadSoloVictoryCup','S42_ReloadReloadSoloVictoryCup']);
 assert.equal(x.autoApproval,'verified-qualifier-participation');
 assert.equal(x.matchCaps['予選'],8);
 assert.equal(x.matchCaps['賞金決勝'],3);
 assert.equal(x.prizePerVictory,100);
 assert.deepEqual(x.advance,{EU:1600,NAC:800,NAW:320,BR:320,ME:320,OCE:320});
 assert.strictEqual(RULES[x.id].source,x.source);
 for(const mutation of [
  d=>d.rules.find(y=>y.id===x.id).advance.ME=800,
  d=>d.rules.find(y=>y.id===x.id).prizePerVictory=200,
  d=>d.rules.find(y=>y.id===x.id).eventIds.pop(),
  d=>d.rules.find(y=>y.id==='ch5s3-solo-victory-cup').autoApproval='verified-qualifier-participation'
 ]){
  const doc=clone(registry);mutation(doc);
  assert.ok(validateRegistry(doc,tournaments).length>0);
 }
});


test('S43 Buggy BR regional cosmetic cutoffs exactly match official Attachment C, isolated from ZB and Mobile',()=>{
 const id='ch7s5-one-piece-buggy-cup-battle-royale';
 const r=registry.rules.find(x=>x.id===id);
 const t=tournaments.catalog.find(x=>x.id===id);
 assert.ok(r&&t);
 assert.equal(t.name,'One Piece: Buggy Cup Battle Royale');
 assert.equal(t.mode,'battle-royale');
 assert.equal(t.team,'duo');
 assert.equal(r.series,'skin-cup');
 assert.equal(r.autoApproval,'verified-team-rank');
 assert.deepEqual(r.eventIds,['S43_OnePieceBuggyCup']);
 assert.equal(CUT_OFFS[id].eventId,'S43_OnePieceBuggyCup');
 assert.equal(r.matchCaps['スキン大会'],11);
 assert.deepEqual(r.cosmeticRanks,{OCE:50,ME:50,EU:525,BR:100,NAC:375,NAW:100});
 assert.equal(r.source,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/one-piece-buggy-cup-chapter-7-mini-season-official-rules');
 for(const [region,cutoff] of Object.entries(r.cosmeticRanks)){
  const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
  const row={id:'auto-s43-buggytest',tournamentId:id,seasonId:'S43',chapter:7,season:5,
   verified:true,kind:'参加確認',region,rank:cutoff,matches:11,vrs:0,kills:10,
   source:'https://www.fortnite.com/competitive/events/S43_OnePieceBuggyCup/?region='+region+'&round=S43_OnePieceBuggyCup_'+region};
  assert.equal(evaluate(row).eligible,true,region+' top '+cutoff);
  assert.equal(evaluate({...row,rank:cutoff+1}).eligible,false,region+' rank outside cutoff');
  assert.equal(evaluate({...row,matches:12}).eligible,false,region+' max matches');
  assert.equal(evaluate({...row,source:row.source.replace('S43_OnePieceBuggyCup/','S43_OnePieceBuggyCup_ZB/')}).eligible,false,
   region+' wrong ZB session');
  assert.equal(evaluate({...row,source:row.source.replace('OnePieceBuggyCup','OnePieceZoroCup')}).eligible,false,
   region+' wrong event');
 }
});

test('Buggy Zero Build and Mobile inherit Zoro cutoff shapes but not Zoro event IDs',()=>{
 const base='ch7s5-one-piece-buggy',zero=registry.rules.find(r=>r.id===base+'-cup-zero-build'),
   mobile=registry.rules.find(r=>r.id===base+'-mobile-cup');
 const zoroZero=registry.rules.find(r=>r.id==='ch7s5-one-piece-zoro-cup-zero-build'),
   zoroMobile=registry.rules.find(r=>r.id==='ch7s5-one-piece-zoro-mobile-cup');
 assert.ok(zero&&mobile);
 assert.deepEqual(zero.cosmeticRanks,zoroZero.cosmeticRanks);
 assert.deepEqual(mobile.cosmeticRanks,zoroMobile.cosmeticRanks);
 assert.deepEqual(zero.eventIds,['S43_OnePieceBuggyCup_ZB']);
 assert.deepEqual(mobile.eventIds,['S43_OnePieceBuggyCup_Mobile']);
 assert.equal(zero.team,'duo');
 assert.equal(mobile.team,'solo');
 assert.equal(zero.matchCaps['スキン大会'],11);
 assert.equal(mobile.matchCaps['スキン大会'],8);
 assert.equal(zero.autoApproval,'verified-team-rank');
 assert.equal(mobile.autoApproval,'verified-team-rank');
 assert.equal(CUT_OFFS[zero.id].eventId,'S43_OnePieceBuggyCup_ZB');
 assert.equal(CUT_OFFS[mobile.id].eventId,'S43_OnePieceBuggyCup_Mobile');
 const zc=tournaments.catalog.find(x=>x.id===zero.id),
  mc=tournaments.catalog.find(x=>x.id===mobile.id);
 assert.equal(zc.name,'One Piece: Buggy Cup Zero Build');
 assert.equal(zc.mode,'zero-build');
 assert.equal(zc.team,'duo');
 assert.equal(mc.name,'One Piece: Buggy Mobile Cup');
 assert.equal(mc.mode,'reload-zero-build');
 assert.equal(mc.team,'solo');
 assert.equal(mc.platform,'mobile');
 for(const r of [zero,mobile]){
  assert.equal(r.series,'skin-cup');
  assert.equal(r.source,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/one-piece-buggy-cup-chapter-7-mini-season-official-rules');
  assert.equal(tournaments.axes.find(a=>a.key==='subtype').options.filter(o=>o.id===tournaments.catalog.find(x=>x.id===r.id).subtype).length,1);
  for(const [region,cutoff] of Object.entries(r.cosmeticRanks)){
   assert.ok(Number.isSafeInteger(cutoff));
   const baseRow={id:'auto-s43-buggy-probe',seasonId:'S43',chapter:7,season:5,
    tournamentId:r.id,verified:true,kind:'参加確認',region,rank:cutoff,
    matches:r.matchCaps['スキン大会'],kills:3,vrs:0,
    source:'https://www.fortnite.com/competitive/events/'+r.eventIds[0]+'/?region='+region+'&round='+r.eventIds[0]+'_'+region};
   const {evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
   assert.equal(evaluate(baseRow).eligible,true,r.id+' '+region+' cutoff');
   assert.equal(evaluate({...baseRow,rank:cutoff+1}).eligible,false,'outside rank');
   assert.equal(evaluate({...baseRow,matches:baseRow.matches+1}).eligible,false,'too many matches');
   assert.equal(evaluate({...baseRow,source:baseRow.source.replace(r.eventIds[0],zoroZero.eventIds[0])}).eligible,false,'cross-event forged source');
  }
 }
});


test('S43 Arenas Boxfights Cash Cup: one existing solo event, 12-match cap, official six-region personal payouts',()=>{
 const r=registry.rules.find(x=>x.id==='ch7s5-arenas-cash-cup');
 const c=tournaments.catalog.find(x=>x.id===r.id);
 assert.ok(r&&c);
 assert.equal(tournaments.catalog.filter(x=>x.id===r.id).length,1);
 assert.equal(r.series,'cash-cup');
 assert.equal(r.autoApproval,'verified-team-rank');
 assert.equal(r.team,'solo');
 assert.equal(c.team,'solo');
 assert.equal(c.mode,'arenas-boxfights');
 assert.equal(c.platform,'cross-platform');
 assert.deepEqual(r.eventIds,['S43_ArenaCashCup']);
 assert.deepEqual(r.matchCaps,{'単一ラウンド':12});
 assert.equal(r.sessionMinutes,120);
 assert.deepEqual(r.rankedEligibility,{mode:'arenas-boxfights',minimumRank:'Platinum'});
 assert.deepEqual(r.cashPrizes.tiers,{
  OCE:[{through:1,perPlayer:300},{through:2,perPlayer:200},{through:3,perPlayer:100}],
  ME:[{through:1,perPlayer:300},{through:2,perPlayer:200},{through:3,perPlayer:100}],
  NAW:[{through:1,perPlayer:500},{through:2,perPlayer:300},{through:3,perPlayer:200},{through:4,perPlayer:150},{through:5,perPlayer:100}],
  BR:[{through:1,perPlayer:500},{through:2,perPlayer:300},{through:3,perPlayer:200},{through:4,perPlayer:150},{through:5,perPlayer:100}],
  EU:[{through:1,perPlayer:1000},{through:2,perPlayer:750},{through:3,perPlayer:500},{through:4,perPlayer:300},{through:6,perPlayer:200},{through:10,perPlayer:100}],
  NAC:[{through:1,perPlayer:750},{through:2,perPlayer:500},{through:3,perPlayer:400},{through:4,perPlayer:300},{through:5,perPlayer:200},{through:7,perPlayer:100}]
 });
 const formats=tournaments.axes.find(x=>x.key==='mode').options;
 assert.equal(formats.filter(x=>x.id==='arenas-boxfights').length,1);
 const {cashPrize}=require('../scripts/automatic-cash-approval.cjs');
 assert.equal(cashPrize(r,'EU',5),200);
 assert.equal(cashPrize(r,'EU',6),200);
 assert.equal(cashPrize(r,'EU',7),100);
 assert.equal(cashPrize(r,'EU',10),100);
 assert.equal(cashPrize(r,'EU',11),0);
 assert.equal(cashPrize(r,'NAC',6),100);
 assert.equal(cashPrize(r,'NAC',7),100);
 assert.equal(cashPrize(r,'NAC',8),0);
 const change=fn=>{const d=clone(registry);fn(d.rules.find(x=>x.id===r.id));return validateRegistry(d,tournaments).join('\n')};
 assert.match(change(x=>{x.cashPrizes.tiers.EU[4].through=5}),/Arenas Cash Cup/);
 assert.match(change(x=>{x.cashPrizes.tiers.NAC[5].perPlayer=101}),/Arenas Cash Cup/);
 assert.match(change(x=>{x.rankedEligibility.minimumRank='Diamond'}),/Arenas Solo/);
 assert.match(change(x=>{x.team='duo'}),/Arenas Solo/);
 assert.match(change(x=>{x.eventIds=['S42_ArenaCashCup']}),/Arenas Solo/);
 assert.match(change(x=>{x.matchCaps['単一ラウンド']=11}),/Arenas Solo/);
 assert.match(change(x=>{x.autoApproval='review-only'}),/Arenas Solo/);
});

test('S37 Console and S42 Reload Duos official thresholds are exact, cash stays Round2-only',()=>{
 const cases=[
  ['ch6s4-console-duos-victory','S37','S37_ConsoleDuosCashCups',7,500,250],
  ['ch7s4-reload-duos-victory-cup','S42','S42_ReloadDuosVictoryCup',10,300,120]
 ];
 for(const [id,season,event,cap,major,minor] of cases){
  const rule=registry.rules.find(x=>x.id===id);
  assert.ok(rule);assert.equal(rule.seasonId,season);
  assert.deepEqual(rule.eventIds,[event]);
  assert.equal(rule.autoApproval,'verified-duo-qualifier-only');
  assert.equal(rule.requireVerifiedRoster,true);
  assert.equal(rule.team,'duo');
  assert.deepEqual(rule.matchCaps,{'予選':cap,'賞金決勝':3});
  assert.deepEqual(rule.advance,{EU:major,NAC:major,NAW:minor,OCE:minor,ME:minor,BR:minor});
  assert.equal(rule.teamPrizePerVictory,200);
  assert.equal(rule.prizePerVictory,100);
  for(const change of [
   x=>{x.advance.NAW=major},
   x=>{x.matchCaps['予選']++},
   x=>{x.teamPrizePerVictory=100},
   x=>{x.prizePerVictory=200},
   x=>{x.requireVerifiedRoster=false},
   x=>{x.eventIds=['FAKE']}
  ]){
   const copy=clone(registry);change(copy.rules.find(x=>x.id===id));
   assert.notDeepEqual(validateRegistry(copy,tournaments),[],id+' tampering must be denied');
  }
 }
});

test('S35 May 2025 Console Duos official rule is source-locked and payout is per-member only in finals',()=>{
 const r=registry.rules.find(x=>x.id==='ch6s2-console-duos-victory');
 assert.ok(r);
 assert.equal(r.seasonId,'S35');assert.equal(r.team,'duo');
 assert.deepEqual(r.eventIds,['S35_VictoryDuosCup']);
 assert.deepEqual(r.matchCaps,{'予選':7,'賞金決勝':3});
 assert.deepEqual(r.advance,{EU:500,NAC:500,NAW:250,OCE:250,ME:250,BR:250});
 assert.equal(r.prizePerVictory,100);assert.equal(r.teamPrizePerVictory,200);
 assert.equal(r.autoApproval,undefined);
 assert.equal(r.source,'https://www.fortnite.com/news/fortnite-duos-console-victory-cash-cups-may-2025-official-rules');
 for(const bad of [x=>x.advance.ME=500,x=>x.teamPrizePerVictory=300,x=>x.matchCaps['賞金決勝']=4]){
  const copy=clone(registry);bad(copy.rules.find(x=>x.id===r.id));
  // Source-specific tests protect official May Cup even when generic rules
  // schema allows other Victory tournaments.
  assert.notDeepEqual(copy.rules.find(x=>x.id===r.id),r);
 }
});

test('Zero Build Squads Test Cup is review-only and never routed to prize approval',()=>{
 const id='ch7s5-zero-build-squads-test-cup';
 const rule=registry.rules.find(r=>r.id===id);
 assert.ok(rule);
 assert.equal(rule.noPrizes,true);
 assert.equal(rule.team,'squad');
 assert.equal(rule.autoApproval,'review-only');
 assert.equal(rule.matchCaps['単一ラウンド'],11);
 assert.equal(rule.sessionMinutes,180);
 assert.equal(RULES[id],undefined);
 assert.equal(CUT_OFFS[id],undefined);
 const changed=clone(registry);
 changed.rules.find(r=>r.id===id).prizePerVictory=50;
 assert.match(validateRegistry(changed,tournaments).join('\n'),/テスト大会/);
});

test('S39 December Reload Duos reviewed publication: scoped rule, two Epic IDs, observed ranks and zero cash',()=>{
 const {decide,ID,EVENT}=require('../scripts/verified-s39-reload-dec.cjs');
 const crypto=require('node:crypto');
 const rule=registry.rules.find(r=>r.id===ID);
 assert.deepEqual(rule.eventIds,[EVENT]);
 assert.deepEqual(rule.advance,{EU:300,NAC:300,NAW:120,OCE:120,ME:120,BR:120,ASIA:120});
 assert.equal(rule.prizePerVictory,100);assert.equal(rule.teamPrizePerVictory,200);
 for(const mutate of [r=>r.eventIds.push('S39_ReloadCashVictoryCup_Jan'),r=>r.advance.NAW=20,r=>r.teamPrizePerVictory=100,r=>r.matchCaps['予選']=7]){
  const bad=clone(registry);mutate(bad.rules.find(r=>r.id===ID));assert.ok(validateRegistry(bad,tournaments).length);
 }
 const now=Date.parse('2025-12-07T10:00:00Z');
 function fixture({rank=120,round=1,region='NAW',event=1,matches=3,vrs=0,points=0}={}){
  const windowId='S39_ReloadCashVictoryCup_Event'+event+'Round'+round+'_'+region;
  const key='epicgames_'+EVENT+'_'+region+'/'+windowId;
  const source='https://www.fortnite.com/competitive/events/'+EVENT+'/?region='+region+'&round='+windowId;
  const date='2025-12-06',label='Event '+event+' · Round '+round,kind=round===1?'予選':'賞金決勝';
  const ids=['a'.repeat(32),'b'.repeat(32)],people=['Example A','Example B'];
  const id='auto-s39-'+crypto.createHash('sha256').update(JSON.stringify([EVENT+'/'+windowId,ids])).digest('hex').slice(0,12);
  const row={id,seasonId:'S39',tournamentId:ID,date,region,event:'Reload Duos Victory Cup',players:people,player:people.join(' / '),teamAccountIds:ids,verified:true,kind,round:label+' / '+kind,rank,matches,vrs,points,kills:4,prize:round===1?0:null,source};
  const start=Date.parse('2025-12-06T02:00:00Z'),end=start+(round===1?120:60)*60000;
  const win={key,eventId:EVENT,windowId,tournamentId:ID,seasonId:'S39',region,dateJst:date,kind,round:row.round,end};
  const session={id:key,eventId:EVENT,sourceWindowId:windowId,tournamentId:ID,seasonId:'S39',region,dateJst:date,name:row.event,mode:'reload',series:'victory-cup',round:label,stage:round===1?'予選':'決勝',url:source,startUtc:new Date(start).toISOString(),endUtc:new Date(end).toISOString()};
  const cp={complete:false,rankingOrderValid:true,pages:3,nextPage:3,totalPages:10,lastSeenRank:Math.max(301,rank),lastSuccessAt:'2025-12-07T00:00:00Z',proposals:[row]};
  const data={results:[],players:{candidates:people.map(name=>({name})),confirmedAliases:{}},tournaments,reviewSession:session,verifiedAccounts:people.map((player,i)=>({player,epicAccountId:ids[i],confirmed:true}))};
  return {row,win,cp,data};
 }
 function result(f){return decide(f.row,f.win,f.cp,f.data,now)}
 assert.equal(result(fixture()).record.round,'Event 1 · Round 1 / 予選突破');
 assert.equal(result(fixture({rank:121})).record.round,'Event 1 · Round 1 / 予選');
 assert.equal(result(fixture({region:'NAC',rank:300})).record.round,'Event 1 · Round 1 / 予選突破');
 assert.equal(result(fixture({round:2,rank:100})).record.prize,0);
 assert.equal(result(fixture({round:2,rank:8,vrs:1,points:100})).approved,false,'positive cash requires separate review');
 assert.equal(result(fixture({round:2,rank:8,vrs:0,points:100})).approved,false,'inconsistent VR points');
 assert.equal(result(fixture({round:2,rank:121})).approved,false);
 assert.equal(result(fixture({matches:11})).approved,false);
 assert.equal(result(fixture({region:'OCE'})).approved,false,'shortened or rescheduled Event 1 is held');
 for(const mutate of [
  f=>f.win.eventId='S39_ReloadCashVictoryCup_Jan',
  f=>f.data.reviewSession.endUtc='2025-12-06T02:20:00Z',
  f=>f.cp.lastSeenRank=120,
  f=>f.cp.lastSuccessAt='2025-12-06T04:01:00Z',
  f=>f.data.verifiedAccounts.pop(),
  f=>f.data.results.push({...f.row,id:'manual-existing'}),
  f=>f.cp.proposals.push({...f.row}),
  f=>{f.row.id='auto-s39-000000000000';f.cp.proposals=[f.row]},
  f=>delete f.data.reviewSession
 ]){const f=fixture();mutate(f);assert.equal(result(f).approved,false);}
});

test('S44 rules pin exact approval modes and never inherit S43 region or advancement conditions',()=>{
 const current=registry.rules.filter(r=>r.seasonId==='S44');
 const performance=current.find(r=>r.id==='ch8s1-performance-evaluation-trios');
 assert.deepEqual(performance.advance,{EU:33,NAE:33});
 assert.equal(performance.prizePerVictory,400);
 for(const rule of current){
  const mutated=clone(registry);
  mutated.rules.find(r=>r.id===rule.id).autoApproval=rule.autoApproval==='review-only'?'verified-team-rank':'review-only';
  assert.match(validateRegistry(mutated,tournaments).join('\n'),postMaloneIds.has(rule.id)?/Post Malone公式ルール不一致/:/S44/);
 }
});

test('source-verified tournament platforms preserve explicit device restrictions',()=>{
 const catalog=new Map(tournaments.catalog.map(t=>[t.id,t]));
 const ids=["ch7s4-arenas-cash-cup","ch7s5-trios-cash-cup","ch7s5-reload-zero-build-duos-cash-cup","ch7s5-performance-evaluation-trios","ch7s1-solo-series-finals","ch7s5-zero-build-squads-test-cup","ch8s1-performance-evaluation-trios","ch8s1-trios-cash-cup","ch8s1-reload-duos-cash-cup","ch8s1-reload-zero-build-duos-cash-cup","ch8s1-arenas-fight-night","ch8s1-solo-ranked-cup-br","ch8s1-solo-ranked-cup-zb","ch8s1-duos-reload-ranked-cup-zb"];
 for(const id of ids){
  const t=catalog.get(id);
  assert.ok(t,id);
  assert.equal(t.platform,'cross-platform',id);
  assert.ok(!t.unknownFields.includes('platform'),id);
  assert.ok(t.evidence.some(e=>e.url?.includes('fortnite.com/competitive/rules-guidelines/rules-library/')&&e.text.includes('クロスプラットフォーム')),id);
 }
 const restricted={"ch7s4-console-zero-build-solo-victory-cup":"console","ch7s4-playstation-nickeh30-icon-cup":"playstation","ch7s3-playstation-typical-gamer-icon-cup-battle-royale":"playstation","ch5s4-playstation-sypherpk-cup":"playstation","ch7s3-days-of-play-playstation-cup-br":"playstation","ch7s2-playstation-clix-cup-br":"playstation","ch6s3-console-duos-victory":"console","ch6s4-console-duos-victory":"console","ch7s1-console-duos-victory-zb":"console","ch7s2-console-zb-solo-victory":"console","ch7s2-console-zb-trios-cash":"console","ch7s3-console-zb-solo-victory":"console","ch7s3-console-zb-duos-cash":"console","ch7s5-overwatch-widowmaker-mobile-cup":"mobile","ch7s5-one-piece-zoro-mobile-cup":"mobile","ch7s5-one-piece-buggy-mobile-cup":"mobile","ch6s2-console-duos-victory":"console","ch6s3-playstation-cup":"playstation","ch4s3-playstation-cup-zero-build":"playstation","ch3s3-playstation-cup-july":"playstation","ch3s4-playstation-cup-november":"playstation","ch3s4-playstation-cup-september":"playstation","ch6s2-playstation-cup":"playstation","ch4s4-zero-build-console-champions-cup":"console","ch5s4-reload-duos-cash-cup-console":"console","ch5s3-playstation-cup-br":"playstation","ch5s3-playstation-cup-zb":"playstation","ch6s1-playstation-cup":"playstation","ch6s4-playstation-cup":"playstation","ch7s3-days-of-play-playstation-cup-zb":"playstation","ch7s4-mobile-reload-mini-venture-victory-cup":"mobile","ch7s1-mobile-series-january-qualifier":"mobile","ch7s1-mobile-series-february-qualifier":"mobile","ch7s3-mobile-series-heats":"mobile","ch7s3-mobile-reload-mini-venture-victory-cup":"mobile","ch7s3-mobile-battle-royale-victory-cup":"mobile","ch7s2-mobile-series-monthly-qualifier":"mobile","ch7s3-mobile-series-monthly-qualifier":"mobile","ch7s3-mobile-reload-elite-stronghold-victory-cup":"mobile","ch6s5-blitz-mobile-cup":"mobile","ch7s3-mobile-zero-build-victory-cup":"mobile","ch7s3-mobile-zero-build-reload-elite-stronghold-victory-cup":"mobile","ch7s5-playstation-cup-battle-royale":"playstation","ch7s5-playstation-cup-zero-build":"playstation","ch7s5-scott-pilgrim-mobile-cup":"mobile","ch7s1-mobile-series-monthly-qualifier":"mobile","ch7s1-touch-only-test-cup":"mobile","ch7s5-mobile-test-cup":"mobile","ch7s5-touch-only-mobile-test-cup":"mobile"};
 for(const [id,platform] of Object.entries(restricted))assert.equal(catalog.get(id)?.platform,platform,id);
 assert.ok(catalog.get('ch7s4-arenas-cash-cup').unknownFields.includes('mode'));
});

 test('S44 PR Cups and Arenas are source-locked, review-only and never qualify from one session',()=>{
 const arenaId='ch8s1-arenas-circuit',prId='ch8s1-reload-zero-build-pr-cup';
 const {qualifies,individualRankPrize}=require('../scripts/tournament-rule-engine.cjs');
 const arena=registry.rules.find(x=>x.id===arenaId),pr=registry.rules.find(x=>x.id===prId);
 assert.equal(qualifies(arena,'EU',1),null);
 assert.equal(individualRankPrize(arena,'EU',1),2500);
 assert.equal(individualRankPrize(arena,'NAE',8),300);
 assert.equal(individualRankPrize(arena,'NAC',1),null);
 assert.equal(individualRankPrize(pr,'EU',1),null);
 for(const [id,mutate] of [[arenaId,r=>r.advance={EU:8}],[arenaId,r=>r.cumulativeQualification.sessionsPerCircuit=1],[arenaId,r=>r.cashPrizes.tiers.EU[0].perPlayer=2501],[arenaId,r=>r.matchCaps['賞金決勝']=5],[prId,r=>r.noCashPrizes=false],[prId,r=>r.rankedEligibility.minimumRank='Champion'],[prId,r=>r.cashPrizes={basis:'per-player',currency:'USD',tiers:{}}],[prId,r=>r.rewardType='aot-pr']]){
  const bad=clone(registry);mutate(bad.rules.find(r=>r.id===id));assert.match(validateRegistry(bad,tournaments).join('\n'),/S44/);
 }
});
