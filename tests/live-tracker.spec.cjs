'use strict';
const {test,expect}=require('@playwright/test');
test('LIVE TRACKER deep link, region filter, truthful empty data and navigation',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const providerRequests=[];page.on('request',r=>{if(r.url().includes('fnapi.osirion.gg'))providerRequests.push(r.url());});
 const now=Date.now();
 const iso=n=>new Date(now+n).toISOString();
 const sessions=[
  {eventId:'S44_Test_OCE',name:'OCE Preview Cup',region:'OCE',round:'Event 1',startUtc:iso(3600000),url:'https://www.fortnite.com/competitive/events/S44_Test_OCE/?region=OCE'},
  {eventId:'S44_Test_EU',name:'EU Preview Cup',region:'EU',round:'Event 1',startUtc:iso(7200000)},
  {eventId:'S44_Unknown',name:'Started Preview Cup',region:'OCE',startUtc:iso(-60000)},
  {eventId:'S44_Older',name:'Older Preview Cup',region:'OCE',startUtc:iso(-5*3600000)}
 ];
 await page.route('**/schedule.json',r=>r.fulfill({json:{version:1,seasonId:'S44',sessions,checkedAt:iso(-30000)}}));
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,state:'no-scheduled-window',checkedAt:iso(-30000),windows:[]}}));
 await page.route('**/calendar-history/*.json',r=>r.fulfill({json:{version:1,sessions:[]}}));
 await page.goto('/#live');
 await expect(page.locator('#page-live')).toBeVisible();
 await expect(page.locator('#live-upcoming-list')).toContainText('OCE Preview Cup');
 await expect(page.locator('#live-upcoming-count')).toHaveText('2');
 await expect(page.locator('#live-current-list')).toContainText('終了時刻不明');
 const recent=page.locator('#live-current-list .live-event').filter({hasText:'Started Preview Cup'});
 const older=page.locator('#live-current-list .live-event').filter({hasText:'Older Preview Cup'});
 await expect(recent.locator('.live-state')).toHaveText('● 進行中の可能性');
 await expect(older.locator('.live-state')).toHaveText('終了時刻不明');
 await expect(page.locator('#live-snapshot-status')).toContainText('予定上の対象なし');
 await expect(page.locator('#live-prize-total')).toHaveText('未取得');
 await expect(page.locator('#live-leader-list .live-analysis-box')).toHaveCount(0);
 await expect(page.locator('#live-leader-list .live-empty')).toHaveCount(1);
 await expect(page.locator('#live-leader-list .live-empty')).toContainText('参加者や賞金が0という意味ではありません');
 await expect(page.locator('.live-compact-panel').filter({has:page.locator('#live-snapshot-list')})).toBeVisible();
 await expect(page.locator('#live-current-list')).toContainText('未取得');
 await expect(page.locator('#live-active-count')).toHaveText('0');
 await expect(page.locator('#live-now-count')).toContainText('計2件 · 予定上は開催中 0件 / 進行中の可能性 1件 / 終了時刻不明 1件');
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(page.locator('#live-upcoming-count')).toHaveText('1');
 await expect(page.locator('#live-upcoming-list')).not.toContainText('OCE Preview Cup');
 await expect(page.locator('#live-upcoming-list')).toContainText('EU Preview Cup');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 await page.locator('.nav [data-page="home"]').click();
 await expect(page.locator('#page-home')).toBeVisible();
 if(page.viewportSize().width<=640)await page.locator('#nav-more').click();
 await page.locator('.nav [data-page="live"]').click();
 await expect(page.locator('#page-live')).toBeVisible();
 expect(providerRequests).toEqual([]);expect(errors).toEqual([]);
});

