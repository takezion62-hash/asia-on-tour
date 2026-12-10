'use strict';
const {test,expect}=require('@playwright/test');

test('dashboard prioritizes overview and recent competition while preserving every data panel',async({page})=>{
  await page.goto('/');
  const home=page.locator('#page-home');
  await expect(home).toBeVisible();
  const order=['home-overview-heading','stat-results','home-recent-heading','latest-results','region-breakdown','home-performance-heading','home-showcase-players','home-earnings-leaders','home-showcase-records','home-archive-heading','home-new-registrations','home-update-preview'];
  for(const id of order)await expect(home.locator('#'+id)).toHaveCount(1);
  expect(await home.evaluate((el,ids)=>ids.every((id,i)=>i===0||!!(el.querySelector('#'+ids[i-1]).compareDocumentPosition(el.querySelector('#'+id))&Node.DOCUMENT_POSITION_FOLLOWING)),order)).toBe(true);
  await expect(home.locator('#home-recent-heading')).toContainText('大会開催日');
  await expect(home.locator('#home-archive-heading')).toContainText('大会開催日とは別');
  await expect(home.locator('#latest-results')).not.toBeEmpty();
  await expect(home.locator('#region-breakdown')).not.toBeEmpty();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
  await home.locator('.dashboard-cols button[data-page="results"]').click();
  await expect(page.locator('#page-results')).toBeVisible();
});
