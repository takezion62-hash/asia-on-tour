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
 for(const suffix of ['（保存直前）','（保存直前実測）']) {
  assert.equal(jst('2026-12-04 21:49:00 JST'+suffix),expected);
  assert.equal(heartbeat([row('quality','PARTIAL','2026-12-04 21:47 JST','2026-12-04 21:49:00 JST'+suffix)],now).find(r=>r.role==='quality').code,'partial');
 }
 assert.ok(Number.isNaN(jst('2026-12-04 21:49 JST arbitrary')));
});
