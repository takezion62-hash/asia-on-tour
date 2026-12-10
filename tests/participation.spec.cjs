'use strict';
const {test,expect}=require('@playwright/test');
const {mockSeasonResults}=require('./season-fixture.cjs');
const index=require('../participation-index.json');
test('verified participation is integrated into normal results and respects prize filters',async({page})=>{
 await page.goto('/?season=all#results');
 await expect(page.locator('#participation-archive')).toHaveCount(0);
 await expect(page.locator('#participation-main-search')).toHaveCount(0);
 await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧');
 await page.locator('#stage-filter').selectOption('参加確認');
 if(index.total)await expect(page.locator('#result-table')).toContainText('参加確認');
 await page.locator('#prize-only').check();
 await expect(page.locator('#result-table [data-result-id^="participation-"]')).toHaveCount(0);
});
test('player profile loads their verified participation without counting it as award',async({page})=>{
 test.skip(index.players.length===0,'No participation entries archived yet');
 const player=index.players[0];
 await page.goto('/?season=all#player='+encodeURIComponent(player.name));
 await page.locator('[data-profile-tab="history"]').click();
 await expect(page.locator('#participation-profile')).toBeVisible();
 await expect(page.locator('#participation-profile')).toContainText('海外大会の出場戦績');
 await expect(page.locator('#participation-profile .participation-count')).toContainText('件の出場戦績');
 const panel=page.locator('#participation-profile'),first=panel.locator('tbody tr').first();
 await expect(first).toBeVisible();
 await expect(panel.locator('.participation-count')).toContainText('新しい順');
 await page.setViewportSize({width:390,height:844});
 await expect(first).toHaveCSS('display','grid');
 await expect(first.locator('.participation-card-event')).toBeVisible();
 await expect(first.locator('.participation-card-status')).toBeVisible();
 await expect(first.locator('.participation-card-source a')).toBeVisible();
 await expect(first.locator('.participation-full-team')).toBeHidden();
 await expect(first.locator('.participation-mobile-label')).toHaveCount(4);
 await expect(first.locator('.participation-mobile-label').first()).toBeVisible();
 const fits=await first.evaluate(row=>{const r=row.getBoundingClientRect();return [...row.querySelectorAll(':scope > td')].filter(c=>getComputedStyle(c).display!=='none').every(c=>{const b=c.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1&&c.scrollWidth<=c.clientWidth+2;});});
 expect(fits).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2)).toBe(true);
 await page.setViewportSize({width:1280,height:900});
 await expect(first).toHaveCSS('display','table-row');
 await expect(first.locator('.participation-full-team')).toBeVisible();
 await expect(first.locator('.participation-mobile-label').first()).toBeHidden();
});

