'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../scripts/publish-kung-fu-panda-nae-zb-five-20261212.cjs');
const players={candidates:V.MEMBERS.map(([name])=>({name})),confirmedAliases:{'りむた':['みにぴよの女']}};
test('five screenshot records preserve all original statistics and NAE rank rewards',()=>{
 const rows=V.TARGETS.map(t=>V.project(t,players));
 assert.deepEqual(rows.map(r=>[r.rank,r.points,r.matches,r.kills,r.vrs]),[[115,556,11,81,3],[131,553,9,104,5],[151,551,12,93,1],[221,540,8,126,6],[262,538,12,75,2]]);
 assert.equal(rows.reduce((n,r)=>n+r.kills,0),479);
 assert.equal(rows.reduce((n,r)=>n+r.vrs,0),17);
 assert.equal(new Set(rows.flatMap(r=>r.teamAccountIds)).size,10);
 assert.ok(rows.every(r=>r.prize===0&&r.kind==='スキン大会'&&r.rank<=350&&r.matches<=12));
 const alt=rows[3];assert.equal(alt.players[1],'りむた');assert.equal(alt.teamAccountIds[1],'1033d7e21d6c40dcaa68884afdace41e');assert.match(alt.profiles[1].url,/1033d7e2-1d6c-40dc-aa68-884afdace41e/);
 for(const r of rows){
  const e={policy:V.POLICY,recordId:r.id,source:r.source,rule:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/kung-fu-panda-cup-fortnite-infinite-season-1-official-rules?region=NAC'};
  assert.equal(V.validRow(r,e,players),true);
  assert.equal(V.validRow({...r,kills:r.kills+1},e,players),false);
  assert.equal(V.validRow({...r,prize:1},e,players),false);
  assert.equal(V.validRow({...r,teamAccountIds:r.teamAccountIds.slice().reverse()},e,players),false);
 }
});
test('current production data permits a safe dry-run or exact already-published records',()=>{
 const r=V.publish(true);
 assert.equal(r.added+r.present,5);
 assert.equal(r.prize,0);
});
