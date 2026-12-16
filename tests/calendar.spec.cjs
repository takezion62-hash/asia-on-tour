'use strict';
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { loadData, tournamentKey, seasonFor } = require('../scripts/data-checks.cjs');
const data = loadData(path.join(__dirname,'..')).data;
const rows = data.results;
const month = [...new Set(rows.map(row => row.date.slice(0,7)))].sort().at(-1);
// Historic count assertions are for canonical published rows only. Unified
// attendance is covered by the participation integration tests.
test.beforeEach(async({page})=>{
 await page.route('**/participation-index.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,total:0,months:[],players:[]})}));
});
const forMonth = rows.filter(row => row.date.startsWith(month));
// The expected calendar grouping must follow the actual production stage
// normalization. This includes verified qualifier attendance, legacy
// PlayStation source window IDs, and paid final/skin exceptions. Using the
// production functions here avoids drifting test-only copies of those rules.
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const begin = app.indexOf('    function reloadSingleLabel(');
const finish = app.indexOf('    // Calendar-only result scope;',begin);
if(begin<0||finish<=begin)throw new Error('Calendar classifier boundary changed');
const stageLogic = vm.runInNewContext('(function(){'+app.slice(begin,finish)+
  ';return {canonicalTournamentRound,canonicalTournamentKind}})()',{
  tournamentCatalog:data.tournaments.catalog,
  all:()=>rows,
  classifyTournamentRecord:row=>({id:tournamentKey(row,data)}),
  URL
});
const stageFor = row => {
  const id=tournamentKey(row,data);
  return {id,
    round:stageLogic.canonicalTournamentRound(row.round,row.kind,id,row.date,row.region,row.source),
    kind:stageLogic.canonicalTournamentKind(row.kind,id,row.round,row.source)};
};
const sessionKey = row => {
  const stage=stageFor(row);
  return JSON.stringify([row.date,row.region,stage.id,stage.round,stage.kind]);
};

test('S44 Reload single-session label requires an exact official round and leaves ZB unchanged',()=>{
 const br='ch8s1-reload-duos-cash-cup',zb='ch8s1-reload-zb-duos-cash-cup';
 const source='https://www.fortnite.com/competitive/events/S44_ReloadDuosCashCup/?region=EU&round=S44_ReloadDuosCashCup_Event1Round1_EU';
 const round=(id,url)=>stageLogic.canonicalTournamentRound('Event 1 · Round 1','参加確認',id,'2026-12-11','EU',url);
 const one='Event 1 · 単一開催枠 / 単一ラウンド';
 expect(round(br,source)).toBe(one);
 expect(stageLogic.canonicalTournamentKind('参加確認',br,'Event 1 · Round 1',source)).toBe('単一ラウンド');
 expect(round(br,source.replace('region=EU','region=ME'))).not.toBe(one);
 expect(round(br,source.replace('Round1','Round2'))).not.toBe(one);
 expect(round(zb,source.replaceAll('ReloadDuosCashCup','ReloadZBDuosCashCup'))).not.toBe(one);
});

test('2025 PlayStation / Console qualifier participation shares one 予選 card and keeps cash finals separate',async({page})=>{
 const cases=[
  {date:'2025-09-03',region:'OCE',event:'PlayStation Cup',prefix:'Qualifier',count:3},
  {date:'2025-09-04',region:'NAW',event:'PlayStation Cup',prefix:'Qualifier',count:13},
  {date:'2025-09-28',region:'NAW',event:'Duos Console Victory Cash Cup',prefix:'Event 6 · Round 1',count:23},
  {date:'2025-10-04',region:'OCE',event:'Duos Console Victory Cash Cup',prefix:'Event 7 · Round 1',count:13},
  {date:'2025-10-19',region:'NAW',event:'Duos Console Victory Cash Cup',prefix:'Event 9 · Round 1',count:24}
 ];
 for(const item of cases){
  const source=rows.filter(row=>row.date===item.date&&row.region===item.region
    &&row.event===item.event&&String(row.round).startsWith(item.prefix)
    &&['予選','参加確認'].includes(row.kind));
  expect(source.length,item.date+' original entries must remain intact').toBe(item.count);
  expect(new Set(source.map(row=>row.kind))).toEqual(
    item.prefix==='Qualifier'?new Set(['参加確認']):new Set(['予選','参加確認']));
  expect(new Set(source.map(sessionKey)).size,'one shared qualifying leaderboard').toBe(1);
  const month=item.date.slice(0,7);
  await page.goto('/?season=all#calendar?month='+month+'&date='+item.date+
    '&region='+item.region+'&stage=予選&scope=results');
  await expect(page.locator('#calendar-stage')).toHaveValue('予選');
  const cards=page.locator('.calendar-event').filter({has:page.locator('h3 a',{hasText:item.event})})
    .filter({hasText:item.prefix+' / 予選'});
  await expect(cards,item.date+' '+item.event).toHaveCount(1);
  await expect(cards).toContainText('掲載済み：'+item.count+'戦績');
  await expect(cards).not.toContainText('参加確認');
  if(item.date==='2025-09-28'){
   const link=cards.locator('h3 a');
   await link.click();
   await expect(page.locator('#page-tournament')).toBeVisible();
   const seen=await page.locator('[data-tournament-record]').evaluateAll(
     els=>els.map(el=>el.getAttribute('data-tournament-record')).sort());
   expect(seen,'calendar deep link includes both advancement and attendance')
     .toEqual(source.map(row=>row.id).sort());
   expect(source.filter(row=>row.kind==='予選').length).toBe(12);
   expect(source.filter(row=>row.kind==='参加確認').length).toBe(11);
  }
 }
 // "予選" must never combine Event 6 Round 2's separate cash final.
 await page.goto('/?season=all#calendar?month=2025-09&date=2025-09-28&region=NAW&scope=results');
 const cards=page.locator('.calendar-event').filter({has:page.locator('h3 a',{hasText:'Duos Console Victory Cash Cup'})});
 await expect(cards).toHaveCount(2);
 await expect(cards.filter({hasText:'Event 6 · Round 1 / 予選'})).toHaveCount(1);
 await expect(cards.filter({hasText:'Event 6 · Round 2 / 賞金決勝'})).toHaveCount(1);
});

test('大会カレンダーは掲載日だけから生成し、開催枠を重複集計しない', async ({ page }) => {
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?season=all#calendar?month='+month);
  await expect(page.locator('#page-calendar')).toBeVisible();
  await expect(page.locator('.calendar-month-head h2')).toHaveText(Number(month.slice(0,4))+'年 '+Number(month.slice(5))+'月');
  const unique=new Set(forMonth.map(sessionKey)).size;
  await expect(page.locator('.calendar-month-head small')).toContainText(unique+'開催枠');
  await expect(page.locator('.calendar-month-head small')).toContainText(forMonth.length+'戦績');
  const dates=new Set(forMonth.map(row=>row.date));
  await expect(page.locator('.calendar-day-count')).toHaveCount(dates.size);
  const selected=await page.locator('.calendar-day.is-selected').getAttribute('data-calendar-day');
  await expect(page.locator('.calendar-event')).toHaveCount(new Set(forMonth.filter(row=>row.date===selected).map(sessionKey)).size);
  expect(errors).toEqual([]);
});

test('地域と予選フィルター、日付選択、大会・選手リンクと履歴戻りが使える', async ({ page }) => {
  const source=rows.find(row=>row.kind==='予選'&&row.region==='ME');
  expect(source).toBeTruthy();
  const targetMonth=source.date.slice(0,7);
  await page.goto('/?season=all#calendar?month='+targetMonth);
  await page.locator('#calendar-region').selectOption('ME');
  await page.locator('#calendar-stage').selectOption('予選');
  const matching=rows.filter(row=>row.date.startsWith(targetMonth)&&row.region==='ME'&&stageFor(row).kind==='予選');
  expect(matching.length).toBeGreaterThan(0);
  await expect(page.locator('.calendar-month-head small')).toContainText(new Set(matching.map(sessionKey)).size+'開催枠');
  const date=matching[0].date;
  await page.locator('[data-calendar-day="'+date+'"]').click();
  await expect(page.locator('.calendar-day.is-selected')).toHaveAttribute('data-calendar-day',date);
  await expect(page.locator('.calendar-event')).toHaveCount(new Set(matching.filter(row=>row.date===date).map(sessionKey)).size);
  const link=page.locator('.calendar-event h3 a').first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#page-calendar')).toBeVisible();
  await expect(page.locator('#calendar-region')).toHaveValue('ME');
  await expect(page.locator('#calendar-stage')).toHaveValue('予選');
  await expect(page.locator('.calendar-day.is-selected')).toHaveAttribute('data-calendar-day',date);
  await page.reload();
  await expect(page.locator('#page-calendar')).toBeVisible();
  await expect(page.locator('#calendar-region')).toHaveValue('ME');
  await expect(page.locator('#calendar-stage')).toHaveValue('予選');
  const playerLink=page.locator('.calendar-event-players a').first();
  await expect(playerLink).toBeVisible();
  await playerLink.click();
  await expect(page.locator('#page-profile')).toBeVisible();
});

test('月送りと狭い画面の表示が正常', async ({ page }) => {
  await page.goto('/?season=all#calendar?month='+month);
  const previous=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-2,1));
  const prevMonth=previous.getUTCFullYear()+'-'+String(previous.getUTCMonth()+1).padStart(2,'0');
  await page.getByRole('button',{name:'前の月'}).click();
  await expect(page).toHaveURL(new RegExp('month='+prevMonth));
  await page.getByRole('button',{name:'次の月'}).click();
  await expect(page.locator('.calendar-month-head h2')).toHaveText(Number(month.slice(0,4))+'年 '+Number(month.slice(5))+'月');
  const scrollWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
  const width=await page.evaluate(()=>document.documentElement.clientWidth);
  expect(scrollWidth).toBeLessThanOrEqual(width+2);
  await expect(page.locator('.calendar-day').first()).toBeVisible();
});

