'use strict';
const { test, expect } = require('@playwright/test');

const player = 'Shiroka';
const profile = '/?season=all#player=' + encodeURIComponent(player);

test('4セクションを必要なときだけ表示し、既存の戦績・称号・分析を残す', async ({ page, request }) => {
  for (const path of ['/profile-layout.js', '/profile-layout.css']) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
  }
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(profile);
  await expect(page.locator('#profile-title')).toHaveText(player);
  const tabs = page.locator('#profile-section-nav [role="tab"]');
  await expect(tabs).toHaveCount(4);
  await expect(page.locator('#profile-tab-season')).toContainText('成績・スタッツ');
  await expect(page.locator('[data-profile-tab-target="season"]')).toContainText('成績・スタッツを詳しく見る');
  await expect(page.locator('#profile-panel-overview')).toBeVisible();
  await expect(page.locator('#profile-panel-season')).toBeHidden();
  await expect(page.locator('#profile-panel-history')).toBeHidden();
  await expect(page.locator('#profile-panel-analysis')).toBeHidden();
  await expect(page.locator('#profile-panel-overview .profile-stat')).toHaveCount(4);
  await expect(page.locator('#profile-panel-overview .profile-quick-fact')).toHaveCount(2);

  await page.locator('[data-profile-tab="season"]').click();
  await expect(page.locator('#profile-panel-season')).toBeVisible();
  await expect(page.locator('#profile-panel-season .profile-snapshot')).toBeVisible();
  await expect(page.locator('#profile-panel-season .aot-pr-profile')).toHaveCount(1);
  await expect(page.locator('#profile-panel-season .profile-section-heading h2')).toHaveText('成績・スタッツ');
  await expect(page.locator('#profile-panel-season .profile-section-heading p')).toContainText('全期間');
  const rules=page.locator('.aot-pr-profile-rules');
  await expect(rules).not.toHaveAttribute('open','');
  await expect(rules.locator('.aot-pr-method')).toBeHidden();
  await rules.locator('summary').click();
  await expect(rules.locator('.aot-pr-method')).toContainText('全期間');
  await expect(rules.locator('.aot-pr-method')).toBeVisible();
  const prGrid=page.locator('.aot-pr-profile .aot-pr-overview');
  await expect(prGrid.locator(':scope > div')).toHaveCount(7);
  await expect(prGrid.locator('.aot-pr-appearances')).toHaveCSS('grid-column-start','1');
  await expect(prGrid.locator('.aot-pr-appearances')).toHaveCSS('grid-column-end','-1');
  await expect(page.locator('#profile-panel-overview')).toBeHidden();

  await page.locator('[data-profile-tab="history"]').click();
  await expect(page.locator('#profile-journey')).toBeVisible();
  await expect(page.locator('.profile-records-fold')).not.toHaveAttribute('open', '');
  await expect(page.locator('.profile-history-row').first()).toBeHidden();
  await page.locator('.profile-records-fold > summary').click();
  await expect(page.locator('.profile-history-row').first()).toBeVisible();

  await page.locator('[data-profile-tab="analysis"]').click();
  await expect(page.locator('[data-analysis-fold="awards"]')).not.toHaveAttribute('open', '');
  await expect(page.locator('#profile-achievements')).toBeHidden();
  await page.locator('[data-analysis-fold="awards"] > summary').click();
  await expect(page.locator('#profile-achievements')).toBeVisible();
  await page.locator('[data-analysis-fold="growth"] > summary').click();
  await expect(page.locator('#profile-growth .growth-svg')).toBeVisible();

  await page.locator('[data-profile-tab="overview"]').click();
  await page.locator('[data-style-jump]').click();
  await expect(page.locator('[data-profile-tab="analysis"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#profile-style-fold')).toHaveAttribute('open', '');
  await expect(page.locator('#profile-style')).toBeVisible();
  expect(errors).toEqual([]);
});

test('スマホの横スクロールタブ・キーボード操作・シーズン切替を確認', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(profile);
  await expect(page.locator('#profile-panel-overview')).toBeVisible();
  await page.locator('[data-profile-tab="season"]').click();
  await page.locator('#season-select').selectOption('S42');
  await expect(page.locator('#profile-tab-season')).toContainText('成績・スタッツ');
  await expect(page.locator('#profile-panel-season .profile-section-heading p')).not.toContainText('全期間');
  await expect(page.locator('[data-profile-tab="season"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#profile-panel-season')).toBeVisible();

  const tab = page.locator('[data-profile-tab="season"]');
  await tab.focus();
  await tab.press('ArrowRight');
  await expect(page.locator('[data-profile-tab="history"]')).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-profile-tab="overview"]').click();
  await page.locator('[data-journey-jump]').click();
  await expect(page.locator('#profile-panel-history')).toBeVisible();
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2
  )).toBe(true);
});

test('相方分析は既存の成績タブ内で折りたたみ、開いた時だけ集計する', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?season=all#player='+encodeURIComponent('Rise'));
  await expect(page.locator('#profile-title')).toHaveText('Rise');
  await expect(page.locator('#profile-section-nav [role="tab"]')).toHaveCount(4);
  const fold=page.locator('#profile-team-chemistry');
  await expect(fold).toBeHidden();
  await page.locator('[data-profile-tab="season"]').click();
  await expect(fold).toBeVisible();
  await expect(fold).not.toHaveAttribute('open','');
  await expect(fold.locator('.chemistry-controls')).toHaveCount(0);
  await fold.locator('summary').click();
  await expect(fold.locator('.chemistry-controls')).toBeVisible();
  await fold.locator('[data-chemistry-filter="team"]').selectOption('trio');
  await expect(fold.locator('.chemistry-status')).toContainText('開催枠');
  await fold.locator('[data-chemistry-filter="view"]').selectOption('lineups');
  await expect(fold.locator('.chemistry-row').first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
  await fold.locator('summary').click();
  await expect(fold.locator('.chemistry-controls')).toBeHidden();
});

test('長い選手名はスマホで読みやすく、長すぎる名前も切り捨てない',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto(profile);
 const title=page.locator('#profile-title');
 await expect(title).toHaveText(player);
 // Synthetic display-only fixture tests long names without depending on a changing roster.
 await title.evaluate(el=>{el.textContent='モバイル勢のまかろん';});
 const lineInfo=await title.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return {lines:range.getClientRects().length,overflow:el.scrollWidth>el.clientWidth+1};});
 expect(lineInfo.lines).toBe(1);
 expect(lineInfo.overflow).toBe(false);
 await title.evaluate(el=>{el.textContent='とても長い選手名でも省略せず読みやすく表示するテスト';});
 await expect(title).toHaveText('とても長い選手名でも省略せず読みやすく表示するテスト');
 expect(await title.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});
