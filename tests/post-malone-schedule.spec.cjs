'use strict';
const {test,expect}=require('@playwright/test');
const schedule=require('../schedule.json');
const registry=require('../tournament-rules.json');
const catalog=require('../tournaments.json');
const ids=['S44_HotRanchCup','S44_HotRanchCup_ZB','S44_HotRanchCup_Mobile'];
test('Post Malone has distinct verified regional sessions and OCE ZB Reload schedule is complete',async()=>{
 const rows=schedule.sessions.filter(e=>ids.includes(e.eventId));
 expect(rows).toHaveLength(18);
 expect(new Set(rows.map(e=>e.region+'/'+e.eventId)).size).toBe(18);
 const rules=registry.rules.filter(r=>r.eventIds.some(id=>ids.includes(id)));
 expect(rules).toHaveLength(3);
 for(const r of rules){
  expect(r.autoApproval).toBe('verified-team-rank');
  expect(r.cosmeticRanks.NAE).toBe(r.team==='solo'?150:350);
  expect(r.cosmeticRanks.NAC).toBeUndefined();
  expect(catalog.catalog.some(t=>t.id===r.id)).toBe(true);
 }
 const cash=schedule.sessions.filter(e=>e.eventId==='S44_ReloadZBDuosCashCup');
 for(const region of ['OCE','EU','BR','NAE','ME','NAW'])expect(cash.filter(e=>e.region===region)).toHaveLength(16);
 expect(cash.find(e=>e.region==='OCE'&&e.round==='Event 1 · Round 1').timeJst).toBe('12:00');
});
