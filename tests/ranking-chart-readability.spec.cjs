'use strict';
const {test,expect}=require('@playwright/test');

test('ranking region controls fit and retain filter and data-quality behavior',async({page,request})=>{
 const response=await request.get('/ranking-chart-readability.css');
 expect(response.status()).toBe(200);
 await page.goto('/?season=all#players');
 const regions=page.locator('.performance-ranking .ranking-regions');
 await expect(regions).toBeVisible();
 await expect(regions.locator('button')).toHaveCount(8);
 const row=page.locator('#player-earnings-leaders [data-ranking-player]').first();
 await expect(row).toBeVisible();
 await expect(row.locator('.amount')).toHaveCSS('white-space','normal');
 await expect(row.locator('.position')).toBeVisible();
 await expect(row.locator('.earner-name')).toBeVisible();
 if(page.viewportSize().width<=640){
   const buttons=regions.locator('button');
   const first=await buttons.nth(0).boundingBox(), fifth=await buttons.nth(4).boundingBox();
   expect(first.height).toBeGreaterThanOrEqual(44);
   expect(fifth.y).toBeGreaterThan(first.y);
   expect(await regions.evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
 }
 await regions.locator('[data-ranking-region="EU"]').click();
 await expect(regions.locator('[data-ranking-region="EU"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#ranking-scope')).toContainText('EU');
 await page.locator('#ranking-data-quality summary').click();
 await expect(page.locator('.ranking-quality-item').first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});

test('growth and five-axis radar retain controls, displayed values and accessible data',async({page})=>{
 await page.goto('/?season=all#player=Shiroka');
 await expect(page.locator('#profile-title')).toHaveText('Shiroka');
 await page.locator('[data-profile-tab="analysis"]').click();
 await page.locator('[data-analysis-fold="growth"]>summary').click();
 const growth=page.locator('#profile-growth');
 await expect(growth.locator('.growth-svg')).toBeVisible();
 await expect(growth.locator('[data-growth-metric="cash"]')).toHaveCSS('min-height','44px');
 await growth.locator('[data-growth-metric="cash"]').click();
 await expect(growth.locator('[data-growth-metric="cash"]')).toHaveAttribute('aria-pressed','true');
 await growth.locator('.growth-period-button').first().click();
 await expect(growth.locator('.growth-period-button').first()).toHaveAttribute('aria-pressed','true');
 await growth.locator('.growth-data-details summary').click();
 await expect(growth.locator('.growth-data-details tbody tr')).toHaveCount(await growth.locator('.growth-period-button').count());
 await page.locator('#profile-style-fold > summary').click();
 const radar=page.locator('.style-overall');
 await expect(radar.locator('svg[role="img"]')).toBeVisible();
 const scores=radar.locator('.style-overall-axes dd');
 await expect(scores).toHaveCount(5);
 const before=await scores.allTextContents();
 await page.locator('#profile-style [data-style-filter="team"]').selectOption('duo');
 await expect(scores).toHaveText(before);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});
