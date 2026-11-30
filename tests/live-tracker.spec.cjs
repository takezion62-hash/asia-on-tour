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

test('live snapshot standings render partial coverage without invented prize or missing statistics',async({page})=>{
 const now=Date.now();
 const windows=['OCE','EU'].map(region=>({eventId:'S43_Test',windowId:'S43_Test_'+region,name:region+' Live Fixture',region,start:now-60000,end:now+3600000,fetchedAt:now-1000,pagesScanned:5,totalPages:30,rows:[{rank:12,players:['ASIA Fixture'],teamSize:2,points:55,kills:null,vrs:null,matches:null}]}));
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,checkedAt:new Date(now).toISOString(),state:'checked',windows}}));
 await page.goto('/#live');
 await expect(page.locator('#live-snapshot-list')).toContainText('OCE Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('EU Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('5 / 30 ページ');
 await expect(page.locator('#live-snapshot-list')).toContainText('ASIA Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('終了まで');
 await expect(page.locator('#live-upcoming-list')).toBeVisible();
 await expect(page.locator('#live-snapshot-list')).toContainText('—');
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(page.locator('#live-snapshot-list')).not.toContainText('OCE Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('EU Live Fixture');
});
