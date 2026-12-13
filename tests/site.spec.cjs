'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const { loadData, validateData, summarize, roster, personalCents, seasonFor, tournamentFor, tournamentKey } = require('../scripts/data-checks.cjs');
const { seasonCheckGroups } = require('./season-check-groups.cjs');
const data = loadData(path.join(__dirname, '..')).data;
const rows = data.results;
const {display:unifiedRows}=require('./unified-display-fixture.cjs');
const money = value => '$' + value.toLocaleString('ja-JP');
const totalFor = name => rows.filter(row => roster(row).includes(name)).reduce((sum, row) => sum + personalCents(row), 0) / 100;
// Collect every page through the real browser event handler, not just page 1.
const resultIDs = page => page.evaluate(() => {
  const total=Number(document.querySelector('#result-count').textContent.replace(/[^0-9]/g,''));
  const perPage=50;
  const pages=Math.max(1,Math.ceil(total/perPage));
  const ids=[];
  for(let pageNumber=1;pageNumber<=pages;pageNumber++){
    if(pageNumber>1){
      const button=document.querySelector('#result-pagination-top [data-archive-page="'+pageNumber+'"]');
      if(!button)throw new Error('Pagination button missing for page '+pageNumber);
      button.click();
    }
    const pageIds=[...document.querySelectorAll('#result-table .archive-row[data-result-id]')].map(row=>row.dataset.resultId);
    const expectedLength=Math.min(perPage,Math.max(0,total-(pageNumber-1)*perPage));
    if(pageIds.length!==expectedLength)throw new Error('Unexpected archive page size on page '+pageNumber+': '+pageIds.length+'/'+expectedLength);
    ids.push(...pageIds);
  }
  const first=document.querySelector('#result-pagination-top [data-archive-page="1"]');
  if(first)first.click();
  if(ids.length!==total||new Set(ids).size!==total)throw new Error('Incomplete or duplicate archive results: '+ids.length+'/'+total);
  return ids;
});
const historyIDs = page => page.locator('#page-profile .profile-history-row').evaluateAll(elements => elements.map(e => e.dataset.resultId));

test.beforeAll(() => expect(validateData(data).errors, 'ブラウザーテストの前提となるJSON検証').toEqual([]));
test.beforeEach(async ({ page }) => {
  await page.goto('/?season=all#home');
  await expect(page.locator('#stat-results')).toHaveText(String(rows.length));
});

