'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {refreshHealth}=require('../live-tracker.js');
const now=Date.parse('2026-12-01T04:38:00Z'),minute=60000;
const session={eventId:'S43_Test',region:'NAW',name:'Test Cup',start:now-60*minute,end:now+60*minute,state:'scheduled-active'};
const window={...session,windowId:'S43_Test_NAW',fetchedAt:now-5*minute,pagesScanned:5,totalPages:10,rows:[]};
const snap=(windows,state='checked',checkedAt=new Date(now-5*minute).toISOString())=>({version:1,windows,state,checkedAt});
test('a successful old EU snapshot cannot hide missed NAW updates',()=>{
 const h=refreshHealth([session],snap([{...window,region:'EU',windowId:'S43_Test_EU'}],'checked',new Date(now-490*minute).toISOString()),now);
 assert.equal(h.level,'warning');assert.equal(h.age,490);assert.equal(h.missing,1);assert.match(h.message,/NAW/);
});
test('fresh matching snapshot is healthy even if no tracked ASIA players were found',()=>{
 assert.equal(refreshHealth([session],snap([window]),now).level,'ok');
 assert.equal(refreshHealth([session],snap([{...window,fetchedAt:now-31*minute}]),now).level,'warning');
 assert.equal(refreshHealth([session],snap([{...window,start:window.start-1}]),now).level,'warning');
});
test('newly started, idle, network and provider errors are distinct',()=>{
 assert.equal(refreshHealth([{...session,start:now-10*minute}],snap([]),now).level,'pending');
 assert.equal(refreshHealth([],snap([]),now).level,'idle');
 assert.equal(refreshHealth([session],snap([]),now,true).level,'error');
 for(const state of ['rate-limited','shared-cooldown-or-recovery','daily-budget','provider-error'])assert.equal(refreshHealth([session],snap([],state),now).level,'warning');
});

test('manual mode treats missing fresh data as waiting, not an automatic-update incident',()=>{
 const h=refreshHealth([session],snap([]),now,false,true);
 assert.equal(h.level,'pending');assert.match(h.message,/手動更新待ち/);
 assert.equal(refreshHealth([session],snap([],'rate-limited'),now,false,true).level,'warning');
 assert.equal(refreshHealth([session],snap([]),now,true,true).level,'error');
});
