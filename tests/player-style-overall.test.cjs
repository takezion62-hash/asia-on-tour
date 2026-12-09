'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {allTimeProfiles}=require('../player-style.js');
const {overallRadar}=require('../player-style-view.js');
const classify=r=>({id:r.tournamentId,team:r.team,mode:r.mode,series:'victory-cup'});
const helpers={classify,seasonOf:r=>r.seasonId,individualPrize:r=>r.team==='solo'&&typeof r.prize==='number'?r.prize:0};
const row=(n,i,extra={})=>({id:n+'-'+i,player:n,date:'2026-01-0'+i,region:'ME',event:'Cup',tournamentId:'cup',round:'Round 2 / 賞金決勝',kind:'賞金決勝',rank:1,points:100,kills:5,vrs:1,matches:3,verified:true,prize:null,seasonId:'S40',team:'solo',mode:'battle-royale',...extra});
test('all seasons and formats combine; unknown prize and missing data stay unknown',()=>{
 const rows=[row('A',1),row('A',2,{seasonId:'S41',team:'duo',mode:'reload',players:['A','B'],kills:20}),row('A',3,{verified:false}),row('A',4,{reviewOnly:true})];
 const p=allTimeProfiles(rows,helpers).get('A');
 assert.equal(p.records,2);assert.equal(p.seasons,2);assert.equal(p.teams,2);assert.equal(p.modes,2);assert.equal(p.cash,null);assert.equal(p.scores.combat,null);assert.equal(p.overall,null);
 assert.match(overallRadar(p),/全シーズン・全大会形式/);assert.doesNotMatch(overallRadar(p),/class="style-radar-shape"/);
});
test('within-window placement and separate team kill cohorts produce five bounded axes',()=>{
 const rows=[];
 for(let i=1;i<=3;i++)for(let j=0;j<6;j++)rows.push(row('P'+j,i,{rank:j+1,kills:20-j,vrs:j===0?1:0,prize:j===0?100:0}));
 const p=allTimeProfiles(rows,helpers),best=p.get('P0'),last=p.get('P5');
 assert.ok(best.scores.achievement>last.scores.achievement);assert.ok(best.scores.combat>last.scores.combat);assert.ok(best.scores.stability>last.scores.stability);
 assert.ok(Object.values(best.scores).every(n=>Number.isInteger(n)&&n>=0&&n<=100));assert.ok(Number.isInteger(best.overall));assert.match(overallRadar(best),/style-radar-shape/);
 const mixed=rows.concat(Array.from({length:6},(_,j)=>row('T'+j,4,{team:'duo',players:['T'+j,'U'+j],kills:500+j,rank:j+1})));
 assert.equal(allTimeProfiles(mixed,helpers).get('P0').scores.combat,best.scores.combat);
});
test('duplicate ID and overlapping window are not counted twice',()=>{
 const r=row('A',1);assert.equal(allTimeProfiles([r,{...r}],helpers).get('A').records,1);
 assert.equal(allTimeProfiles([r,{...r,id:'other'}],helpers).has('A'),false);
 assert.equal(allTimeProfiles([r,{...r,kills:8}],helpers).has('A'),false);
});
