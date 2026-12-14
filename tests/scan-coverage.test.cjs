'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {scanCoverage,classifyWindow}=require('../scripts/scan-coverage.cjs');
const now=Date.parse('2026-11-07T12:00:00Z');
const w=(key,region,date,series='victory-cup')=>({key,region,dateJst:date,series});
test('discovered scan windows are partitioned into completed, untouched, partial and deferred retries',()=>{
 const wins=[w('done','ME','2024-01-01'),w('new','NAW','2026-11-06'),w('part','EU','2025-01-01'),
  w('sleep','OCE','2025-09-01'),w('due','BR','2026-11-01')];
 const cp={windows:{done:{complete:true},part:{nextPage:2,totalPages:8},
   sleep:{nextPage:0,retryAfter:'2026-11-09T12:00:00Z',lastErrorCode:'OSIRION_EMPTY_FIRST_PAGE'},
   due:{nextPage:4,retryAfter:'2026-11-06T12:00:00Z'},archived:{complete:false,nextPage:3}}};
 const original=JSON.stringify(cp),c=scanCoverage(wins,cp,now);
 assert.equal(c.total,5);assert.equal(c.completed,1);assert.equal(c.remaining,4);
 assert.equal(c.notStarted,1);assert.equal(c.partial,1);
 assert.equal(c.retryWaiting,1);assert.equal(c.retryDue,1);
 assert.equal(c.outsideScopeCheckpoints,1);assert.equal(c.samples[0].window,'due');
 assert.equal(c.byRegion.ME.completed,1);assert.equal(c.byYear['2026'].pending,2);
 assert.equal(JSON.stringify(cp),original,'report must not mutate saved data');
});
test('completed Unreal Cup without original Epic IDs remains pending',()=>{
 const win=w('unreal','NAW','2025-12-21','unreal-cup');
 assert.equal(classifyWindow(win,{complete:true,nextPage:3},now),'partial');
 assert.equal(classifyWindow(win,{complete:true,nextPage:3,epicIdsRetained:true},now),'completed');
});
test('empty scope has zero missing windows and duplicate identities are refused',()=>{
 const c=scanCoverage([],{windows:{}},now);assert.equal(c.remaining,0);assert.equal(c.total,0);
 const a=w('same','NAC','2026-11-07');
 assert.throws(()=>scanCoverage([a,a],{windows:{}},now),/Duplicate/);
});

test('Stage 9 region, season and primary series partition the same discovered windows',()=>{
 const wins=[
  {...w('a','NAW','2026-10-01','victory-cup'),seasonId:'S42'},
  {...w('b','NAW','2026-10-01','victory-cup'),seasonId:'S42'},
  {...w('c','EU','2026-10-01','skin-cup'),seasonId:'S42'},
  {...w('d','EU','2026-10-01','icon-cup'),seasonId:'S43',additionalSeries:['skin-cup']},
  {...w('e','NAE','2026-12-01','cash-cup'),seasonId:'S44'},
  {...w('f','NAE','2026-12-01','unreal-cup'),seasonId:'S44'},
  {...w('g','ME','2026-12-01','unknown'),seasonId:null}
 ];
 const state={windows:{a:{complete:true},c:{complete:true},d:{nextPage:1},e:{retryAfter:'2026-12-15T00:00:00Z'},f:{complete:true,nextPage:3},extra:{complete:true}}};
 const c=scanCoverage(wins,state,now);
 assert.deepEqual(c.bySeason.S42,{total:3,completed:2,pending:1});
 assert.deepEqual(c.bySeason.S44,{total:2,completed:0,pending:2});
 assert.deepEqual(c.bySeason.unknown,{total:1,completed:0,pending:1});
 assert.deepEqual(c.bySeries['victory-cup'],{total:2,completed:1,pending:1});
 assert.deepEqual(c.bySeries['icon-cup'],{total:1,completed:0,pending:1});
 assert.deepEqual(c.bySeries['skin-cup'],{total:1,completed:1,pending:0});
 assert.equal(c.outsideScopeCheckpoints,1);
 for(const groups of [c.byRegion,c.byYear,c.bySeason,c.bySeries]){
  assert.equal(Object.values(groups).reduce((n,x)=>n+x.total,0),c.total);
  assert.equal(Object.values(groups).reduce((n,x)=>n+x.completed,0),c.completed);
  assert.equal(Object.values(groups).reduce((n,x)=>n+x.pending,0),c.remaining);
 }
});
