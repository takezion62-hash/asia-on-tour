'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {decide,evaluate,verifyPublished,overlaps}=require('../scripts/automatic-mobile-test-approval.cjs');
const {discover,selectActiveWindows}=require('../scripts/osirion-sync.cjs');
const {runApprovals}=require('../scripts/tournament-approval-router.cjs');
const {validateRegistry}=require('../scripts/validate-tournament-rules.cjs');
const {applyProposals}=require('../scripts/auto-sync-core.cjs');
const tournaments=require('../tournaments.json'),rules=require('../tournament-rules.json'),schedule=require('../schedule.json');
const recent=require('../auto-sync-config.json'),history=require('../history-sync-config.json');
const now=Date.parse('2026-12-03T00:00:00Z'),min=60000;
const ids=['ch7s5-mobile-test-cup','ch7s5-touch-only-mobile-test-cup'];
function fixture(id,region='OCE'){
 const cat=tournaments.catalog.find(t=>t.id===id),eventId=cat.sourceEventIds[0];
 const s=schedule.sessions.find(s=>s.eventId===eventId&&s.region===region);
 const fullEventId='epicgames_'+eventId+'_'+region,windowId=s.sourceWindowId,key=fullEventId+'/'+windowId;
 const feed=[{eventId:fullEventId,eventWindows:[{eventWindowId:windowId,beginTime:s.startUtc,endTime:s.endUtc}]}];
 const win=discover(feed,tournaments.catalog,recent,now)[0];assert.ok(win);
 const epicAccountId='a'.repeat(32),player='Fixture A',hash=crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,[epicAccountId]])).digest('hex').slice(0,12);
 const row={id:'auto-s43-'+hash,date:s.dateJst,region,player,playerRaw:player,event:cat.name,round:win.round,rank:12,points:80,kills:5,vrs:1,prize:null,kind:'参加確認',matches:8,seasonId:'S43',chapter:7,season:5,tournamentId:id,source:'https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region+'&round='+windowId,verified:true,note:'fixture',reviewOnly:true,reviewReason:'fixture'};
 const cp={complete:false,pages:1,nextPage:1,totalPages:5,rankingOrderValid:true,lastSeenRank:100,lastSuccessAt:new Date(win.end+240*min).toISOString(),proposals:[{...row}]};
 const data={results:[],updates:{entries:[]},players:{candidates:[{name:player}],confirmedAliases:{}},verifiedAccounts:[{epicAccountId,player,confirmed:true}],tournaments,schedule};
 return {win,row,cp,data,feed};
}
test('both departments and all six overseas regions are discoverable and publish only verified zero cash',()=>{
 assert.deepEqual(validateRegistry(rules,tournaments),[]);
 for(const cfg of [recent,history]){assert.ok(cfg.reviewSeries.includes('test-cup'));assert.equal(cfg.autoApproveMobileTest,true);}
 for(const id of ids)for(const region of ['OCE','ME','EU','BR','NAC','NAW']){
  const x=fixture(id,region),checkpoints={[x.win.key]:x.cp},result=decide(x.row,x.win,x.cp,x.data,now);
  assert.equal(result.approved,true,JSON.stringify(result));assert.equal(result.record.prize,0);
  assert.equal(result.record.kind,'参加確認');assert.equal(result.record.reviewOnly,undefined);
  assert.equal(verifyPublished(result.record,checkpoints,x.data,now),true);
  // Fixed fixture time: the six regions finish on different calendar dates.
  // Do not depend on the wall clock of the CI runner.
  const routed=runApprovals([x.row],[x.win],checkpoints,x.data,{autoApproveMobileTest:true},
   {load:p=>{assert.equal(p.id,'mobileTest');return {evaluate:(...args)=>evaluate(...args,now)};}});
  assert.equal(routed.approved.length,1);assert.ok(routed.verifiedParticipationIds.has(x.row.id));
  assert.equal(applyProposals(x.data,routed.approved,new Date(now).toISOString(),{verifiedParticipationIds:routed.verifiedParticipationIds}),1);
 }
});
test('disabled approval, wrong department/window, mismatched identity, nonzero or unverified awards and bad evidence cannot publish',()=>{
 const make=()=>fixture(ids[0]);
 for(const edit of [
  x=>x.win.windowId=x.win.windowId.replace('Event1','Event2'),
  x=>x.row.tournamentId=ids[1],x=>x.row.matches=x.cp.proposals[0].matches=9,
  x=>x.row.prize=x.cp.proposals[0].prize=100,x=>x.row.verified=false,
  x=>x.data.verifiedAccounts=[],x=>x.row.id=x.cp.proposals[0].id='auto-s43-000000000000',
  x=>x.cp.lastSuccessAt=new Date(x.win.end+239*min).toISOString(),
  x=>x.cp.rankingOrderValid=false,x=>x.cp.lastSeenRank=11,x=>x.cp.proposals[0].points++,
  x=>x.cp.retryAfter=new Date(now+min).toISOString(),
  x=>x.data.results=[{...x.row,id:'existing'}]
 ]){const x=make();edit(x);assert.equal(decide(x.row,x.win,x.cp,x.data,now).approved,false,edit.toString());}
 const x=make(),cps={[x.win.key]:x.cp};
 assert.equal(runApprovals([x.row],[x.win],cps,x.data,{autoApproveMobileTest:false}).approved.length,0);
 assert.equal(evaluate([x.row],[x.win],{...cps,duplicate:x.cp},x.data,now).approved.length,0);
 const result=decide(x.row,x.win,x.cp,x.data,now);
 assert.equal(verifyPublished({...result.record,prize:100},cps,x.data,now),false);
 assert.equal(overlaps({...x.row,tournamentId:ids[1],id:'different'},x.row),false);
});
test('a mobile slot uses the existing recent selection limit and respects backoff and completed scans',()=>{
 const x=fixture(ids[0]),y=fixture(ids[1]);
 const older={...x.win,key:'other',tournamentId:'other',series:'victory-cup',end:now-1000};
 const cfg={...recent,maxWindowsPerRun:1};
 const chosen=selectActiveWindows([older,x.win,y.win],{windows:{}},cfg,now);
 assert.equal(chosen.length,1);assert.ok(ids.includes(chosen[0].tournamentId));
 const blocked={windows:{[x.win.key]:{retryAfter:new Date(now+min).toISOString()},[y.win.key]:{complete:true}}};
 assert.equal(selectActiveWindows([older,x.win,y.win],blocked,cfg,now)[0].key,'other');
});
test('other test cups stay review-only, and mobile rule cannot grant prizes',()=>{
 const clone=JSON.parse(JSON.stringify(rules));
 const target=clone.rules.find(r=>r.id===ids[0]);target.prizePerVictory=100;
 assert.ok(validateRegistry(clone,tournaments).length);
 assert.equal(rules.rules.find(r=>r.id==='ch7s5-zero-build-squads-test-cup').autoApproval,'review-only');
});
