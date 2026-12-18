'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const data=JSON.parse(fs.readFileSync(path.join(root,'schedule.json'),'utf8'));
const results=require('./production-results.cjs');
const regions=['ME','EU','NAC','NAW','OCE','BR'];
const cateCupIds=new Set([
 'S44_ChampionCateMeowdyFNCSCup',
 'S44_ChampionCateMeowdyFNCSCup_ZB',
 'S44_ChampionCateMeowdyFNCSCup_Mobile'
]);
// ASIA is reference-only for these four documented S44 events. The public
// overseas calendar and rankings keep their existing region restrictions.
const newS44Events={
 S44_TriosPRCup:{id:'ch8s1-battle-royale-pr-cup',series:'pr-cup',mode:'battle-royale',count:11,minutes:180,dates:['01-04','01-09','01-11','01-16','01-18','01-23','02-01','02-06','02-08','02-13','02-15']},
 S44_ReloadDuosPRCup:{id:'ch8s1-reload-pr-cup',series:'pr-cup',mode:'reload',count:11,minutes:150,dates:['01-05','01-10','01-12','01-17','01-19','01-24','02-02','02-07','02-09','02-14','02-16']},
 S44_ReloadZBDuosPRCup:{id:'ch8s1-reload-zero-build-pr-cup',series:'pr-cup',mode:'reload-zero-build',count:7,minutes:150,dates:['01-10','01-17','01-24','01-31','02-07','02-14','02-21']},
 S44_ArenasCircuit:{id:'ch8s1-arenas-circuit',series:'arenas-circuit',mode:'arenas-boxfights',count:8,dates:['01-09','01-16','01-23','02-03','02-06','02-13','02-20','03-02']}
};
const ids=new Set(data.sessions.map(x=>x.id));
test('S44 schedule is a separate source-backed current snapshot and preserves results',()=>{
 assert.equal(data.version,1);
 assert.equal(data.seasonId,'S44');
 assert.equal(data.timezone,'Asia/Tokyo');
 assert.match(data.checkedAt,/^2026-12-\d{2}$/);
 assert.equal(ids.size,data.sessions.length);
 assert.ok(data.sessions.length>=100);
 assert.ok(results.every(x=>!ids.has(x.id)));
 assert.ok(results.some(x=>x.date.startsWith('2024-')));
 assert.ok(results.some(x=>x.date.startsWith('2026-')));
});
test('every session has an official URL, allowed overseas or explicitly scoped ASIA reference region and non-region-locked tournament',()=>{
 for(const x of data.sessions){
  assert.ok(['S43','S44'].includes(x.seasonId),x.id);
  const timedSkinCup=x.series==='skin-cup'&&['S44_ChaniCup','S44_ChaniCup_ZB','S44_ChaniCup_Mobile','S44_SantaPeterCup','S44_SantaPeterCup_ZB','S44_SantaPeterCup_Mobile'].includes(x.eventId);
  const reference=x.seasonId==='S44'&&(Object.hasOwn(newS44Events,x.eventId)||timedSkinCup)&&x.region==='ASIA';
  if(timedSkinCup)assert.notEqual(x.region,'NAC',x.id);
  assert.ok(reference||(x.seasonId==='S44'?[...regions,'NAE']:regions).includes(x.region),x.id);
  if(['pr-cup','arenas-circuit'].includes(x.series)){
   assert.ok(x.seasonId==='S44'&&Object.hasOwn(newS44Events,x.eventId)&&newS44Events[x.eventId].series===x.series,x.id);
   assert.notEqual(x.region,'NAC',x.id);
  }
  const cateCosmeticCup=x.series==='skin-cup'&&cateCupIds.has(x.eventId);
  assert.ok(!/\bfncs\b/i.test(x.name)||/FNCS\s+Division\s*1/i.test(x.name)||cateCosmeticCup,x.id);
  assert.equal(x.url,'https://www.fortnite.com/competitive/events/'+x.eventId+'/?region='+x.region,x.id);
  assert.ok(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:00Z$/.test(x.startUtc),x.id);
  const dt=new Date(x.startUtc);assert.equal(Number.isFinite(dt.getTime()),true,x.id);
  const tokyo=new Date(dt.getTime()+9*3600000).toISOString();
  assert.equal(x.dateJst,tokyo.slice(0,10),x.id);
  assert.equal(x.timeJst,tokyo.slice(11,16),x.id);
  assert.ok(['予選','決勝','単一ラウンド'].includes(x.stage),x.id);
  assert.ok(['cash-cup','victory-cup','ranked-cup','performance-evaluation','skin-cup','test-cup','pr-cup','arenas-circuit'].includes(x.series),x.id);
  assert.equal('prize' in x,false,x.id);
  assert.equal('verified' in x,false,x.id);
  assert.equal('players' in x,false,x.id);
 }
});
test('season includes complete 6-region schedules for Trios, Squads, Reload ZB and Arenas',()=>{
 const counts={S43_TriosCashCup:3,S43_SquadsVictoryCup:4,
   S43_ReloadZBDuosCashCup:4,S43_ArenaCashCup:2};
 for(const [id,perRegion] of Object.entries(counts))
  for(const region of regions)assert.equal(data.sessions.filter(x=>x.eventId===id&&x.region===region).length,perRegion,id+'/'+region);
});
test('Performance Evaluation only includes EU/NAC sessions confirmed by official schedule',()=>{
 const rows=data.sessions.filter(x=>x.eventId==='S43_PerformanceEvaluationTrios');
 assert.equal(rows.length,16);
 assert.deepEqual([...new Set(rows.map(x=>x.region))].sort(),['EU','NAC']);
 assert.equal(rows.filter(x=>x.stage==='予選').length,8);
 assert.equal(rows.filter(x=>x.stage==='決勝').length,8);
});
test('Widowmaker Zero Build and Mobile add twelve unique overseas sessions with correct JST starts',()=>{
 const base='S43_OverwatchWidowmakerCup',zb=base+'_ZB',mobile=base+'_Mobile';
 const cases=[
  {id:zb,mode:'zero-build',utc:{OCE:'2026-11-20T07:00:00Z',ME:'2026-11-20T15:00:00Z',
   EU:'2026-11-20T18:00:00Z',BR:'2026-11-20T21:00:00Z',
   NAC:'2026-11-21T00:00:00Z',NAW:'2026-11-21T02:00:00Z'}},
  {id:mobile,mode:'reload-zero-build',utc:{OCE:'2026-11-20T06:00:00Z',ME:'2026-11-20T14:00:00Z',
   EU:'2026-11-20T17:00:00Z',BR:'2026-11-20T20:00:00Z',
   NAC:'2026-11-20T23:00:00Z',NAW:'2026-11-21T01:00:00Z'}}
 ];
 for(const x of cases){
  const rows=data.sessions.filter(s=>s.eventId===x.id);
  assert.equal(rows.length,6,x.id);
  for(const [region,stamp] of Object.entries(x.utc)){
   const matched=rows.filter(s=>s.region===region);
   assert.equal(matched.length,1,x.id+' '+region);
   const row=matched[0],date=new Date(new Date(stamp).getTime()+9*3600000).toISOString();
   assert.equal(row.startUtc,stamp);assert.equal(row.mode,x.mode);
   assert.equal(row.dateJst,date.slice(0,10));assert.equal(row.timeJst,date.slice(11,16));
   assert.equal(row.round,'Session 1');assert.equal(row.series,'skin-cup');
   assert.equal(row.stage,'単一ラウンド');assert.equal(row.rewardType,'cosmetic');
   assert.equal(row.url,'https://www.fortnite.com/competitive/events/'+x.id+'/?region='+region);
  }
 }
 for(const region of regions){
  const dates=cases.map(x=>data.sessions.find(s=>s.eventId===x.id&&s.region===region));
  assert.equal(new Date(dates[0].startUtc).getTime()-new Date(dates[1].startUtc).getTime(),3600000,
   region+' Mobile must start exactly 60 minutes before ZB');
 }
 assert.equal(new Set(data.sessions.map(s=>s.id)).size,data.sessions.length);
 assert.equal(data.sessions.filter(s=>[base,zb,mobile].includes(s.eventId)).length,18);
});

