'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'tournaments.json'),'utf8')).catalog;
const begin=app.indexOf('    function isQualifyingParticipation('),end=app.indexOf('    // Calendar-only result scope;',begin);
assert.ok(begin>=0&&end>begin);
const {playStationDisplayStage:stage,playStationCalendarStage:calendar,canonicalTournamentRound:round,canonicalTournamentKind:kind}=vm.runInNewContext('(function(){'+app.slice(begin,end)+';return {playStationDisplayStage,playStationCalendarStage,canonicalTournamentRound,canonicalTournamentKind}})()',{tournamentCatalog:catalog,URL,all:()=>[],classifyTournamentRecord:r=>({id:r.tournamentId})});
const src=(event,w,region='NAW')=>'https://www.fortnite.com/competitive/events/'+event+'/?region='+region+'&round='+w;
test('numbered qualifiers and concatenated Finals have distinct labels',()=>{
 const id='ch6s1-playstation-cup',q=src('S33_PlaystationCup','S33_PlaystationCupQualifier1_NAW'),f=src('S33_PlaystationCup','S33_PlaystationCupFinal_NAW');
 assert.equal(round('単一開催枠 / 参加確認','参加確認',id,'2024-12-09','NAW',q),'Qualifier 1 / 予選');
 assert.equal(kind('参加確認',id,'単一開催枠 / 参加確認',f),'賞金決勝');
 assert.equal(round('Final / 賞金決勝','賞金決勝',id,'2024-12-09','NAW',f),'Final / 賞金決勝');
 assert.equal(stage(id,f.replace('region=NAW','region=ME')),null);
 assert.equal(stage('unrelated',f),null);
 assert.equal(stage(id,f.replace('www.fortnite.com','example.com')),null);
});
test('explicit qualifying and final records retain their original detail labels',()=>{
 const id='ch6s1-playstation-cup',q=src('S33_PlaystationCup','S33_PlaystationCupQualifier1_NAW'),f=src('S33_PlaystationCup','S33_PlaystationCupFinal_NAW');
 assert.equal(kind('予選',id,'Qualifier 1 / 予選突破',q),'予選');
 const source=app.slice(begin,end);
 const fn=vm.runInNewContext('(function(){'+source+';return {playStationRecordStage}})()',{tournamentCatalog:catalog,URL}).playStationRecordStage;
 assert.equal(fn('予選',id,q,'Qualifier 1 / 予選突破'),null);
 assert.equal(fn('賞金決勝',id,f,'Session 1 · Round 2 / 賞金決勝'),null);
});
test('Reload Round 2 is a qualifier, not a Final; genuine one-window ZB stays untouched',()=>{
 const id='S38_PlayStationCupReload';
 assert.equal(stage(id,src(id,id+'_Round2_NAW')).kind,'予選');
 assert.equal(stage(id,src(id,id+'_Final_NAW')).kind,'賞金決勝');
 const single='S40_PlayStationCupClixZB';
 assert.equal(stage(single,src(single,single+'_NAW')),null);
});
test('historical PlayStation calendar exact IDs resolve without mutating source data',()=>{
 const rows=JSON.parse(fs.readFileSync(path.join(root,'calendar-history.json'),'utf8')).sessions;
 let changed=0;
 for(const e of rows.filter(x=>/playstation/i.test(x.name))){
  const before=JSON.stringify(e),after=calendar(e);
  assert.equal(JSON.stringify(e),before);
  if(after!==e){changed++;assert.ok(['予選','決勝'].includes(after.stage));assert.equal(after.id,e.id);assert.equal(after.dateJst,e.dateJst);}
 }
 assert.ok(changed>=262);
});
