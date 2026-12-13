'use strict';
const {test,expect}=require('@playwright/test');
test('ナビゲーションから専用ページへ移動し6つの確認タブを利用',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?season=all#updates');
 if(page.viewportSize().width<=640)await page.locator('#nav-more').click();
 await page.locator('.nav a.audit-nav').click();
 await expect(page).toHaveURL(/verification\.html/);
 await expect(page.locator('h1')).toContainText('データ検証センター');
 await expect(page.locator('.side nav a[aria-current] span')).toBeVisible();
 await expect(page.locator('#metric-queue')).not.toHaveText('—',{timeout:20000});
 await expect(page.locator('.approval-guide')).toBeHidden();
 await page.locator('details:has(.approval-guide)>summary').click();
 await page.locator('#audit-details>summary').click();
 await expect(page.locator('.approval-guide')).toBeVisible();
 await expect(page.locator('.approval-guide a[href*="reviewed-candidate-publication.yml"]')).toBeVisible();
 await expect(page.locator('#audit-copy-ids')).toBeDisabled();
 await page.locator('#tab-duplicates').click();
 await expect(page.locator('#audit-summary')).toContainText('重複・大会枠');
 await page.locator('#tab-coverage').click();
 await expect(page.locator('#audit-summary')).toContainText('収集状況');
 await page.locator('#tab-unmapped').click();
 await expect(page.locator('#audit-summary')).toContainText('未登録大会');
 await page.locator('#tab-queue').click();
 await expect(page.locator('#audit-items')).toBeVisible();
 expect(errors).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
});
test('検索・地域指定・リロードが可能で閲覧画面に保存操作がない',async({page})=>{
 await page.goto('/verification.html#coverage');
 await expect(page.locator('#metric-queue')).not.toHaveText('—',{timeout:20000});
 await page.locator('#audit-region').selectOption('ME');
 await expect(page.locator('#audit-summary')).toContainText('収集状況');
 await page.locator('#audit-search').fill('2026');
 await expect(page.locator('#audit-summary')).toContainText('収集状況');
 await page.locator('#audit-refresh').click();
 await expect(page.locator('#audit-refresh')).toBeEnabled({timeout:20000});
 expect(await page.getByRole('button',{name:'掲載確定'}).count()).toBe(0);
});

test('確認候補を年・大会・証拠の確認段階ごとに絞り込める',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/verification.html#queue');
 await expect(page.locator('#metric-queue')).not.toHaveText('—',{timeout:20000});
 const years=page.locator('#audit-year option');
 expect(await years.count()).toBeGreaterThanOrEqual(1);
 if(await years.count()>1){
  const year=await years.nth(1).getAttribute('value');
  await page.locator('#audit-year').selectOption(year);
 }
 await expect(page.locator('#audit-summary')).toContainText('確認待ち');
 await expect(page.locator('#audit-groups .audit-group')).toHaveCount(3);
 const labels=page.locator('#audit-tournament option');
 expect(await labels.count()).toBeGreaterThanOrEqual(1);
 if(await labels.count()>1){
  const tournament=await labels.nth(1).getAttribute('value');
  await page.locator('#audit-tournament').selectOption(tournament);
 }
 await page.locator('#audit-triage').selectOption('evidence-conflict');
 await expect(page.locator('#audit-summary')).toContainText('確認待ち');
 expect(errors).toEqual([]);
});
