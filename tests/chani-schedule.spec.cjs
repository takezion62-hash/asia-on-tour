'use strict';
const {test,expect}=require('@playwright/test');
const {sessions}=require('../schedule.json');
test('Chani ASIA calendar has all three independent departments without exposing other ASIA schedule',async({page})=>{
 await page.goto('/?season=all#calendar?month=2026-12&date=2026-12-18&region=ASIA&scope=scheduled');
 for(const eventId of ['S44_ChaniCup','S44_ChaniCup_ZB','S44_ChaniCup_Mobile']){
  const s=sessions.find(x=>x.region==='ASIA'&&x.eventId===eventId);
  const card=page.locator('[data-calendar-event-id="'+eventId+'"]');
  await expect(card).toHaveCount(1);await expect(card).toContainText(s.name);await expect(card).toContainText(s.timeJst);
  await expect(card).toContainText('コスメ報酬');
  await expect(card.locator('img.calendar-official-art')).toHaveCount(0);
 }
});