test('シーズンを切り替えると対象期間の最新掲載月へ移動する', async ({ page }) => {
  const nextSeason='S43';
  const seasonRows=rows.filter(row=>seasonFor(row,data)===nextSeason);
  if(!seasonRows.length)return;
  const latest=seasonRows.map(row=>row.date.slice(0,7)).sort().at(-1);
  await page.goto('/?season=all#calendar?month=2026-09');
  await page.locator('#season-select').selectOption(nextSeason);
  await expect(page.locator('.calendar-month-head h2')).toHaveText(Number(latest.slice(0,4))+'年 '+Number(latest.slice(5))+'月');
  await expect(page).toHaveURL(new RegExp('season='+nextSeason));
  await expect(page).toHaveURL(new RegExp('month='+latest));
  expect(await page.locator('.calendar-event').count()).toBeGreaterThan(0);
});


test('S43の予定と開催履歴を重複せず表示し、日本時間とEpic公式リンクを確認できる',async({page})=>{
 // Preserve the S43 regression as a season-specific fixture after rollover.
 const previous=JSON.parse(fs.readFileSync(path.join(__dirname,'..','schedule.json'),'utf8'));
 await page.route('**/schedule.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...previous,seasonId:'S43',seasonLabel:'CH7 S5',sessions:previous.sessions.filter(s=>s.seasonId==='S43')})}));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/?season=all#calendar?month=2026-11&date=2026-11-08&region=ME&series=cash-cup&mode=reload-zero-build&stage=予選&scope=scheduled');
 await expect(page.locator('#page-calendar')).toBeVisible();
 await expect(page.locator('#calendar-series')).toHaveValue('cash-cup');
 await expect(page.locator('#calendar-mode')).toHaveValue('reload-zero-build');
 await expect(page.locator('#calendar-stage')).toHaveValue('予選');
 await expect(page.locator('.calendar-day.is-selected')).toHaveAttribute('data-calendar-day','2026-11-08');
 await expect(page.locator('.calendar-upcoming-event')).toHaveCount(1);
 const event=page.locator('.calendar-upcoming-event');
 await expect(event).toContainText('Reload ZB Duos Cash Cup');
 await expect(event).toContainText('日本時間 20:00');
 await expect(event).toHaveAttribute('data-calendar-origin','history');
 await expect(event).toContainText('開催履歴');
 await expect(event.locator('a')).toHaveAttribute('href',/fortnite\.com\/competitive\/events\/S43_ReloadZBDuosCashCup/);
 await expect(page.locator('.calendar-month-head small')).toContainText('予定');
 if(page.viewportSize().width<=640)await expect(page.locator('.calendar-mobile-count').first()).toBeVisible();
  else await expect(page.locator('.calendar-day-upcoming-count').first()).toBeVisible();
 await expect(page.locator('.calendar-note')).toContainText('FNCS Division 1以外のFNCS');
 expect(errors).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
});

