'use strict';
const {test,expect}=require('@playwright/test');
test('player directory preserves names, titles, confirmed earnings and profile links',async({page})=>{
 await page.goto('/?season=all#players');
 const card=page.locator('#page-players a.player').first();
 await expect(card).toBeVisible();
 for(const sel of ['.player-name','.player-region','.player-blurb','.player-achievement-preview','.player-earnings','.player-bottom'])await expect(card.locator(sel)).toBeVisible();
 await expect(card).toHaveCSS('display','flex');
 const name=(await card.locator('.player-name').innerText()).trim();
 expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
 await card.click();
 await expect(page.locator('#profile-title')).toHaveText(name);
});
test('all four profile tabs fit and preserve overview and history',async({page})=>{
 await page.goto('/?season=all#player=Shiroka');
 await expect(page.locator('#profile-title')).toHaveText('Shiroka');
 const nav=page.locator('#profile-section-nav'),tabs=nav.getByRole('tab');
 await expect(tabs).toHaveCount(4);
 await expect(page.locator('[data-profile="total"]')).toBeVisible();
 // The all-season total already is the lifetime total; avoid duplicate display.
 await expect(page.locator('[data-profile="lifetime-total"]')).toBeHidden();
 await expect(page.locator('[data-profile="lifetime-total"]')).toHaveText(await page.locator('[data-profile="total"]').innerText());
 await expect(page.locator('#profile-panel-overview .profile-stat')).toHaveCount(4);
 if(page.viewportSize().width<=640){
   await expect(nav).toHaveCSS('top','71px');
   await expect(nav.locator('.profile-section-tabs')).toHaveCSS('display','grid');
   expect(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
   for(const tab of await tabs.all())expect((await tab.boundingBox()).height).toBeGreaterThanOrEqual(44);
 }
 await page.locator('[data-profile-tab="season"]').click();
 await expect(page.locator('#profile-panel-season .profile-snapshot')).toBeVisible();
 await page.locator('[data-profile-tab="history"]').click();
 await page.locator('.profile-records-fold>summary').click();
 const row=page.locator('.profile-history-row').first();
 await expect(row).toBeVisible();
 await expect(row.locator('[data-profile-event="rank"]')).toBeVisible();
 await expect(row.locator('[data-profile-event="prize"]')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
 await page.locator('[data-profile-tab="analysis"]').click();
 await expect(page.locator('#profile-panel-analysis')).toBeVisible();
 await page.locator('[data-analysis-fold="awards"]>summary').click();
 await expect(page.locator('#profile-achievements')).toBeVisible();
});

test('specific season keeps the separate lifetime earnings visible',async({page})=>{
 await page.goto('/?season=S43#player=Shiroka');
 await expect(page.locator('#profile-title')).toHaveText('Shiroka');
 await expect(page.locator('[data-profile="total"]')).toBeVisible();
 await expect(page.locator('[data-profile="lifetime-total"]')).toBeVisible();
});
