'use strict';
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const {mockSeasonResults} = require('./season-fixture.cjs');
const { loadData, roster, seasonFor } = require('../scripts/data-checks.cjs');
const data = loadData(path.join(__dirname, '..')).data;
const rows = data.results;
const money = value => '$' + value.toLocaleString('ja-JP');
const byDate = (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
const ids = page => page.locator('#journey-list [data-journey-record]').evaluateAll(es => es.map(e => e.dataset.journeyRecord));
// Independent cash oracle: neither qualifying VR nor cosmetic rewards are cash.
const cash = row => {
  if (row.verified !== true || !Number.isFinite(row.prize) || row.prize <= 0 || ['予選', 'コスメ大会', 'スキン大会'].includes(row.kind)) return 0;
  const people = roster(row);
  if (people.length === 1) return row.prize;
  return Number.isFinite(row.prizePerPlayer) && row.prizePerPlayer > 0 && row.prizePerPlayer * people.length <= row.prize + 0.001 ? row.prizePerPlayer : 0;
};
const total = list => list.reduce((sum, row) => sum + Math.round(cash(row) * 100), 0) / 100;
const playerRows = name => rows.filter(row => roster(row).includes(name)).sort(byDate);
const profileURL = (name, season = 'all') => '/?season=' + season + '#player=' + encodeURIComponent(name);
async function openProfile(page, name, season = 'all') {
  await page.goto(profileURL(name, season));
  await expect(page.locator('#profile-title')).toHaveText(name);
  await page.locator('[data-profile-tab="history"]').click();
  await expect(page.locator('#profile-journey')).toBeVisible();
}
async function revealAll(page) {
  while (await page.locator('#journey-more:visible').count()) await page.locator('#journey-more').click();
}
async function fixture(page, list) {
  await mockSeasonResults(page,list);
}
const sample = rows.find(row => roster(row).length === 1 && seasonFor(row, data) === 'S42' && /^https:\/\/fortnitetracker\.com\//.test(row.source)) || rows.find(row => roster(row).length === 1);
function synthetic(id, overrides = {}) {
  const name = roster(sample)[0];
  const row = { ...sample, id, player: name, date: '2026-09-01', region: 'NAW', round: 'Round 1', kind: '予選', rank: 20, points: 100, kills: 5, vrs: 0, prize: 0, verified: true, note: 'ブラウザーテスト専用の合成データ', chapter: 7, season: 4, seasonId: 'S42', ...overrides };
  delete row.players; delete row.profiles; delete row.profileUrl; delete row.prizePerPlayer; delete row.playerRaw;
  return row;
}

test('年表は主な実績のみ表示し、下の大会履歴と累計グラフは全戦績を維持する', async ({ page }) => {
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  const counts=new Map();
  for(const row of rows)for(const name of roster(row))counts.set(name,(counts.get(name)||0)+1);
  const name=[...counts].sort((a,b)=>b[1]-a[1])[0][0];
  const expected=playerRows(name);
  await openProfile(page,name);
  await expect(page.locator('[data-journey-mode="highlights"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-journey-mode="all"]')).toHaveCount(0);
  await revealAll(page);
  const highlights=await ids(page);
  await expect(page.locator('#journey-mode-note')).toContainText('初賞金・賞金決勝');
  await expect(page.locator('#journey-count')).toContainText('古い順');
  await expect(page.locator('.profile-history-heading p')).toContainText('新しい順');
  expect(highlights.every(id=>expected.some(row=>row.id===id))).toBe(true);
  expect(highlights.length).toBeLessThanOrEqual(expected.length);
  expect(await page.locator('#page-profile .profile-history-row').evaluateAll(es=>es.map(e=>e.dataset.resultId)).then(ids=>ids.sort()))
    .toEqual(expected.map(row=>row.id).sort());
  const firstCashDate=expected.find(row=>cash(row)>0)?.date;
  if(firstCashDate)for(const row of expected.filter(row=>row.date===firstCashDate&&cash(row)>0))expect(highlights).toContain(row.id);
  await expect(page.locator('[data-journey-total]')).toHaveText(money(total(expected)));
  const chart=await page.locator('#journey-chart svg').innerHTML();
  await page.locator('[data-journey-mode="prize"]').click();
  await revealAll(page);
  expect(await ids(page)).toEqual(expected.filter(row=>cash(row)>0).map(row=>row.id));
  await expect(page.locator('#journey-mode-note')).toContainText('全'+expected.filter(row=>cash(row)>0).length.toLocaleString('ja-JP')+'戦績を古い順');
  await expect(page.locator('#journey-mode-note')).not.toContainText('賞金決勝の総合TOP3');
  const duplicateLabels=await page.locator('#journey-list .tournament-tags, #profile-content .profile-history .tournament-tags').evaluateAll(groups=>groups.flatMap(group=>{const labels=[...group.querySelectorAll('.tournament-tag:not(.is-unknown)')].map(tag=>{const copy=tag.cloneNode(true);copy.querySelectorAll('.sr-only').forEach(n=>n.remove());return copy.textContent.trim();});return labels.filter((label,i)=>labels.indexOf(label)!==i);}));
  expect(duplicateLabels).toEqual([]);
  await expect(page.locator('[data-journey-total]')).toHaveText(money(total(expected)));
  expect(await page.locator('#journey-chart svg').innerHTML()).toBe(chart);
  await page.locator('[data-journey-mode="highlights"]').click();
  await expect(page.locator('#profile-journey')).toContainText('全成績は下');
  await expect(page.locator('#journey-mode-note')).toContainText('初賞金・賞金決勝');
  expect(errors).toEqual([]);
});

test('デュオは個人賞金・相方・出典・大会詳細を維持し、同名別人の記録を混ぜない', async ({ page }) => {
  const duo = rows.find(row => roster(row).length === 2 && cash(row) > 0 && row.source.includes('fortnitetracker.com')) || rows.find(row => roster(row).length === 2 && cash(row) > 0);
  expect(duo, '確認済み個人配分を持つ既存のデュオ記録').toBeTruthy();
  const [name, partner] = roster(duo);
  await openProfile(page, name);
  await page.locator('[data-journey-mode="prize"]').click();
  await revealAll(page);
  // An event/date may contain both qualifying and final records; select by its immutable ID.
  // CSS.escape runs in the browser so special characters in IDs remain literal.
  const selector = await page.evaluate(id => '[data-journey-record="' + CSS.escape(id) + '"]', duo.id);
  const selected = page.locator(selector);
  await expect(selected.locator('[data-journey-metric="prize"]')).toContainText(money(cash(duo)));
  await expect(selected.locator(`[data-open-profile="${partner}"]`)).toHaveText(partner);
  await expect(selected.locator(`a[href="${duo.source}"]`).first()).toHaveAttribute('target', '_blank');
  await selected.locator('[data-open-tournament]').first().click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await expect(page.locator('[data-tournament-record]').filter({ hasText: name }).first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('#profile-title')).toHaveText(name);
  for (const distinct of ['p1ng', 'RGN p1ng', 'miru']) {
    if (!playerRows(distinct).length) continue;
    await openProfile(page, distinct);
    expect((await page.locator('#page-profile .profile-history-row').evaluateAll(es => es.map(e => e.dataset.resultId))).sort()).toEqual(playerRows(distinct).map(row => row.id).sort());
  }
});

test('シーズン切り替え・共有URL・予選と決勝の完全履歴とハイライトの分離', async ({ page }) => {
  const name=roster(sample)[0];
  const current=synthetic('journey-season-current-qualifying',{date:'2026-10-16',vrs:3});
  const final=synthetic('journey-season-current-final',{date:'2026-10-16',kind:'賞金決勝',round:'Round 2',rank:5,prize:200});
  const past=synthetic('journey-season-past',{date:'2026-08-01',seasonId:'S41',chapter:7,season:3,kind:'賞金決勝',round:'Round 2',prize:50,source:sample.source.replaceAll('S42','S41')});
  const list=[final,current,past];
  await fixture(page,list);
  await openProfile(page,name);
  expect(await ids(page)).toEqual([past.id]);
  await expect(page.locator('[data-journey-total]')).toHaveText('$250');
  await page.locator('#season-select').selectOption('S42');
  expect(await ids(page)).toEqual([]);
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(2);
  await expect(page.locator('[data-journey-total]')).toHaveText('$200');
  await page.locator('#season-select').selectOption('S41');
  expect(await ids(page)).toEqual([past.id]);
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(1);
  await expect(page.locator('[data-journey-total]')).toHaveText('$50');
  await page.reload();
  await expect(page.locator('#profile-title')).toHaveText(name);
  expect(await ids(page)).toEqual([past.id]);
  await page.locator('#season-select').selectOption('all');
  expect(await ids(page)).toEqual([past.id]);
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(3);
  await expect(page.locator('[data-journey-total]')).toHaveText('$250');
});

test('ハイライトは初賞金・賞金決勝TOP3・賞金節目・初スキン報酬を1記録にまとめる', async ({ page }) => {
  const name = roster(sample)[0];
  const first = synthetic('journey-highlight-first', { date: '2026-09-01' });
  const worse = synthetic('journey-highlight-no-change', { date: '2026-09-02', rank: 30 });
  const firstCash = synthetic('journey-highlight-first-cash', { date: '2026-09-03', kind: '賞金決勝', round: 'Round 2', rank: 1, prize: 1000 });
  const region = synthetic('journey-highlight-region', { date: '2026-09-04', region: 'EU', rank: 30, source: sample.source.replaceAll('_NAW', '_EU') });
  const vr = synthetic('journey-highlight-vr', { date: '2026-09-05', rank: 30, vrs: 1 });
  // Deliberately invalid claimed cash must not turn a cosmetic reward into cash.
  const skin = synthetic('journey-highlight-skin', { date: '2026-09-06', kind: 'スキン大会', round: 'スキン獲得', prize: 999, rank: 10, vrs: 2 });
  const unverified = synthetic('journey-highlight-unverified', { date: '2026-09-07', kind: '賞金決勝', verified: false, prize: 999 });
  const top3 = synthetic('journey-highlight-top3', { date: '2026-09-08', kind: '賞金決勝', round: 'Round 2', rank: 3, prize: 100 });
  const secondSkin = synthetic('journey-highlight-second-skin', { date: '2026-09-09', kind: 'スキン大会', round: 'スキン獲得', prize: 0, rank: 3 });
  const list = [secondSkin, top3, unverified, skin, vr, region, firstCash, worse, first];
  await fixture(page, list);
  await openProfile(page, name);
  await expect(page.locator('[data-journey-total]')).toHaveText('$1,100');
  await expect(page.locator('[data-journey-record="' + skin.id + '"]')).toContainText('現金加算なし');
  await expect(page.locator('[data-journey-mode="highlights"]')).toHaveAttribute('aria-pressed','true');
  expect(await ids(page)).toEqual([firstCash.id, skin.id, top3.id]);
  const winner = page.locator('[data-journey-record="' + firstCash.id + '"]');
  await expect(winner).toHaveCount(1);
  await expect(winner).toContainText('サイト掲載初の賞金獲得日');
  await expect(winner).toContainText('賞金決勝で総合優勝');
  await expect(winner).toContainText('掲載記録の累計個人賞金 $1,000到達');
  await expect(page.locator('[data-journey-record="' + top3.id + '"]')).toContainText('賞金決勝で総合TOP3');
  await expect(page.locator('[data-journey-record="' + skin.id + '"]')).toContainText('サイト掲載初のスキン報酬獲得日');
  await expect(page.locator('#profile-journey')).toContainText('サイト掲載記録上');
  await page.locator('[data-journey-mode="prize"]').click();
  expect(await ids(page)).toEqual([firstCash.id, top3.id]);
  await expect(page.locator('[data-journey-total]')).toHaveText('$1,100');
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(list.length);
  await expect(page.locator('[data-journey-mode="all"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});

test('VR・予選通過・初地域・小幅順位更新・Practice上位だけならハイライト0件で表示できる', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const first = synthetic('journey-empty-first', { date: '2026-09-01', rank: 50 });
  const region = synthetic('journey-empty-region', { date: '2026-09-02', region: 'EU', rank: 49, source: sample.source.replaceAll('_NAW', '_EU') });
  const vr = synthetic('journey-empty-vr', { date: '2026-09-03', rank: 48, vrs: 1 });
  const moreVR = synthetic('journey-empty-more-vr', { date: '2026-09-04', rank: 47, vrs: 4, round: '予選通過' });
  const practice = synthetic('journey-empty-practice', { date: '2026-09-05', event: 'FNCS Division 1 Practice', kind: 'Practice', round: 'Practice', rank: 1, vrs: 3 });
  const unknownRank = synthetic('journey-empty-unknown-rank', { date: '2026-09-06', kind: '賞金決勝', round: 'Round 2', rank: null });
  const qualifying = synthetic('journey-empty-qualifying', { date: '2026-09-07', rank: 1, prize: 5000, vrs: 5 });
  const unconfirmedSkin = synthetic('journey-empty-unconfirmed-skin', { date: '2026-09-08', kind: 'スキン大会', round: 'スキン獲得', verified: false, rank: 1 });
  const skinParticipation = synthetic('journey-empty-skin-participation', { date: '2026-09-09', kind: 'スキン大会', round: '予選', rank: 1 });
  const list = [first, region, vr, moreVR, practice, unknownRank, qualifying, unconfirmedSkin, skinParticipation];
  await fixture(page, list);
  await openProfile(page, roster(sample)[0]);
  expect(await ids(page)).toEqual([]);
  await expect(page.locator('#journey-count')).toContainText('0件中 0件');
  await expect(page.locator('#journey-list')).toContainText('全成績を確認できます');
  await expect(page.locator('#journey-more')).not.toBeVisible();
  await expect(page.locator('[data-journey-total]')).toHaveText('$0');
  await page.locator('[data-journey-mode="prize"]').click();
  expect(await ids(page)).toEqual([]);
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(list.length);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});

test('賞金節目と掲載初は全期間で判定し、選択シーズンには該当記録だけ表示する', async ({ page }) => {
  const name = roster(sample)[0];
  const past = synthetic('journey-lifetime-past', { date: '2026-08-01', seasonId: 'S41', chapter: 7, season: 3, kind: '賞金決勝', round: 'Round 2', rank: 20, prize: 900, source: sample.source.replaceAll('S42', 'S41') });
  const current = synthetic('journey-lifetime-current', { date: '2026-09-01', kind: '賞金決勝', round: 'Round 2', rank: 20, prize: 100 });
  const following = synthetic('journey-lifetime-following', { date: '2026-09-02', kind: '賞金決勝', round: 'Round 2', rank: 20, prize: 100 });
  await fixture(page, [following, current, past]);
  await openProfile(page, name, 'S42');
  expect(await ids(page)).toEqual([current.id]);
  await expect(page.locator('#journey-list')).toContainText('掲載記録の累計個人賞金 $1,000到達');
  await expect(page.locator('#journey-list')).not.toContainText('サイト掲載初の賞金獲得日');
  // The displayed chart remains scoped to the chosen season, not the lifetime milestone base.
  await expect(page.locator('[data-journey-total]')).toHaveText('$200');
  await page.locator('#season-select').selectOption('S41');
  expect(await ids(page)).toEqual([past.id]);
  await expect(page.locator('#journey-list')).toContainText('サイト掲載初の賞金獲得日');
  await expect(page.locator('[data-journey-total]')).toHaveText('$900');
  await page.locator('#season-select').selectOption('all');
  expect(await ids(page)).toEqual([past.id, current.id]);
  await expect(page.locator('[data-journey-total]')).toHaveText('$1,100');
});

test('ハイライト対象外の未確認戦績も下の大会履歴に安全に残る', async ({ page }) => {
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const unknown=synthetic('journey-unconfirmed',{event:'未分類のテスト大会',rank:null,points:null,kills:null,vrs:null,prize:null,source:'',round:'',verified:false,seasonId:undefined,chapter:undefined,season:undefined});
  await fixture(page,[unknown]);
  await openProfile(page,roster(sample)[0]);
  expect(await ids(page)).toEqual([]);
  await expect(page.locator('#page-profile .profile-history-row[data-result-id="'+unknown.id+'"]')).toHaveCount(1);
  await expect(page.locator('#page-profile .profile-history-row')).toContainText('未分類のテスト大会');
  await expect(page.locator('[data-journey-total]')).toHaveText('$0');
  await expect(page.locator('#journey-list a[href=""], #journey-list a[href="undefined"], #journey-list a[href="null"]')).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
});

test('主な実績35件は30件ずつ追加でき、賞金絞り込み後も全大会履歴は残る', async ({ page }) => {
  const list=Array.from({length:35},(_,i)=>synthetic('journey-pagination-'+String(i).padStart(2,'0'),{
    date:new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10),
    event:i===0?'長い大会名を持つ海外大会 '.repeat(8):sample.event,
    kind:'賞金決勝',round:'Round 2',rank:2,prize:0
  }));
  await fixture(page,list.slice().reverse());
  await openProfile(page,roster(sample)[0]);
  await expect(page.locator('[data-journey-mode="highlights"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#journey-list [data-journey-record]')).toHaveCount(30);
  await expect(page.locator('#journey-count')).toContainText('35');
  await page.locator('#journey-more').click();
  expect(await ids(page)).toEqual(list.map(row=>row.id));
  await expect(page.locator('#journey-more')).not.toBeVisible();
  await page.locator('[data-journey-mode="prize"]').click();
  await expect(page.locator('#journey-list [data-journey-record]')).toHaveCount(0);
  await page.locator('[data-journey-mode="highlights"]').click();
  await expect(page.locator('#journey-list [data-journey-record]')).toHaveCount(30);
  await expect(page.locator('#page-profile .profile-history-row')).toHaveCount(list.length);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