test('AOT PR credits lower-ranked verified participation once, without breakthrough, money or achievement claims',async({page})=>{
 const catalog=require('../tournaments.json');
 const cup=catalog.catalog.find(t=>t.seasonId==='S42'&&t.subtype==='console-solo-victory-cup');
 expect(cup).toBeTruthy();
 const source=(windowId)=>'https://www.fortnite.com/competitive/events/S42_ConsoleVCC_SolosZB/?region=NAW&round='+windowId;
 const names=['Archive Player','Published Player'];
 const published={id:'pr-published',date:'2026-10-25',region:'NAW',player:'Published Player',
  event:cup.name,tournamentId:cup.id,seasonId:'S42',chapter:7,season:4,
  round:'Event 8 · Round 2 / 賞金決勝',kind:'賞金決勝',
  rank:10,points:100,kills:5,vrs:0,prize:0,verified:true,note:'Confirmed competition.',
  source:source('S42_ConsoleVCC_SolosZB_Event8Round2_NAW')};
 const make=(id,name,rank)=>({
  id,date:'2026-10-25',region:'NAW',player:name,
  event:cup.name,tournamentId:cup.id,seasonId:'S42',
  round:'Event 8 · Round 1 / 予選',stage:'予選',
  rank,points:187,kills:16,vrs:0,matches:8,
  status:'通過圏外',qualification:'outside-cutoff',prize:null,verified:true,
  source:source('S42_ConsoleVCC_SolosZB_Event8Round1_NAW')});
 const entries=[make('participation-0123456789abcdefabcd',names[0],1044),
  make('participation-aaaaaaaaaaaaaaaaaaaa',names[1],1100)];
 await mockSeasonResults(page,[published]);
 for(const [file,body] of Object.entries({
   'results.json':[published],
   'players.json':{candidates:names.map((name,i)=>({name,initials:'P'+i,desc:'Confirmed player',accent:'cyan'})),confirmedAliases:{}},
   'participation-index.json':{version:1,total:2,months:[{month:'2026-10',count:2}],
    players:names.map(name=>({name,count:1,months:['2026-10'],latestDate:'2026-10-25'}))},
   'participation/2026-10.json':{version:1,month:'2026-10',entries}
 })){
   await page.route('**/'+file,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)}));
 }
 await page.goto('/?season=all#players');
 await expect(page.locator('#aot-pr-status')).toContainText('出場アーカイブ 1件');
 const row=page.locator('#aot-pr-leaders .aot-pr-item').filter({has:page.getByRole('link',{name:names[0],exact:true})});
 await expect(row).toContainText('出場記録から');
 await expect(row).toContainText('予選突破 0.0');
 await expect(row).toContainText('賞金ボーナス 0.0');
 await row.getByRole('link').click();
 await page.locator('[data-profile-tab="season"]').click();
 await expect(page.locator('.aot-pr-overview')).toContainText('出場記録からのPR');
 await expect(page.locator('.aot-pr-overview')).toContainText('予選突破ボーナス');
 await page.locator('.aot-pr-breakdown summary').click();
 await expect(page.locator('.aot-pr-breakdown')).toContainText('通過圏外（基本PRのみ）');
 await expect(page.locator('#participation-profile')).toContainText('通過圏外');
 await page.getByRole('button',{name:'← 戻る'}).first().click();
 const publishedRow=page.locator('#aot-pr-leaders .aot-pr-item').filter({has:page.getByRole('link',{name:names[1],exact:true})});
 await expect(publishedRow).toContainText('出場記録から 0.0');
 await expect(page.locator('#player-earnings-sum')).toHaveText('$0');
 await page.locator('[data-page="results"]').first().click();
 await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧');
 await page.locator('#search-results').fill(names[0]);
 const rowInResults=page.locator('#result-table [data-result-id="participation-0123456789abcdefabcd"]');
 await expect(rowInResults).toHaveCount(1);
 await expect(rowInResults).toContainText('予選（通過圏外）');
 await page.locator('#stage-filter').selectOption('予選');
 await expect(rowInResults).toHaveCount(1);
 await page.locator('#stage-filter').selectOption('参加確認');
 await expect(rowInResults).toHaveCount(0);
 await page.locator('#stage-filter').selectOption('予選');
 await page.locator('#prize-only').check();
 await expect(rowInResults).toHaveCount(0);
});


test('NAW Reload Oct 17 is searchable with unconfirmed stats clearly distinguished',async({page})=>{
 await page.goto('/?season=all#results');
 const search=page.locator('#search-results'),results=page.locator('#result-table');
 const archive=page.locator('#participation-main-search');
 for(const [name,rank] of [['RyoIT','341'],['ろず','339'],['シルス',null]]){
  await search.fill(name);
  await expect(results).toContainText(name);
  await expect(archive).toHaveCount(0);
  if(rank)await expect(results).toContainText('#'+rank);
  else await expect(results).toContainText('報告あり・詳細未確認');
 }
 await search.fill('RyoIT');
 await page.locator('#region-filter').selectOption('NAW');
 await expect(results).toContainText('RyoIT');
 await page.locator('#prize-only').check();
 await expect(results).not.toContainText('RyoIT');
 await expect(archive).toHaveCount(0);
 await page.locator('#prize-only').uncheck();
 await expect(results).toContainText('RyoIT');
});