test('live snapshot standings render partial coverage without invented prize or missing statistics',async({page})=>{
 const now=Date.now();
 const windows=['OCE','EU'].map(region=>({eventId:'S43_Test',windowId:'S43_Test_'+region,name:region+' Live Fixture',region,start:now-60000,end:now+3600000,fetchedAt:now-1000,pagesScanned:5,totalPages:30,rows:[{rank:12,players:['ASIA Fixture'],teamSize:2,points:55,kills:null,vrs:null,matches:null}]}));
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,checkedAt:new Date(now).toISOString(),state:'checked',windows}}));
 await page.goto('/#live');
 await expect(page.locator('#live-snapshot-list')).toContainText('OCE Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('EU Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('5 / 30 ページ');
 await expect(page.locator('#live-snapshot-list')).toContainText('ASIA Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('終了まで');
 await expect(page.locator('#live-upcoming-list')).toBeVisible();
 await expect(page.locator('#live-snapshot-list')).toContainText('—');
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(page.locator('#live-snapshot-list')).not.toContainText('OCE Live Fixture');
 await expect(page.locator('#live-snapshot-list')).toContainText('EU Live Fixture');
});

test('live analysis displays observed cutoff, rank history gaps and individual matches',async({page})=>{
 const now=Date.now();
 const row={rank:27,players:['ASIA Fixture'],teamSize:3,points:75,kills:12,vrs:1,matches:2,sessions:[{index:1,kills:4,vr:0},{index:2,kills:8,vr:1}]};
 const w={eventId:'S43_PerformanceEvaluationTrios',windowId:'S43_PerformanceEvaluation_Event1Round1_EU',name:'EU Analysis Fixture',region:'EU',stage:'予選',start:now-3600000,end:now+3600000,fetchedAt:now-1000,pagesScanned:5,totalPages:30,rows:[row],
 cutoff:{rank:26,points:75,source:'https://fortnitetracker.com/events/fixture'},
 history:[{at:now-1800000,rows:[{...row,rank:35,points:40}]},{at:now-900000,rows:[]},{at:now-1000,rows:[row]}]};
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,checkedAt:new Date(now).toISOString(),state:'checked',windows:[w]}}));
 await page.goto('/#live');
 const panel=page.locator('#live-snapshot-list');
 await expect(panel).toContainText('予選ボーダー：上位 26');
 await expect(panel).toContainText('暫定ボーダー 75 PT');
 const details=panel.locator('details');
 await details.locator('summary').click();
 await expect(details).toContainText('暫定通過圏外');
 await expect(details).toContainText('あと 1 順位');
 await expect(details).toContainText('ボーダーとの差 0 PT');
 await expect(details.locator('.live-rank-chart')).toBeVisible();
 await expect(details).toContainText('取得範囲内で確認できず');
 await expect(details).toContainText('チーム 8 K · Victory Royale');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('live prizes and team kill leaders reflect region and exclude stale results',async({page})=>{
 const now=Date.now();
 const w=(region,teamSize,players,kills,perPlayer,age)=>({eventId:'S43_Test',windowId:'S43_Test_'+region,name:region+' Prize Fixture',region,start:now-7200000,end:now+3600000,fetchedAt:now-age,pagesScanned:5,totalPages:30,rows:[{rank:1,players,teamSize,points:200,kills,vrs:2,matches:3,prize:{currency:'USD',basis:'vr',perPlayer,team:perPlayer*teamSize,asia:perPlayer*players.length,source:'https://www.fortnite.com/competitive/rules-guidelines/'}}]});
 const windows=[w('EU',3,['ASIA A','ASIA B'],15,800,1000),w('OCE',1,['ASIA Solo'],30,100,1000),w('ME',4,['ASIA Old'],99,500,3600000)];
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,checkedAt:new Date(now).toISOString(),state:'checked',windows}}));
 await page.goto('/#live');
 await expect(page.locator('#live-prize-total')).toHaveText('$1,700');
 const leaders=page.locator('#live-leader-list');
 await expect(leaders).toContainText('ソロ・個人K');
 await expect(leaders.locator('.live-analysis-box')).toHaveCount(5);
 await expect(page.locator('.live-compact-panel').filter({has:page.locator('#live-leader-list')})).toHaveCount(0);
 await expect(leaders).toContainText('ASIA Solo · 30 K');
 await expect(leaders).toContainText('ASIA A / ASIA B · 15 K');
 await expect(leaders).not.toContainText('ASIA Old');
 await expect(page.locator('#live-snapshot-list')).toContainText('暫定賞金/人');
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(page.locator('#live-prize-total')).toHaveText('$1,600');
 await expect(leaders).not.toContainText('ASIA Solo');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('favorite row, local notification history and reload persistence',async({page})=>{
 const now=Date.now(),row=(player,rank)=>({players:[player],rank,teamSize:1,points:100,kills:10,vrs:0,matches:2});
 const w={eventId:'S43_Test',windowId:'S43_Test_EU',name:'EU Watch Fixture',region:'EU',start:now-60000,end:now+3600000,fetchedAt:now-1000,pagesScanned:5,totalPages:10,rows:[row('Other',1),row('ASIA Favorite',8)]};
 await page.route('**/live-snapshot.json',r=>r.fulfill({json:{version:1,state:'checked',checkedAt:new Date(now).toISOString(),windows:[w]}}));
 await page.goto('/#live');
 await page.getByRole('button',{name:'ASIA Favorite をお気に入りに追加',exact:true}).click();
 await expect(page.locator('#live-favorites-list')).toContainText('ASIA Favorite');
 await expect(page.locator('#live-notices')).toContainText('参加を確認');
 await expect(page.locator('#live-snapshot-list tbody tr').first()).toContainText('ASIA Favorite');
 await expect(page.locator('#live-snapshot-list tbody tr').first().locator('td').first()).toHaveText('8');
 await page.reload();
 await expect(page.getByRole('button',{name:'ASIA Favorite をお気に入りから解除',exact:true}).first()).toBeVisible();
 await expect(page.locator('#live-notices li')).toHaveCount(1);
 await page.locator('#live-notices-clear').click();
 await expect(page.locator('#live-notices')).toContainText('通知はまだありません');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('one verified ASIA player displays two unconfirmed teammates and separate post-event evidence',async({page})=>{
 const now=Date.now(),hour=3600000;
 const w={eventId:'S43_Test',fullEventId:'epicgames_S43_Test_OCE',windowId:'S43_Test_Event1_OCE',region:'OCE',name:'Mixed Fixture',round:'Event 1',start:now-hour,end:now+hour,fetchedAt:now-1000,pagesScanned:1,totalPages:1,rows:[{rank:4,players:['ASIA Fixture'],teamSize:3,points:120,kills:8,vrs:1,matches:3}]};
 const r={id:'f'.repeat(24),eventId:w.eventId,fullEventId:w.fullEventId,windowId:w.windowId,region:w.region,name:w.name,round:w.round,start:w.start,end:w.end,observedAt:w.fetchedAt,date:new Date(now+9*hour).toISOString().slice(0,10),origin:'live',rank:4,points:120,players:['ASIA Fixture'],teamSize:3,teammates:[{epicId:'e'.repeat(32),name:'Unconfirmed B'},{epicId:'d'.repeat(32),name:'Unconfirmed C'}],source:'https://www.fortnite.com/competitive/events/S43_Test/?region=OCE&round=S43_Test_Event1_OCE'};
 const finished={...r,id:'c'.repeat(24),name:'Finished Mixed Fixture',origin:'finished',start:now-7*hour,end:now-5*hour,observedAt:now-1000};
 await page.route('**/live-snapshot.json',route=>route.fulfill({json:{version:1,checkedAt:new Date(now).toISOString(),state:'checked',windows:[w],partialTeams:[r]}}));
 await page.route('**/auto-sync-status.json',route=>route.fulfill({json:{version:1,partialTeams:[finished]}}));
 await page.goto('/#live');
 await expect(page.locator('#live-snapshot-list')).toContainText('1/3人確認');
 await expect(page.locator('#live-snapshot-list')).toContainText('Unconfirmed B');
 await page.locator('#page-live .operations>summary').click();
 const panel=page.locator('#live-partial-teams');
 await expect(panel).toContainText('Finished Mixed Fixture');
 await panel.locator('details').filter({hasText:'Finished Mixed Fixture'}).locator('summary').click();
 await expect(panel.locator('details[open]')).toContainText('終了後取得（未承認）');
 await expect(panel.locator('details[open]')).toContainText('e'.repeat(32));
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
 await page.locator('#live-region-filter').selectOption('EU');
 await expect(panel).not.toContainText('Mixed Fixture');
});
