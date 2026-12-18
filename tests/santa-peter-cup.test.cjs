'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {rules}=require('../tournament-rules.json'),{catalog}=require('../tournaments.json'),{sessions}=require('../schedule.json');
const {CUT_OFFS,evaluate}=require('../scripts/cosmetic-rank-rules.cjs');
const {cutoffForWindow,decide}=require('../scripts/automatic-cosmetic-approval.cjs');
const {policyIds}=require('../scripts/tournament-approval-policy.cjs');
const regions=['OCE','ASIA','ME','EU','BR','NAE','NAW'];
const specs=[['S44_SantaPeterCup','ch8s1-santa-peter-cup-battle-royale','battle-royale',11,180],['S44_SantaPeterCup_ZB','ch8s1-santa-peter-cup-zero-build','zero-build',11,180],['S44_SantaPeterCup_Mobile','ch8s1-santa-peter-mobile-cup','reload-zero-build',8,75]];
test('Santa Peter 3 departments, 21 sessions, exact UTC/JST conversion and safe cosmetic approval',()=>{
 const all=sessions.filter(s=>specs.some(([e])=>e===s.eventId));assert.equal(all.length,21);
 assert.equal(new Set(all.map(s=>s.eventId+'/'+s.region)).size,21);
 for(const [eventId,id,mode,cap,minutes] of specs){
  const rule=rules.find(r=>r.id===id),t=catalog.find(r=>r.id===id),mobile=cap===8;
  assert.equal(t.mode,mode);assert.equal(t.team,mobile?'solo':'trio');assert.equal(rule.matchCaps['スキン大会'],cap);assert.equal(rule.sessionMinutes,minutes);
  assert.deepEqual(policyIds(rule),['cosmetic']);assert.equal(CUT_OFFS[id].maxMatches,cap);assert.equal(rule.cosmeticRanks.NAC,undefined);
  assert.equal(rule.cashPrizes,undefined);assert.equal(rule.cosmeticPrizes.minimumPoints,mobile?5:8);
  const utcHours=mobile?[6,8,14,17,20,22,1]:[7,9,15,18,21,23,2];
  const ranks=mobile?[30,30,30,200,30,150,30]:[30,30,30,350,60,240,60];
  for(const [i,region] of regions.entries()){
   const s=all.find(x=>x.eventId===eventId&&x.region===region);assert.ok(s);
   const start=new Date(Date.UTC(2026,11,region==='NAW'?20:19,utcHours[i]));assert.equal(Date.parse(s.startUtc),+start);assert.equal(Date.parse(s.endUtc)-+start,minutes*60000);
   const jst=new Date(+start+9*3600000).toISOString();assert.equal(s.dateJst,jst.slice(0,10));assert.equal(s.timeJst,jst.slice(11,16));assert.equal(s.tournamentId,id);assert.equal(s.rewardType,'cosmetic');
   assert.equal(s.evidence,'https://fortnite.gg/events/epicgames_'+eventId+'_'+region);
   const win={eventId,windowId:eventId+'_'+region,tournamentId:id,region,series:'skin-cup',seasonId:'S44',kind:'参加確認'};
   assert.equal(cutoffForWindow(win),ranks[i]);assert.equal(cutoffForWindow({...win,region:'NAC',windowId:eventId+'_NAC'}),null);
   const row={tournamentId:id,seasonId:'S44',chapter:8,season:1,verified:true,kind:'参加確認',rank:ranks[i],region,matches:cap,kills:0,vrs:0,source:'https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region+'&round='+eventId+'_'+region};
   assert.equal(evaluate(row).eligible,true);assert.equal(evaluate({...row,rank:row.rank+1}).eligible,false);assert.equal(evaluate({...row,matches:cap+1}).eligible,false);
   assert.equal(decide({...row,reviewOnly:true,prize:null},win,{proposals:[]},{tournaments:{catalog},results:[]}).approved,false);
  }
 }
});
