'use strict';
const { test, expect } = require('@playwright/test');
const { format } = require('../player-lookup.js');
const aim = '8baf28eab51548e69232d03509c13382';
const other = 'bc21e86cc3cf4761a52906a8e4fd910b';
const file = data => ({ name: 'player-lookup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
async function open(page) {
  await page.goto('/verification.html#player-lookup');
  await expect(page.locator('#pl-search')).toBeEnabled({timeout:20000});
}
async function search(page,value) {
  await page.locator('#pl-target').fill(value);
  await page.locator('#pl-search').click();
}
async function fits(page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
}

test('Epic IDから海外戦績を検索・絞り込み・ページ移動。開くまで追加データを取得しない', async({page})=>{
  const errors=[], requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(new URL(r.url())));
  await page.goto('/verification.html');
  await expect(page.locator('#audit-refresh')).toBeEnabled({timeout:20000});
  expect(requests.some(u=>/\/(players|tournaments|participation-index)\.json$/.test(u.pathname))).toBe(false);
  await page.locator('#player-lookup>summary').click();
  await search(page,aim.toUpperCase());
  await expect(page.locator('#pl-player')).toHaveText('Aim',{timeout:15000});
  await expect(page.locator('#pl-account')).toHaveText(aim);
  await expect(page.locator('#pl-rows article')).toHaveCount(10);
  await fits(page);
  const before=requests.length;
  await page.locator('#pl-next').click();
  await expect(page.locator('#pl-page')).toContainText('2 /');
  await page.locator('#pl-season').selectOption('S31');
  await page.locator('#pl-region').selectOption('ME');
  await page.locator('#pl-text').fill('S31_SoloVictoryCashCup_Event7Round2_ME');
  const row=page.locator('#pl-rows article');
  await expect(row).toHaveCount(1);
  await expect(row.locator('.pl-rank')).toContainText('40');
  await expect(row.locator('.pl-stats')).toContainText('個人 $100');
  await page.locator('#pl-reset').click();
  await page.locator('#pl-counts [data-status=attendance]').click();
  await expect(page.locator('#pl-rows .pl-tag').first()).toHaveText('出場記録');
  expect(requests.length).toBe(before);
  await page.locator('[data-player="3peace"]').click();
  await expect(page.locator('#pl-account')).toHaveText(other);
  await expect(page.locator('#pl-region')).toHaveValue('');
  await page.locator('#pl-text').fill('S44_ReloadDuosCashCup_Event2Round1_NAW');
  await expect(page.locator('#pl-rows')).toContainText('528pt');
  await expect(page.locator('#pl-rows')).toContainText('69キル');
  await fits(page);
  expect(requests.some(u=>/clutchfn\.com|sync-scan\.json/.test(u.href))).toBe(false);
  expect(errors).toEqual([]);
});

test('読み込んだレポートのIDを再照合し、外部の賞金・リンク・掲載フラグを破棄する', async({page})=>{
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.method()!=='GET'||!r.url().startsWith('http://127.0.0.1:')) external.push(r.url());});
  await open(page);
  await search(page,'https://fortnitetracker.com/profile/all/test/events?id=8baf28ea-b515-48e6-9232-d03509c13382');
  await expect(page.locator('#pl-player')).toHaveText('Aim',{timeout:15000});
  const obs={accountId:aim,eventId:'epicgames_S44_ReloadDuosCashCup_NAW',windowId:'S44_ReloadDuosCashCup_ExampleRound1_NAW',
    region:'NAW',rank:11,kills:0,points:0,matches:3,source:'https://evil.invalid/',prize:5000,verified:true};
  const report={format,accountId:aim,mode:'clutch',checkedAt:'2026-12-19T00:00:00Z',skipped:1,
    sessions:[obs,obs],saved:[],rows:[{status:'published',event:'<img onerror=alert(1)>',prize:5000}]};
  await page.locator('.pl-import summary').click();
  const input=page.locator('#pl-file');
  await input.setInputFiles(file({...report,accountId:other,sessions:[]}));
  await expect(page.locator('#pl-message')).toContainText('IDが違います');
  await expect(page.locator('#pl-results')).toBeHidden();
  await input.setInputFiles(file(report));
  await expect(page.locator('#pl-origin')).toContainText('形式未対応の 1 件');
  await page.locator('#pl-counts [data-status=candidate]').click();
  const item=page.locator('#pl-rows article');
  await expect(item).toHaveCount(1);
  await expect(item).toContainText('0キル');
  await expect(item).not.toContainText('5000');
  await expect(item.locator('a')).toHaveAttribute('href',/^https:\/\/www\.fortnite\.com\/competitive\/events\//);
  await item.locator('summary').click();
  await expect(item.locator('img')).toHaveCount(0);
  await fits(page);
  await input.setInputFiles(file({ ...report,sessions:[{...obs,accountId:other}] }));
  await expect(page.locator('#pl-message')).toContainText('形式');
  await expect(page.locator('#pl-results')).toBeHidden();
  await page.locator('#pl-clear').click();
  await input.setInputFiles(file(report));
  await expect(page.locator('#pl-account')).toHaveText(aim);
  await page.locator('#audit-refresh').click();
  await expect(page.locator('#pl-results')).toBeHidden();
  await expect(page.locator('#pl-search')).toBeEnabled({timeout:20000});
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('不正URLと出場記録の取得失敗は0件表示にせず、再試行と再検証ができる',async({page})=>{
  await open(page);
  await search(page,'https://fortnitetracker.com.evil.invalid/profile/all/Aim?id='+aim);
  await expect(page.locator('#pl-message')).toHaveAttribute('data-error','true');
  await expect(page.locator('#pl-results')).toBeHidden();
  await page.route('**/participation/*.json',route=>route.fulfill({status:503,body:''}));
  await search(page,aim);
  await expect(page.locator('#pl-message')).toContainText('取得できません');
  await expect(page.locator('#pl-results')).toBeHidden();
  await page.unroute('**/participation/*.json');
  await page.locator('#pl-search').click();
  await expect(page.locator('#pl-player')).toHaveText('Aim');
  await page.locator('#pl-target').fill(other);
  await expect(page.locator('#pl-results')).toBeHidden();
  await page.route('**/history-sync-review.json',route=>route.fulfill({status:503,body:''}));
  await page.locator('#audit-refresh').click();
  await expect(page.locator('#pl-message')).toContainText('必要なデータを取得できません',{timeout:15000});
  await expect(page.locator('#pl-search')).toBeDisabled();
  await fits(page);
});