test('開催予定のみ・掲載結果のみの表示を切り替えても既存の結果は保持される',async({page})=>{
 await page.goto('/?season=all#calendar?month=2026-11&date=2026-11-10');
 await expect(page.locator('.calendar-upcoming-event').first()).toBeVisible();
 await page.locator('#calendar-scope').selectOption('scheduled');
 await expect(page.locator('#calendar-scope')).toHaveValue('scheduled');
 expect(await page.locator('.calendar-upcoming-event').count()).toBeGreaterThan(0);
 await expect(page.locator('.calendar-event')).toHaveCount(0);
 await expect(page).toHaveURL(/scope=scheduled/);
 await page.locator('#calendar-scope').selectOption('results');
 await expect(page.locator('.calendar-upcoming-event')).toHaveCount(0);
 await expect(page).toHaveURL(/scope=results/);
 await page.locator('#calendar-scope').selectOption('all');
 await expect(page.locator('.calendar-upcoming-event').first()).toBeVisible();
});

test('予定には非Division1 FNCSやASIA開催を混ぜず、S42閲覧中もS43の公式予定が見える',async({page})=>{
 // Exercise the schedule filter with a deterministic snapshot, independent of
 // live archive growth (which intentionally hides already-published windows).
 const date='2026-11-07';
 const fixture=(id,name,region,series,seasonId='S43')=>({id,seasonId,name,eventId:'S43_Test_'+id,region,series,mode:'battle-royale',round:'Event 1 · Round 1',stage:'予選',dateJst:date,timeJst:'12:00',startUtc:date+'T03:00:00Z',url:'https://www.fortnite.com/competitive/events/S43_Test_'+id+'/?region='+region});
 await page.route('**/schedule.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,seasonId:'S43',seasonLabel:'CH7 S5',checkedAt:date,timezone:'Asia/Tokyo',sessions:[
   fixture('calendar-oce-allowed','Trios Cash Cup Battle Royale','OCE','cash-cup'),
   fixture('calendar-me-allowed','FNCS Division 1','ME','fncs'),
   fixture('calendar-fncs-excluded','FNCS Solos Reload Qualifiers','OCE','fncs'),
   fixture('calendar-asia-excluded','Trios Cash Cup Battle Royale','ASIA','cash-cup'),
   fixture('calendar-s42-excluded','Trios Cash Cup Battle Royale','NAW','cash-cup','S42')
 ]})}));
 await page.route('**/calendar-history/2026-11.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,month:'2026-11',sessions:[]})}));
 await page.goto('/?season=S42#calendar?month=2026-11&date=2026-11-07');
 await expect(page.locator('#season-select')).toHaveValue('S42');
 const all=page.locator('.calendar-upcoming-event');
 await expect(all).toHaveCount(2);
 await expect(page.locator('[data-scheduled-id="calendar-oce-allowed"]')).toBeVisible();
 await expect(page.locator('[data-scheduled-id="calendar-me-allowed"]')).toBeVisible();
 for(const id of ['calendar-fncs-excluded','calendar-asia-excluded','calendar-s42-excluded'])await expect(page.locator('[data-scheduled-id="'+id+'"]')).toHaveCount(0);
 for(const el of await all.allTextContents()){
   expect(el).not.toMatch(/FNCS Solos Reload|FNCS Solos Reload Finals|FNCS Solos Reload Qualifiers/);
 }
 await page.locator('#calendar-region').selectOption('OCE');
 await expect(page.locator('#calendar-region')).toHaveValue('OCE');
 const scheduled=page.locator('.calendar-upcoming-event');
 await expect(scheduled).toHaveCount(1);
 for(const txt of await scheduled.allTextContents())expect(txt).toContain('OCE');
 await expect(page.locator('.calendar-note')).toContainText('公式大会ID・開始日時');
});



