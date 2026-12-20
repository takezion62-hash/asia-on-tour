'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {model,apply}=require('../name-desk.js');
const epic='a'.repeat(32),source='https://fortnitetracker.com/profile/all/First?id='+epic;
const data={candidates:[{name:'First',epicAccountVerified:true,epicAccountId:epic},{name:'Other',epicAccountVerified:true,epicAccountId:'b'.repeat(32)}],confirmedAliases:{Other:['Past']}};
const req={key:'First',from:'First',epic,to:'New',revision:0,source,auto:false,reason:'通常変更'};
const now=Date.parse('2026-12-20T00:00:00Z');
test('display changes preserve keys, aliases, records and reject replays',()=>{
 const before=structuredClone(data),rows=[{player:'First',prize:400}];
 const {next}=apply(data,rows,[req],now);
 assert.deepEqual(data,before);assert.deepEqual(rows,[{player:'First',prize:400}]);
 assert.equal(next.candidates[0].name,'First');assert.deepEqual(next.confirmedAliases,before.confirmedAliases);
 assert.throws(()=>apply(next,rows,[req],now));
 const undo={...req,from:'New',revision:1,reason:'差し戻し',to:'First'};
 const back=apply(next,rows,[undo],now).next;
 assert.equal(model(back,rows,now).people.get('First').current,'First');
 assert.equal(back.candidates[0].nameHistory.length,2);
});
test('batch collisions, stale identity, malicious values, ambiguous accounts fail closed',()=>{
 for(const x of [{epic:'b'.repeat(32)},{to:'Ｏther'},{to:' PAST'},{to:'past'},{to:'<img>'},{source:'javascript:foo'},{date:'2026-02-31'},{date:'2027-01-01'},{auto:1},{reason:'自動検出'}])assert.throws(()=>apply(data,[],[{...req,...x}],now));
 const second={...req,key:'Other',from:'Other',epic:'b'.repeat(32),to:'Second',source:source.replace(epic,'b'.repeat(32))};
 assert.equal(apply(data,[],[req,second],now).changes.length,2);
 assert.throws(()=>apply(data,[],[req,{...second,to:'NEW'}],now));
 const conflict=structuredClone(data);conflict.candidates[1].epicAccountId=epic;
 assert.throws(()=>apply(conflict,[],[req],now));
});
test('fresh independent solo observations require opt in; team, old or conflicting names do not qualify',()=>{
 const rows=[17,18].map(day=>({date:'2026-12-'+day,id:'auto-s44-'+day,verified:true,player:'First',playerRaw:'Observed',source:'https://www.fortnite.com/competitive/events/'+day}));
 const auto=(d,r)=>apply(d,r,[],now,true).changes.length;
 assert.equal(auto(data,rows),0);
 const enabled=apply(data,[],[{...req,auto:true}],now-5*86400000).next;
 assert.equal(auto(enabled,rows),1);
 for(const bad of [[rows[0]],[rows[0],rows[0]],[rows[0],{...rows[1],playerRaw:'Another'}],rows.map(x=>({...x,playerRaw:'First'})),rows.map(x=>({...x,players:['First','Other'],player:'First / Other',playerRaw:'Observed / Other'}))])assert.equal(auto(enabled,bad),0);
});
