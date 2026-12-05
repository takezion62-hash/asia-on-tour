'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {summarize}=require('../team-chemistry.js');
const deps={classify:r=>({id:r.team,team:r.team,mode:r.mode||'reload',sourceEventIds:['S43_Test']}),source:r=>({eventId:'S43_Test',roundId:r.window}),prize:r=>r.prizePerPlayer||0,qualification:r=>r.qualified===true,outside:r=>r.qualified===false};
const row=(over={})=>({verified:true,players:['A','B'],team:'duo',date:'2026-12-01',region:'NAW',window:'Event1Round1_NAW',round:'Round 1 / 予選',kind:'予選',rank:12,points:300,kills:10,matches:5,vrs:2,prize:0,source:'https://www.fortnite.com/',qualified:true,...over});
const final=row({window:'Event1Round2_NAW',round:'Round 2 / 賞金決勝',kind:'賞金決勝',matches:3,vrs:1,prize:200,prizePerPlayer:100});
test('pair counts rounds and only focal player prize, VR weighted by matches',()=>{
 const result=summarize([row(),final,{...final,id:'another'}],'A',{},deps);
 const [g]=result.groups;
 assert.equal(g.count,2);assert.equal(g.prize,100);assert.equal(g.vrRate,3/8);assert.equal(g.qualRate,1);
 assert.deepEqual(g.members,['B']);assert.equal(result.duplicates,1);assert.equal(g.evidence.length,2);
});
test('lineups and individual partners remain distinct; filters keep formats separate',()=>{
 const trio=row({players:['A','C','B'],team:'trio',window:'Event2Round1_NAW',qualified:false});
 const squad=row({players:['A','B','C','D'],team:'squad',window:'Event3Round1_NAW'});
 const input=[row(),trio,squad];
 const pair=summarize(input,'A',{},deps).groups;
 assert.equal(pair.find(g=>g.members[0]==='B').count,3);
 const lineup=summarize(input,'A',{group:'lineup',team:'trio'},deps).groups;
 assert.equal(lineup.length,1);assert.deepEqual(lineup[0].members,['B','C']);assert.equal(lineup[0].qualRate,0);
 assert.equal(summarize(input,'A',{region:'EU'},deps).groups.length,0);
 assert.equal(summarize(input,'A',{mode:'battle-royale'},deps).groups.length,0);
});
test('unknown values do not become losses, awards, or zero VR rates',()=>{
 const unknown=row({qualified:undefined,prize:null,matches:null,vrs:null});
 const g=summarize([unknown],'A',{},deps).groups[0];
 assert.equal(g.qualRate,null);assert.equal(g.qualifiers,1);assert.equal(g.qualifierKnown,0);
 assert.equal(g.vrRate,null);assert.equal(g.prizeUnknown,1);
 const share=summarize([row({prize:200,prizePerPlayer:null})],'A',{},deps).groups[0];
 assert.equal(share.prize,0);assert.equal(share.prizeUnknown,1);
});
test('conflicts, incomplete rosters and provisional records never enter the analysis',()=>{
 const input=[row(),row({rank:13}),row({window:'2',players:['A'],team:'duo'}),row({window:'3',verified:false}),row({window:'4',participationOnly:true}),row({window:'5',reviewOnly:true}),row({window:'6',partial:true}),row({window:'7',kind:'参加確認'})];
 const result=summarize(input,'A',{},deps);assert.equal(result.groups.length,0);assert.equal(result.excluded,2);
});
test('sorting by prize uses individual confirmed amounts; inputs are unchanged',()=>{
 const input=[row(),{...final,players:['A','Z']}];const before=JSON.stringify(input);
 const result=summarize(input,'A',{sort:'prize'},deps);assert.deepEqual(result.groups.map(g=>g.members[0]),['Z','B']);assert.equal(JSON.stringify(input),before);
});