test('Overwatch Widowmaker BR has six source-backed overseas sessions and keeps ZB/Mobile separate',()=>{
 const id='S43_OverwatchWidowmakerCup';
 const rows=data.sessions.filter(x=>x.eventId===id);
 assert.equal(rows.length,6);
 const expected={OCE:['2026-11-20T07:00:00Z','2026-11-20','16:00'],
  ME:['2026-11-20T15:00:00Z','2026-11-21','00:00'],
  EU:['2026-11-20T18:00:00Z','2026-11-21','03:00'],
  BR:['2026-11-20T21:00:00Z','2026-11-21','06:00'],
  NAC:['2026-11-21T00:00:00Z','2026-11-21','09:00'],
  NAW:['2026-11-21T02:00:00Z','2026-11-21','11:00']};
 for(const [region,[utc,date,time]] of Object.entries(expected)){
  const matches=rows.filter(x=>x.region===region);
  assert.equal(matches.length,1);
  const x=matches[0];
  assert.deepEqual([x.startUtc,x.dateJst,x.timeJst],[utc,date,time]);
  assert.equal(x.series,'skin-cup');
  assert.equal(x.mode,'battle-royale');
  assert.equal(x.round,'Session 1');
  assert.equal(x.stage,'単一ラウンド');
  assert.equal(x.rewardType,'cosmetic');
  assert.equal(x.url,'https://www.fortnite.com/competitive/events/'+id+'/?region='+region);
 }
 assert.ok(!rows.some(x=>/Mobile|_ZB/.test(x.eventId)));
 assert.equal(data.sessions.filter(x=>x.id.startsWith('s43_overwatchwidowmakercup-')).length,6);
 assert.equal(new Set(data.sessions.map(x=>x.id)).size,data.sessions.length);
});

