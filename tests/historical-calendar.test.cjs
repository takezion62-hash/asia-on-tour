'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {stageLabel,buildHistory}=require('../scripts/historical-calendar.cjs');
const catalog=[
{id:'s42-vc',name:'Solo Victory Cup Battle Royale',seasonId:'S42',sourceEventIds:['S42_SoloVictoryCup'],series:'victory-cup',mode:'battle-royale'},
{id:'s42-fncs',name:'FNCS Solos Reload Qualifiers',seasonId:'S42',sourceEventIds:['S42_FNCSReload'],series:'fncs',mode:'reload'},
{id:'s42-div1',name:'FNCS Division 1',seasonId:'S42',sourceEventIds:['S42_FNCSDivisionalCup_Division1'],series:'fncs',mode:'battle-royale'}
];
const evt=(base,region,windows)=>({eventId:'epicgames_'+base+'_'+region,eventWindows:windows});
const win=(windowId,start,end)=>({eventWindowId:windowId,beginTime:start,endTime:end});
test('past S42 NAW event is archived with verified JST start, no implied participant or prize',()=>{
 const source=[evt('S42_SoloVictoryCup','NAW',[win('S42_SoloVictoryCup_Event3Round1_NAW','2026-09-22T01:00:00Z','2026-09-22T04:00:00Z')])];
 const r=buildHistory(source,catalog,{now:Date.parse('2026-11-05T00:00:00Z')});
 assert.equal(r.sessions.length,1);
 assert.equal(r.sessions[0].dateJst,'2026-09-22');
 assert.equal(r.sessions[0].timeJst,'10:00');
 assert.equal(r.sessions[0].round,'Event 3 · Round 1');
 assert.equal(r.sessions[0].stage,'予選');
 assert.equal(r.sessions[0].region,'NAW');
 assert.equal('prize' in r.sessions[0],false);
 assert.equal('players' in r.sessions[0],false);
});
test('excludes future, malformed, non-overseas and region-locked FNCS, but includes Division 1',()=>{
 const source=[
 evt('S42_FNCSReload','NAW',[win('S42_FNCSReload_Event1Round1_NAW','2026-09-22T01:00:00Z','2026-09-22T04:00:00Z')]),
 evt('S42_FNCSDivisionalCup_Division1','ME',[win('S42_FNCSDivisionalCup_Division1_Event1Round1_ME','2026-09-22T01:00:00Z','2026-09-22T04:00:00Z')]),
 evt('S42_SoloVictoryCup','ASIA',[win('S42_SoloVictoryCup_Event1Round1_ASIA','2026-09-22T01:00:00Z','2026-09-22T04:00:00Z')]),
 evt('S42_SoloVictoryCup','NAW',[win('S42_SoloVictoryCup_Event4Round1_NAW','2026-12-22T01:00:00Z','2026-12-22T04:00:00Z')])
 ];
 const r=buildHistory(source,catalog,{now:Date.parse('2026-11-05T00:00:00Z')});
 assert.equal(r.sessions.length,1);
 assert.equal(r.sessions[0].name,'FNCS Division 1');
});
test('stage label accepts historic day windows and solo event windows without invented rounds',()=>{
 assert.deepEqual(stageLabel('S41_ReloadSoloVictoryCup_Round2_Day1_ME'),{round:'Day 1 · Round 2',stage:'決勝'});
 assert.deepEqual(stageLabel('S42_SoloVictoryCup_Event3Round1_NAW'),{round:'Event 3 · Round 1',stage:'予選'});
 assert.deepEqual(stageLabel('S42_SoloVictoryCup_Event6_NAW'),{round:'Event 6',stage:'単一ラウンド'});
 assert.deepEqual(stageLabel('S42_Unknown_Mystery_NAW'),{round:'ラウンド詳細未確認',stage:'単一ラウンド'});
});

test('uses verified Epic displayData titles for uncatalogued cups without asserting match results',()=>{
 const source=[
 {...evt('S30_d4vd_Cup','ME',[win('S30_d4vd_Cup_Event1_ME','2024-06-07T15:00:00Z','2024-06-07T18:00:00Z')]),displayData:{longFormatTitle:'d4vd Cup'}},
 {...evt('S30_RankedCupSolo','EU',[win('S30_RankedCupSolo_Event1_EU','2024-06-07T15:00:00Z','2024-06-07T18:00:00Z')]),displayData:{longFormatTitle:'Solo Ranked Cup'}},
 {...evt('S30_Untitled','ME',[win('S30_Untitled_Event1_ME','2024-06-07T15:00:00Z','2024-06-07T18:00:00Z')]),displayData:{}}
 ];
 const out=buildHistory(source,catalog,{now:Date.parse('2026-11-05T00:00:00Z')});
 assert.equal(out.sessions.length,2);
 const d4vd=out.sessions.find(s=>s.eventId==='S30_d4vd_Cup');
 const ranked=out.sessions.find(s=>s.eventId==='S30_RankedCupSolo');
 assert.equal(d4vd?.name,'d4vd Cup');
 assert.equal(ranked?.name,'Solo Ranked Cup');
 assert.equal(ranked?.series,'ranked-cup');
 assert.ok(out.sessions.every(s=>!('prize' in s)&&!('players' in s)));
 assert.equal(out.unmappedCount,1);
});
test('unmapped FNCS events remain excluded while cosmetic community cups are eligible',()=>{
 const data=[
 {...evt('S42_FNCSReloadQualifiers','ME',[win('S42_FNCSReloadQualifiers_Event1Round1_ME','2026-10-25T15:00:00Z','2026-10-25T18:00:00Z')]),displayData:{longFormatTitle:'FNCS Solos Reload Qualifiers'}},
 {...evt('S41_FNCSCommunityCup','ME',[win('S41_FNCSCommunityCup_Event1_ME','2026-08-10T15:00:00Z','2026-08-10T18:00:00Z')]),displayData:{longFormatTitle:'Champion Aphrodite FNCS Cup'}}
 ];
 const out=buildHistory(data,catalog,{now:Date.parse('2026-11-05T00:00:00Z')});
 assert.equal(out.sessions.length,1);
 assert.equal(out.sessions[0].name,'Champion Aphrodite FNCS Cup');
});