test('2026-11 NAW squads 32nd place qualifier is in the normal results and not in a batch panel',async({page})=>{
 await page.goto('/?season=all#results');
 await expect(page.locator('#participation-recent-batch')).toHaveCount(0);
 await page.locator('#search-results').fill('りあにー');
 await expect(page.locator('#result-table')).toContainText('りあにー');
 await expect(page.locator('#result-table')).toContainText('予選突破');
 await expect(page.locator('#result-table')).toContainText('#32');
});


test('skin reward and unawarded verified attendance appear on one board without duplicating a published team',async({page})=>{
 const cup=require('../tournaments.json').catalog.find(t=>t.id==='ch7s5-scott-pilgrim-cup-zero-build');
 expect(cup).toBeTruthy();
 const win='S43_ScottPilgrimCup_ZB_NAC';
 const source='https://www.fortnite.com/competitive/events/S43_ScottPilgrimCup_ZB/?region=NAC&round='+win;
 const names=['Skin A','Skin B','Entry A','Entry B'];
 const shared={date:'2026-11-26',region:'NAC',event:cup.name,tournamentId:cup.id,seasonId:'S43',rank:10,points:500,kills:30,vrs:2,matches:10,source,verified:true};
 const published={...shared,id:'skin-published',player:'Skin A / Skin B',players:names.slice(0,2),chapter:7,season:5,round:'単一開催枠 / スキン獲得',kind:'スキン大会',prize:0};
 const make=(id,roster,rank)=>({...shared,id,player:roster.join(' / '),players:roster,rank,round:'単一開催枠 / 参加確認',stage:'参加確認',status:'出場確認',qualification:'unverified',prize:null,note:'本人IDで出場を確認。報酬未確認。'});
 const entries=[make('participation-11111111111111111111',names.slice(0,2),10),make('participation-22222222222222222222',names.slice(2),400)];
 await mockSeasonResults(page,[published]);
 for(const [file,body] of Object.entries({
  'players.json':{candidates:names.map((name,i)=>({name,initials:'P'+i,desc:'Verified player',accent:'cyan'})),confirmedAliases:{}},
  'participation-index.json':{version:1,total:2,months:[{month:'2026-11',count:2}],players:names.map(name=>({name,count:1,months:['2026-11'],latestDate:'2026-11-26'}))},
  'participation/2026-11.json':{version:1,month:'2026-11',entries}
 })){
  await page.route('**/'+file,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)}));
 }
 await page.goto('/?season=all#results');
 await expect(page.locator('#unified-participation-status')).toContainText('同じ一覧');
 await expect(page.locator('#result-table [data-result-id]')).toHaveCount(2);
 await expect(page.locator('#result-table [data-result-id="participation-11111111111111111111"]')).toHaveCount(0);
 await expect(page.locator('#result-table [data-result-id="participation-22222222222222222222"]')).toContainText('報酬未確認');
 await page.goto('/?season=all#tournament='+cup.id);
 await expect(page.locator('[data-tournament-record="participation-22222222222222222222"]')).toBeVisible();
 await expect(page.locator('.tournament-session')).toHaveCount(1);
 await expect(page.locator('[data-tournament-record]')).toHaveCount(2);
 await expect(page.locator('[data-tournament-record="skin-published"]')).toContainText('スキン大会');
 await expect(page.locator('[data-tournament-record="participation-22222222222222222222"]')).toContainText('参加確認');
 await page.goto('/?season=all#calendar?month=2026-11&date=2026-11-26&region=NAC&scope=results');
 const card=page.locator('.calendar-event').filter({has:page.locator('h3 a',{hasText:cup.name})});
 await expect(card).toHaveCount(1);
 await expect(card).toContainText('掲載済み：2戦績');
 await card.locator('h3 a').click();
 await expect(page.locator('[data-tournament-record]')).toHaveCount(2);
});
