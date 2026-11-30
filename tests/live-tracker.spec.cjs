'use strict';
const {test,expect}=require('@playwright/test');
test('LIVE TRACKER deep link, region filter, truthful empty data and navigation',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const providerRequests=[];page.on('request',r=>{if(r.url().includes('fnapi.osirion.gg'))providerRequests.push(r.url());});
 const now=Date.now();
 const iso=n=>new Date(now+n).toISOString();
 const sessions=[
  {eventId:'S43_Test_OCE',name:'OCE Preview Cup',region:'OCE',round:'Event 1',startUtc:iso(3600000),url:'https://www.fortnite.com/competitive/events/S43_Test_OCE/?region=OCE'},
  {eventId:'S43_Test_EU',name:'EU Preview Cup',region:'EU',round:'Event 1',startUtc:iso(7200000)},
  {eventId:'S43_Unknown',name:'Started Preview Cup',region:'OCE',startUtc:iso(-60000)}
 ];
 await page.route('**/schedule.json',r=>r.fulfill({json:{version:1,seasonId:'S43',sessions,checkedAt:iso(-30000)}}));
 await page.route('**/calendar-history/*.json',r=>r.fulfill({json:{version:1,sessions:[]}}));
 await page.goto('/#live');
 await expect(page.locator('#page-live')).toBeVisible();
 await expect(page.locator('#live-upcoming-list')).toContainText('OCE Preview Cup');
 await expect(page.locator('#live-upcoming-count')).toHaveText('2');
 await expect(page.locator('#live-current-list')).toContainText('終了時刻不明');
 await expect(page.locator('#live-current-list')).toContainText('未取得');
 await expect(page.locator('#live-active-count')).toHaveText('0');
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(page.locator('#live-upcoming-count')).toHaveText('1');
 await expect(page.locator('#live-upcoming-list')).not.toContainText('OCE Preview Cup');
 await expect(page.locator('#live-upcoming-list')).toContainText('EU Preview Cup');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 await page.locator('.nav [data-page="home"]').click();
 await expect(page.locator('#page-home')).toBeVisible();
 await page.locator('.nav [data-page="live"]').click();
 await expect(page.locator('#page-live')).toBeVisible();
 expect(providerRequests).toEqual([]);expect(errors).toEqual([]);
});
