'use strict';
const {test,expect}=require('@playwright/test');
const schedule=require('../schedule.json');
const ids=['S44_ChampionCateMeowdyFNCSCup','S44_ChampionCateMeowdyFNCSCup_ZB','S44_ChampionCateMeowdyFNCSCup_Mobile'];
test('Cate cosmetic cup has 18 distinct overseas sessions and appears with official art',async({page})=>{
 const rows=schedule.sessions.filter(e=>ids.includes(e.eventId));
 expect(rows.length).toBe(18);
 expect(new Set(rows.map(e=>e.eventId+'/'+e.region)).size).toBe(18);
 expect(rows.every(e=>e.series==='skin-cup'&&e.rewardType==='cosmetic')).toBe(true);
 await page.route('https://cdn2.unrealengine.com/**',r=>r.abort());
 await page.goto('/?season=all#calendar?month=2026-12&date=2026-12-12&scope=scheduled');
 const cards=page.locator('.calendar-upcoming-event[data-calendar-event-id*="ChampionCateMeowdy"]');
 await expect(cards).toHaveCount(4);
 await expect(cards.filter({has:page.locator('img.calendar-official-art')})).toHaveCount(4);
 await expect(cards.locator('img.calendar-official-art')).toHaveCount(4);
 await expect(cards.locator('.calendar-art-credit a')).toHaveCount(4);
 await page.locator('[data-calendar-day="2026-12-13"]').click();
 await expect(cards).toHaveCount(14);
});
