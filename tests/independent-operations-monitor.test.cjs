'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ROLES,jst,heartbeat,workflow,liveFreshness,incidentCodes,previousState,changes}=require('../scripts/independent-operations-monitor.cjs');
const H=3600000,now=Date.parse('2026-12-04T14:30:00Z');
function row(role,state,start='未記録',end='未記録'){
 const [,id]=ROLES.find(x=>x[0]===role);
 return {id,user:{login:'takezion62-hash'},body:'- 状態: '+state+'\n- 今回開始: '+start+'\n- 今回完了: '+end+'\n- 最終正常完了: '+end};
}
function run(id,status,conclusion,age){return {id,status,conclusion,created_at:new Date(now-age).toISOString(),updated_at:new Date(now-age).toISOString()};}
test('JST is parsed and unrecorded values remain unknown',()=>{
 assert.equal(jst('2026-12-04 23:00 JST'),Date.parse('2026-12-04T14:00:00Z'));
 assert.ok(Number.isNaN(jst('未記録')));
});
test('first-run grace, stale running record, and completed partial are distinct',()=>{
 const rows=[row('operations','RUNNING','2026-12-04 20:07 JST'),row('scout','初回実行待ち'),row('research','初回実行待ち'),row('quality','PARTIAL','2026-12-04 21:47 JST','2026-12-04 21:49 JST'),row('integration','初回実行待ち')];
 const byRole=Object.fromEntries(heartbeat(rows,now).map(r=>[r.role,r.code]));
 assert.deepEqual(byRole,{operations:'unfinished',scout:'waiting',research:'waiting',quality:'partial',integration:'waiting'});
});
test('foreign comments cannot impersonate team status',()=>{
 const c=row('operations','OK','2026-12-04 23:00 JST','2026-12-04 23:01 JST');
 c.user.login='other';assert.equal(heartbeat([c],now)[0].code,'missing-record');
});
test('latest success survives skipped run; fresh failure is not success',()=>{
 const ok=run(1,'completed','success',H);
 assert.equal(workflow([run(2,'completed','skipped',1000),ok],now).successId,1);
 assert.equal(workflow([run(3,'completed','failure',1000),ok],now).code,'failed');
 assert.equal(workflow([run(3,'in_progress',null,2*H),ok],now).code,'long-running');
});
test('outside LIVE work does not make old success stale; unknown is not success',()=>{
 assert.equal(workflow([run(1,'completed','success',24*H)],now,{required:false}).code,'not-required');
 assert.equal(workflow([],now).code,'success-unverified');
 assert.equal(workflow([run(1,'completed','success',24*H)],now).code,'stale-success');
});
test('LIVE data freshness is distinct from successful action and respects pause',()=>{
 const snapshot={checkedAt:new Date(now-2*H).toISOString()};
 assert.equal(liveFreshness({due:false,snapshot,now}).code,'not-due');
 assert.equal(liveFreshness({due:true,paused:true,snapshot,previousDue:true,now}).code,'provider-paused');
 assert.equal(liveFreshness({due:true,snapshot,previousDue:false,now}).code,'due');
 assert.equal(liveFreshness({due:true,snapshot,previousDue:true,now}).code,'stale-due');
});
test('alerts track changes, not repeated incidents',()=>{
 const a=incidentCodes([{role:'operations',code:'unfinished'}],{live:{code:'ok'}},{code:'not-due'},{code:'ok'});
 assert.deepEqual(a,['ai:operations:unfinished']);
 assert.deepEqual(changes(a,a),{added:[],resolved:[]});
 assert.deepEqual(changes(a,[]),{added:[],resolved:a});
 assert.deepEqual(previousState('<!-- AOT-STATE {"incidents":["ai:operations:unfinished"],"liveDue":true} -->'),{incidents:a,liveDue:true});
});

test('history telemetry degradation is reported independently of successful data freshness',()=>{
 assert.deepEqual(incidentCodes([],{}, {code:'manual-mode'}, {code:'ok',yieldState:'degraded'}),['history:yield-degraded']);
 assert.deepEqual(incidentCodes([],{}, {code:'manual-mode'}, {code:'stale',yieldState:'degraded'}),['history:stale','history:yield-degraded']);
 assert.deepEqual(incidentCodes([],{}, {code:'manual-mode'}, {code:'ok',yieldState:'ok'}),[]);
 assert.deepEqual(incidentCodes([],{}, {code:'manual-mode'}, {code:'disabled',yieldState:'degraded'}),[]);
});

 test('ledger save annotations preserve completed timestamps without accepting arbitrary suffixes',()=>{
 const expected=Date.parse('2026-12-04T12:49:00Z');
 for(const suffix of ['（保存直前）','（保存直前実測）','（保存時刻）']) {
  assert.equal(jst('2026-12-04 21:49:00 JST'+suffix),expected);
  assert.equal(heartbeat([row('quality','PARTIAL','2026-12-04 21:47 JST','2026-12-04 21:49:00 JST'+suffix)],now).find(r=>r.role==='quality').code,'partial');
 }
 assert.ok(Number.isNaN(jst('2026-12-04 21:49 JST arbitrary')));
});

test('actual ledger timestamp formats preserve partial status and reject invalid dates',()=>{
 const samples=[
 ['operations','2026-12-17 19:10:42 JST','2026-12-17 19:11:03.936 JST（保存直前）'],
 ['scout','2026-12-17 15:44:12 JST','2026-12-17 15:44:30 JST（保存直前）'],
 ['research','2026-12-16 18:07:37 JST（実行時刻）','2026-12-16 18:07:56 JST'],
 ['quality','2026-12-16 21:03:17 JST（開始時刻）','2026/12/16 21:03:47 JST（保存直前）'],
 ['integration','2026-12-16 23:07:25.824 JST','2026-12-16 23:07:48.035 JST（保存直前）']
 ];
 const observed=Date.parse('2026-12-17T10:12:37Z');
 const rows=samples.map(([role,start,end])=>row(role,'PARTIAL',start,end));
 assert.deepEqual(heartbeat(rows,observed).map(r=>r.code),Array(5).fill('partial'));
 assert.equal(jst('2026-12-27 06:10:49 JST（実行開始）'),Date.parse('2026-12-26T21:10:49Z'));
 assert.equal(jst('2026-12-26 21:10:17 JST（実行開始時刻）'),Date.parse('2026-12-26T12:10:17Z'));
 assert.equal(jst('2026/12/26 15:18:40 JST（保存時刻）'),Date.parse('2026-12-26T06:18:40Z'));
 assert.equal(jst(samples[0][2]),Date.parse('2026-12-17T10:11:03.936Z'));
 assert.equal(jst('2026-12-06 21:55:22 JST（維持）'),Date.parse('2026-12-06T12:55:22Z'));
 for(const invalid of ['2026-02-30 12:00 JST','2026-12-17 24:00 JST','2026/12-17 12:00 JST','2026-12-17 12:00 JST（任意）'])assert.ok(Number.isNaN(jst(invalid)));
 assert.equal(heartbeat([row('operations','RUNNING','2026-12-17 16:00:00.123 JST')],observed)[0].code,'unfinished');
});