test('カレンダーの大会名から2026/09/06 ME決勝だけを表示し、他の日・地域・ラウンドを混ぜない',async({page})=>{
  const source=rows.find(row=>row.date==='2026-09-06'&&row.region==='ME'
    &&row.event==='Console Zero Build Solo Victory Cup'&&row.kind==='賞金決勝');
  expect(source,'9/6 ME Console Zero Build Solo VC final is registered').toBeTruthy();
  const tournamentId=tournamentKey(source,data);
  const expected=rows.filter(row=>tournamentKey(row,data)===tournamentId
    &&row.date===source.date&&row.region===source.region
    &&(row.round||'ラウンド未確認')===(source.round||'ラウンド未確認')
    &&(row.kind||'区分未確認')===(source.kind||'区分未確認'));
  expect(expected.length).toBeGreaterThan(0);
  const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
  await page.goto('/?season=all#calendar?month=2026-09&date=2026-09-06');
  // A qualifier and final can share the same date, region and tournament.
  // Select the exact final, not the first matching tournament name.
  const link=page.locator('.calendar-event h3 a[data-open-tournament][data-tournament-date="2026-09-06"][data-tournament-region="ME"][data-tournament-kind="賞金決勝"][data-tournament-round='+JSON.stringify(source.round)+']')
    .filter({hasText:source.event});
  await expect(link).toHaveCount(1);
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href',/\?date=2026-09-06&region=ME&round=/);
  await link.click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await expect(page.locator('.tournament-selected-scope')).toContainText('2026/09/06');
  await expect(page.locator('.tournament-selected-scope')).toContainText('ME');
  await expect(page.locator('.tournament-selected-scope')).toContainText(source.round);
  await expect(page.locator('.tournament-selected-scope')).toContainText(source.kind);
  const displayed=await page.locator('[data-tournament-record]').evaluateAll(els=>els.map(el=>el.getAttribute('data-tournament-record')));
  expect(displayed.slice().sort()).toEqual(expected.map(row=>row.id).sort());
  await expect(page.locator('[data-tournament-session]')).not.toHaveCount(0);
  const sections=page.locator('[data-tournament-session]');
  for(let i=0;i<await sections.count();i++){
    const section=sections.nth(i);
    await expect(section.locator('time')).toHaveAttribute('datetime','2026-09-06');
    await expect(section).toContainText('ME');
  }
  await expect(page.locator('.tournament-detail-summary')).toContainText(expected.length+'件');
  await expect(page.locator('.tournament-show-all')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('大会開催枠の共有URLを開き直しても限定表示を維持し、大会全体へ切り替え・戻る操作が動く',async({page})=>{
  // This scenario loads the full historical archive twice and traverses browser history.
  // Keep all state/count assertions; allow extra time on the shared mobile CI runner.
  test.setTimeout(90_000);
  const source=rows.find(row=>row.date==='2026-09-06'&&row.region==='ME'
    &&row.event==='Console Zero Build Solo Victory Cup'&&row.kind==='賞金決勝');
  expect(source).toBeTruthy();
  const id=tournamentKey(source,data);
  const expectedCount=rows.filter(row=>tournamentKey(row,data)===id&&row.date===source.date
    &&row.region===source.region&&(row.round||'ラウンド未確認')===(source.round||'ラウンド未確認')
    &&row.kind===source.kind).length;
  await page.goto('/?season=all#calendar?month=2026-09&date=2026-09-06',{waitUntil:'domcontentloaded'});
  const link=page.locator('.calendar-event h3 a[data-tournament-date="2026-09-06"][data-tournament-region="ME"][data-tournament-kind="賞金決勝"][data-tournament-round='+JSON.stringify(source.round)+']')
    .filter({hasText:source.event});
  await expect(link).toHaveCount(1);
  await link.click();
  const scopedURL=page.url();
  await expect(page.locator('[data-tournament-record]')).toHaveCount(expectedCount);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('.tournament-selected-scope')).toBeVisible();
  await expect(page.locator('[data-tournament-record]')).toHaveCount(expectedCount);
  await page.locator('.tournament-show-all').click();
  await expect(page).not.toHaveURL(scopedURL);
  await expect(page.locator('.tournament-selected-scope')).toHaveCount(0);
  const fullCount=rows.filter(row=>tournamentKey(row,data)===id).length;
  await expect(page.locator('[data-tournament-record]')).toHaveCount(fullCount);
  expect(fullCount).toBeGreaterThan(expectedCount);
  await page.goBack({waitUntil:'domcontentloaded'});
  await expect(page.locator('.tournament-selected-scope')).toBeVisible();
  await expect(page.locator('[data-tournament-record]')).toHaveCount(expectedCount);
  await page.goBack({waitUntil:'domcontentloaded'});
  await expect(page.locator('#page-calendar')).toBeVisible();
  await expect(page.locator('.calendar-day.is-selected')).toHaveAttribute('data-calendar-day','2026-09-06');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
});

test('存在しない限定開催枠は他の戦績に勝手に置換せず、古い大会URLは従来どおり全件表示',async({page})=>{
  const source=rows.find(row=>row.date==='2026-09-06'&&row.region==='ME'
    &&row.event==='Console Zero Build Solo Victory Cup'&&row.kind==='賞金決勝');
  expect(source).toBeTruthy();
  const id=tournamentKey(source,data);
  const base='/'+ '?season=all#tournament='+encodeURIComponent(id);
  const absent=base+'?'+new URLSearchParams({date:'2026-09-07',region:'ME',round:source.round,kind:'賞金決勝'}).toString();
  await page.goto(absent);
  await expect(page.locator('#page-tournament')).toBeVisible();
  await expect(page.locator('#tournament-detail-content')).toContainText('この開催枠の掲載結果はまだありません');
  await expect(page.locator('[data-tournament-record]')).toHaveCount(0);
  await page.locator('.tournament-show-all').click();
  await expect(page.locator('.tournament-selected-scope')).toHaveCount(0);
  await page.goto(base);
  await expect(page.locator('[data-tournament-record]')).toHaveCount(rows.filter(r=>tournamentKey(r,data)===id).length);
});



test('大会全体のページで開催日を選び、同じ日付の掲載結果・集計だけを表示できる',async({page})=>{
  const id='ch7s4-solo-victory-cup';
  const allRows=rows.filter(row=>tournamentKey(row,data)===id);
  const dates=[...new Set(allRows.map(row=>row.date))].sort();
  const target='2026-09-06';
  const expected=allRows.filter(row=>row.date===target);
  expect(allRows.length).toBeGreaterThan(expected.length);
  expect(expected.length).toBeGreaterThan(0);
  await page.goto('/?season=all#tournament='+id);
  // The all-season tournament detail is hydrated after the route is opened.
  // Under parallel PC/mobile CI jobs, its data can finish loading after the
  // default 5-second locator timeout. Wait for the actual tournament heading
  // before asserting the date navigator instead of treating hydration lag as
  // a missing feature. Keep the final DOM and record-count assertions intact.
  await expect(page.locator('#page-tournament')).toBeVisible({timeout:20000});
  await expect(page.locator('#tournament-title')).toBeVisible({timeout:20000});
  const datePanel=page.locator('.tournament-date-navigator');
  await expect(datePanel).toBeVisible({timeout:15000});
  await expect(datePanel).toContainText('開催日から探す');
  await expect(datePanel.locator('#tournament-date-filter')).toHaveValue('all');
  await expect(datePanel.locator('select option')).toHaveCount(dates.length+1);
  await expect(page.locator('[data-tournament-record]')).toHaveCount(allRows.length);
  await page.locator('#tournament-date-filter').selectOption(target);
  await expect(page).toHaveURL(new RegExp('#tournament='+id+'\\?date='+target+'$'));
  await expect(page.locator('#tournament-date-filter')).toHaveValue(target);
  await expect(page.locator('.tournament-date-current')).toContainText(target.replace(/-/g,'/'));
  await expect(page.locator('.tournament-date-current')).toContainText('この日の全地域・全ラウンド');
  await expect(page.locator('[data-tournament-record]')).toHaveCount(expected.length);
  const rendered=await page.locator('[data-tournament-record]').evaluateAll(els=>els.map(el=>el.getAttribute('data-tournament-record')));
  expect(rendered.slice().sort()).toEqual(expected.map(row=>row.id).sort());
  const displayedDates=await page.locator('.tournament-session-heading time').evaluateAll(els=>els.map(el=>el.dateTime));
  expect(displayedDates.length).toBeGreaterThan(0);
  expect(displayedDates.every(date=>date===target)).toBe(true);
  await expect(page.locator('.tournament-detail-summary')).toContainText(expected.length+'件');
  await expect(page.locator('.tournament-detail-toolbar a[title="このURLをコピーして共有できます"]'))
    .toHaveAttribute('href',new RegExp('\\?date='+target+'$'));
});

test('日付の前後移動・全日程復帰・予選決勝フィルター・履歴戻りが動く',async({page})=>{
  const id='ch7s4-solo-victory-cup',target='2026-09-06';
  const allRows=rows.filter(row=>tournamentKey(row,data)===id);
  const dates=[...new Set(allRows.map(row=>row.date))].sort();
  expect(dates).toContain(target);
  const earlier=dates[dates.indexOf(target)-1],later=dates[dates.indexOf(target)+1];
  expect(earlier).toBeTruthy();
  expect(later).toBeTruthy();
  await page.goto('/?season=all#tournament='+id+'?date='+target);
  await expect(page.locator('.tournament-date-navigator')).toBeVisible();
  await expect(page.locator('#tournament-date-filter')).toHaveValue(target);
  await page.locator('[data-tournament-phase="final"]').click();
  const finals=allRows.filter(row=>row.date===target&&['賞金決勝','Practice決勝','Performance決勝','決勝'].includes(row.kind));
  await expect(page.locator('[data-tournament-record]')).toHaveCount(finals.length);
  await page.locator('[data-tournament-date-nav="'+earlier+'"]').click();
  await expect(page.locator('#tournament-date-filter')).toHaveValue(earlier);
  await expect(page.locator('[data-tournament-record]')).toHaveCount(allRows.filter(row=>row.date===earlier).length);
  await page.locator('[data-tournament-date-nav="'+target+'"]').click();
  await expect(page.locator('#tournament-date-filter')).toHaveValue(target);
  await page.locator('#tournament-date-filter').selectOption('all');
  await expect(page.locator('#tournament-date-filter')).toHaveValue('all');
  await expect(page.locator('[data-tournament-record]')).toHaveCount(allRows.length);
  await expect(page).toHaveURL(new RegExp('#tournament='+id+'$'));
  await page.goBack();
  await expect(page.locator('#tournament-date-filter')).toHaveValue(target);
  await expect(page.locator('[data-tournament-record]')).toHaveCount(allRows.filter(row=>row.date===target).length);
  await page.reload();
  await expect(page.locator('#tournament-date-filter')).toHaveValue(target);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
});

test('カレンダーで選んだ開催枠でも日付選択ができ、日付だけの表示に切替可能',async({page})=>{
  const source=rows.find(row=>row.date==='2026-09-06'&&row.region==='ME'
    &&row.event==='Console Zero Build Solo Victory Cup'&&row.kind==='賞金決勝');
  expect(source).toBeTruthy();
  await page.goto('/?season=all#calendar?month=2026-09&date=2026-09-06');
  await page.locator('.calendar-event h3 a[data-tournament-region="ME"]').filter({hasText:source.event}).first().click();
  await expect(page.locator('.tournament-selected-scope')).toBeVisible();
  await expect(page.locator('#tournament-date-filter')).toHaveValue('2026-09-06');
  await page.locator('#tournament-date-filter').selectOption('all');
  await expect(page.locator('.tournament-selected-scope')).toHaveCount(0);
  await expect(page.locator('#tournament-date-filter')).toHaveValue('all');
  await page.goBack();
  await expect(page.locator('.tournament-selected-scope')).toBeVisible();
  await expect(page.locator('#tournament-date-filter')).toHaveValue('2026-09-06');
});

test('存在しない日付の共有リンクでも他日の結果を混ぜず、日付指定を解除できる',async({page})=>{
  const id='ch7s4-solo-victory-cup',date='2026-12-31';
  await page.goto('/?season=all#tournament='+id+'?date='+date);
  await expect(page.locator('#tournament-date-filter')).toHaveValue(date);
  await expect(page.locator('[data-tournament-record]')).toHaveCount(0);
  await expect(page.locator('.tournament-date-current')).toContainText('2026/12/31');
  await page.locator('#tournament-date-filter').selectOption('all');
  await expect(page.locator('[data-tournament-record]').first()).toBeVisible();
  await expect(page.locator('#tournament-date-filter')).toHaveValue('all');
});

test('同日同大会の報酬・参加確認は1開催枠、別ラウンドだけを残す',async({page})=>{
 const problems=[
  {month:'2025-12',date:'2025-12-21',region:'NAW',name:'$1 Million Unreal Cup',count:1,records:38},
  {month:'2026-08',date:'2026-08-01',region:'ME',name:'Champion Aphrodite FNCS Cup Battle Royale',count:1,records:15},
  {month:'2026-09',date:'2026-09-22',region:'ME',name:'Solo Victory Cup Battle Royale',count:2,records:152}
 ];
 for(const item of problems){
  await page.goto('/?season=all#calendar?month='+item.month+'&date='+item.date+'&region='+item.region+'&scope=results');
  await expect(page.locator('#page-calendar')).toBeVisible();
  const cards=page.locator('.calendar-event').filter({hasText:item.name});
  await expect(cards).toHaveCount(item.count);
  const text=await cards.allTextContents();
  const matching=rows.filter(row=>row.date===item.date&&row.region===item.region&&row.event.includes(item.name));
  expect(matching.length).toBeGreaterThanOrEqual(item.records); // Preserve the known historical baseline.
  if(item.count===1)expect(text.join('')).toContain('掲載済み：'+matching.length+'戦績');
  else{
   expect(text.some(x=>x.includes('Round 1'))).toBe(true);
   expect(text.some(x=>x.includes('Round 2'))).toBe(true);
  }
  const path=cards.first().locator('h3 a');
  await expect(path).toHaveAttribute('href',/date=/);
  await path.click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await expect(page.locator('.tournament-selected-scope')).toContainText(item.region);
  await expect(page.locator('.tournament-selected-scope')).toContainText(item.date.replace(/-/g,'/'));
 }
});
test('大会詳細は未確認Event番号の決勝と確認済み決勝を同枠にまとめる',async({page})=>{
 await page.goto('/?season=all#tournament=ch7s4-solo-victory-cup?date=2026-09-22');
 await expect(page.locator('#page-tournament')).toBeVisible();
 const all=page.locator('.tournament-session').filter({has:page.locator('.tournament-session-heading [data-region="ME"]')});
 // Page may render multiple regions; ME must have only Round 1 and Round 2 for the date.
 const labels=await all.allTextContents();
 expect(labels.filter(s=>s.includes('Event 3')&&s.includes('Round 2')).length).toBe(1);
 expect(labels.join('')).toContain('mell');
});
test('API履歴と掲載済み成績が同じ開催枠なら履歴カードを重複表示しない',async({page})=>{
 await page.goto('/?season=all#calendar?month=2026-09&date=2026-09-05&region=OCE&scope=all');
 await expect(page.locator('#page-calendar')).toBeVisible();
 const records=page.locator('.calendar-event').filter({hasText:'Solo Victory Cup Battle Royale'});
 await expect(records).toHaveCount(2);
 const history=page.locator('.calendar-upcoming-event').filter({hasText:'Solo Victory Cup Battle Royale'});
 await expect(history).toHaveCount(0);
 const txt=await records.allTextContents();
 expect(txt.some(x=>x.includes('Round 1'))).toBe(true);
 expect(txt.some(x=>x.includes('Round 2'))).toBe(true);
});

test('手動追加した参加者がスキン・FNCS決勝の既存開催枠と合流する',async({page})=>{
 const pairs=[
  {date:'2026-09-25',region:'NAW',name:'Madison Beer Icon Cup',expected:8},
  {date:'2026-03-29',region:'ME',name:'FNCS Division 1',expected:2},
  {date:'2026-08-01',region:'ME',name:'Champion Aphrodite FNCS Cup',expected:17}
 ];
 for(const event of pairs){
  await page.goto('/?season=all#calendar?month='+event.date.slice(0,7)+'&date='+event.date+'&region='+event.region+'&scope=results');
  await expect(page.locator('#page-calendar')).toBeVisible();
  const card=page.locator('.calendar-event').filter({hasText:event.name});
  await expect(card).toHaveCount(1);
  const matching=rows.filter(row=>row.date===event.date&&row.region===event.region&&row.event.includes(event.name));
  expect(matching.length).toBeGreaterThanOrEqual(event.expected);
  await expect(card).toContainText('掲載済み：'+matching.length+'戦績');
  await card.locator('h3 a').click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await expect(page.locator('.tournament-result')).toHaveCount(matching.length);
 }
});

test('Scott Pilgrim Zero Build reward and attendance share the same NAC session',async({page})=>{
 const source=rows.filter(r=>r.tournamentId==='ch7s5-scott-pilgrim-cup-zero-build'&&r.region==='NAC'&&r.date==='2026-11-26');
 expect(source.some(r=>r.kind==='参加確認')).toBeTruthy();
 expect(source.some(r=>r.kind==='スキン大会')).toBeTruthy();
 expect(new Set(source.map(sessionKey)).size).toBe(1);
 await page.goto('/?season=S43#tournament=ch7s5-scott-pilgrim-cup-zero-build');
 const section=page.locator('.tournament-session').filter({has:page.locator('.tournament-session-heading [data-region="NAC"]')});
 await expect(section).toHaveCount(1);
 await expect(section.locator('[data-tournament-record]')).toHaveCount(source.length);
 await expect(section).toContainText('参加確認');await expect(section).toContainText('スキン大会');
});


test('legacy verified dates appear in historical-only mode without invented start times',async({page})=>{
 const response=await page.request.get('/calendar-history-legacy.json');
 expect(response.status(),'public historical calendar JSON must be served').toBe(200);
 const legacy=await response.json();
 expect(legacy.sessions.some(e=>e.dateJst==='2022-06-30'&&e.region==='ME')).toBe(true);
 await page.goto('/?season=all#calendar?month=2022-06&date=2022-06-30&region=ME&scope=scheduled');
 const card=page.locator('[data-scheduled-id="epicgames_S21_SoloCashCup_ME/S21_SoloCashCup_ME_Event1_Round2"]');
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('開始時刻未確認');
 await expect(card).toContainText('大会結果・出典');
 await expect(page.locator('select[data-calendar-filter="month"] option[value="2022-06"]')).toHaveCount(1);
 await page.goto('/?season=all#calendar?month=2023-09&date=2023-09-18&region=ME&scope=scheduled');
 const exact=page.locator('[data-scheduled-id="epicgames_S26_DuosZBVictoryCashCup_ME/S26_DuosZBVictoryCashCup_Event2Round2_ME"]');
 await expect(exact).toHaveCount(1);
 await expect(exact).toContainText('日本時間 00:00 開始');
});

 test('S44 NAE schedule remains separate from NAC and is visible in the calendar',async({page})=>{
 const schedule=JSON.parse(fs.readFileSync(path.join(__dirname,'..','schedule.json'),'utf8'));
 const session=schedule.sessions.find(s=>s.seasonId==='S44'&&s.region==='NAE'&&s.eventId==='S44_PerformanceEvaluationTrios'&&s.stage==='予選');
 expect(session).toBeTruthy();
 await page.goto('/?season=all#calendar?month='+session.dateJst.slice(0,7)+'&date='+session.dateJst+'&region=NAE&scope=scheduled');
 const card=page.locator('[data-scheduled-id="'+session.id+'"]');
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('NAE');
 await expect(card).toContainText('日本時間 '+session.timeJst);
 await page.locator('#calendar-region').selectOption('NAC');
 await expect(card).toHaveCount(0);
 });

test('2024 exact Solo Victory Round1 attendance and qualifiers share one calendar slot without promoting results',async({page})=>{
 const eligible=rows.filter(r=>r.date==='2024-06-18'&&r.region==='NAC'&&r.tournamentId==='ch5s3-solo-victory-cup'&&r.source.includes('Event3Round1_NAC'));
 expect(eligible.some(r=>r.kind==='参加確認')).toBeTruthy();
 expect(eligible.some(r=>r.kind==='予選')).toBeTruthy();
 expect(new Set(eligible.map(sessionKey)).size).toBe(1);
 await page.goto('/?season=all#calendar?month=2024-06&date=2024-06-18&region=NAC&mode=battle-royale&scope=results');
 const card=page.locator('.calendar-event').filter({hasText:'Solo Victory Cup Battle Royale'}).filter({hasText:'Round 1'});
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('Event 3 · Round 1 / 予選');
 await card.locator('h3 a').click();
 await expect(page.locator('#page-tournament')).toBeVisible();
 await expect(page.locator('[data-tournament-record]')).toHaveCount(eligible.length);
 expect(eligible.filter(r=>r.kind==='参加確認').every(r=>r.prize===0&&r.rank>5000)).toBe(true);
});
test('Solo Series Finals calendar has Day1 and Day2 dates, cumulative cash only at Day2',async({page})=>{
 await page.goto('/?season=all#calendar?month=2026-01&date=2026-01-25&region=ME&scope=scheduled');
 const d1=page.locator('[data-scheduled-id="epicgames_S39_SoloSeriesCupFinal_ME/S39_SoloSeriesCupFinal_Day1_ME"]');
 await expect(d1).toHaveCount(1);
 await expect(d1).toContainText('Day 1 Finals');
 await expect(d1).toContainText('1回だけ集計');
 await page.goto('/?season=all#calendar?month=2026-01&date=2026-01-26&region=ME&scope=scheduled');
 const d2=page.locator('[data-scheduled-id="epicgames_S39_SoloSeriesCupFinal_ME/S39_SoloSeriesCupFinal_Day2_ME"]');
 await expect(d2).toHaveCount(1);
 await expect(d2).toContainText('Day 2 Finals');
 // Existing NAW cumulative result is already in the canonical archive.
 await page.goto('/?season=all#calendar?month=2026-01&date=2026-01-26&region=NAW&scope=all');
 const cumulative=page.locator('.calendar-event').filter({hasText:'Solo Series Finals'}).filter({hasText:'Day 1–2 Finals'});
 await expect(cumulative).toHaveCount(1);
 await expect(cumulative).toContainText('賞金は1回のみ集計');
 await expect(page.locator('[data-scheduled-id="epicgames_S39_SoloSeriesCupFinal_NAW/S39_SoloSeriesCupFinal_Day2_NAW"]')).toHaveCount(0);
});

test('official event art previews deduplicate regions, preserve day details and fall back safely',async({page})=>{
  const date='2026-12-07';
  const fixture=(region,eventId,name)=>({id:eventId+'-'+region,seasonId:'S44',eventId,name,region,series:'ranked-cup',mode:'battle-royale',round:'Event 1 · Round 1',stage:'単一ラウンド',startUtc:date+'T09:00:00Z',dateJst:date,timeJst:'18:00',url:'https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region});
  const sessions=[fixture('ME','S44_RankedCupSolo','Solo Ranked Cup Battle Royale'),fixture('EU','S44_RankedCupSolo','Solo Ranked Cup Battle Royale'),fixture('ME','S44_UnknownFixture','Unknown fixture'),{...fixture('ME','S44_RankedCupSolo','Solo Ranked Cup Battle Royale'),id:'duplicate-same-event'}];
  await page.route('**/schedule.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,seasonId:'S44',seasonLabel:'CH8 S1',checkedAt:date,timezone:'Asia/Tokyo',sessions})}));
  await page.route('**/calendar-history/2026-12.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,month:'2026-12',sessions:[]})}));
  // Exercise the real enabled production policy, not an opt-in fixture.
  await page.route('https://cdn2.unrealengine.com/**',route=>route.abort());
  await page.goto('/?season=all#calendar?month=2026-12&date='+date+'&scope=scheduled');
  const day=page.locator('[data-calendar-day="'+date+'"]');
  const preview=day.locator('[data-calendar-preview-event="S44_RankedCupSolo"]');
  await expect(preview).toHaveCount(1);
  await expect(preview.locator('img')).toHaveAttribute('src',/^https:\/\/cdn2\.unrealengine\.com\//);
  await expect(preview.locator('img')).toHaveAttribute('loading','lazy');
  await expect(preview.locator('img')).toHaveCSS('object-fit','contain');
  await expect(preview.locator('.calendar-preview-name')).toContainText('Solo Ranked Cup Battle Royale');
  await expect(day.locator('[data-calendar-preview-event="S44_UnknownFixture"]')).toHaveCount(1);
  await expect(day.locator('[data-calendar-preview-event="S44_UnknownFixture"] img')).toHaveCount(0);
  await expect(day.locator('[data-calendar-preview-event="S44_UnknownFixture"]')).toContainText('Unknown fixture');
  await day.click();
  await expect(page.locator('.calendar-upcoming-event')).toHaveCount(3);
  await expect(page.locator('.calendar-upcoming-event h3').filter({hasText:'Solo Ranked Cup Battle Royale'})).toHaveCount(2);
  await expect(page.locator('.calendar-upcoming-event h3').filter({hasText:'Unknown fixture'})).toBeVisible();
  await expect(page.locator('.calendar-art-credit')).toHaveCount(2);
  await expect(page.locator('.calendar-art-credit a').first()).toHaveAttribute('href',/^https:\/\/www\.fortnite\.com\/competitive\/events\/S44_RankedCupSolo\/\?region=(ME|EU)$/);
  await expect(page.locator('.calendar-upcoming-event').filter({hasText:'Solo Ranked Cup Battle Royale'}).first().locator('a[href*="fortnite.com/competitive/events/"]')).toHaveCount(1);
  await expect(day.locator('.calendar-mobile-total')).toHaveText('3');
  await expect(day.locator('.calendar-mobile-dots .is-upcoming')).toHaveCount(1);
  if(page.viewportSize().width<=640){
    await expect(day.locator('.calendar-mobile-count')).toBeVisible();
    await expect(day.locator('.calendar-previews')).toBeHidden();
    const rect=await day.boundingBox();
    expect(rect.height).toBeLessThanOrEqual(Math.max(44,rect.width)+3);
  }else{
    await expect(day.locator('.calendar-previews')).toBeVisible();
    await expect(day.locator('.calendar-mobile-count')).toBeHidden();
  }
  expect(await page.locator('.calendar-detail-panel').evaluate(el=>el.compareDocumentPosition(document.querySelector('.calendar-art-legal'))&Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
});

test('official artwork global takedown prevents requests and the required disclaimer remains visible',async({page})=>{
  let imageRequests=0;
  await page.route('**/calendar-art-policy.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:'window.AOTCalendarArtPolicy={enabled:false,blockedEventIds:[]};'}));
  await page.route('https://cdn2.unrealengine.com/**',route=>{imageRequests++;return route.abort()});
  await page.goto('/?season=all#calendar?month=2026-12&date=2026-12-07&scope=scheduled');
  await expect(page.locator('.calendar-art-legal')).toContainText('公式大会画像は利用条件の確認が完了するまで表示を停止しています');
  await expect(page.locator('.calendar-art-legal .aot-legal-disclaimer')).toHaveText("使用されている素材の一部は、Epic Games, Inc. の商標ならびに著作物です。Epicは無断転用を禁じます。本素材はEpicの公式素材ではなく、Epicにより承認されていません。");
  await expect(page.locator('footer.footer .aot-legal-disclaimer')).toHaveText("使用されている素材の一部は、Epic Games, Inc. の商標ならびに著作物です。Epicは無断転用を禁じます。本素材はEpicの公式素材ではなく、Epicにより承認されていません。");
  await expect(page.locator('.calendar-art-legal a[href*="fan-art-policy"]')).toBeVisible();
  await expect(page.locator('.calendar-official-art')).toHaveCount(0);
  expect(imageRequests).toBe(0);
});

test('Tracker www and Round_2 identify final participation without changing raw awards',()=>{
 const id='ch7s4-solo-victory-cup',root='https://www.fortnitetracker.com/events/epicgames_S42_SoloVictoryCup_NAW?window=S42_SoloVictoryCup_Event2_';
 const label='Event 2 · Round 2 / 参加確認';
 for(const round of ['Round2_NAW','Round_2_NAW']){
   expect(stageLogic.canonicalTournamentKind('参加確認',id,label,root+round)).toBe('賞金決勝');
   expect(stageLogic.canonicalTournamentRound(label,'参加確認',id,'2026-09-06','NAW',root+round)).toBe('Event 2 · Round 2 / 賞金決勝');
 }
 expect(stageLogic.canonicalTournamentKind('参加確認',id,label,root+'Round_1_NAW')).not.toBe('賞金決勝');
 expect(stageLogic.canonicalTournamentKind('参加確認',id,label,(root+'Round_2_NAW').replace('www.fortnitetracker.com','example.com'))).not.toBe('賞金決勝');
});

test('historic season calendar defaults to the latest published month in its selected scope',async({page})=>{
 const selected='S42',latest=rows.filter(r=>seasonFor(r,data)===selected).map(r=>r.date.slice(0,7)).sort().at(-1);
 expect(latest).toBeTruthy();
 await page.goto('/?season='+selected+'#calendar');
 await expect(page.locator('#season-select')).toHaveValue(selected);
 await expect(page.locator('.calendar-month-head h2')).toHaveText(Number(latest.slice(0,4))+'年 '+Number(latest.slice(5))+'月');
});

 test('S44 owner-provided wide artwork has exact event mappings, provenance and opt-out',async({page,request})=>{
 const entries=[
  {
    "id": "S44_TriosPRCup",
    "label": "Battle Royale PR Cup",
    "path": "assets/calendar/s44-battle-royale-pr-cup.jpg",
    "bytes": 214177
  },
  {
    "id": "S44_ReloadDuosPRCup",
    "label": "Reload PR Cup",
    "path": "assets/calendar/s44-reload-pr-cup.jpg",
    "bytes": 178707
  },
  {
    "id": "S44_ReloadZBDuosPRCup",
    "label": "Reload Zero Build PR Cup",
    "path": "assets/calendar/s44-reload-zero-build-pr-cup.jpg",
    "bytes": 179476
  },
  {
    "id": "S44_ArenasCircuit",
    "label": "Arenas Circuit",
    "path": "assets/calendar/s44-arenas-circuit.jpg",
    "bytes": 154304
  }
];
 const date='2027-01-05';
 const sessions=entries.map((e,i)=>({id:'wide-art-'+i,seasonId:'S44',eventId:e.id,name:e.label,region:'EU',series:i===3?'arenas-circuit':'pr-cup',mode:['battle-royale','reload','reload-zero-build','arenas-boxfights'][i],round:i===3?'Circuit 1 · Qualifier 1':'Event 1',stage:i===3?'予選':'単一ラウンド',startUtc:date+'T09:00:00Z',dateJst:date,timeJst:'18:00',url:'https://www.fortnite.com/competitive/events/'+e.id+'/?region=EU'}));
 await page.route('**/schedule.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,seasonId:'S44',seasonLabel:'CH8 S1',checkedAt:'2026-12-16',timezone:'Asia/Tokyo',sessions})}));
 await page.route('**/calendar-history/2027-01.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({version:1,month:'2027-01',sessions:[]})}));
 const url='/?season=all#calendar?month=2027-01&date='+date+'&scope=scheduled';
 await page.goto(url);
 await expect(page.locator('.calendar-upcoming-event')).toHaveCount(4);
 for(const e of entries){
   const card=page.locator('[data-calendar-event-id="'+e.id+'"]');
   await expect(card).toHaveCount(1);
   await expect(card.locator('h3')).toHaveText(e.label);
   const img=card.locator('img.calendar-official-art.is-wide');
   await expect(img).toHaveAttribute('src','./'+e.path);
   await expect(img).toHaveAttribute('width','1920');
   await expect(img).toHaveAttribute('height','1080');
   await expect(img).toHaveCSS('aspect-ratio','16 / 9');
   await expect(card.locator('.calendar-art-credit')).toContainText('公式原本未照合');
   await expect(card.locator('.calendar-art-credit a')).toHaveAttribute('href','https://www.fortnite.com/competitive/events/'+e.id+'/?region=EU');
   const response=await request.get('/'+e.path);
   expect(response.ok()).toBe(true);
   expect(response.headers()['content-type']).toBe('image/jpeg');
   expect((await response.body()).length).toBe(e.bytes);
   await img.scrollIntoViewIfNeeded();
   await expect.poll(()=>img.evaluate(el=>el.naturalWidth)).toBe(1920);
 }
 await expect(page.locator('[data-calendar-day="'+date+'"] .calendar-preview img.is-wide')).toHaveCount(3);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
 // Existing policy gate, including per-event takedown and missing opt-in.
 await page.route('**/calendar-art-policy.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:'window.AOTCalendarArtPolicy={enabled:true,blockedEventIds:["S44_TriosPRCup"],allowedProvidedEventIds:["S44_TriosPRCup","S44_ReloadDuosPRCup"]};'}));
 await page.reload();
 await expect(page.locator('.calendar-upcoming-event')).toHaveCount(4);
 await expect(page.locator('.calendar-upcoming-event img.is-wide')).toHaveCount(1);
 await expect(page.locator('[data-calendar-event-id="S44_ReloadDuosPRCup"] img.is-wide')).toHaveCount(1);
 });
