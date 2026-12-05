'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {prepare,analyze}=require('../team-chemistry.js');
const opts={classify:r=>({id:'cup',team:r.team||'duo',mode:r.mode||'reload'}),sourceOf:r=>({eventId:'S43_Cup',roundId:r.window}),personalPrize:r=>r.prize||0};
const row=(id,extra={})=>({id,date:'2026-12-02',region:'NAW',players:['A','B'],verified:true,rank:5,points:100,kills:10,kind:'予選',round:'Event 1 · Round 1 / 予選突破',matches:4,vrs:1,prize:0,window:id,...extra});
test('counts unique team appearances, distinguishes team VR and known individual prize',()=>{
 const a=row('a'),b=row('b',{kind:'賞金決勝',round:'Event 1 · Round 2 / 賞金決勝',prize:200,prizePerPlayer:100,vrs:2,matches:3});
 const unknown=row('c',{matches:null,vrs:null,prize:null,round:'Event 2 · Round 1 / 予選'});
 const q=prepare([a,{...a},b,unknown,row('d',{verified:false})],'A',opts);
 const p=analyze(q).entries[0];
 assert.equal(p.count,3);assert.equal(p.cash,100);assert.equal(p.cashKnown,2);
 assert.equal(p.vrs,3);assert.equal(p.matches,7);assert.equal(p.vrRate,3/7);
 assert.equal(p.qualKnown,1);assert.equal(p.qualifyRate,1);
});
test('conflicting overlapping rows excluded; explicit failure counts, unknown does not',()=>{
 const a=row('a'),b=row('b',{window:'a',rank:7});
 const c=row('c',{round:'Event 2 · Round 1 / 予選',note:'突破圏外の予選記録'});
 const q=prepare([a,b,c,row('d',{round:'予選',matches:null,vrs:null})],'A',opts);
 const p=analyze(q).entries[0];assert.equal(q.excluded,2);assert.equal(p.count,2);assert.equal(p.qualKnown,1);assert.equal(p.qualifyRate,0);
});
test('trio lineup vs partner grouping and region/mode filtering; single eligible member never receives team total',()=>{
 const a=row('a',{team:'trio',players:['A'],teamPlayers:['A','B','C'],kind:'Performance決勝',prize:1200,prizePerPlayer:400});
 const b=row('b',{team:'trio',players:['A','C','B'],region:'EU',prize:0});
 const c=row('c',{team:'trio',players:['A'],teamPlayers:['A','D','E'],prize:1200,prizePerPlayer:undefined});
 const q=prepare([a,b,c,row('d',{team:'trio',players:['A','B']})],'A',opts);
 assert.equal(q.excluded,1);
 const p=analyze(q,{team:'trio',view:'lineups'}).entries[0];assert.deepEqual(p.people,['B','C']);assert.equal(p.count,2);assert.equal(p.cash,400);
 assert.equal(analyze(q,{team:'trio',region:'EU'}).entries.length,2);
 assert.equal(analyze(q,{team:'trio',mode:'battle-royale'}).entries.length,0);
 assert.equal(analyze(q,{team:'trio',view:'lineups'}).entries[1].cash,null);
});