test('regional UTC starts convert to JST including overnight and cross-month timestamps',()=>{
 const get=(id,region,round)=>data.sessions.find(x=>x.eventId===id&&x.region===region&&x.round===round);
 const br=get('S43_TriosCashCup','BR','Event 1');
 assert.deepEqual([br.dateJst,br.timeJst],['2026-11-08','02:00']);
 const eu=get('S43_SquadsVictoryCup','EU','Event 1 · Round 1');
 assert.deepEqual([eu.dateJst,eu.timeJst],['2026-11-10','03:00']);
 const nac=get('S43_ReloadZBDuosCashCup','NAC','Event 1 · Round 2');
 assert.deepEqual([nac.dateJst,nac.timeJst],['2026-11-14','09:00']);
 const na=get('S43_RankedCupSolo','NAW','Event 5');
 assert.deepEqual([na.dateJst,na.timeJst],['2026-12-02','11:00']);
});
test('schedule never includes FNCS Solos Reload Qualifiers, Heats, LCQ or Finals',()=>{
 for(const x of data.sessions){
  assert.ok(!/FNCS Solos Reload|FNCSSoloReload/i.test(x.eventId+' '+x.name));
 }
});

test('Zero Build Squads Test Cup is a separate no-prize event with six exact overseas windows',()=>{
 const id='S43_ZeroBuildSquadsTestCup';
 const rows=data.sessions.filter(x=>x.eventId===id);
 assert.equal(rows.length,6);
 const expected={OCE:'2026-11-30T07:00:00Z',ME:'2026-11-30T15:00:00Z',EU:'2026-11-30T18:00:00Z',BR:'2026-11-30T21:00:00Z',NAC:'2026-12-01T00:00:00Z',NAW:'2026-12-01T02:00:00Z'};
 for(const [region,start] of Object.entries(expected)){
  const matches=rows.filter(x=>x.region===region);
  assert.equal(matches.length,1);
  const x=matches[0];
  assert.equal(x.startUtc,start);
  assert.equal(Date.parse(x.endUtc)-Date.parse(x.startUtc),180*60000);
  assert.equal(x.series,'test-cup');
  assert.equal(x.mode,'zero-build');
  assert.equal(x.rewardType,'none');
  assert.equal(x.stage,'単一ラウンド');
  assert.equal(x.sourceWindowId,id+'_Event1_'+region);
 }
});

 test('S44 retains separate NAE sessions and historic S43 evidence',()=>{
 const current=data.sessions.filter(s=>s.seasonId==='S44');
 assert.ok(current.length>=136);
 assert.ok(current.some(s=>s.region==='NAE'));
 assert.ok(data.sessions.some(s=>s.seasonId==='S43'&&s.region==='NAC'));
 assert.ok(current.every(s=>!('prize' in s)));
 });

