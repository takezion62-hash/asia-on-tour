'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const PR = require('../aot-pr.js');
let next = 0;
const event = (other={}) => ({id:'e'+(++next), date:'2026-10-24', region:'NAW', event:'Solo Reload Victory Cup',
  round:'Event 5 · Round 2 / 賞金決勝', rank:1, kills:0, vrs:0, points:100,
  kind:'賞金決勝', source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round2_NAW',
  verified:true, player:'P1', players:['P1'], ...other});
const catalog = (other={})=>({id:'s42-reload-vc', series:'victory-cup', subtype:'solo-reload-victory-cup',mode:'reload',team:'solo',...other});
const score=(records, cat=catalog(),options={})=>PR.calculate(records,{names:e=>e.players?.length?e.players:[e.player],classify:()=>cat,...options});
const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('All seven historical regional travel multipliers apply to the full score',()=>{
  for(const [region,multiplier] of Object.entries(PR.REGIONS)) {
    const row=event({region,source:`https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_${region}?window=S42_ReloadSoloVictoryCup_Event5_Round2_${region}`,kills:10,rank:4});
    approx(score([row]).ranked[0].score,(10+50+7)*multiplier);
  }
});
test('Qualifying and final both count, attendance is exactly once per event',()=>{
  const qual=event({kind:'予選',round:'Event 5 · Round 1 / 予選',rank:4,kills:20,
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
  const fin=event({rank:1,kills:10});
  const player=score([qual,fin]).ranked[0];
  assert.equal(player.appearances,1);assert.equal(player.roundRecords,2);
  approx(player.attendance,10);approx(player.placement,50*.35+100);approx(player.eliminations,14*.35+7);
});
test('Different event sessions on one date earn distinct attendance',()=>{
  const one=event({rank:null,kills:null,kind:'予選',round:'Event 4 · Round 1 / 予選',source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event4_Round1_NAW'});
  const two=event({rank:null,kills:null,kind:'予選',round:'Event 5 · Round 1 / 予選',source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
  assert.equal(score([one,two]).ranked[0].appearances,2);
  approx(score([one,two]).ranked[0].score,20);
});
test('Missing rank and kills are not fabricated; confirmed participation remains',()=>{
  const report=score([event({rank:null,kills:null})]);
  assert.equal(report.missingRanks,1);assert.equal(report.missingKills,1);approx(report.ranked[0].score,10);
});
test('Solo BR 1.5 points per elimination; Reload 0.7 points',()=>{
  approx(score([event({kills:10,rank:4})],catalog({mode:'battle-royale'})).ranked[0].score,75);
  approx(score([event({kills:10,rank:4})]).ranked[0].score,67);
});
test('Squads split team kills by team size; all members get the same team result',()=>{
  const row=event({players:['A','B','C'],player:'A',kills:30,rank:4});
  const report=score([row],catalog({mode:'battle-royale',team:'trio'}));
  assert.equal(report.playerCount,3);
  report.ranked.forEach(p=>{approx(p.score,75);approx(p.eliminations,15);});
});
test('Elimination base points capped at 25 before tournament/region multipliers',()=>{
  approx(score([event({rank:1,kills:300,region:'EU'})],catalog({mode:'reload'})).ranked[0].score,(10+100+25)*1.4);
});
test('FNCS Division 1 and Practice use x1.4, above Performance Evaluation x1.2',()=>{
  const row=event({rank:4,kills:0,kind:'Practice決勝'});
  for (const subtype of ['fncs-division-1','fncs-division-1-practice'])
    approx(score([row],catalog({series:'fncs',subtype})).ranked[0].score,84);
  approx(score([row],catalog({series:'performance-evaluation',subtype:'performance-evaluation'})).ranked[0].score,72);
});
test('FNCS Major, Heats and LCQ use x1.6, higher than Division 1 and Performance',()=>{
  const row=event({rank:4,kills:0,kind:'Performance決勝'});
  for (const subtype of ['fncs-major','fncs-heats','fncs-lcq'])
    approx(score([row],catalog({series:'fncs',subtype})).ranked[0].score,96);
  approx(score([row],catalog({series:'fncs',subtype:'fncs-division-1'})).ranked[0].score,84);
  approx(score([row],catalog({series:'performance-evaluation'})).ranked[0].score,72);
});
test('Merged Override and dual-tag cosmetic Icon use skin x0.50, regular Icon stays x0.35',()=>{
  for(const kind of ['スキン大会','コスメ大会'])approx(score([event({kind,rank:1,kills:0})],catalog({series:'fncs'})).ranked[0].score,55);
  for(const series of ['skin-cup','override-series'])approx(score([event({kind:'スキン大会',rank:1,kills:0})],catalog({series})).ranked[0].score,55);
  approx(score([event({kind:'スキン大会',rank:1,kills:0})],catalog({series:'icon-cup',additionalSeries:['skin-cup']})).ranked[0].score,55);
  approx(score([event({kind:'スキン大会',rank:1,kills:0})],catalog({series:'icon-cup'})).ranked[0].score,38.5);
  approx(score([event({kind:'賞金決勝',rank:1,kills:0,prize:500,vrs:1})],catalog({series:'icon-cup'})).ranked[0].bonus,0);
});
test('PlayStation NickEh30 dual-tag Icon Cup scores cosmetic qualifiers x0.50, cash finals x1.20',()=>{
  const t=catalog({id:'ch7s4-playstation-nickeh30-icon-cup',series:'icon-cup',
    subtype:'nickeh30-icon-cup',additionalSeries:['skin-cup'],mode:'battle-royale',
    seasonId:'S42',sourceEventIds:['S42_PSNickEh30']});
  const qual=event({id:'nick-qual',kind:'予選',rank:4,kills:10,prize:null,vrs:1,
    round:'Session 1 / 決勝進出予選',source:'https://www.fortnite.com/competitive/events/S42_PSNickEh30?round=S42_PSNickEh30_Qualifier_NAW'});
  const fin=event({id:'nick-final',kind:'決勝',rank:4,kills:10,prize:null,vrs:0,
    round:'Session 1 / 決勝',source:'https://www.fortnite.com/competitive/events/S42_PSNickEh30?round=S42_PSNickEh30_Final_NAW'});
  approx(PR.eventMultiplier(qual,t),0.5);
  approx(PR.eventMultiplier(fin,t),1.20);
  const q=score([qual],t).ranked[0],f=score([fin],t).ranked[0];
  approx(q.score,(10+50*.35+15*.35)*0.50+10);
  approx(f.score,(10+50+15)*1.20+10);
  approx(q.bonus,0);approx(f.bonus,0);
  approx(q.qualificationBonus,10);approx(f.qualificationBonus,10);
  const paid={...fin,id:'paid-final',vrs:1,prize:500};
  const paidResult=score([paid],t).ranked[0];
  approx(paidResult.bonus,20); // Official paid final uses Victory Cup rate.
  approx(paidResult.score,(10+50+15)*1.20+10+20);
  const both=score([qual,fin],t).ranked[0];
  assert.equal(both.roundRecords,2);
  approx(both.bonus,0);approx(both.qualificationBonus,10);
  assert.ok(both.score>0);
});

test('Solo Reload Test Cup x0.25 credits verified overseas participation and scores rank/kills',()=>{
  const row=event({date:'2026-11-02',event:'Solo Reload Test Cup',kind:'Test Cup',rank:10,kills:8,region:'ME',
    source:'https://fortnitetracker.com/events/epicgames_S43_ReloadTestCup_ME?window=S43_ReloadTestCup_Event1_Round1_ME'});
  const testCatalog=catalog({id:'s43-reload-test-cup',series:'test-cup',subtype:'solo-reload-test-cup'});
  const report=score([row],testCatalog),player=report.ranked[0];
  assert.equal(report.recordCount,1);
  approx(player.attendance,10*0.25*1.1);
  approx(player.placement,100/Math.sqrt(10)*0.25*1.1);
  approx(player.eliminations,8*0.7*0.25*1.1);
  approx(player.score,(10+100/Math.sqrt(10)+8*0.7)*0.25*1.1);
  assert.equal(score([{...row,verified:false}],testCatalog).ranked.length,0);
  assert.equal(score([row],catalog({series:'unknown'})).ranked.length,0);
  assert.equal(score([row],catalog({series:'victory-cup'})).ranked.length,0);
});

test('Victory Cups award 20pt for each confirmed paid final VR, with region factor only',()=>{
  const row=event({rank:4,kills:10,prize:200,vrs:2,region:'EU'});
  const original=structuredClone(row);
  const result=score([row]),p=result.ranked[0];
  approx(p.attendance,14);approx(p.placement,70);approx(p.eliminations,9.8);
  approx(p.bonus,20*2*1.4);approx(p.score,(10+50+7+40)*1.4);
  assert.equal(p.rows[0].bonusUnits,2);
  assert.deepEqual(row,original);
});

test('FNCS Major/Heats/LCQ get one 80pt prize bonus per session; Div1/Practice one 60pt even at 0VR',()=>{
  const duo=event({kind:'Practice決勝',rank:19,kills:3,vrs:0,prize:100,prizePerPlayer:50,players:['Arim','Maguro'],player:'Arim'});
  for(const subtype of ['fncs-division-1','fncs-division-1-practice']){
    const p=score([duo],catalog({series:'fncs',subtype,team:'duo'})).ranked;
    assert.equal(p.length,2);p.forEach(x=>approx(x.bonus,60));
  }
  for(const subtype of ['fncs-major','fncs-heats','fncs-lcq']){
    const p=score([duo],catalog({series:'fncs',subtype,team:'duo'})).ranked;
    p.forEach(x=>approx(x.bonus,80));
  }
});

test('Performance Evaluation awards 40pt for each paid VR and never for its qualifier wins',()=>{
  const cat=catalog({series:'performance-evaluation',subtype:'performance-evaluation',team:'duo',mode:'battle-royale'});
  const qual=event({kind:'予選',round:'Session 3 · Round 1 / 予選',vrs:2,prize:null,players:['A','B'],
    source:'https://fortnitetracker.com/events/epicgames_S42_PerformanceEvaluation_EU?window=S42_PerformanceEvaluation_Session3_Round1_EU',region:'EU'});
  const fin=event({kind:'Performance決勝',round:'Session 3 · Round 2 / Performance決勝',vrs:2,prize:1600,prizePerPlayer:800,players:['A','B'],
    source:'https://fortnitetracker.com/events/epicgames_S42_PerformanceEvaluation_EU?window=S42_PerformanceEvaluation_Session3_Round2_EU',region:'EU'});
  const players=score([qual,fin],cat).ranked;
  players.forEach(p=>{approx(p.bonus,40*2*1.4);assert.equal(p.appearances,1);});
});

test('Cash Cups use 30pt for placement payouts at 0VR; explicit Victory Cash Cups use paid VR',()=>{
  const row=event({prize:400,prizePerPlayer:200,vrs:0,players:['A','B'],player:'A'});
  const ordinary=catalog({series:'cash-cup',subtype:'reload-zb-duos-cash-cup',team:'duo'});
  score([row],ordinary).ranked.forEach(p=>approx(p.bonus,30));
  const victory=catalog({series:'cash-cup',subtype:'solo-victory-cash-cup',team:'solo'});
  approx(score([event({prize:200,vrs:2})],victory).ranked[0].bonus,40);
  approx(score([event({prize:100,vrs:0})],victory).ranked[0].bonus,0);
});

test('No bonus for uncertain prize, unpaid qualifier, missing paid VR count, or unconfirmed duo shares',()=>{
  for(const fields of [
    {prize:null,vrs:2},{prize:0,vrs:2},{prize:100,vrs:null},
    {prize:100,vrs:2,verified:false},{prize:100,vrs:2,reported:true},
    {prize:100,vrs:2,partial:true},{prize:100,vrs:2,kind:'予選'},
    {prize:100,vrs:2,kind:'Test Cup'},{prize:100,vrs:2,kind:'スキン大会'},
    {prize:200,vrs:2,players:['A','B'],prizePerPlayer:null},
    {prize:200,vrs:2,players:['A','B'],prizePerPlayer:150}
  ]) {
    const report=score([event(fields)]),p=report.ranked[0];
    if(p) approx(p.bonus,0);
  }
  const fakePrize=score([event({prize:100,vrs:1})],catalog({series:'unknown'}));
  assert.equal(fakePrize.playerCount,0);
});

test('One cash bonus per event/session, maximum confirmed paid VRs on duplicate standings, other sessions distinct',()=>{
  const base=event({id:'vr-a',prize:100,vrs:1});
  const second={...base,id:'vr-b',prize:200,vrs:2,rank:3,source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round3_NAW'};
  const p=score([base,second]).ranked[0];
  approx(p.bonus,40);assert.equal(p.appearances,1);
  const other={...base,id:'vr-c',round:'Event 6 · Round 2 / 賞金決勝',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event6_Round2_NAW'};
  approx(score([base,second,other]).ranked[0].bonus,60);
  const fncs=catalog({series:'fncs',subtype:'fncs-division-1-practice'});
  approx(score([base,second],fncs).ranked[0].bonus,60);
});

test('Cash bonus is preserved across all-region and per-region aggregation',()=>{
  const a=event({region:'NAW',prize:100,vrs:1});
  const b=event({region:'EU',prize:200,vrs:2,source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_EU?window=S42_ReloadSoloVictoryCup_Event5_Round2_EU'});
  const all=score([a,b]).ranked[0],naw=score([a,b],catalog(),{region:'NAW'}).ranked[0],eu=score([a,b],catalog(),{region:'EU'}).ranked[0];
  approx(all.bonus,naw.bonus+eu.bonus);
  approx(all.score,naw.score+eu.score);
});

test('Configured individualPrize helper prevents uncertain or inflated payouts',()=>{
  const x=event({prize:200,prizePerPlayer:100,vrs:2,players:['A','B']});
  assert.equal(score([x],catalog({team:'duo'}),{individualPrize:()=>0}).ranked[0].bonus,0);
  assert.equal(score([x],catalog({team:'duo'}),{individualPrize:()=>250}).ranked[0].bonus,0);
  assert.equal(score([x],catalog({team:'duo'}),{individualPrize:()=>100}).ranked[0].bonus,40);
});

test('Unsupported modes receive no assumed elimination points',()=>{
  const report=score([event({rank:4,kills:100})],catalog({mode:'unknown'}));
  approx(report.ranked[0].score,60);assert.equal(report.unknownModeKills,1);
});
test('Unverified, invalid stage, unknown classification are not scored',()=>{
  assert.equal(score([event({verified:false})]).ranked.length,0);
  assert.equal(score([event({kind:'不明'})]).ranked.length,0);
  assert.equal(score([event({})],catalog({series:'unknown',subtype:'unknown'})).ranked.length,0);
});
test('Identical ID repeats are removed, conflicting IDs are withheld',()=>{
  const base=event({id:'dupe',kills:10});
  assert.equal(score([base,{...base}]).duplicateCount,1);
  approx(score([base,{...base}]).ranked[0].score,117);
  const conflict=score([base,{...base,kills:11}]);
  assert.equal(conflict.conflictingDuplicateCount,1);assert.equal(conflict.ranked.length,0);
});
test('Two distinct IDs with the same documented source round/result do not double score',()=>{
  const base=event({id:'A',kills:10});const report=score([base,{...base,id:'B'}]);
  assert.equal(report.recordCount,1);assert.equal(report.duplicateCount,1);
});
test('Region filtering preserves global and regional consistency',()=>{
  const base=event({region:'NAW',rank:4,kills:10});
  const eu=event({region:'EU',rank:4,kills:10,source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_EU?window=S42_ReloadSoloVictoryCup_Event5_Round2_EU'});
  const global=score([base,eu]).ranked[0];const naw=score([base,eu],catalog(),{region:'NAW'}).ranked[0];const abroad=score([base,eu],catalog(),{region:'EU'}).ranked[0];
  approx(global.score,naw.score+abroad.score);assert.equal(global.appearances,2);
});
test('Equal PR points share competition rank (1, 1, 3)',()=>{
  const a=event({player:'A',players:['A'],rank:1,kills:0});
  const b=event({player:'B',players:['B'],rank:1,kills:0});
  const c=event({player:'C',players:['C'],rank:4,kills:0});
  assert.deepEqual(score([a,b,c]).ranked.map(x=>x.rank),[1,1,3]);
});

test('Compound Event, Session, Week and Day identifiers preserve separate appearances',()=>{
  for(const [first,second] of [
    ['Event5_Session1','Event5_Session2'],
    ['Week2_Day1','Week2_Day2'],
    ['Event5_Week1_Day1','Event5_Week2_Day1']
  ]) {
    const rows=[first,second].map(session=>event({rank:null,kills:null,
      source:`https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_${session}_Round1_NAW`}));
    assert.equal(score(rows).ranked[0].appearances,2);
    approx(score(rows).ranked[0].attendance,20);
  }
});

test('Qualifying and final in the same compound session share attendance',()=>{
  const rows=[1,2].map(round=>event({rank:null,kills:null,kind:round===1?'予選':'賞金決勝',
    round:`Event 5 · Session 2 · Round ${round}`,
    source:`https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Session2_Round${round}_NAW`}));
  const player=score(rows).ranked[0];
  assert.equal(player.appearances,1);assert.equal(player.roundRecords,2);
  approx(player.attendance,10);
});

test('Recorded session information fills scheduling details absent from the source round',()=>{
  const rows=[1,2].map(session=>event({rank:null,kills:null,round:`Event 5 · Session ${session} · Round 1`,
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'}));
  // The source/standings match, but explicit recorded sessions are distinct records.
  assert.notEqual(PR.sessionKey(rows[0]),PR.sessionKey(rows[1]));
  const report=score(rows);
  assert.equal(report.recordCount,2);assert.equal(report.ranked[0].appearances,2);
  approx(report.ranked[0].attendance,20);
});

test('An unverified import cannot discard a confirmed result with another ID',()=>{
  const confirmed=event({id:'confirmed-import',rank:4,kills:10});
  const unverified={...confirmed,id:'unverified-import',verified:false};
  for(const records of [[unverified,confirmed],[confirmed,unverified]]) {
    const report=score(records);
    assert.equal(report.recordCount,1);assert.equal(report.playerCount,1);
    approx(report.ranked[0].score,67);
  }
});

test('Skin and legacy cosmetic kinds do not override an unconfirmed tournament classification',()=>{
  for(const kind of ['スキン大会','コスメ大会']) {
    const report=score([event({kind,rank:1,kills:10})],catalog({id:'unconfirmed-skin',series:'unknown',subtype:'unknown'}));
    assert.equal(report.recordCount,0);assert.equal(report.ranked.length,0);
    assert.equal(report.ignored,1);
  }
});

test('AOT PR v1.10: explicitly verified qualification earns 10pt, less than paid Victory VR (20pt)',()=>{
  assert.equal(PR.QUALIFICATION_BASE,10);
  assert.ok(PR.QUALIFICATION_BASE<20);
  const qual=event({id:'qual-one',kind:'予選',round:'Event 5 · Round 1 / 予選突破',rank:319,
    prize:0,vrs:0,source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
  const player=score([qual]).ranked[0];
  approx(player.qualificationBonus,10);
  assert.equal(player.qualificationCount,1);
  approx(player.bonus,0);
  approx(player.rows[0].qualificationBonus,10);
  assert.equal(player.rows[0].qualificationEvidence,'explicit');
  approx(player.score,player.attendance+player.placement+player.eliminations+player.bonus+player.qualificationBonus);
  const bare=score([{...qual,id:'qual-not-confirmed',round:'Event 5 · Round 1 / 予選',rank:321}]).ranked[0];
  approx(bare.qualificationBonus,0);
  assert.equal(bare.qualificationCount,0);
});
test('explicit qualification plus separately listed final gets one qualification bonus and unchanged cash VR bonus',()=>{
  const q=event({id:'one-qual',kind:'予選',round:'Event 5 · Round 1 / 予選通過',rank:300,prize:0,vrs:0,
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
  const f=event({id:'one-final',rank:10,vrs:2,prize:200,kind:'賞金決勝'});
  const result=score([f,q]).ranked[0];
  approx(result.qualificationBonus,10);
  assert.equal(result.qualificationCount,1);
  approx(result.bonus,40);
  assert.equal(result.appearances,1);
  assert.equal(result.rows.filter(r=>r.qualificationBonus>0).length,1);
  const finalOnly=score([f]).ranked[0];
  approx(finalOnly.qualificationBonus,0); // a final without documented qualifier is not itself a published breakthrough record
  approx(finalOnly.bonus,40);
});
test('same verified qualifier appearing twice can never earn two bonuses; distinct event sessions can',()=>{
  const a=event({id:'qa',kind:'予選',round:'Event 5 · Round 1 / 予選突破',rank:300,prize:0,
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
  const duplicate={...a,id:'qb',rank:301,points:79};
  const second={...a,id:'qc',round:'Event 6 · Round 1 / 予選突破',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event6_Round1_NAW'};
  approx(score([a,duplicate]).ranked[0].qualificationBonus,10);
  approx(score([duplicate,a]).ranked[0].qualificationBonus,10);
  approx(score([a,duplicate,second]).ranked[0].qualificationBonus,20);
});
test('bonus uses region multiplier only and remains below minimum regional paid VR bonus',()=>{
  for (const [region,factor] of Object.entries(PR.REGIONS)) {
    const row=event({id:'regional-qual-'+region,kind:'予選',round:'Event 8 · Round 1 / 予選突破',
      region,prize:0,source:'https://www.fortnite.com/competitive/events/S42_ReloadSoloVictoryCup/?region='+region+'&round=S42_ReloadSoloVictoryCup_Event8_Round1_'+region});
    const scoreRow=score([row]).ranked[0];
    approx(scoreRow.qualificationBonus,10*factor);
    assert.ok(scoreRow.qualificationBonus<20*factor);
  }
});
test('no qualification reward for outside cutoff, review-only, unverified or unsupported test cups',()=>{
  const base=event({id:'qual-safe',kind:'予選',rank:1,prize:0,
    round:'Event 3 · Round 1 / 予選突破',
    source:'https://www.fortnite.com/competitive/events/S42_ReloadSoloVictoryCup/?region=NAW&round=S42_ReloadSoloVictoryCup_Event3_Round1_NAW'});
  for(const attrs of [
    {round:'Event 3 · Round 1 / 予選',rank:321},
    {round:'Event 3 · Round 1 / 参加確認',rank:321},
    {qualification:'outside-cutoff'},
    {status:'通過圏外'},
    {reported:true},
    {reviewOnly:true},
    {verified:false},
    {kind:'賞金決勝'},
    {kind:'参加確認'}
  ]) {
    const p=score([{...base,...attrs}]).ranked[0];
    if(p)approx(p.qualificationBonus,0);
  }
  approx(score([{...base,partial:true}]).ranked[0].qualificationBonus,10); // breakthrough explicit despite missing stats
  const testCup=score([base],catalog({series:'test-cup',subtype:'solo-reload-test-cup'}));
  assert.equal(testCup.ranked.length,0); // a fake qualifier cannot convert a Test Cup into a paid round
});


test('official S42 Solo Reload cutoff recovers missing advance labels at 320 NAW / 800 NAC / 1600 EU',()=>{
 const c=catalog({id:'ch7s4-solo-reload-victory-cup',series:'victory-cup',
   name:'Solo Reload Victory Cup',seasonId:'S42',
   sourceEventIds:['S42_ReloadReloadSoloVictoryCup','S42_ReloadSoloVictoryCup']});
 const src=region=>'https://fortnitetracker.com/events/epicgames_S42_ReloadReloadSoloVictoryCup_'+region+
   '?window=S42_ReloadSoloVictoryCup_Event4_Round1_'+region;
 const cutoff={NAW:320,NAC:800,EU:1600,ME:320,BR:320,OCE:320};
 for(const [region,limit] of Object.entries(cutoff)){
  const q=event({kind:'予選',round:'Event 4 · Round 1 / 予選',date:'2026-10-17',
    region,rank:limit,source:src(region),prize:0});
  const p=score([q],c).ranked[0];
  approx(p.qualificationBonus,10*PR.REGIONS[region]);
  assert.equal(p.rows[0].qualificationEvidence,'official-cutoff');
  approx(score([{...q,id:'outside-'+region,rank:limit+1}],c).ranked[0].qualificationBonus,0);
 }
});
test('official S42 BR, console ZB and Reload Duos cutoffs are category and region specific',()=>{
 const cases=[
  {id:'ch7s4-solo-victory-cup',event:'Solo Victory Cup Battle Royale',seasonId:'S42',region:'NAC',
   sourceId:'S42_SoloVictoryCup',subtype:'solo-victory-cup',rank:2000,limit:2000},
  {id:'ch7s4-console-zero-build-solo-victory-cup',event:'Console Zero Build Solo Victory Cup',seasonId:'S42',region:'NAW',
   sourceId:'S42_ConsoleVCC_SolosZB',subtype:'console-solo-victory-cup',rank:1000,limit:1000},
  {id:'ch7s4-reload-duos-victory-cup',event:'Reload Duos Victory Cup',seasonId:'S42',region:'ME',
   sourceId:'S42_ReloadDuosVictoryCup',subtype:'reload-duos-victory-cup',rank:120,limit:120}
 ];
 for(const [i,x] of cases.entries()){
  const c=catalog({id:x.id,name:x.event,series:'victory-cup',seasonId:x.seasonId,
    sourceEventIds:[x.sourceId],subtype:x.subtype,team:x.id.includes('duos')?'duo':'solo'});
  const p=event({id:'verified-'+i,kind:'予選',round:'Event 1 · Round 1 / 予選',rank:x.rank,region:x.region,prize:0,
    ...(x.id.includes('duos')?{players:['A','B'],player:'A / B'}:{}),
    source:'https://www.fortnite.com/competitive/events/'+x.sourceId+
    '/?region='+x.region+'&round='+x.sourceId+'_Event1_Round1_'+x.region});
  assert.equal(PR.officialQualificationCutoff(p,c),x.limit);
  score([p],c).ranked.forEach(row=>approx(row.qualificationBonus,10*PR.REGIONS[x.region]));
  score([{...p,id:'outside-'+i,rank:x.limit+1}],c).ranked.forEach(row=>approx(row.qualificationBonus,0));
 }
});
test('PlayStation NickEh30 qualifier top-100 official rule resolves unnamed qualification for NAW',()=>{
 const c=catalog({id:'ch7s4-playstation-nickeh30-icon-cup',series:'icon-cup',mode:'battle-royale',
  subtype:'nickeh30-icon-cup',seasonId:'S42',sourceEventIds:['S42_PSNickEh30'],additionalSeries:['skin-cup']});
 const q=event({kind:'予選',rank:84,region:'NAW',round:'Session 1 / 決勝進出予選',
  source:'https://fortnitetracker.com/events/epicgames_S42_PSNickEh30_NAW?window=S42_PSNickEh30_Qualifier_NAW'});
 approx(score([q],c).ranked[0].qualificationBonus,10);
 assert.equal(score([q],c).ranked[0].rows[0].qualificationEvidence,'official-cutoff');
 approx(score([{...q,id:'nick-101',rank:101}],c).ranked[0].qualificationBonus,0);
});
test('verified progression notes recover FNCS Practice and Performance Evaluation without invented cutoffs',()=>{
 const fncs=catalog({id:'ch7s4-fncs-division-1-practice',series:'fncs',subtype:'fncs-division-1-practice',
  seasonId:'S42',sourceEventIds:['S42_FNCSDivisionalCup_Division1'],mode:'battle-royale',team:'duo'});
 const q=event({id:'fncs-note',kind:'予選',date:'2026-09-08',rank:29,region:'NAW',prize:0,
  players:['Asuka','huggyfv'],player:'Asuka / huggyfv',round:'Week 3 · Round 1 / 予選',
  note:'9/8 NAW予選29位。決勝進出。',
  source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Event3_NAW'});
 score([q],fncs).ranked.forEach(p=>{
  approx(p.qualificationBonus,10);
  assert.equal(p.rows[0].qualificationEvidence,'verified-note');
 });
 score([{...q,id:'fncs-no-claim',rank:51,note:'予選順位を確認。決勝進出の有無は不明。'}],fncs).ranked.forEach(p=>approx(p.qualificationBonus,0));
 const perf=catalog({id:'ch7s4-performance-evaluation',series:'performance-evaluation',
  seasonId:'S42',sourceEventIds:['S42_PerformanceEvaluation'],subtype:'performance-evaluation',team:'duo'});
 const p=event({id:'perf-note',kind:'予選',region:'NAC',players:['meath','3peace'],player:'meath / 3peace',
  round:'Session 3 · Round 1 / 予選',note:'47位・273pt。決勝46位へ進出。',
  source:'https://fortnitetracker.com/events/epicgames_S42_PerformanceEvaluation_NAC?window=S42_PerformanceEvaluation_Event3Round1_NAC'});
 score([p],perf).ranked.forEach(row=>approx(row.qualificationBonus,12));
});
test('a partially reported but VERIFIED explicit advance still earns its once-only bonus',()=>{
 const c=catalog({id:'ch7s4-solo-victory-cup',series:'victory-cup',seasonId:'S42',
   sourceEventIds:['S42_SoloVictoryCup'],subtype:'solo-victory-cup'});
 const p=event({id:'qual-partial',kind:'予選',rank:null,points:null,kills:null,partial:true,
  round:'Event 1 · Round 1 / 予選通過',date:'2026-09-06',region:'NAW',
  source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event1Round1_NAW'});
 const result=score([p],c).ranked[0];
 approx(result.qualificationBonus,10);
 assert.equal(result.rows[0].qualificationEvidence,'explicit');
 assert.equal(result.rows[0].rank,null);
});
test('never award for contradictory outside-cutoff, unverified, wrong source or falsely claimed progress',()=>{
 const c=catalog({id:'ch7s4-solo-victory-cup',series:'victory-cup',seasonId:'S42',
   sourceEventIds:['S42_SoloVictoryCup'],subtype:'solo-victory-cup'});
 const q=event({kind:'予選',region:'NAW',rank:459,round:'Event 2 · Round 1 / 予選',prize:0,
  source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event2Round1_NAW'});
 for(const change of [
   {rank:801},{verified:false},{reviewOnly:true},{qualification:'outside-cutoff'},
   {status:'通過圏外'},{partial:true},{reported:true},
   {source:'https://example.com/forged-round'},
   {source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_EU?window=S42_SoloVictoryCup_Event2Round1_EU'},
   {source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event2Round2_NAW'},
   {source:'https://fortnitetracker.com/events/epicgames_S42_DifferentCup_NAW?window=S42_DifferentCup_Event2Round1_NAW'}
 ]){
  const blocked=score([{...q,...change,id:'blocked-'+Object.keys(change)[0]}],c).ranked[0];
  if(blocked)approx(blocked.qualificationBonus,0);
 }
 approx(score([{...q,note:'決勝進出ではなく予選結果。',id:'no-false-note',
   source:'https://fortnitetracker.com/events/epicgames_S42_DifferentCup_NAW?window=S42_DifferentCup_Event2Round1_NAW'}],c).ranked[0].qualificationBonus,0);
});
test('different dates for the same event label remain separate qualified sessions, never merge awards',()=>{
 const c=catalog({id:'ch7s4-solo-victory-cup',series:'victory-cup',seasonId:'S42',
   sourceEventIds:['S42_SoloVictoryCup'],subtype:'solo-victory-cup'});
 const base=event({id:'qa-11',kind:'予選',region:'NAW',rank:30,
  round:'Event 1 · Round 1 / 予選突破',
  source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event1Round1_NAW'});
 const second={...base,id:'qa-12',date:'2026-09-08'};
 const report=score([base,second],c).ranked[0];
 approx(report.qualificationBonus,20);
 assert.equal(report.qualificationCount,2);
});

test('FNCS Division 1 Practice verified top-50 weekly finals cutoff includes unlabeled NAW rank 15',()=>{
 const c=catalog({id:'ch7s4-fncs-division-1-practice',series:'fncs',
   subtype:'fncs-division-1-practice',team:'duo',mode:'battle-royale',
   seasonId:'S42',sourceEventIds:['S42_FNCSDivisionalCup_Division1']});
 const base=event({id:'fncs-week3-15',kind:'予選',date:'2026-09-08',region:'NAW',rank:15,
   players:['まぐろいち','arim'],player:'まぐろいち / arim',
   round:'Week 3 · Round 1 / 予選',prize:0,note:'予選順位のみを確認',
   source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Event3_NAW'});
 score([base],c).ranked.forEach(p=>{approx(p.qualificationBonus,10);assert.equal(p.rows[0].qualificationEvidence,'official-cutoff')});
 score([{...base,id:'fncs-week3-51',rank:51}],c).ranked.forEach(p=>approx(p.qualificationBonus,0));
 const mismatched={...base,id:'fncs-week2-invalid',round:'Week 2 · Round 1 / 予選'};
 score([mismatched],c).ranked.forEach(p=>approx(p.qualificationBonus,0));
});
test('S42 Performance Evaluation Trios top-33 and Duos top-50 cutoffs reject observed ranks 144 and 701',()=>{
 const trios=catalog({id:'ch7s4-performance-evaluation-trios',series:'performance-evaluation',
  subtype:'performance-evaluation-trios',seasonId:'S42',sourceEventIds:['S42_PerformanceEvaluationTrios'],team:'trio'});
 const base=event({id:'perf-trios',kind:'予選',event:'Fortnite Performance Evaluation',rank:144,region:'EU',
  round:'Event 6 · Round 1 / 予選',source:'https://fortnitetracker.com/events/epicgames_S42_PerformanceEvaluationTrios_EU?window=S42_PerformanceEvaluation_Event6Round1_EU'});
 assert.equal(PR.officialQualificationCutoff(base,trios),33);
 approx(score([base],trios).ranked[0].qualificationBonus,0);
 const qualifying=score([{...base,id:'perf-qualifies',rank:33}],trios).ranked[0];
 approx(qualifying.qualificationBonus,14);
 assert.equal(qualifying.rows[0].qualificationEvidence,'official-cutoff');
 const duos=catalog({id:'ch7s4-performance-evaluation',series:'performance-evaluation',
  subtype:'performance-evaluation',seasonId:'S42',sourceEventIds:['S42_PerformanceEvaluation'],team:'duo'});
 const p=event({id:'perf-duos',kind:'予選',event:'Fortnite Performance Evaluation',rank:701,region:'NAC',
  round:'Session 4 · Round 1 / 予選',
  source:'https://fortnitetracker.com/events/epicgames_S42_PerformanceEvaluation_NAC?window=S42_PerformanceEvaluation_Event4Round1_NAC'});
 assert.equal(PR.officialQualificationCutoff(p,duos),50);
 approx(score([p],duos).ranked[0].qualificationBonus,0);
});
test('only two reviewed OCE Reload ZB Duos screenshot records qualify by official top-20 rule without round URLs',()=>{
 const c=catalog({id:'ch7s4-reload-zero-build-duos-cash-cup',series:'cash-cup',
   subtype:'reload-zb-duos-cash-cup',team:'duo',mode:'reload-zero-build',seasonId:'S42',
   sourceEventIds:['S42_ReloadCashCup_DuosZB']});
 const samples=[
  {id:'s42-oce-reload-zb-duos-qual-20261018-reo-romii',players:['Reo','ろみぃ'],profileIds:['25945a39-f156-4a22-aab8-ea7808feac98','765aceae-b41b-44f7-9d8b-dd28fa6f6367'],rank:4,points:559,kills:107,vrs:3},
  {id:'s42-oce-reload-zb-duos-qual-20261018-uptemp-vuradd0',players:['uptemp','vurаdd0'],profileIds:['4f7ce671-8b8a-421d-9566-7bce7ddcb3b5','ddb6640a-21b8-42bc-80ff-f0218dcb7005'],rank:14,points:539,kills:71,vrs:3}
 ];
 for(const sample of samples){
  const row=event({id:sample.id,date:'2026-10-18',region:'OCE',kind:'予選',
    players:sample.players,player:sample.players.join(' / '),profiles:sample.players.map((name,i)=>({name,url:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(name)+'/events?id='+sample.profileIds[i]})),rank:sample.rank,points:sample.points,kills:sample.kills,vrs:sample.vrs,prize:0,
    round:'予選 / Event・Round番号未確認',
    note:'ユーザー提供の2026/10/18 OCE Reload ZB Duos Cash Cup予選のFortnite Tracker画像で'+sample.rank+'位を確認。',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadCashCup_DuosZB_OCE'});
  assert.equal(PR.officialQualificationCutoff(row,c),20);
  score([row],c).ranked.forEach(p=>{
    approx(p.qualificationBonus,11);
    assert.equal(p.rows[0].qualificationEvidence,'verified-screenshot');
  });
  // A rename may change roster labels and Tracker slugs, not the bound IDs.
  const renamed=['New Display 1','New Display 2'];
  const changed={...row,players:renamed,player:renamed.join(' / '),profiles:renamed.map((name,i)=>({name,url:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(name)+'/events?id='+sample.profileIds[i]}))};
  for(const p of score([changed],c).ranked){approx(p.qualificationBonus,11);assert.equal(p.rows[0].qualificationEvidence,'verified-screenshot')}
  assert.equal(score([changed],c).playerCount,2);
  for(const bad of [
    {id:'other-user-row'},{rank:21},{date:'2026-10-19'},
    {profiles:undefined},{profiles:[row.profiles[0],row.profiles[0]]},
    {profiles:row.profiles.map((p,i)=>i===0?{...p,url:p.url.replace('fortnitetracker.com','example.com')}:p)},
    {profiles:row.profiles.map((p,i)=>i===0?{...p,url:p.url+'&id='+sample.profileIds[1]}:p)},
    {profiles:row.profiles.map((p,i)=>i===0?{...p,url:p.url.replace(sample.profileIds[0],'00000000-0000-0000-0000-000000000001')}:p)},
    {players:['Other','Teammate'],player:'Other / Teammate'},
    {note:'順位表を確認しましたが予選か決勝か不明'},
    {source:'https://fortnitetracker.com/events/epicgames_S42_ReloadCashCup_DuosZB_NAC'}
  ]){
    score([{...row,...bad,id:bad.id||row.id}],c).ranked.forEach(p=>approx(p.qualificationBonus,0));
  }
 }
});


test('final-only published Round 2 proves advancement for rules-backed S42 Victory Cup without inventing Round 1 results',()=>{
  const c=catalog({id:'ch7s4-solo-victory-cup',name:'Solo Victory Cup Battle Royale',
    series:'victory-cup',subtype:'solo-victory-cup',seasonId:'S42',sourceEventIds:['S42_SoloVictoryCup']});
  const fin=event({id:'only-final',date:'2026-09-22',region:'NAW',
    kind:'賞金決勝',round:'Event 3 · Round 2 / 賞金決勝',rank:17,kills:6,vrs:0,prize:0,
    source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event3Round2_NAW'});
  const solo=score([fin],c).ranked[0];
  approx(solo.qualificationBonus,10);
  assert.equal(solo.rows[0].qualificationEvidence,'verified-final');
  assert.equal(solo.appearances,1);
  assert.equal(solo.roundRecords,1);
  const qual=event({id:'prior-round',date:'2026-09-21',region:'NAW',
    kind:'予選',round:'Event 3 · Round 1 / 予選',rank:210,kills:5,vrs:0,prize:0,
    source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event3Round1_NAW'});
  const combined=score([fin,qual],c).ranked[0];
  approx(combined.qualificationBonus,10);
  assert.equal(combined.qualificationCount,1);
  assert.equal(combined.roundRecords,2);
  assert.equal(combined.rows.filter(r=>r.qualificationBonus>0)[0].qualificationEvidence,'official-cutoff');
  const reversed=score([qual,fin],c).ranked[0];
  approx(reversed.qualificationBonus,10);
});
test('finals-only Week 3 FNCS Practice and NickEh30 proof do not double-count qualifiers held days earlier',()=>{
 const fncs=catalog({id:'ch7s4-fncs-division-1-practice',name:'FNCS Division 1 Practice',
   series:'fncs',subtype:'fncs-division-1-practice',seasonId:'S42',
   team:'duo',sourceEventIds:['S42_FNCSDivisionalCup_Division1']});
 const f=event({id:'week3-final',kind:'Practice決勝',region:'NAW',date:'2026-09-13',
   round:'Week 3 · Round 2 / Practice決勝',player:'Asuka / huggyfv',players:['Asuka','huggyfv'],
   rank:38,source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Week3Final_NAW'});
 const q=event({id:'week3-qual',kind:'予選',region:'NAW',date:'2026-09-08',
   round:'Week 3 · Round 1 / 予選',player:'Asuka / huggyfv',players:['Asuka','huggyfv'],
   rank:29,source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Event3_NAW'});
 for(const person of score([f],fncs).ranked){
   approx(person.qualificationBonus,10);
   assert.equal(person.rows[0].qualificationEvidence,'verified-final');
 }
 for(const person of score([q,f],fncs).ranked) {
   approx(person.qualificationBonus,10);
   assert.equal(person.qualificationCount,1);
 }
 const nick=catalog({id:'ch7s4-playstation-nickeh30-icon-cup',name:'PlayStation NickEh30 Icon Cup',
  series:'icon-cup',subtype:'nickeh30-icon-cup',additionalSeries:['skin-cup'],
  seasonId:'S42',sourceEventIds:['S42_PSNickEh30']});
 const ns='https://www.fortnite.com/competitive/events/S42_PSNickEh30/';
 const nfinal=event({id:'nick-only',kind:'決勝',date:'2026-10-08',round:'Session 1 / 決勝',
  source:ns+'?region=NAW&round=S42_PSNickEh30_Final_NAW'});
 const nqual=event({id:'nick-qual-week',kind:'予選',date:'2026-10-01',rank:84,
  round:'Session 1 / 決勝進出予選',source:ns+'?region=NAW&round=S42_PSNickEh30_Qualifier_NAW'});
 approx(score([nfinal],nick).ranked[0].qualificationBonus,10);
 const both=score([nqual,nfinal],nick).ranked[0];
 approx(both.qualificationBonus,10);
 assert.equal(both.qualificationCount,1);
});
test('source-verified S41 Reload Day3 and S42 Zero Build Reload Round2 finals qualify; blank or wrong URL cannot',()=>{
 const s41=catalog({id:'ch7s3-solo-reload-victory-cup',name:'Solo Reload Victory Cup',
   series:'victory-cup',subtype:'solo-reload-victory-cup',seasonId:'S41',
   sourceEventIds:['S41_ReloadSoloVictoryCup']});
 const day3=event({id:'s41-final-only',date:'2026-08-16',kind:'賞金決勝',round:'Day 3 · Round 2 / 賞金決勝',
   rank:19,source:'https://fortnitetracker.com/events/epicgames_S41_ReloadSoloVictoryCup_NAW?window=S41_ReloadSoloVictoryCup_Round2_Day3_NAW'});
 approx(score([day3],s41).ranked[0].qualificationBonus,10);
 const cash=catalog({id:'ch7s4-reload-zero-build-duos-cash-cup',name:'Reload ZB Duos Cash Cup',
   series:'cash-cup',subtype:'reload-zero-build-duos-cash-cup',team:'duo',
   seasonId:'S42',sourceEventIds:['S42_ReloadCashCup_DuosZB']});
 const cashFinal=event({id:'cash-final-only',kind:'賞金決勝',date:'2026-10-23',region:'OCE',
   player:'Reo / ろみぃ',players:['Reo','ろみぃ'],
   round:'Event 6 · Round 2 / 決勝（賞金なし）',rank:16,prize:0,
   source:'https://fortnitetracker.com/events/epicgames_S42_ReloadCashCup_DuosZB_OCE?window=S42_ReloadCashCup_DuosZB_Event6Round2_OCE'});
 const rows=score([cashFinal],cash).ranked;
 assert.equal(rows.length,2);
 rows.forEach(row=>{approx(row.qualificationBonus,11);assert.equal(row.qualificationCount,1)});
 for(const change of [
   {partial:true},{verified:false},{reviewOnly:true},{rank:null},
   {source:'https://fortnitetracker.com/events/epicgames_S42_ReloadCashCup_DuosZB_OCE'},
   {source:'https://fortnitetracker.com/events/epicgames_S42_ReloadCashCup_DuosZB_OCE?window=S42_ReloadCashCup_DuosZB_Event6Round1_OCE'},
   {source:'https://fortnitetracker.com/events/epicgames_S42_AnotherCup_OCE?window=S42_AnotherCup_Event6Round2_OCE'}
 ]){
   const result=score([{...cashFinal,id:'bad-'+Object.keys(change)[0],...change}],cash);
   for(const player of result.ranked)approx(player.qualificationBonus,0);
 }
});
test('repeated identical final sessions never earn two qualification bonuses',()=>{
 const c=catalog({id:'ch7s4-solo-victory-cup',name:'Solo Victory Cup Battle Royale',
  series:'victory-cup',seasonId:'S42',sourceEventIds:['S42_SoloVictoryCup']});
 const fin=event({id:'final-a',kind:'賞金決勝',date:'2026-09-22',rank:18,
  round:'Event 3 · Round 2 / 賞金決勝',
  source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event3Round2_NAW'});
 const same={...fin,id:'final-b',date:'2026-09-23',rank:19,points:44};
 const p=score([fin,same],c).ranked[0];
 approx(p.qualificationBonus,10);
 assert.equal(p.qualificationCount,1);
});


const publishedAttendanceCatalog=catalog({
  id:'s42-reload-vc',name:'Solo Reload Victory Cup',seasonId:'S42',
  sourceEventIds:['S42_ReloadSoloVictoryCup']
});
const publishedAttendance=(extra={})=>event({
  id:'att-a',date:'2026-10-24',region:'NAW',kind:'参加確認',
  event:'Solo Reload Victory Cup',tournamentId:'s42-reload-vc',seasonId:'S42',
  player:'P1',players:['P1'],round:'Event 5 · Round 1 / 参加確認',
  rank:500,points:180,kills:12,vrs:0,matches:8,prize:null,
  source:'https://www.fortnite.com/competitive/events/S42_ReloadSoloVictoryCup/?region=NAW&round=S42_ReloadSoloVictoryCup_Event5_Round1_NAW',
  ...extra
});
test('published verified 参加確認 earns AOT PR attendance, rank and kills, without bonuses',()=>{
  const record=publishedAttendance();
  assert.equal(PR.verifiedPublishedAttendance(record,publishedAttendanceCatalog),true);
  const report=score([record],publishedAttendanceCatalog),p=report.byName.get('P1');
  assert.equal(report.publishedParticipationIncluded,1);
  assert.equal(report.archivedParticipationIncluded,0);
  assert.equal(report.participationIncluded,1);
  approx(p.attendance,10);
  approx(p.placement,100/Math.sqrt(500)*.35);
  approx(p.eliminations,12*.7*.35);
  approx(p.participationScore,p.score);
  approx(p.qualificationBonus,0);
  approx(p.bonus,0);
  assert.equal(p.rows[0].participationOnly,true);
  assert.equal(record.participationOnly,undefined);
});
test('no PR for unapproved, incomplete or non-official published 参加確認',()=>{
  for(const extra of [
    {verified:false},{reviewOnly:true},{reported:true},{partial:true},
    {prize:100},{rank:-1},{points:-1},{kills:-1},{matches:0},{vrs:99},
    {date:'2026-13-99'},{seasonId:'S43'},{tournamentId:'wrong'},
    {event:'wrong'},{qualification:'qualified'},{status:'予選突破'},
    {source:'https://evil.example/competitive/events/S42_ReloadSoloVictoryCup/?region=NAW&round=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'},
    {source:'https://www.fortnite.com/competitive/events/S42_Other/?region=NAW&round=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'}
  ]){
    const record=publishedAttendance(extra);
    assert.equal(PR.verifiedPublishedAttendance(record,publishedAttendanceCatalog),false,JSON.stringify(extra));
    assert.equal(score([record],publishedAttendanceCatalog).playerCount,0,JSON.stringify(extra));
  }
});
test('same session published result wins, attendance duplicates deterministic',()=>{
  const base=publishedAttendance({id:'att-a',rank:500});
  const duplicate=publishedAttendance({id:'att-z',rank:450,points:190});
  const a=score([base,duplicate],publishedAttendanceCatalog);
  const b=score([duplicate,base],publishedAttendanceCatalog);
  assert.equal(a.recordCount,1);
  assert.equal(b.recordCount,1);
  approx(a.byName.get('P1').score,b.byName.get('P1').score);
  const final=event({id:'fin',kind:'賞金決勝',rank:2,kills:8});
  const together=score([base,final],publishedAttendanceCatalog);
  assert.equal(together.publishedParticipationIncluded,0);
  assert.equal(together.recordCount,1);
});

test('approved attendance counts in Test Cup and mixed-reward Icon Cup without bonuses',()=>{
  const testCup=catalog({id:'s42-test',name:'Solo Reload Test Cup',seasonId:'S42',
    sourceEventIds:['S42_ReloadTestCup'],series:'test-cup'});
  const testRow=publishedAttendance({event:testCup.name,tournamentId:testCup.id,
    source:'https://www.fortnite.com/competitive/events/S42_ReloadTestCup/?region=NAW&round=S42_ReloadTestCup_Event5_Round1_NAW'});
  const testScore=score([testRow],testCup).ranked[0];
  approx(testScore.attendance,10*.25);
  approx(testScore.bonus,0);
  const icon=catalog({id:'s42-icon',name:'NickEh30 Icon Cup',seasonId:'S42',
    sourceEventIds:['S42_NickEh30Cup'],series:'icon-cup',
    subtype:'nickeh30-icon-cup',additionalSeries:['skin-cup'],team:'duo',mode:'battle-royale'});
  const duo=publishedAttendance({event:icon.name,tournamentId:icon.id,
    player:'A / B',players:['A','B'],
    source:'https://www.fortnite.com/competitive/events/S42_NickEh30Cup/?region=NAW&round=S42_NickEh30Cup_Event5_Round1_NAW'});
  const duoScore=score([duo],icon);
  assert.equal(duoScore.playerCount,2);
  for(const player of duoScore.ranked){
    approx(player.attendance,10*.5);
    approx(player.bonus,0);
    approx(player.qualificationBonus,0);
  }
});
test('unscored invalid duplicate round cannot suppress a valid approved attendance record',()=>{
  const valid=publishedAttendance();
  const invalid=event({id:'unknown-round',kind:'不明'});
  const report=score([invalid,valid],publishedAttendanceCatalog);
  assert.equal(report.publishedParticipationIncluded,1);
  assert.equal(report.playerCount,1);
});


test('verified participation with unknown rank, eliminations or match counts still earns attendance, without invented stats',()=>{
  const row=publishedAttendance({rank:null,kills:null,points:null,vrs:null,matches:null});
  assert.equal(PR.verifiedPublishedAttendance(row,publishedAttendanceCatalog),true);
  const report=score([row],publishedAttendanceCatalog);
  const p=report.byName.get('P1');
  approx(p.attendance,10);
  approx(p.placement,0);
  approx(p.eliminations,0);
  approx(p.score,10);
  approx(p.bonus,0);
  approx(p.qualificationBonus,0);
});
test('officially matched Tracker window on verified published attendance counts, but mismatched event or region is rejected',()=>{
  const row=publishedAttendance({
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'
  });
  assert.equal(PR.verifiedPublishedAttendance(row,publishedAttendanceCatalog),true);
  approx(score([row],publishedAttendanceCatalog).byName.get('P1').attendance,10);
  assert.equal(PR.verifiedPublishedAttendance({...row,source:row.source.replace('NAW?window','EU?window')},publishedAttendanceCatalog),false);
});

test('NAE and NAC use the same 1.2 multiplier but remain separate regional rankings',()=>{
  assert.equal(PR.REGIONS.NAE,1.2);
  assert.equal(PR.REGIONS.NAC,1.2);
  const c=catalog({series:'skin-cup',mode:'reload-zero-build',team:'duo'});
  const make=region=>event({region,kind:'スキン大会',rank:115,kills:81,vrs:3,matches:11,points:556,prize:0,
    player:'A / B',players:['A','B'],source:'https://fortnitetracker.com/events/epicgames_S44_KungFuPandaCup_ZB_'+region+'?window=S44_KungFuPandaCup_ZB_'+region});
  const a=make('NAE'),n=make('NAC'),rows=[a,n];
  const east=score(rows,c,{region:'NAE'}),central=score(rows,c,{region:'NAC'}),all=score(rows,c);
  assert.equal(east.recordCount,1);assert.equal(central.recordCount,1);assert.equal(all.recordCount,2);
  assert.equal(east.playerCount,2);assert.equal(central.playerCount,2);
  approx(east.ranked[0].score,central.ranked[0].score);
  approx(all.ranked[0].score,2*east.ranked[0].score);
  assert.equal(east.ranked[0].rows[0].regionMultiplier,1.2);
  assert.equal(east.ranked[0].rows[0].region,'NAE');
  assert.equal(central.ranked[0].rows[0].region,'NAC');
  assert.equal(east.ranked[0].bonus,0);
});
test('NAE verified attendance is counted without inventing advancement or cash',()=>{
  const t=catalog({id:'ch8s1-example',name:'Example Cup',seasonId:'S44',series:'cash-cup',
    sourceEventIds:['S44_ExampleCup'],team:'solo'});
  const row=event({region:'NAE',seasonId:'S44',tournamentId:t.id,event:t.name,date:'2026-12-12',
    kind:'参加確認',round:'Event 1 · Round 1 / 参加確認',rank:15,kills:4,matches:5,vrs:0,prize:null,
    source:'https://fortnitetracker.com/events/epicgames_S44_ExampleCup_NAE?window=S44_ExampleCup_Event1_Round1_NAE'});
  const p=score([row],t,{region:'NAE'}).ranked[0];
  assert.ok(p.score>0);assert.equal(p.qualificationBonus,0);assert.equal(p.bonus,0);
  assert.equal(p.rows[0].regionMultiplier,1.2);
  assert.equal(score([{...row,source:row.source.replace(/NAE/g,'NAC')}],t).ranked.length,0);
  assert.equal(score([{...row,reviewOnly:true}],t).ranked.length,0);
});
test('NAE does not inherit NAC or other historical regional qualification cutoffs',()=>{
  const t=catalog({id:'ch7s4-solo-reload-victory-cup',name:'Solo Reload Victory Cup',seasonId:'S42',
    sourceEventIds:['S42_ReloadSoloVictoryCup']});
  const q=event({region:'NAE',seasonId:'S42',kind:'予選',rank:1,prize:0,round:'Event 4 · Round 1 / 予選',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAE?window=S42_ReloadSoloVictoryCup_Event4_Round1_NAE'});
  assert.equal(PR.officialQualificationCutoff(q,t),null);
  assert.equal(score([q],t).ranked[0].qualificationBonus,0);
  assert.equal(PR.officialQualificationCutoff({...q,region:'NAC'},t),800);
});

test('review-only rows never earn PR, regardless of round or archive status',()=>{
  for(const kind of ['予選','賞金決勝','決勝','Practice決勝','Performance決勝','参加確認','スキン大会','コスメ大会','Test Cup']){
    const row=event({kind,reviewOnly:true,rank:1,kills:25,vrs:1,prize:100});
    const result=score([row]);
    assert.equal(result.playerCount,0,kind);
    assert.equal(result.recordCount,0,kind);
    assert.equal(result.ignored,1,kind);
  }
  const archived=event({kind:'予選',reviewOnly:true,participationOnly:true,
    prEligiblePlayers:['P1'],qualification:'unverified',prize:null});
  assert.equal(score([archived]).playerCount,0);
});
test('review-only duplicate rows cannot displace a verified published result',()=>{
  const row=event({rank:4,kills:10,prize:0});
  const baseline=score([row]);
  const sameId={...row,reviewOnly:true,rank:1};
  const otherId={...row,id:'held-copy',reviewOnly:true};
  for(const rows of [[sameId,otherId,row],[row,otherId,sameId]]){
    const report=score(rows);
    assert.equal(report.recordCount,1);
    assert.equal(report.ignored,2);
    assert.equal(report.conflictingDuplicateCount,0);
    approx(report.ranked[0].score,baseline.ranked[0].score);
  }
});
test('review-only outside-cutoff row cannot block independently verified final evidence',()=>{
  const c=catalog({id:'ch7s4-solo-victory-cup',series:'victory-cup',seasonId:'S42',
    sourceEventIds:['S42_SoloVictoryCup'],mode:'battle-royale'});
  const fin=event({kind:'賞金決勝',seasonId:'S42',rank:20,prize:0,
    round:'Event 2 Round 2',
    source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event2Round2_NAW'});
  const held=event({kind:'予選',seasonId:'S42',rank:900,prize:0,reviewOnly:true,
    qualification:'outside-cutoff',round:'Event 2 Round 1',
    source:'https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event2Round1_NAW'});
  const baseline=score([fin],c).ranked[0];
  approx(baseline.qualificationBonus,10);
  const report=score([held,fin],c);
  assert.equal(report.recordCount,1);
  approx(report.ranked[0].score,baseline.score);
  approx(report.ranked[0].qualificationBonus,10);
});

test('all supported PR regions share qualifier and published attendance URL recognition',()=>{
  const t=catalog({id:'ch7s4-solo-reload-victory-cup',name:'Solo Reload Victory Cup',
    seasonId:'S42',sourceEventIds:['S42_ReloadSoloVictoryCup']});
  for(const region of Object.keys(PR.REGIONS)){
    const source='https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_'+region+
      '?window=S42_ReloadSoloVictoryCup_Event5_Round1_'+region;
    const q=event({region,seasonId:'S42',kind:'予選',rank:1,prize:0,source});
    assert.equal(PR.verifiedQualificationSource(q,t),true,region);
    const attendance={...q,tournamentId:t.id,event:t.name,kind:'参加確認',prize:null};
    assert.equal(PR.verifiedPublishedAttendance(attendance,t),true,region);
    const mismatch=region==='NAC'?'NAE':'NAC';
    assert.equal(PR.verifiedQualificationSource({...q,region:mismatch},t),false,region);
    assert.equal(PR.verifiedPublishedAttendance({...attendance,region:mismatch},t),false,region);
  }
  const unknown=event({region:'XXX',kind:'予選',seasonId:'S42',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_XXX?window=S42_ReloadSoloVictoryCup_Event5_Round1_XXX'});
  assert.equal(PR.verifiedQualificationSource(unknown,t),false);
  assert.equal(PR.officialQualificationCutoff(unknown,t),null);
  assert.equal(score([unknown],t).recordCount,0);
});
test('final proof remains limited to evidenced historical regions, not equal PR multipliers',()=>{
  const t=catalog({id:'ch7s4-solo-reload-victory-cup',seasonId:'S42',
    sourceEventIds:['S42_ReloadSoloVictoryCup']});
  for(const region of Object.keys(PR.REGIONS)){
    const source='https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_'+region+
      '?window=S42_ReloadSoloVictoryCup_Event5_Round2_'+region;
    const fin=event({region,seasonId:'S42',kind:'賞金決勝',rank:10,prize:0,source});
    assert.equal(PR.verifiedFinalEvidence(fin,t),region==='NAE'?null:'verified-final',region);
    const player=score([fin],t).ranked[0];
    approx(player.qualificationBonus,region==='NAE'?0:10*PR.REGIONS[region]);
    approx(player.attendance,10*PR.REGIONS[region]);
  }
});

test('mixed-reward attendance uses the highest eligible event multiplier once, independent of order',()=>{
  const c=catalog({id:'mix',series:'icon-cup',subtype:'nickeh30-icon-cup',
    additionalSeries:['skin-cup'],mode:'battle-royale'});
  const q=event({id:'mix-q',kind:'予選',rank:null,kills:null,prize:0,
    round:'Event 1 Round 1',source:null});
  const fin=event({id:'mix-f',kind:'決勝',rank:null,kills:null,prize:0,
    round:'Event 1 Round 2',source:null});
  const a=score([q,fin],c),b=score([fin,q],c);
  approx(a.ranked[0].attendance,12);assert.equal(a.ranked[0].appearances,1);
  assert.equal(a.recordCount,2);assert.deepEqual(a.ranked,b.ranked);
  approx(score([q],c).ranked[0].attendance,5);
});
test('same verified imported standing keeps confirmed cash evidence independent of input order',()=>{
  const paid=event({id:'z-paid',rank:4,kills:6,prize:100,vrs:1});
  const unknown={...paid,id:'a-unknown',prize:null};
  for(const rows of [[paid,unknown],[unknown,paid]]){
    const r=score(rows);
    assert.equal(r.recordCount,1);assert.equal(r.duplicateCount,1);
    approx(r.ranked[0].bonus,20);
    approx(r.ranked[0].score,score([paid]).ranked[0].score);
  }
});
test('stale archive eligibility cannot double score a published performance or published attendance',()=>{
  const archive=event({id:'archive-copy',kind:'予選',participationOnly:true,
    prEligiblePlayers:['P1'],qualification:'unverified',prize:null,rank:40,kills:10});
  const fin=event({id:'official-final',rank:4,kills:10,prize:100,vrs:1});
  for(const rows of [[archive,fin],[fin,archive]]){
    const r=score(rows);
    assert.equal(r.recordCount,1);assert.equal(r.archivedParticipationIncluded,0);
    approx(r.ranked[0].score,score([fin]).ranked[0].score);
  }
  const published=publishedAttendance();
  const otherArchive={...published,id:'archive-second',participationOnly:true,
    prEligiblePlayers:['P1'],qualification:'unverified'};
  const r=score([otherArchive,published],publishedAttendanceCatalog);
  assert.equal(r.recordCount,1);assert.equal(r.publishedParticipationIncluded,1);
  assert.equal(r.archivedParticipationIncluded,0);
});
test('distinct dated sessions and regions remain separate despite deterministic ordering',()=>{
  const a=event({id:'first',rank:10,kills:5});
  const b={...a,id:'second',date:'2026-10-25'};
  const c={...a,id:'third',region:'EU'};
  const x=score([a,b,c]),y=score([c,b,a]);
  assert.equal(x.ranked[0].appearances,3);assert.deepEqual(x.ranked,y.ranked);
});

test('source-backed FNCS Practice qualifier and final share attendance across dates and Event/Week labels',()=>{
  const c=catalog({id:'ch7s4-fncs-division-1-practice',series:'fncs',subtype:'fncs-division-1-practice',
    seasonId:'S42',team:'duo',mode:'battle-royale',sourceEventIds:['S42_FNCSDivisionalCup_Division1']});
  const q=event({id:'linked-q',seasonId:'S42',kind:'予選',date:'2026-09-08',rank:15,kills:22,
    player:'A / B',players:['A','B'],round:'Week 3 · Round 1 / 予選',prize:null,
    source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Event3_NAW'});
  const fin=event({id:'linked-f',seasonId:'S42',kind:'Practice決勝',date:'2026-09-13',rank:19,kills:3,
    player:'A / B',players:['A','B'],round:'Week 3 · Round 2 / Practice決勝',prize:100,prizePerPlayer:50,
    source:'https://fortnitetracker.com/events/epicgames_S42_FNCSDivisionalCup_Division1_NAW?window=S42_FNCSDivisionalCup_Division1_Week3Final_NAW'});
  const both=score([q,fin],c),reverse=score([fin,q],c);
  assert.deepEqual(both.ranked,reverse.ranked);
  for(const p of both.ranked){
    assert.equal(p.appearances,1);assert.equal(p.roundRecords,2);
    approx(p.attendance,14);approx(p.bonus,60);approx(p.qualificationBonus,10);
    approx(p.placement,score([q],c).byName.get(p.name).placement+score([fin],c).byName.get(p.name).placement);
    approx(p.eliminations,score([q],c).byName.get(p.name).eliminations+score([fin],c).byName.get(p.name).eliminations);
  }
  for(const change of [
    {round:'Week 4 · Round 2 / Practice決勝'},
    {date:'2026-10-01'},
    {date:'2026-09-07'},
    {source:'https://example.com/fake'},
    {players:['A','C'],player:'A / C'}
  ])assert.equal(score([q,{...fin,...change}],c).byName.get('A').appearances,2);
  const other={...q,id:'linked-q-ambiguous',date:'2026-09-09'};
  assert.equal(score([q,other,fin],c).byName.get('A').appearances,3);
});
test('NickEh30 official qualifier/final pair shares attendance at the maximum factor without guessing reward',()=>{
  const c=catalog({id:'ch7s4-playstation-nickeh30-icon-cup',series:'icon-cup',subtype:'nickeh30-icon-cup',
    additionalSeries:['skin-cup'],seasonId:'S42',mode:'battle-royale',sourceEventIds:['S42_PSNickEh30']});
  const ns='https://fortnitetracker.com/events/epicgames_S42_PSNickEh30_NAW?window=S42_PSNickEh30_';
  const q=event({id:'nick-linked-q',seasonId:'S42',kind:'予選',date:'2026-10-01',rank:13,kills:10,
    round:'Session 1 / 決勝進出予選',source:ns+'Qualifier_NAW',prize:null});
  const fin=event({id:'nick-linked-f',seasonId:'S42',kind:'決勝',date:'2026-10-08',rank:20,kills:5,
    round:'Session 1 / 決勝',source:ns+'Final_NAW',prize:null});
  const both=score([q,fin],c),reverse=score([fin,q],c);
  assert.deepEqual(both.ranked,reverse.ranked);
  const p=both.ranked[0];assert.equal(p.appearances,1);assert.equal(p.roundRecords,2);
  assert.equal(p.efficiency.trips,1);approx(p.efficiency.averagePR,p.score);
  assert.equal(p.efficiency.qualification.known,1);assert.equal(p.efficiency.qualification.rate,1);
  approx(p.attendance,12);approx(p.qualificationBonus,10);approx(p.bonus,0);
  approx(score([q],c).ranked[0].attendance,5);
  approx(score([fin],c).ranked[0].attendance,12);
  assert.equal(score([{...q,rank:101},fin],c).ranked[0].appearances,2);
});

test('mixed official BR finals reward verified paid VRs and infer no missing prize',()=>{
  for(const [id,season,root,subtype,rate] of [
    ['ch7s4-playstation-nickeh30-icon-cup','S42','S42_PSNickEh30','nickeh30-icon-cup',500],
    ['ch7s2-playstation-clix-cup-br','S40','S40_PlayStationCupClix','playstation-clix-cup-battle-royale',250]
  ]){
    const c=catalog({id,seasonId:season,series:'icon-cup',subtype,additionalSeries:['skin-cup'],
      team:'solo',mode:'battle-royale',sourceEventIds:[root]});
    const src='https://fortnitetracker.com/events/epicgames_'+root+'_NAW?window='+root;
    const fin=event({id:'mixed-final',seasonId:season,kind:'賞金決勝',round:'Final / 決勝',
      rank:4,vrs:2,prize:2*rate,source:src+'_Final_NAW'});
    const q=event({id:'mixed-qual',seasonId:season,kind:'予選',round:'Qualifier / 予選',
      date:'2026-10-20',rank:100,vrs:1,prize:null,source:src+'_Qualifier_NAW'});
    const both=score([q,fin],c).ranked[0];
    approx(both.bonus,40);approx(both.qualificationBonus,10);
    approx(score([fin],c).ranked[0].qualificationBonus,10);
    approx(score([q],c).ranked[0].qualificationBonus,10);
    approx(score([{...q,rank:101}],c).ranked[0].qualificationBonus,0);
    for(const change of [{prize:null},{prize:0},{prize:rate},{vrs:0},{partial:true},{reported:true},
      {source:src+'_Qualifier_NAW'},{source:src+'_Final_EU'},{source:null}]){
      approx(score([{...fin,...change}],c).ranked[0].bonus,0);
    }
    const second={...fin,id:'other-export',date:'2026-10-25',rank:5,round:'Session 1 / 決勝'};
    approx(score([fin,second],c).ranked[0].bonus,40);
    approx(score([second,fin],c).ranked[0].bonus,40);
    const ordinary={...c,id:'unverified-icon'};
    approx(score([fin],ordinary).ranked[0].bonus,0);
  }
});
test('only the reviewed Clix no-window screenshot row receives legacy final evidence',()=>{
  const c=catalog({id:'ch7s2-playstation-clix-cup-br',seasonId:'S40',series:'icon-cup',
    subtype:'playstation-clix-cup-battle-royale',additionalSeries:['skin-cup'],team:'solo',
    mode:'battle-royale',sourceEventIds:['S40_PlayStationCupClix']});
  const row=event({id:'s40-naw-playstation-clix-cup-final-20260503-meiru',seasonId:'S40',
    date:'2026-05-03',region:'NAW',player:'めいる',players:['めいる'],kind:'賞金決勝',
    round:'Session 1 · Round 2 / 賞金決勝',rank:4,points:100,kills:9,vrs:1,prize:250,
    source:'https://fortnitetracker.com/events/epicgames_S40_PlayStationCupClix_NAW',
    profileUrl:'https://fortnitetracker.com/profile/all/%E3%82%81%E3%81%84%E3%82%8B/events?id=2afccdfc-1f6a-402a-a5d3-a5024332d8ef'});
  const p=score([row],c).ranked[0];approx(p.bonus,20);approx(p.qualificationBonus,10);
  const renamed={...row,player:'New Name',players:['New Name'],profileUrl:row.profileUrl.replace('%E3%82%81%E3%81%84%E3%82%8B','New%20Name')};
  const after=score([renamed],c).ranked[0];approx(after.bonus,20);approx(after.qualificationBonus,10);
  for(const change of [{id:'fake-copy'},{rank:5},{profileUrl:undefined},
    {profileUrl:row.profileUrl.replace('2afccdfc-1f6a-402a-a5d3-a5024332d8ef','00000000-0000-0000-0000-000000000001')},
    {profileUrl:row.profileUrl.replace('fortnitetracker.com','example.com')},
    {profileUrl:row.profileUrl+'&id=2afccdfc-1f6a-402a-a5d3-a5024332d8ef'},
    {profiles:[{name:'めいる',url:row.profileUrl.replace('2afccdfc-1f6a-402a-a5d3-a5024332d8ef','00000000-0000-0000-0000-000000000001')}]},
    {player:'other',players:['other'],profileUrl:undefined},{source:row.source+'?window=wrong'}]){
    const blocked=score([{...row,...change}],c).ranked[0];
    approx(blocked.bonus,0);approx(blocked.qualificationBonus,0);
  }
});

test('Stage 7 counts documented qualifier outcomes, not missing finals or unverified results',()=>{
  const c=catalog({id:'ch7s4-solo-reload-victory-cup',seasonId:'S42',sourceEventIds:['S42_ReloadSoloVictoryCup']});
  const q=(n,date,rank,other={})=>event({seasonId:'S42',kind:'予選',date,rank,
    round:'Event '+n+' · Round 1 / 予選',
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event'+n+'_Round1_NAW',...other});
  const success=q(5,'2026-10-24',100);
  const fin=event({seasonId:'S42',rank:4});
  const failure=q(6,'2026-10-25',321);
  const unknown=q(7,'2026-10-26',null);
  const onlyFinal=event({seasonId:'S42',date:'2026-10-27',round:'Event 8 · Round 2 / 賞金決勝',rank:4,
    source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event8_Round2_NAW'});
  const review=q(9,'2026-10-28',1,{reviewOnly:true});
  const input=[success,fin,failure,unknown,onlyFinal,review,{...success}];
  const report=score(input,c),p=report.byName.get('P1');
  assert.equal(p.appearances,4);assert.equal(p.efficiency.trips,4);
  approx(p.efficiency.averagePR,p.score/4);
  assert.deepEqual(p.efficiency.qualification,{attempts:3,successes:1,failures:1,unknown:1,known:2,rate:.5});
  assert.deepEqual(report.ranked,score(input.slice().reverse(),c).ranked);
  assert.equal(PR.rankEfficiency(report).length,0);
  assert.equal(PR.rankEfficiency(report,'averagePR',1)[0].name,'P1');
  assert.equal(PR.rankEfficiency(report,'finalRate',2)[0].value,.5);
  assert.equal(PR.rankEfficiency(report,'finalRate',3).length,0);
  assert.equal(score([onlyFinal],c).byName.get('P1').efficiency.qualification.rate,null);
  const contradiction={...success,rank:321};
  assert.deepEqual(score([contradiction,fin],c).byName.get('P1').efficiency.qualification,
    {attempts:1,successes:0,failures:0,unknown:1,known:0,rate:null});
  const unknownNAE={...success,region:'NAE',source:success.source.replaceAll('NAW','NAE')};
  assert.equal(score([unknownNAE],c).byName.get('P1').efficiency.qualification.unknown,1);
});
test('Stage 7 efficiency is independent of cumulative ranking and preserves ties/sample limits',()=>{
  const report=score([
    event({player:'A',players:['A'],rank:4,kills:10}),
    event({player:'A',players:['A'],rank:4,kills:10,date:'2026-10-25'}),
    event({player:'B',players:['B'],rank:1,kills:0}),
    event({player:'C',players:['C'],rank:1,kills:0})
  ]);
  assert.equal(report.ranked[0].name,'A');
  const ranked=PR.rankEfficiency(report,'averagePR',1);
  assert.deepEqual(ranked.map(p=>[p.name,p.rank]),[['B',1],['C',1],['A',3]]);
  assert.equal(PR.rankEfficiency(report,'averagePR',2)[0].name,'A');
  assert.equal(PR.rankEfficiency(report,'finalRate',1).length,0);
  assert.equal(report.byName.get('B').score,110);
});

test('Stage 8 rule registry preserves approved regional cutoffs and official master parity',()=>{
  const rules=require('../aot-pr-rules.js');
  const official=require('../tournament-rules.json');
  const catalog=require('../tournaments.json').catalog;
  const expected={
    'ch7s3-solo-victory-cup':[4000,2000,800],
    'ch7s4-solo-victory-cup':[4000,2000,800],
    'ch7s3-solo-reload-victory-cup':[1600,800,320],
    'ch7s4-solo-reload-victory-cup':[1600,800,320],
    'ch7s4-console-zero-build-solo-victory-cup':[2000,2000,1000],
    'ch7s4-reload-duos-victory-cup':[300,300,120],
    'ch7s4-reload-zero-build-duos-cash-cup':[20,20,20],
    'ch7s4-fncs-division-1-practice':[50,50,50],
    'ch7s4-performance-evaluation':[50,50,50],
    'ch7s4-performance-evaluation-trios':[33,33,33],
    'ch7s4-playstation-nickeh30-icon-cup':[100,100,100],
    'ch7s2-playstation-clix-cup-br':[100,100,100]
  };
  assert.deepEqual(Object.keys(rules.policies).filter(id=>!rules.get(id).strictEventRound&&!rules.get(id).windowProof).sort(),Object.keys(expected).sort());
  assert.equal(PR.RULES_VERSION,rules.VERSION);
  let overlap=0;
  for(const [id,[eu,nac,other]] of Object.entries(expected)){
    const policy=rules.get(id),t=catalog.find(t=>t.id===id);
    assert.ok(t,id);assert.equal(policy.season,t.seasonId);
    assert.ok(Object.isFrozen(policy)&&Object.isFrozen(policy.advance));
    assert.match(policy.source,/^https:\/\/www\.fortnite\.com\/competitive\//);
    const regional={EU:eu,NAC:nac,NAW:other,ME:other,OCE:other,BR:other};
    assert.deepEqual(policy.advance,regional);
    for(const [region,cutoff] of Object.entries(regional)){
      assert.equal(PR.officialQualificationCutoff({seasonId:t.seasonId,region},t),cutoff,id+' '+region);
      assert.equal(PR.officialQualificationCutoff({seasonId:'S99',region},t),null);
    }
    for(const region of ['NAE','ASIA','UNKNOWN'])
      assert.equal(PR.officialQualificationCutoff({seasonId:t.seasonId,region},t),null);
    const officialRule=official.rules.find(r=>r.id===id);
    if(officialRule?.advance){
      overlap++;
      assert.equal(officialRule.seasonId,policy.season);
      assert.deepEqual(policy.advance,officialRule.advance,id+' official rule mismatch');
    }
  }
  assert.ok(overlap>=6);
  assert.equal(rules.get('__proto__'),null);
  assert.equal(rules.get('ch8s1-performance-evaluation-trios').advance.NAE,33);
  assert.equal(rules.get('ch7s3-solo-victory-cup').finalProof,null);
  assert.equal(rules.get('ch7s3-solo-reload-victory-cup').finalProof,'reload-day');
  assert.equal(rules.get('ch7s4-fncs-division-1-practice').finalProof,'fncs-week');
  assert.deepEqual(rules.get('ch7s4-playstation-nickeh30-icon-cup').mixed.rates,{EU:1500,NAC:1000,NAW:500,BR:500,ME:250,OCE:250});
  assert.deepEqual(rules.get('ch7s2-playstation-clix-cup-br').mixed.rates,{EU:750,NAC:750,NAW:250,BR:250,ME:250,OCE:250});
});

test('Canonical rule master generates exact PR snapshot with explicit historical evidence scope',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const generator=require('../scripts/build-aot-pr-rules.cjs');
  const master=require('../tournament-rules.json');
  const snapshot=require('../aot-pr-rules.js');
  assert.equal(Object.values(master.aotPrEvidence.policies).filter(p=>p.advanceFromOfficial===true).length,25);
  assert.deepEqual(generator.resolvePolicies(master),snapshot.policies);
  assert.equal(generator.build(master),fs.readFileSync(path.join(__dirname,'../aot-pr-rules.js'),'utf8'));
  const modified=JSON.parse(JSON.stringify(master));
  const policy=modified.aotPrEvidence.policies['ch7s4-solo-reload-victory-cup'];
  const rule=modified.rules.find(r=>r.id==='ch7s4-solo-reload-victory-cup');
  assert.equal(policy.advance,undefined);
  rule.advance.NAW=321;
  assert.equal(generator.resolvePolicies(modified)['ch7s4-solo-reload-victory-cup'].advance.NAW,321);
  delete rule.advance.NAW;
  assert.throws(()=>generator.resolvePolicies(modified),/Invalid PR evidence/);
  assert.equal(snapshot.get('ch8s1-performance-evaluation-trios').advance.NAC,undefined);
});


test('rules-backed Clix qualifier and final share attendance across dates without losing performance or cash',()=>{
  const c=catalog({id:'ch7s2-playstation-clix-cup-br',seasonId:'S40',series:'icon-cup',
    subtype:'playstation-clix-cup-battle-royale',additionalSeries:['skin-cup'],team:'solo',
    mode:'battle-royale',sourceEventIds:['S40_PlayStationCupClix']});
  const src='https://fortnitetracker.com/events/epicgames_S40_PlayStationCupClix_NAW?window=S40_PlayStationCupClix_';
  const q=event({id:'clix-qual-pair',seasonId:'S40',kind:'予選',date:'2026-04-26',
    rank:20,kills:10,round:'Qualifier / 予選',prize:null,source:src+'Qualifier_NAW'});
  const fin=event({id:'clix-final-pair',seasonId:'S40',date:'2026-05-03',
    rank:4,kills:9,vrs:1,prize:250,round:'Final / 賞金決勝',source:src+'Final_NAW'});
  const result=score([q,fin],c).ranked[0];
  assert.equal(result.appearances,1);assert.equal(result.roundRecords,2);
  approx(result.attendance,12);approx(result.bonus,20);approx(result.qualificationBonus,10);
  approx(result.placement,score([q],c).ranked[0].placement+score([fin],c).ranked[0].placement);
  approx(result.eliminations,score([q],c).ranked[0].eliminations+score([fin],c).ranked[0].eliminations);
  assert.deepEqual(score([q,fin],c).ranked,score([fin,q],c).ranked);
  assert.equal(score([q,{...fin,source:src+'Wrong_NAW'}],c).ranked[0].appearances,2);
});

test('rules-backed Round 1 and Round 2 link only with matching official event cycle and unambiguous dates',()=>{
  const c=catalog({id:'ch7s4-solo-victory-cup',seasonId:'S42',series:'victory-cup',
    subtype:'solo-victory-cup',mode:'battle-royale',sourceEventIds:['S42_SoloVictoryCup']});
  const src='https://fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_';
  const q=event({id:'vc-linked-q',seasonId:'S42',kind:'予選',date:'2026-09-21',
    rank:20,kills:6,round:'Event 3 · Round 1 / 予選',prize:null,source:src+'Event3_Round1_NAW'});
  const fin=event({id:'vc-linked-f',seasonId:'S42',date:'2026-09-22',
    rank:4,kills:9,vrs:1,prize:100,round:'Event 3 · Round 2 / 賞金決勝',source:src+'Event3Round2_NAW'});
  const p=score([q,fin],c).ranked[0];
  assert.equal(p.appearances,1);assert.equal(p.roundRecords,2);
  approx(p.attendance,10);approx(p.qualificationBonus,10);approx(p.bonus,20);
  approx(p.placement,score([q],c).ranked[0].placement+score([fin],c).ranked[0].placement);
  approx(p.eliminations,score([q],c).ranked[0].eliminations+score([fin],c).ranked[0].eliminations);
  assert.deepEqual(score([q,fin],c).ranked,score([fin,q],c).ranked);
  for(const change of [
    {source:src+'Event4Round2_NAW'}, // display label must not join different events
    {source:src+'Event3Round2_EU'},
    {source:'https://example.com/?window=S42_SoloVictoryCup_Event3Round2_NAW'},
    {date:'2026-10-06'},{date:'2026-09-20'},
    {partial:true},{reported:true}
  ])assert.equal(score([q,{...fin,...change}],c).ranked[0].appearances,2);
  assert.equal(score([{...q,rank:801},fin],c).ranked[0].appearances,2);
  assert.equal(score([q,fin],{...c,id:'unverified-series'}).ranked[0].appearances,2);
  assert.equal(score([q,{...q,id:'another-q',date:'2026-09-20'},fin],c).ranked[0].appearances,3);
});

test('exact official window one-day mismatch suppresses stale archive and approved attendance in PR itself',()=>{
 const approved=publishedAttendance({id:'att-shift',date:'2026-10-25'});
 const formal=event({id:'formal-shift',date:'2026-10-24',seasonId:'S42',kind:'予選',
   rank:10,kills:8,round:'Event 5 · Round 1 / 予選',
   source:'https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'});
 const archive={...approved,id:'archive-shift',participationOnly:true,prEligiblePlayers:['P1'],
   qualification:'unverified',prize:null};
 for(const rows of [[formal,approved],[approved,formal],[archive,formal],[formal,archive,approved]]){
   const r=score(rows,publishedAttendanceCatalog);
   assert.equal(r.recordCount,1);assert.equal(r.participationIncluded,0);
   approx(r.ranked[0].score,score([formal],publishedAttendanceCatalog).ranked[0].score);
 }
 const r=score([archive,{...approved,date:'2026-10-24'}],publishedAttendanceCatalog);
 assert.equal(r.recordCount,1);assert.equal(r.publishedParticipationIncluded,1);
 assert.equal(r.archivedParticipationIncluded,0);
 for(const change of [{date:'2026-10-23'},
   {source:formal.source.replace('Event5_Round1','Event6_Round1')},
   {source:formal.source.replace('fortnitetracker.com','example.com')},
   {source:formal.source.replace('epicgames_S42_ReloadSoloVictoryCup','epicgames_S42_Other')}]){
   assert.equal(score([{...formal,...change},approved],publishedAttendanceCatalog).recordCount,2);
 }
});

test('window resolver validates each row/category only once across indices, members and date probes',()=>{
 const c=publishedAttendanceCatalog;
 const a=publishedAttendance({date:'2026-10-24'});
 const b={...a,date:'2026-10-25'},far={...a,date:'2026-10-26'};
 const invalid={...a,source:'https://example.com/?window=S42_ReloadSoloVictoryCup_Event5_Round1_NAW'};
 let calls=0;
 const resolve=PR.createWindowResolver((row,t)=>{calls++;return PR.officialWindowIdentity(row,t)});
 const one=PR.createWindowIndex(resolve),two=PR.createWindowIndex(resolve);
 one.add(a,c,'P1');one.add(a,c,'P2');two.add(a,c,'P1');
 assert.equal(calls,1);
 assert.equal(one.has(b,c,'P1'),true);assert.equal(two.has(b,c,'P1'),true);
 assert.equal(one.has(b,c,'P2'),true);assert.equal(two.has(b,c,'P2'),false);
 assert.equal(calls,2);
 assert.equal(one.has(far,c,'P1'),false);
 assert.equal(one.has(invalid,c,'P1'),false);assert.equal(two.has(invalid,c,'P1'),false);
 assert.equal(calls,4);
 const other={...c,sourceEventIds:[]};
 assert.equal(one.has(a,other,'P1'),false);assert.equal(calls,5);
});

test('placement-paid Unreal and NVIDIA Cups use ordinary cash-cup factor and one cash bonus even without VR',()=>{
 const unreal=catalog({id:'ch7s1-one-million-unreal-cup',name:'$1 Million Unreal Cup',
   seasonId:'S39',series:'unreal-cup',subtype:'one-million-unreal-cup',team:'duo',
   mode:'battle-royale',sourceEventIds:['S39_1MillionUnrealCup']});
 const nvidia=catalog({id:'ch7s1-nvidia-geforce-rtx-cup',name:'NVIDIA GeForce RTX Cup',
   seasonId:'S39',series:'nvidia-cup',subtype:'nvidia-geforce-rtx-cup',team:'solo',
   mode:'battle-royale',sourceEventIds:['S39_NvidiaCup']});
 const fixture=(t,fields={})=>event({event:t.name,seasonId:'S39',date:'2025-12-21',
   round:'Session 1 / 賞金決勝',rank:40,kills:12,vrs:0,prize:100,
   source:'https://www.fortnite.com/competitive/events/'+t.sourceEventIds[0]+'/?region=NAW&round='+t.sourceEventIds[0]+'_NAW',...fields});
 const u=fixture(unreal,{players:['A','B'],player:'A / B',prize:400,prizePerPlayer:200});
 const n=fixture(nvidia,{rank:33,prize:100});
 for(const [row,c,kill] of [[u,unreal,9],[n,nvidia,18]]){
   for(const p of score([row],c).ranked){
     approx(p.attendance,10);approx(p.placement,100/Math.sqrt(row.rank));
     approx(p.eliminations,kill);approx(p.bonus,30);assert.equal(p.qualificationBonus,0);
   }
   for(const change of [{prize:0},{prize:null},{reported:true},{partial:true},
     {kind:'予選'},{kind:'スキン大会'},{verified:false},{reviewOnly:true}]){
     for(const p of score([{...row,...change}],c).ranked)approx(p.bonus,0);
   }
   for(const p of score([row,{...row,id:'same-event-second-import',rank:row.rank+1}],c).ranked)approx(p.bonus,30);
   const unpaid=score([{...row,prize:0}],c).ranked[0];approx(unpaid.attendance,10);approx(unpaid.bonus,0);
 }
 for(const p of score([{...u,prizePerPlayer:null}],unreal).ranked)approx(p.bonus,0);
 for(const p of score([{...u,prizePerPlayer:201}],unreal).ranked)approx(p.bonus,0);
 const eu={...n,region:'EU',source:n.source.replace(/NAW/g,'EU')};
 approx(score([eu],nvidia).ranked[0].bonus,42);
 const attendance={...n,kind:'参加確認',tournamentId:nvidia.id,prize:null,rank:100,matches:5};
 const ap=score([attendance],nvidia).ranked[0];approx(ap.attendance,10);approx(ap.bonus,0);
});
test('legacy S39 Unreal cash label scores only with exact official evidence and does not mutate source',()=>{
 const c=catalog({id:'ch7s1-one-million-unreal-cup',name:'$1 Million Unreal Cup',
   seasonId:'S39',series:'unreal-cup',team:'duo',mode:'battle-royale',
   sourceEventIds:['S39_1MillionUnrealCup']});
 const row=event({kind:'賞金獲得',event:c.name,seasonId:'S39',date:'2025-12-21',rank:122,
   round:'Session 1 / 賞金獲得',players:['A','B'],player:'A / B',
   prize:200,prizePerPlayer:100,vrs:2,kills:27,
   source:'https://www.fortnite.com/competitive/events/S39_1MillionUnrealCup/?region=NAW&round=S39_1MillionUnrealCup_NAW'});
 const before=JSON.stringify(row);
 for(const p of score([row],c).ranked){approx(p.bonus,30);approx(p.attendance,10);assert.equal(p.roundRecords,1)}
 assert.equal(JSON.stringify(row),before);
 for(const change of [{source:'https://example.com/'},{source:row.source.replace('round=S39_1MillionUnrealCup_NAW','round=S39_Other_NAW')},{partial:true},{reported:true},{verified:false},{prize:null}]){
   assert.equal(score([{...row,...change}],c).playerCount,0);
 }
 assert.equal(score([row],{...c,id:'unconfirmed-other'}).playerCount,0);
});

test('eight historical Victory Cup catalogs reuse only explicitly verified regional cutoffs',()=>{
 const registry=require('../aot-pr-rules.js'),master=require('../tournament-rules.json'),cats=require('../tournaments.json').catalog;
 const expected={
  "ch5s3-squads-victory-cup": {
    "EU": 150,
    "ME": 150,
    "OCE": 150,
    "BR": 150
  },
  "ch5s3-solo-victory-cup": {
    "EU": 7000,
    "BR": 2000,
    "ME": 2000,
    "OCE": 2000
  },
  "ch5s3-zb-solo-victory": {
    "EU": 7000,
    "BR": 2000,
    "ME": 2000,
    "OCE": 2000
  },
  "ch5s4-solo-victory-cup": {
    "EU": 15000,
    "BR": 2500,
    "ME": 2000,
    "OCE": 1500
  },
  "ch5s4-zb-solo-victory": {
    "EU": 3000,
    "BR": 1000,
    "ME": 1000,
    "OCE": 600
  },
  "ch6s2-console-duos-victory": {
    "EU": 500,
    "NAC": 500,
    "NAW": 250,
    "OCE": 250,
    "ME": 250,
    "BR": 250
  },
  "ch6s3-console-duos-victory": {
    "EU": 500,
    "NAC": 500,
    "NAW": 250,
    "BR": 250,
    "OCE": 250,
    "ME": 250
  },
  "ch6s4-console-duos-victory": {
    "EU": 500,
    "NAC": 500,
    "NAW": 250,
    "OCE": 250,
    "ME": 250,
    "BR": 250
  }
};
 assert.deepEqual(Object.keys(registry.policies).filter(id=>registry.get(id).strictEventRound).sort(),Object.keys(expected).sort());
 for(const [id,advance] of Object.entries(expected)){
   const t=cats.find(x=>x.id===id),r=master.rules.find(x=>x.id===id);
   assert.ok(t&&r,id);assert.equal(t.seasonId,r.seasonId);
   assert.deepEqual(registry.get(id).advance,advance);
   const root=t.sourceEventIds[0],people=Array.from({length:{solo:1,duo:2,squad:4}[t.team]},(_,i)=>'P'+i);
   for(const region of ['EU','NAC','NAW','ME','OCE','BR','NAE']){
     const cutoff=advance[region]??null;
     assert.equal(PR.officialQualificationCutoff({region,seasonId:t.seasonId},t),cutoff);
     const url='https://www.fortnite.com/competitive/events/'+root+'/?region='+region+'&round='+root;
     const q=event({id:'hist-q',date:'2025-05-17',event:t.name,seasonId:t.seasonId,region,
       kind:'予選',rank:cutoff??1,round:'Event 1 · Round 1 / 予選',source:url+'_Event1Round1_'+region,
       player:people.join(' / '),players:people,prize:0,kills:0});
     const final={...q,id:'hist-f',date:'2025-05-18',kind:'賞金決勝',rank:10,round:'Event 1 · Round 2 / 賞金決勝',source:url+'_Event1Round2_'+region};
     for(const p of score([q],t).ranked)approx(p.qualificationBonus,cutoff===null?0:10*PR.REGIONS[region]);
     for(const p of score([final],t).ranked)approx(p.qualificationBonus,cutoff===null?0:10*PR.REGIONS[region]);
     if(cutoff===null){
       for(const p of score([{...q,qualification:'outside-cutoff',status:'通過圏外'}],t).ranked)assert.equal(p.efficiency.qualification.attempts,0);
       continue;
     }
     const paired=score([q,final],t);
     for(const p of paired.ranked){approx(p.qualificationBonus,10*PR.REGIONS[region]);assert.equal(p.appearances,1);assert.equal(p.roundRecords,2)}
     for(const p of score([{...q,rank:cutoff+1,round:'Event 1 · Round 1 / 予選突破'}],t).ranked)approx(p.qualificationBonus,0);
     for(const bad of [{source:url+'_Wrong_Event1Round1_'+region},{source:url+'_Event1Round2_'+region},{source:'https://example.com/?round='+root+'_Event1Round1_'+region}]){
       for(const p of score([{...q,...bad}],t).ranked)approx(p.qualificationBonus,0);
     }
   }
 }
 const generator=require('../scripts/build-aot-pr-rules.cjs'),copy=JSON.parse(JSON.stringify(master));
 const id='ch5s3-solo-victory-cup';
 copy.aotPrEvidence.policies[id].advanceRegions.push('NAC');
 assert.throws(()=>generator.resolvePolicies(copy),/Invalid PR evidence/);
});

test('cached session and source parsing follows changed round and source strings without stale qualification evidence',()=>{
 const t={...catalog(),id:'ch5s3-solo-victory-cup',seasonId:'S30',sourceEventIds:['S30_SoloVictoryCashCup']};
 const source='https://www.fortnite.com/competitive/events/S30_SoloVictoryCashCup/?region=EU&round=S30_SoloVictoryCashCup_Event1Round1_EU';
 const row=event({kind:'予選',seasonId:'S30',region:'EU',rank:1,date:'2024-06-01',source,round:'Event 1 · Round 1'});
 assert.equal(PR.sessionKey(row),'event-1');
 assert.equal(PR.verifiedQualificationSource(row,t),true);
 row.round='Event 1 · Round 1 · Session 2';
 assert.equal(PR.sessionKey(row),'event-1|session-2');
 row.source=source.replace('Event1Round1','Event3Round1');
 assert.equal(PR.sessionKey(row),'event-3|session-2');
 assert.equal(PR.verifiedQualificationSource(row,t),true);
 row.source=row.source.replace('www.fortnite.com','example.com');
 assert.equal(PR.sessionKey(row),'event-1|session-2');
 assert.equal(PR.verifiedQualificationSource(row,t),false);
 row.source=source;
 assert.equal(PR.verifiedQualificationSource(row,t),true);
});

test('stage 6 exact window policies apply official thresholds to NAE, event, day and named rounds',()=>{
 const registry=require('../aot-pr-rules.js'),master=require('../tournament-rules.json'),cats=require('../tournaments.json').catalog;
 const expected={
  "ch8s1-performance-evaluation-trios": {
    "EU": 33,
    "NAE": 33
  },
  "ch8s1-trios-cash-cup": {
    "OCE": 33,
    "ME": 33,
    "EU": 33,
    "BR": 33,
    "NAE": 33,
    "NAW": 33
  },
  "ch8s1-reload-zero-build-duos-cash-cup": {
    "OCE": 20,
    "ME": 20,
    "EU": 20,
    "BR": 20,
    "NAE": 20,
    "NAW": 20
  },
  "ch7s5-squads-victory-cup": {
    "EU": 300,
    "NAC": 200,
    "NAW": 120,
    "OCE": 120,
    "ME": 120,
    "BR": 120
  },
  "ch7s5-reload-zero-build-duos-cash-cup": {
    "EU": 20,
    "NAC": 20,
    "NAW": 20,
    "BR": 20,
    "OCE": 20,
    "ME": 20
  },
  "ch7s5-playstation-cup-battle-royale": {
    "OCE": 80,
    "ME": 80,
    "EU": 80,
    "BR": 80,
    "NAC": 80,
    "NAW": 80
  },
  "ch7s5-playstation-cup-zero-build": {
    "OCE": 80,
    "ME": 80,
    "EU": 80,
    "BR": 80,
    "NAC": 80,
    "NAW": 80
  },
  "ch6mini2-duos-victory-cash-cup": {
    "EU": 400,
    "NAC": 400,
    "NAW": 200,
    "ME": 200,
    "BR": 200,
    "OCE": 200
  },
  "ch6mini2-squads-victory-cash-cup": {
    "EU": 200,
    "NAC": 200,
    "NAW": 100,
    "ME": 100,
    "BR": 100,
    "OCE": 100
  },
  "ch7s2-solo-victory": {
    "EU": 4000,
    "NAC": 2000,
    "OCE": 800,
    "ME": 800,
    "BR": 800,
    "NAW": 800
  },
  "ch7s3-console-zb-solo-victory": {
    "EU": 2000,
    "NAC": 2000,
    "OCE": 1000,
    "ME": 1000,
    "BR": 1000,
    "NAW": 1000
  }
};
 assert.deepEqual(Object.keys(registry.policies).filter(id=>registry.get(id).windowProof).sort(),Object.keys(expected).sort());
 for(const [id,advance] of Object.entries(expected)){
   const t=cats.find(x=>x.id===id),p=registry.get(id),r=master.rules.find(x=>x.id===id),w=p.windowProof;
   assert.ok(t&&r,id);assert.deepEqual(p.advance,advance);
   assert.equal(w.eventId,r.eventIds[0]);assert.equal(w.root,r.windowIdPrefix||w.eventId);
   const people=Array.from({length:{solo:1,duo:2,trio:3,squad:4}[t.team]},(_,i)=>'P'+i);
   for(const region of Object.keys(PR.REGIONS)){
     const cutoff=advance[region]??null;
     assert.equal(PR.officialQualificationCutoff({region,seasonId:t.seasonId},t),cutoff,id+' '+region);
     const suffix=(round,cycle=1)=>w.format==='named'?(round===1?'Qualifier':'Final'):
       w.format==='day'?'Round'+round+'_Day'+cycle:'Event'+cycle+'Round'+round;
     const url=(round,cycle=1)=>'https://www.fortnite.com/competitive/events/'+w.eventId+'/?region='+region+'&round='+w.root+'_'+suffix(round,cycle)+'_'+region;
     const q=event({id:'q',date:'2026-11-23',event:t.name,seasonId:t.seasonId,region,kind:'予選',rank:cutoff??1,
       round:'予選',source:url(1),player:people.join(' / '),players:people,prize:0,kills:0});
     const fin={...q,id:'f',date:'2026-11-24',kind:t.series==='performance-evaluation'?'Performance決勝':'賞金決勝',rank:10,round:'決勝',source:url(2)};
     const expectedBonus=cutoff===null?0:10*PR.REGIONS[region];
     for(const player of score([q],t).ranked)approx(player.qualificationBonus,expectedBonus);
     for(const player of score([fin],t).ranked)approx(player.qualificationBonus,expectedBonus);
     if(cutoff===null){
       for(const player of score([q,fin],t).ranked){approx(player.qualificationBonus,0);assert.equal(player.efficiency.qualification.attempts,0)}
       continue;
     }
     for(const player of score([fin,q],t).ranked){
       approx(player.qualificationBonus,expectedBonus);assert.equal(player.appearances,1);assert.equal(player.roundRecords,2);
     }
     for(const player of score([{...q,rank:cutoff+1}],t).ranked)approx(player.qualificationBonus,0);
     for(const bad of [url(2),url(1).replace(w.root+'_',w.root+'_Other_'),url(1).replace('www.fortnite.com','example.com'),url(1).replace('region='+region,'region=ASIA')]){
       for(const player of score([{...q,source:bad}],t).ranked)approx(player.qualificationBonus,0);
     }
     for(const player of score([{...fin,source:url(1)}],t).ranked)approx(player.qualificationBonus,0);
     for(const player of score([{...fin,rank:cutoff+1}],t).ranked)approx(player.qualificationBonus,0);
     if(w.format!=='named'){
       for(const player of score([q,{...fin,source:url(2,2)}],t).ranked){approx(player.qualificationBonus,2*expectedBonus);assert.equal(player.appearances,2)}
     }
   }
 }
 const generator=require('../scripts/build-aot-pr-rules.cjs'),copy=JSON.parse(JSON.stringify(master));
 copy.aotPrEvidence.policies['ch8s1-performance-evaluation-trios'].advanceRegions.push('NAC');
 assert.throws(()=>generator.resolvePolicies(copy),/Invalid PR evidence/);
 const old=JSON.parse(JSON.stringify(master));
 old.aotPrEvidence.policies['ch7s5-squads-victory-cup'].advanceRegions.push('NAE');
 assert.throws(()=>generator.resolvePolicies(old),/Invalid PR evidence/);
 const forged=JSON.parse(JSON.stringify(master));
 forged.aotPrEvidence.policies['ch8s1-performance-evaluation-trios'].windowProof.root='S44_Other';
 assert.throws(()=>generator.resolvePolicies(forged),/Invalid PR window proof/);
});

test('published screenshot evidence retains existing awards for all three real records',()=>{
 const catalogRows=require('../tournaments.json').catalog;
 for(const [season,id,bonus,qualificationBonus] of [
   ['S40','s40-naw-playstation-clix-cup-final-20260503-meiru',20,10],
   ['S42','s42-oce-reload-zb-duos-qual-20261018-reo-romii',0,11],
   ['S42','s42-oce-reload-zb-duos-qual-20261018-uptemp-vuradd0',0,11]
 ]){
   const data=require('../source-results/'+season+'.json'),rows=Array.isArray(data)?data:data.results;
   const row=rows.find(r=>r.id===id),t=catalogRows.find(c=>c.id===row?.tournamentId);
   assert.ok(row&&t,id);
   const report=score([row],t);
   assert.equal(report.playerCount,Array.isArray(row.players)?row.players.length:1);
   for(const p of report.ranked){approx(p.bonus,bonus);approx(p.qualificationBonus,qualificationBonus)}
 }
});

test('unknown catalog team size withholds kill points rather than dividing by listed players',()=>{
 const row=event({rank:4,kills:20,player:'A',players:['A']});
 for(const team of [undefined,'unknown','__proto__']){
   const report=score([row],catalog({team}));
   const p=report.ranked[0];
   approx(p.attendance,10);approx(p.placement,50);approx(p.eliminations,0);
   assert.equal(report.unknownTeamKills,1);
   assert.equal(p.rows[0].teamKnown,false);
   assert.equal(p.rows[0].kills,20);
 }
 // A published partial roster is not the actual number of team members.
 const known=score([row],catalog({team:'duo'}));
 approx(known.ranked[0].eliminations,7);
 assert.equal(known.unknownTeamKills,0);
 assert.equal(known.ranked[0].rows[0].teamKnown,true);
});

test('efficiency links a unique source-confirmed qualifier to a later final without inventing attempts or changing attendance',()=>{
 const c=catalog({id:'ch7s4-solo-reload-victory-cup',seasonId:'S42',sourceEventIds:['S42_ReloadSoloVictoryCup']});
 const root='https://fortnitetracker.com/events/epicgames_S42_ReloadSoloVictoryCup_NAW?window=S42_ReloadSoloVictoryCup_';
 const q=event({id:'q-unknown-rank',seasonId:'S42',kind:'予選',rank:null,prize:0,date:'2026-10-23',
   round:'Event 5 · Round 1 / 予選',source:root+'Event5_Round1_NAW'});
 const f=event({id:'f-known',seasonId:'S42',kind:'賞金決勝',rank:10,prize:0,date:'2026-10-24',
   round:'Event 5 · Round 2 / 賞金決勝',source:root+'Event5_Round2_NAW'});
 const result=score([q,f],c).ranked[0];
 assert.equal(result.appearances,2);
 assert.equal(result.qualificationCount,1);
 assert.deepEqual(result.efficiency.qualification,{attempts:1,successes:1,failures:0,unknown:0,known:1,rate:1});
 assert.equal(score([f],c).ranked[0].efficiency.qualification.attempts,0);
 for(const final of [{...f,date:'2026-11-10'},{...f,date:'2026-10-22'},
   {...f,round:'Event 6 · Round 2 / 賞金決勝',source:root+'Event6_Round2_NAW'},
   {...f,source:f.source.replace('fortnitetracker.com','example.com')}]) {
   assert.equal(score([q,final],c).ranked[0].efficiency.qualification.unknown,1);
 }
 const forged={...q,source:q.source.replace('fortnitetracker.com','example.com')};
 assert.equal(score([forged,f],c).ranked[0].efficiency.qualification.unknown,1);
 const ambiguous=score([q,{...q,id:'second-date',date:'2026-10-22'},f],c).ranked[0].efficiency.qualification;
 assert.equal(ambiguous.attempts,2);assert.equal(ambiguous.known,0);
 const contradiction=score([{...q,rank:321},f],c).ranked[0].efficiency.qualification;
 assert.equal(contradiction.unknown,1);assert.equal(contradiction.known,0);
});
