'use strict';
const {test,expect}=require('@playwright/test');

test('参加記録の到着後は切替前後のPR・VRと件数が一致する',async({page})=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve;});
  await page.route('**/participation-index.json',async route=>{
    await pending;
    await route.continue();
  });
  await page.goto('/?season=all#home');
  await expect(page.locator('#home-pr-pending')).toBeVisible();
  release();
  const picks=page.locator('[data-home-feature="pr"],[data-home-feature="vrs"]');
  await expect(picks).toHaveCount(2);
  const before=await picks.allTextContents();
  for(const season of ['S44','S42','S44']){
    await page.selectOption('#season-select',season);
    await expect(page).toHaveURL(new RegExp('season='+season+'#'));
    await page.selectOption('#season-select','all');
    await expect(page).toHaveURL(/season=all#/);
    await expect(picks).toHaveText(before);
  }
});

test('検索条件を入力しても日付と地域が重ならない',async({page})=>{
  await page.goto('/?season=all#search');
  await page.fill('#quickfind-date','2026-12-12');
  await page.selectOption('#quickfind-region','ME');
  const date=await page.locator('#quickfind-date').boundingBox();
  const region=await page.locator('#quickfind-region').boundingBox();
  expect(date.x+date.width<=region.x || date.y+date.height<=region.y).toBe(true);
});

test('同じ大会のUTC表記が異なっても、地域・形式別に一度だけ掲載する',async({page})=>{
  await page.goto('/?season=all#calendar?month=2026-12&date=2026-12-12&region=ME&scope=scheduled');
  const cards=page.locator('.calendar-upcoming-event').filter({hasText:'Kung Fu Panda'});
  await expect(cards.locator('.is-history').first()).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(page.locator('.calendar-detail-head')).toContainText('合計 '+await page.locator('.calendar-event-list article').count()+'枠');
});

test('全期間の検索件数、続きの表示、該当なしからの復帰',async({page})=>{
  await page.goto('/?season=all#search');
  await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧');
  await page.fill('#quickfind-query','ME');
  const players=page.locator('#quickfind-results .quickfind-result-group').first().locator('.quickfind-result-card');
  await expect(players).toHaveCount(12);
  await page.click('#more-players');
  await expect(players).toHaveCount(24);
  await page.click('.nav [data-page="results"]');
  await page.fill('#search-results','Reo');
  await expect(page.locator('.match-reason').first()).toBeVisible();
  await expect(page.locator('[data-field=player] .match-reason')).toHaveCount(0);
  await page.fill('#search-results','no_matches_9718');
  await page.click('#archive-reset');
  await expect(page.locator('#search-results')).toHaveValue('');
  await expect(page.locator('#result-breakdown')).toContainText('出場アーカイブ');
});
