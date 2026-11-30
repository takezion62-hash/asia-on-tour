'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {buildSessions,safeOfficialUrl}=require('../live-tracker.js');
const now=Date.parse('2026-11-30T07:30:00Z');
const s={eventId:'S43_Test',name:'Test Cup',region:'OCE',startUtc:'2026-11-30T07:00:00Z'};
test('only exact unambiguous end times support scheduled active status',()=>{
 assert.equal(buildSessions([s],[],now)[0].state,'unknown');
 const exact={...s,endUtc:'2026-11-30T09:00:00Z',sourceWindowId:'exact'};
 const row=buildSessions([s],[exact],now)[0];
 assert.equal(row.state,'scheduled-active');assert.equal(row.sourceWindowId,'exact');
 assert.equal(buildSessions([s],[exact,{...exact,sourceWindowId:'other'}],now)[0].state,'unknown');
 assert.equal(buildSessions([s],[{...exact,startUtc:'2026-11-30T07:01:00Z'}],now).find(x=>x.start===Date.parse(s.startUtc)).state,'unknown');
 assert.equal(buildSessions([s],[{...exact,endUtc:'2026-11-30T07:10:00Z'}],now).length,0);
});
test('overseas only, 48-hour horizon, region filter and duplicate prevention',()=>{
 const future={...s,eventId:'S43_Next',startUtc:'2026-12-01T07:00:00Z'};
 const rows=buildSessions([s,s,future,{...future,region:'ASIA'},{...future,region:'EU'},{...s,startUtc:'2026-12-04T07:00:00Z'}],[],now);
 assert.equal(rows.length,3);assert.equal(rows.filter(r=>r.state==='upcoming').length,2);
 assert.equal(buildSessions([s,future],[],now,'EU').length,0);
});
test('only official HTTPS event links are rendered',()=>{
 assert.ok(safeOfficialUrl('https://www.fortnite.com/competitive/events/S43_Test/?region=OCE'));
 for(const url of ['javascript:alert(1)','https://evil.example/competitive/events/test','http://www.fortnite.com/competitive/events/x','https://www.fortnite.com/other'])assert.equal(safeOfficialUrl(url),null);
});

test('snapshot freshness, region and expiry are explicit',()=>{
 const {snapshotWindows}=require('../live-tracker.js');
 const w={eventId:'S43_Test',windowId:'exact',name:'Cup',region:'OCE',start:now-3600000,end:now+3600000,fetchedAt:now-1000,totalPages:10,pagesScanned:1,rows:[{rank:3,points:10,players:['ASIA Example']}]};
 assert.equal(snapshotWindows({version:1,windows:[w]},now)[0].stale,false);
 assert.equal(snapshotWindows({version:1,windows:[{...w,fetchedAt:now-46*60000}]},now)[0].stale,true);
 assert.equal(snapshotWindows({version:1,windows:[w]},now,'EU').length,0);
 assert.equal(snapshotWindows({version:1,windows:[w]},now+3600000).length,0);
});

test('five-page snapshots and provider window countdowns are accepted, expiry is exact',()=>{
 const {snapshotWindows,remainingText}=require('../live-tracker.js');
 const w={eventId:s.eventId,windowId:'exact',name:s.name,region:s.region,start:Date.parse(s.startUtc),end:now+3600000,fetchedAt:now-1000,totalPages:10,pagesScanned:5,rows:[]};
 const known={[JSON.stringify([s.eventId,s.region,w.start])]:[w]};
 assert.equal(snapshotWindows({version:1,windows:[w]},now)[0].pagesScanned,5);
 assert.equal(snapshotWindows({version:1,windows:[{...w,pagesScanned:6}]},now).length,0);
 assert.equal(buildSessions([s],[],now,'all',known)[0].end,w.end);
 assert.equal(buildSessions([s],[],w.end,'all',known).length,0);
 assert.equal(remainingText(w.end,now),'1時間0分');
});
