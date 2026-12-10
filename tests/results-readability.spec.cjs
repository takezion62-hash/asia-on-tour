'use strict';
const {test,expect}=require('@playwright/test');

test('archive metrics remain readable, details and source fields remain available',async({page})=>{
 await page.goto('/?season=all#results');
 const row=page.locator('#page-results .archive-row').first();
 await expect(row).toBeVisible();
 for(const f of ['date','player','region','event','rank','kills','vrs','prize'])await expect(row.locator('[data-field="'+f+'"]')).toBeVisible();
 const rank=row.locator('[data-field="rank"]');
 await expect(rank).toHaveCSS('font-variant-numeric','tabular-nums');
 const mobile=page.viewportSize().width<=420;
 if(mobile){
   const metrics=row.locator('.archive-stat');
   const first=await metrics.nth(0).boundingBox(),second=await metrics.nth(1).boundingBox(),third=await metrics.nth(2).boundingBox();
   expect(Math.abs(first.y-second.y)).toBeLessThan(2);
   expect(third.y).toBeGreaterThan(first.y);
 }
 await row.locator('summary').click();
 await expect(row.locator('[data-detail="points"]')).toBeVisible();
 await expect(row.locator('[data-detail="source"]')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});

test('tournament session cards retain all five metrics and avoid horizontal overflow',async({page})=>{
 await page.goto('/?season=all#tournaments');
 const link=page.locator('.tournament-card [data-open-tournament]').first();
 await expect(link).toBeVisible();
 await link.click();
 const row=page.locator('.tournament-result').first();
 await expect(row).toBeVisible();
 for(const f of ['rank','points','kills','vrs','prize'])await expect(row.locator('[data-tournament-metric="'+f+'"]')).toBeVisible();
 await expect(row.locator('.tournament-result-metrics>div').first()).toHaveCSS('border-radius','9px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
 await row.locator('summary').click();
 await expect(row.locator('[data-detail="source"]')).toBeVisible();
});