test('Champion Cate Meowdy allows exactly the three cosmetic events across six overseas regions',()=>{
 const expected=['BR','EU','ME','NAE','NAW','OCE'];
 for(const id of cateCupIds){
  const rows=data.sessions.filter(x=>x.eventId===id);
  assert.deepEqual(rows.map(x=>x.region).sort(),expected,id);
  assert.ok(rows.every(x=>x.series==='skin-cup'&&x.seasonId==='S44'),id);
 }
});

// Check the registered schedule snapshot, not actual eligibility or results.
test('S44 PR Cups and Arenas Circuit preserve 259 source-backed windows with exact stage, dates, regions and JST',()=>{
 const catalog=require('../tournaments.json').catalog;
 const rules=require('../tournament-rules.json').rules;
 const regionalHours={OCE:7,ASIA:9,ME:15,EU:18,BR:21,NAE:23,NAW:26};
 const zbHours={OCE:3,ASIA:5,ME:11,EU:14,BR:17,NAE:19,NAW:22};
 const relevant=data.sessions.filter(x=>Object.hasOwn(newS44Events,x.eventId));
 assert.equal(relevant.length,259);
 assert.equal(relevant.filter(x=>x.region==='ASIA').length,37);
 assert.equal(relevant.filter(x=>x.region!=='ASIA').length,222);
 for(const [eventId,spec] of Object.entries(newS44Events)){
  const all=relevant.filter(x=>x.eventId===eventId);
  assert.equal(all.length,spec.count*7,eventId);
  const t=catalog.find(x=>x.id===spec.id),rule=rules.find(x=>x.id===spec.id);
  assert.equal(t?.series,spec.series);assert.equal(t?.mode,spec.mode);
  assert.deepEqual(t.sourceEventIds,[eventId]);
  assert.deepEqual(rule?.eventIds,[eventId]);
  assert.equal(rule.autoApproval,'review-only');
  const hours=eventId==='S44_ReloadZBDuosPRCup'?zbHours:regionalHours;
  for(const [region,hour] of Object.entries(hours)){
   const sessions=all.filter(x=>x.region===region).sort((a,b)=>a.startUtc.localeCompare(b.startUtc));
   assert.equal(sessions.length,spec.count,eventId+'/'+region);
   for(let i=0;i<spec.count;i++){
    const x=sessions[i],arena=spec.series==='arenas-circuit',final=arena&&i%4===3;
    const stamp=Date.parse('2027-'+spec.dates[i]+'T00:00:00Z')+hour*3600000;
    const start=new Date(stamp).toISOString().replace('.000Z','Z');
    const jst=new Date(stamp+9*3600000).toISOString();
    assert.equal(x.startUtc,start,x.id);
    assert.equal(x.dateJst,jst.slice(0,10),x.id);
    assert.equal(x.timeJst,jst.slice(11,16),x.id);
    assert.equal(Date.parse(x.endUtc)-stamp,(arena?(final?90:120):spec.minutes)*60000,x.id);
    assert.equal(x.seasonId,'S44',x.id);
    assert.equal(x.tournamentId,spec.id,x.id);
    assert.equal(x.series,spec.series,x.id);assert.equal(x.mode,spec.mode,x.id);
    assert.equal(x.stage,arena?(final?'決勝':'予選'):'単一ラウンド',x.id);
    assert.equal(x.round,arena?'Circuit '+(Math.floor(i/4)+1)+' · '+(final?'Final':'Qualifier '+(i%4+1)):'Event '+(i+1),x.id);
    assert.equal(x.evidence,'https://fortnite.gg/events/epicgames_'+eventId+'_'+region,x.id);
    assert.equal(x.url,'https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region,x.id);
    assert.ok(!['prize','verified','players'].some(k=>Object.hasOwn(x,k)),x.id);
   }
  }
 }
 assert.equal(relevant.filter(x=>x.series==='arenas-circuit'&&x.stage==='予選').length,42);
 assert.equal(relevant.filter(x=>x.series==='arenas-circuit'&&x.stage==='決勝').length,14);
});
