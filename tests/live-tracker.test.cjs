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