test('ダッシュボード・全賞金ランキングをJSONの独立集計と照合する', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const report = summarize(data);
  await expect(page.locator('#stat-players')).toHaveText(String(report.players));
  await expect(page.locator('#stat-regions')).toHaveText(String(report.regions));
  await expect(page.locator('#home-earnings-sum')).toHaveText(money(report.total));
  await page.getByRole('button', { name: 'プレイヤー名鑑', exact: true }).click();
  await expect(page.locator('#player-earnings-sum')).toHaveText(money(report.total));
  while (await page.locator('#ranking-more').isVisible()) await page.locator('#ranking-more').click();
  const ranking = await page.locator('#player-earnings-leaders .earner').evaluateAll(elements => elements.map(e => ({ name: e.dataset.openProfile, amount: e.querySelector('.amount').textContent, events: Number(e.textContent.match(/賞金獲得 (\d+)件/)[1]) })));
  expect(ranking).toEqual(report.ranking.map(p => ({ name: p.name, amount: money(p.total), events: p.events })));
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('遠征結果の検索・複合フィルター・詳細・CSVが同じ戦績を表示する', async ({ page }) => {
  test.slow(); // Preserve exhaustive comparisons as the published archive grows.
  await page.getByRole('button', { name: '遠征結果', exact: true }).click();
  await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧');
  expect((await resultIDs(page)).sort()).toEqual(unifiedRows.map(r => r.id).sort());
  const sample = rows.find(r => r.verified && r.prize > 0) || rows[0];
  const search = roster(sample)[0];
  await page.locator('#search-results').fill(search);
  await page.locator('#region-filter').selectOption(sample.region);
  await page.locator('#stage-filter').selectOption(sample.kind);
  const expected = unifiedRows.filter(r => r.region === sample.region && r.kind === sample.kind && [r.player, ...roster(r), ...roster(r).flatMap(name=>data.players.confirmedAliases[name]||[]), r.playerRaw, r.event, r.region, r.round, r.note].some(x => String(x || '').toLowerCase().includes(search.toLowerCase())));
  await expect(page.locator('#result-count')).toHaveText(expected.length.toLocaleString('ja-JP') + '件');
  expect((await resultIDs(page)).sort()).toEqual(expected.map(r => r.id).sort());
  // Participation shortcuts can also contain <details> before the results list.
  // Open the result card itself, not an unrelated participation summary.
  await page.locator('#result-table .archive-row .result-details > summary').first().click();
  await expect(page.locator('#result-table .archive-row .result-details[open] [data-detail="source"] a').first()).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export-csv').click();
  const download = await downloadPromise;
  const csv = await fs.readFile(await download.path(), 'utf8');
  expect(csv).toContain('chapter,season,seasonId');
  for (const row of expected) expect(csv).toContain('"' + row.source.replace(/"/g, '""') + '"');
  // Each date starts a CSV row; quoted notes may contain arbitrary newlines.
  expect((csv.match(/(?:^|\r\n)"\d{4}-\d{2}-\d{2}",/g) || []).length).toBe(expected.length);
  await page.locator('#prize-only').check();
  expect((await resultIDs(page)).sort()).toEqual(expected.filter(r => r.verified && r.prize > 0).map(r => r.id).sort());
});

test('プロフィール・地域グラフ・別名義・同名別人・共有URLを確認する', async ({ page }) => {
  test.slow(); // Visit multiple real profiles and compare their complete published histories.
  const report = summarize(data), name = report.ranking[0]?.name || roster(rows[0])[0];
  await page.goto('/?season=all#player=' + encodeURIComponent(name));
  await expect(page.locator('#profile-title')).toHaveText(name);
  await expect(page.locator('[data-profile="total"]')).toHaveText(money(totalFor(name)));
  await expect(page.locator('[data-profile="lifetime-total"]')).toHaveText(money(totalFor(name)));
  const expected = rows.filter(r => roster(r).includes(name));
  expect((await historyIDs(page)).sort()).toEqual(expected.map(r => r.id).sort());
  for (const region of ['ME', 'EU', 'NAC', 'NAW', 'OCE', 'BR']) {
    const regional = expected.filter(r => r.region === region);
    await expect(page.locator(`[data-profile-region="${region}"] [data-region-stat="count"]`)).toHaveText(regional.length.toLocaleString('ja-JP') + '件');
    await expect(page.locator(`[data-profile-region="${region}"] [data-region-stat="prize"]`)).toHaveText(money(regional.reduce((sum, r) => sum + personalCents(r), 0) / 100));
  }
  await page.reload(); await expect(page.locator('#profile-title')).toHaveText(name);
  for (const distinct of ['p1ng', 'RGN p1ng']) if (rows.some(r => roster(r).includes(distinct))) {
    await page.goto('/?season=all#player=' + encodeURIComponent(distinct));
    await expect(page.locator('#profile-title')).toHaveText(distinct);
    expect((await historyIDs(page)).sort()).toEqual(rows.filter(r => roster(r).includes(distinct)).map(r => r.id).sort());
  }
  const alias = Object.entries(data.players.confirmedAliases).find(([, aliases]) => aliases.length);
  if (alias) {
    await page.getByRole('button', { name: 'プレイヤー名鑑', exact: true }).click();
    await page.locator('#search-players').fill(alias[1][0]);
    await expect(page.locator('#all-players [data-open-profile]').filter({ hasText: alias[0] }).first()).toBeVisible();
  }
});

// Split the growing catalog's expensive facet checks from actual link
// navigation. Every observed mode and the original deep-link record set
// are still independently checked on both PC and mobile.
const tournamentModeCases=[...new Set(unifiedRows.map(r=>tournamentFor(r,data)?.mode||'unknown'))];
const tournamentIds=[...new Set(unifiedRows.map(r=>tournamentKey(r,data)))];
async function openTournamentCatalogForTest(page){
  if(page.viewportSize().width<=640)await page.locator('#nav-more').click();
  await page.getByRole('button',{name:'大会を探す',exact:true}).click();
  await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧',{timeout:20000});
  await expect(page.locator('#tournament-count')).toHaveText(tournamentIds.length.toLocaleString('ja-JP')+'大会 · '+unifiedRows.length.toLocaleString('ja-JP')+'戦績');
}
for(let start=0;start<tournamentModeCases.length;start+=3){
  const group=tournamentModeCases.slice(start,start+3);
  test('大会タグ検索をデータから照合する ('+group.join(', ')+')',async({page})=>{
    test.setTimeout(180_000);
    await openTournamentCatalogForTest(page);
    const advanced=page.locator('#tournament-advanced-filters');
    await expect(advanced).not.toHaveAttribute('open','');
    await advanced.locator('summary').click();
    await expect(page.locator('#tournament-mode')).toBeVisible();
    for(const mode of group){
      await page.locator('#tournament-mode').selectOption(mode);
      const matching=unifiedRows.filter(r=>(tournamentFor(r,data)?.mode||'unknown')===mode);
      await expect(page.locator('#tournament-count')).toHaveText(new Set(matching.map(r=>tournamentKey(r,data))).size.toLocaleString('ja-JP')+'大会 · '+matching.length.toLocaleString('ja-JP')+'戦績');
    }
    await page.locator('#tournament-mode').selectOption('all');
    await expect(page.locator('#tournament-count')).toHaveText(tournamentIds.length.toLocaleString('ja-JP')+'大会 · '+unifiedRows.length.toLocaleString('ja-JP')+'戦績');
  });
}
test('大会URLをデータから照合する（実リンク・再読み込み）',async({page})=>{
  test.setTimeout(180_000);
  await openTournamentCatalogForTest(page);
  // Exercise the real incremental-render control, not hidden DOM or forced clicks.
  const cards=page.locator('#tournament-list [data-tournament-id]');
  const more=page.locator('#tournament-more');
  const status=page.locator('#tournament-list-status');
  const total=tournamentIds.length;
  let shown=Math.min(30,total);
  await expect(cards).toHaveCount(shown);
  await expect(status).toHaveText('全'+total.toLocaleString('ja-JP')+'大会中 '+shown.toLocaleString('ja-JP')+'大会を表示');
  while(shown<total){
    await expect(more).toBeVisible();
    await more.click();
    shown=Math.min(shown+30,total);
    await expect(cards).toHaveCount(shown);
    await expect(status).toHaveText('全'+total.toLocaleString('ja-JP')+'大会中 '+shown.toLocaleString('ja-JP')+'大会を表示');
  }
  await expect(more).toBeHidden();
  const allIds=await cards.evaluateAll(es=>es.map(e=>e.dataset.tournamentId));
  expect(allIds.sort()).toEqual([...tournamentIds].sort());
  const id=tournamentIds[0];
  const link=page.locator('[data-open-tournament="'+id+'"]');
  await expect(link).toHaveAttribute('href','#tournament='+encodeURIComponent(id));
  await link.click();
  await page.reload();
  const expectedIds=unifiedRows.filter(r=>tournamentKey(r,data)===id).map(r=>r.id).sort();
  await expect(page.locator('#page-tournament')).toBeVisible();
  const rendered=page.locator('#page-tournament [data-tournament-record]');
  await expect(rendered).toHaveCount(expectedIds.length,{timeout:20_000});
  expect((await rendered.evaluateAll(es=>es.map(e=>e.dataset.tournamentRecord))).sort()).toEqual(expectedIds);
});

// Check every season (including unknown and all) exactly once, but split
// the long browser loop into independent short tests to isolate regressions.
const seasonChecks=seasonCheckGroups(rows.map(row=>seasonFor(row,data)),4);
seasonChecks.forEach((group,index)=>{
  test('シーズン切り替え時の件数・個人賞金を照合する ('+(index+1)+'/'+seasonChecks.length+': '+group.join(', ')+')',async ({page},testInfo)=>{
    test.slow(); // Up to four real season loads plus the full-archive setup; allow 135s, retain all assertions.
    // Each group gets its own browser and timeout, without skipping seasons.
    // The global beforeEach already opens all-seasons dashboard.
    await expect(page.locator('#page-home')).toBeVisible();
    const errors=[];
    page.on('pageerror',error=>errors.push('pageerror: '+error.message));
    page.on('console',message=>{
      if(message.type()==='error')errors.push('console: '+message.text());
    });
    page.on('requestfailed',request=>{
      if(request.url().includes('/season-data/'))
        errors.push('shard request failed: '+request.url()+' '+(request.failure()?.errorText||'unknown'));
    });
    for(const season of group){
      await test.step('シーズン '+season+' — 掲載件数・確認済み個人賞金',async()=>{
        const expected=summarize(data,season);
        try{
          await page.locator('#season-select').selectOption(season);
          // selectOption only signals input/change; it does not wait for the
          // async shard load. The site updates the URL after committing it.
          await expect.poll(()=>new URL(page.url()).searchParams.get('season'),
            {message:'シーズン '+season+' のURLが更新されない'}).toBe(season);
          await expect(page.locator('#stat-results'),'シーズン '+season+' の戦績件数')
            .toHaveText(String(expected.records));
          await expect(page.locator('#home-earnings-sum'),'シーズン '+season+' の確認済み個人賞金')
            .toHaveText(money(expected.total));
          expect(errors,'シーズン '+season+' までに発生したブラウザーエラー').toEqual([]);
        }catch(error){
          const read=async selector=>page.locator(selector).first().textContent().catch(()=>null);
          const diagnostics={
            season,group:index+1,groupCount:seasonChecks.length,expected,
            selected:await page.locator('#season-select').inputValue().catch(()=>null),
            actualResults:await read('#stat-results'),
            actualPrize:await read('#home-earnings-sum'),
            url:page.url(),
            browserErrors:errors.slice(-20),
            error:String(error?.message||error)
          };
          await testInfo.attach('season-'+season+'-failure.json',{
            body:JSON.stringify(diagnostics,null,2),contentType:'application/json'
          });
          throw error;
        }
      });
    }
  });
});

test('主要画面で横はみ出しと閲覧者向け編集機能の復活がない', async ({ page }) => {
  test.slow(); // Render all data-heavy views before checking layout and read-only controls.
  for (const button of ['ダッシュボード', '遠征結果', 'プレイヤー名鑑', '大会を探す', '大会カレンダー', '参照ソース']) {
    if(page.viewportSize().width<=640 && ['大会を探す','大会カレンダー','参照ソース'].includes(button))await page.locator('#nav-more').click();
    await page.getByRole('button', { name: button, exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), button + 'の横はみ出し').toBe(true);
    await expect(page.locator('input[type="file"], form, [contenteditable="true"], [data-add], [data-delete]')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  }
});

test('低いPC・タブレット画面ではメニューだけが縦スクロールし、参照ソースまで到達できる', async ({ page }) => {
  for(const {width,height} of [{width:1440,height:520},{width:800,height:325}]){
    await page.setViewportSize({width,height});
    const nav=page.locator('.sidebar .nav');
    const before=await nav.evaluate(element=>{
      const brand=document.querySelector('.sidebar .brand').getBoundingClientRect();
      return {
        overflow:getComputedStyle(element).overflowY,
        scrollHeight:element.scrollHeight,
        clientHeight:element.clientHeight,
        brandTop:brand.top,
        brandVisible:brand.bottom>0
      };
    });
    expect(before.overflow,'PC/タブレットではメニュー内スクロール').toBe('auto');
    expect(before.scrollHeight,'メニューが収まらない短い画面').toBeGreaterThan(before.clientHeight);
    expect(before.brandVisible,'ロゴが上部に残る').toBe(true);
    await nav.evaluate(element=>{element.scrollTop=element.scrollHeight;});
    const scrollTop=await nav.evaluate(element=>element.scrollTop);
    expect(scrollTop,'下までスクロール可能').toBeGreaterThan(0);
    const afterBrand=await page.locator('.sidebar .brand').evaluate(element=>element.getBoundingClientRect().top);
    expect(afterBrand).toBeCloseTo(before.brandTop,0);
    await page.getByRole('button',{name:'参照ソース',exact:true}).click();
    await expect(page.locator('#page-about')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
  }
  await page.setViewportSize({width:390,height:700});
  const mobile=await page.locator('.sidebar .nav').evaluate(element=>({
    x:getComputedStyle(element).overflowX,
    y:getComputedStyle(element).overflowY
  }));
  expect(mobile.x,'スマホでは横スクロール不要').toBe('visible');
  expect(mobile.y).not.toBe('auto');
  await page.getByRole('button',{name:'ダッシュボード',exact:true}).click();
  await expect(page.locator('#page-home')).toBeVisible();
  if(page.viewportSize().width<=640)await page.locator('#nav-more').click();
  await page.getByRole('button',{name:'参照ソース',exact:true}).click();
  await expect(page.locator('#page-about')).toBeVisible();
});

test('JSON読み込み失敗を画面上で通知し、正常表示に見せかけない', async ({ page }) => {
  await page.route('**/season-data/manifest.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{broken-json' }));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('サイトデータを読み込めませんでした');
});


test('更新履歴と新着登録がPC・スマホで閲覧できる', async ({ page }) => {
  const log = JSON.parse(await fs.readFile(path.join(__dirname, '..', 'updates.json'), 'utf8'));
  const expected = log.entries.filter(e => e.type === 'records').flatMap(e => e.recordIds);
  await expect(page.locator('#home-new-registrations [data-registration-id]')).toHaveCount(Math.min(expected.length, 4));
  if(page.viewportSize().width<=640)await page.locator('#nav-more').click();
  await page.getByRole('button', { name: '更新履歴', exact: true }).click();
  await expect(page).toHaveURL(/#updates$/);
  await expect(page.locator('#updates-feed [data-update-id]')).toHaveCount(log.entries.length);
  await expect(page.locator('#new-entries-list [data-registration-id]')).toHaveCount(Math.min(20, expected.length));
  await expect(page.locator('#new-registration-count')).toContainText('登録日を確認できた');
  if (expected.length > 20) {
    await page.locator('#registration-more').click();
    await expect(page.locator('#new-entries-list [data-registration-id]')).toHaveCount(Math.min(40, expected.length));
  }
  const meta = page.locator('#new-entries-list .registration-meta').first();
  await expect(meta).toContainText('登録日');
  await expect(meta).toContainText('大会開催日');
  const details = page.locator('#updates-feed details').filter({has:page.locator('[data-open-profile]')}).first();
  await details.locator('summary').click();
  await expect(details.locator('[data-open-profile]').first()).toBeVisible();
  await details.locator('[data-open-profile]').first().click();
  await expect(page).toHaveURL(/#player=/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});


test('選手プロフィールの競技スタッツは確認済み戦績だけを集計し相方と形式を表示する', async ({ page }) => {
  const teamRow = rows.find(row => Array.isArray(row.players) && row.players.length > 1 && row.verified === true);
  expect(teamRow, 'チーム戦の検証用実データ').toBeTruthy();
  const name = teamRow.players[0];
  const own = rows.filter(row => roster(row).includes(name));
  const verified = own.filter(row => row.verified === true);
  const knownKills = verified.filter(row => Number.isInteger(row.kills) && row.kills >= 0);
  const knownVR = verified.filter(row => Number.isInteger(row.vrs) && row.vrs >= 0);
  const finals = verified.filter(row => ['賞金決勝', 'Practice決勝', 'Performance決勝', '決勝'].includes(row.kind) && Number.isInteger(row.rank) && row.rank > 0);
  await page.goto('/?season=all#player=' + encodeURIComponent(name));
  await page.locator('[data-profile-tab="season"]').click();
  const snapshot = page.locator('#page-profile .profile-snapshot');
  await expect(snapshot).toBeVisible();
  const killsText = knownKills.length ? knownKills.reduce((sum, row) => sum + row.kills, 0).toLocaleString('ja-JP') : '—';
  const vrText = knownVR.length ? knownVR.reduce((sum, row) => sum + row.vrs, 0).toLocaleString('ja-JP') : '—';
  await expect(snapshot.locator('[data-profile-snapshot="kills"] strong')).toHaveText(killsText);
  await expect(snapshot.locator('[data-profile-snapshot="vrs"] strong')).toHaveText(vrText);
  await expect(snapshot.locator('[data-profile-snapshot="finals"] strong')).toHaveText(finals.length.toLocaleString('ja-JP'));
  const modeTotal = await snapshot.locator('[data-profile-mode]').evaluateAll(elements =>
    elements.reduce((sum, element) => sum + Number(element.querySelector('strong').textContent.replace(/[^0-9]/g, '')), 0));
  expect(modeTotal).toBe(own.length);
  const teammate = teamRow.players[1];
  const partnerLink = snapshot.locator('[data-profile-partners] [data-open-profile="' + teammate + '"]').first();
  await expect(partnerLink).toBeVisible();
  await partnerLink.click();
  await expect(page.locator('#profile-title')).toHaveText(teammate);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
});


test('ホームの注目選手・記録は掲載された確認済み戦績から選ばれ、プロフィールと大会へ移動できる', async ({ page }) => {
  const report=summarize(data),leader=report.ranking[0];
  expect(leader?.total).toBeGreaterThan(0);
  const featured=page.locator('#home-showcase-players');
  const prize=featured.locator('[data-home-feature="prize"]');
  await expect(prize).toContainText(leader.name);
  await expect(prize).toContainText(money(leader.total));
  await expect(featured.locator('[data-home-feature="pr"]')).toBeVisible();
  await expect(featured.locator('[data-home-feature="vrs"]')).toBeVisible();
  const moments=page.locator('#home-showcase-records');
  const best=rows.filter(row=>personalCents(row)>0).sort((a,b)=>personalCents(b)-personalCents(a)||b.date.localeCompare(a.date))[0];
  await expect(moments.locator('[data-home-record="payout"]')).toHaveAttribute('data-result-id',best.id);
  await expect(moments.locator('[data-home-record="payout"] .home-record-value')).toHaveText(money(personalCents(best)/100));
  await expect(moments.locator('[data-home-record="payout"] .home-record-source')).toHaveAttribute('href',best.source);
  await prize.click();
  await expect(page.locator('#profile-title')).toHaveText(leader.name);
  await page.goto('/?season=all#home');
  await moments.locator('[data-home-record="payout"] [data-open-tournament]').click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  await page.goto('/?season=S41#home');
  await expect(page.locator('#stat-results')).not.toHaveText(String(rows.length));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
});


test('大会詳細で予選・決勝・賞金獲得を独立表示し、全戦績へ戻せる', async ({ page }) => {
  test.slow(); // Largest published tournament: four full render/filter passes, including the mobile layout.
  const finalKinds=new Set(['賞金決勝','Practice決勝','Performance決勝','決勝']);
  const groups=new Map();
  for(const row of rows){
    const id=tournamentKey(row,data),group=groups.get(id)||[];
    group.push(row);groups.set(id,group);
  }
  const candidates=[...groups].filter(([,group])=>group.some(row=>row.kind==='予選')&&group.some(row=>finalKinds.has(row.kind)));
  expect(candidates.length).toBeGreaterThan(0);
  candidates.sort((a,b)=>b[1].length-a[1].length);
  const [id]=candidates[0];
  const expected=unifiedRows.filter(r=>tournamentKey(r,data)===id);
  // "予選" now includes attendance-only records from this same qualifier
  // leaderboard, without turning their outcomes into confirmed advancement.
  const displayQualifier=row=>{
    if(row.kind==='予選')return true;
    if(row.kind!=='参加確認')return false;
    const category=data.tournaments.catalog.find(t=>t.id===tournamentKey(row,data));
    const series=category?.series;
    const label=String(row.round||'').trim();
    // The historical Solo Victory qualifier is identified by its source
    // window, even if a participation record lacks an explicit Round 1 label.
    if(category?.subtype==='solo-victory-cup'&&['S30','S31','S32'].includes(category.seasonId)){
      let url;try{url=new URL(row.source)}catch{}
      if(url?.protocol==='https:'&&!url.username&&!url.password&&!url.hash){
        const windowId=url.searchParams.get('round')||url.searchParams.get('window')||'';
        const m=windowId.match(/^(S(?:30|31|32)_Solo(?:ZB)?VictoryCashCup)_Event[1-9]\d*_?Round1_(ME|EU|NAC|NAW|OCE|BR)$/u);
        if(m&&category.sourceEventIds.includes(m[1])&&m[2]===row.region){
          const epic=['www.fortnite.com','fortnite.com'].includes(url.hostname)&&url.pathname==='/competitive/events/'+m[1]+'/'&&url.searchParams.get('region')===m[2];
          const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(url.hostname)&&url.pathname==='/events/epicgames_'+m[1]+'_'+m[2];
          if(epic||tracker)return true;
        }
      }
    }
    if(!series)return false;
    if(/^Qualifier(?:\s+\d+)?\s*\/\s*参加確認$/iu.test(label))return true;
    if(['cash-cup','victory-cup','performance-evaluation',
        'playstation-cup','console-champions-cup'].includes(series)
       &&/^(?:(?:Event|Day|Week)\s*\d+\s*·\s*)?Round\s*1\s*\/\s*参加確認$/iu.test(label))
      return true;
    if(series==='playstation-cup'
      &&/^単一開催枠\s*\/\s*参加確認$/u.test(label)
      &&/^https:\/\/(?:www\.)?(?:fortnite\.com|fortnitetracker\.com)\//iu.test(String(row.source||''))){
      const windowId=String(row.source).match(/[?&](?:round|window)=([^&#]+)/iu)?.[1]||'';
      return /Qualifier\d*(?:[_-]|$)/iu.test(windowId);
    }
    return false;
  };
  const modes={
    all:expected,
    qualifier:expected.filter(displayQualifier),
    final:expected.filter(row=>finalKinds.has(row.kind)),
    prize:expected.filter(row=>row.verified===true&&row.prize>0&&!['予選','スキン大会','コスメ大会'].includes(row.kind))
  };
  await page.goto('/?season=all#tournament='+encodeURIComponent(id));
  await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧',{timeout:20000});
  await expect(page.locator('#tournament-progress-title')).toHaveText('予選 → 決勝 → 賞金獲得');
  await expect(page.locator('[data-tournament-highlight-group="qualifier"]')).toContainText('予選突破を確認');
  await expect(page.locator('[data-tournament-highlight-group="final"]')).toContainText('決勝の好成績');
  await expect(page.locator('[data-tournament-highlight-group="prize"]')).toContainText('賞金獲得');
  await expect(page.locator('.tournament-linked-progress summary')).toContainText('同じ開催枠');
  for (const [mode,expectedRows] of Object.entries(modes)){
    const button=page.locator('[data-tournament-phase="'+mode+'"]');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
    const actual=await page.locator('#tournament-record-sessions [data-tournament-record]')
      .evaluateAll(elements=>elements.map(element=>element.dataset.tournamentRecord));
    expect(actual.slice().sort()).toEqual(expectedRows.map(row=>row.id).sort());
    await expect(page.locator('.tournament-detail-summary')).toContainText(expected.length.toLocaleString('ja-JP'));
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
});


test('大会カレンダーは証拠付き旧PlayStation・Cash Cup Round 1を予選表示し、Round 2は誤変更しない',async ({page})=>{
  const look=async (season,date,event,expectedStage,expectedRound)=>{
    const month=date.slice(0,7);
    await page.goto('/?season='+encodeURIComponent(season)+'#calendar?month='+
      encodeURIComponent(month)+'&date='+date+'&scope=results');
    const card=page.locator('.calendar-event').filter({hasText:event}).filter({hasText:expectedRound}).first();
    await expect(card).toBeVisible();
    await expect(card.locator('.calendar-event-top .calendar-event-tag').nth(1)).toHaveText(expectedStage);
    await expect(card).toContainText(expectedRound);
    return card;
  };
  const playstation=await look('S34','2025-04-30','PlayStation Cup','予選','Qualifier 1 / 予選');
  const link=playstation.locator('[data-open-tournament]').first();
  await expect(link).toHaveAttribute('data-tournament-kind','予選');
  await link.click();
  await expect(page.locator('#page-tournament')).toBeVisible();
  const cash=await look('S33','2025-01-18','Solo Cash Cup','予選','Event 4 · Round 1 / 予選');
  await expect(cash.locator('[data-open-tournament]').first()).toHaveAttribute('data-tournament-kind','予選');
  // Explicit source Round 2 is a Finals session even for an attendance-only
  // record. This is display classification; original cash remains unknown.
  const finalAttendance=await look('S33','2025-02-03','Solo Cash Cup','賞金決勝','Event 6 · Round 2 / 賞金決勝');
  await expect(finalAttendance.locator('[data-open-tournament]').first()).toHaveAttribute('data-tournament-kind','賞金決勝');
});

test('S34 and S35 keep separate season IDs and the footer uses the latest recorded update',async({page})=>{
 const updates={version:1,entries:[
  {id:'footer-date-old',date:'2026-10-18',type:'records',title:'Older fixture',description:'Fixture',recordIds:[]},
  {id:'footer-date-new',date:'2026-12-10',type:'records',title:'Newer fixture',description:'Fixture',recordIds:[]}
 ]};
 await page.route('**/updates.json',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(updates)}));
 await page.goto('/?season=S35#results');
 const select=page.locator('#season-select');
 await expect(select).toHaveValue('S35');
 await expect(select.locator('option[value="S34"]')).toHaveText('CH6 S2');
 await expect(select.locator('option[value="S35"]')).toHaveText('CH6 MS1（GALACTIC BATTLE）');
 expect(await select.locator('option').evaluateAll(options=>{const ids=options.map(o=>o.value);return ids.indexOf('S35')<ids.indexOf('S34');})).toBe(true);
 await expect(page.locator('#season-scope')).toContainText('CH6 MS1');
 await select.selectOption('S34');
 await expect(page.locator('#season-scope')).toHaveText('集計対象：CH6 S2');
 await expect(page.locator('#footer-update-date')).toHaveText('2026.12.10');
 await expect(page.locator('footer.footer')).not.toContainText('SEASON DATA CHECKED');
});