test('duplicate Epic event aliases collapse only identical windows, not separate rounds or platforms',()=>{
 const aliases=[{id:'vc',name:'Solo Victory Cup Battle Royale',seasonId:'S42',sourceEventIds:['S42_SoloVictoryCup','S42_SoloVictoryCupBR'],series:'victory-cup',mode:'battle-royale'},
  {id:'zb',name:'Solo Zero Build Victory Cup',seasonId:'S42',sourceEventIds:['S42_SoloVictoryCupZB'],series:'victory-cup',mode:'zero-build'}];
 const a=evt('S42_SoloVictoryCup','OCE',[
  win('S42_SoloVictoryCup_Event1Round1_OCE','2026-09-05T03:00:00Z','2026-09-05T05:00:00Z'),
  win('S42_SoloVictoryCup_Event1Round2_OCE','2026-09-05T06:00:00Z','2026-09-05T07:00:00Z')]);
 const b=evt('S42_SoloVictoryCupBR','OCE',[
  win('S42_SoloVictoryCupBR_Event1Round1_OCE','2026-09-05T03:00:00Z','2026-09-05T05:00:00Z'),
  win('S42_SoloVictoryCupBR_Event1Round2_OCE','2026-09-05T06:00:00Z','2026-09-05T07:00:00Z')]);
 const zb=evt('S42_SoloVictoryCupZB','OCE',[
  win('S42_SoloVictoryCupZB_Event1Round1_OCE','2026-09-05T03:00:00Z','2026-09-05T05:00:00Z')]);
 const out=buildHistory([b,a,zb],aliases,{now:Date.parse('2026-11-06T00:00:00Z')});
 assert.equal(out.sessions.length,3);
 assert.equal(out.sessions.filter(x=>x.tournamentId==='vc').length,2);
 assert.deepEqual(out.sessions.filter(x=>x.tournamentId==='vc').map(x=>x.round),['Event 1 · Round 1','Event 1 · Round 2']);
 assert.ok(out.sessions.filter(x=>x.tournamentId==='vc').every(x=>x.eventId==='S42_SoloVictoryCup'));
 assert.equal(out.sessions.filter(x=>x.mode==='zero-build').length,1);
});

test('S39 Touch-Only exact 4 weekly pairs use qualifier and final labels in calendar and discovery',()=>{
 const {parseReviewStage}=require('../scripts/osirion-sync.cjs');
 const {correct}=require('../scripts/repair-touch-only-calendar.cjs');
 const sessions=[];
 for(const region of ['EU','NAC'])for(let n=1;n<=4;n++){
  for(const q of [true,false]){
   const label=q?'Round '+n:n===1?'Final':'Final '+n,stage=q?'予選':'決勝';
   const wid='S39_MobileTestCup_'+(q?'Round'+n:'Final'+(n===1?'':n))+'_'+region;
   assert.deepEqual(stageLabel(wid),{round:label,stage});
   assert.deepEqual(parseReviewStage(wid),{round:label+' / 参加確認',kind:'参加確認'});
   sessions.push({tournamentId:'ch7s1-touch-only-test-cup',eventId:'S39_MobileTestCup',region,sourceWindowId:wid,round:'ラウンド詳細未確認',stage:'単一ラウンド'});
  }
 }
 const doc={sessions};
 assert.equal(correct(doc),16);assert.equal(correct(doc),0);
 assert.equal(doc.sessions.filter(s=>s.stage==='予選').length,8);
 assert.equal(doc.sessions.filter(s=>s.stage==='決勝').length,8);
 assert.deepEqual(stageLabel('S39_OtherTestCup_Round2_EU'),{round:'ラウンド詳細未確認',stage:'単一ラウンド'});
});

test('S35 Showdown survives catalog discovery and a temporary archive gap does not invalidate the verified final',()=>{
 const {verifySession}=require('../scripts/publish-owner-finals-20261227.cjs');
 const id='S35_FNCSShowdown_Event2Round2_NAW';
 const source=[evt('S35_FNSCShowdown','NAW',[win(id,'2025-05-22T01:00:00Z','2025-05-22T04:00:00Z')])];
 const r=buildHistory(source,require('../tournaments.json').catalog,{now:Date.parse('2026-12-27T00:00:00Z')});
 const row=[8,'S35','2025-05-22','NAW',2,24];
 assert.equal(r.sessions.length,1);
 assert.equal(r.sessions[0].tournamentId,'ch6s2-fncs-showdown');
 verifySession(r.sessions,row);
 verifySession([],row);
 assert.throws(()=>verifySession([],[7,'S37','2025-08-09','NAC',1,3]));
 assert.throws(()=>verifySession([...r.sessions,...r.sessions],row));
 for(const field of ['dateJst','region','eventId','startUtc','stage','sourceWindowId']){
  assert.throws(()=>verifySession([{...r.sessions[0],[field]:'wrong'}],row));
 }
});
