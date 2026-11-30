'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {sanitizeWatch,updateWatch,favoriteRows,snapshotWindows}=require('../live-tracker.js');
const NOW=Date.parse('2026-11-30T15:00:00Z');
const row=(vrs,amount)=>({rank:10,players:['A','B'],teamSize:2,points:100,kills:10,vrs,matches:3,prize:amount===null?null:{currency:'USD',basis:'vr',perPlayer:amount,team:amount*2,asia:amount*2}});
const win=(at,r=row(0,0))=>({eventId:'S43_Test',windowId:'S43_Test_Event1_ME',name:'Fixture',region:'ME',start:NOW-3600000,end:NOW+3600000,fetchedAt:at,pagesScanned:5,totalPages:10,rows:[r]});
const snapshot=(w,now=NOW)=>snapshotWindows({version:1,windows:[w]},now);
test('favorite rows first without changing actual ranks or original rows',()=>{
 const rows=[{players:['Other'],rank:1},{players:['A'],rank:12},{players:['B'],rank:5}];
 assert.deepEqual(favoriteRows(rows,['A','B']).map(r=>r.rank),[5,12,1]);
 assert.deepEqual(rows.map(r=>r.rank),[1,12,5]);
});
test('first detection, deduplicated VR and prize growth, correction does not re-alert',()=>{
 const a=updateWatch({favorites:['A']},snapshot(win(NOW-5000)),NOW);
 assert.equal(a.notices.length,1);assert.match(a.notices[0].text,/参加を確認/);
 const b=updateWatch(a,snapshot(win(NOW-4000,row(1,100))),NOW);
 assert.equal(b.notices.length,3);assert.ok(b.notices.some(x=>x.text.includes('新たなVR')));assert.ok(b.notices.some(x=>x.text.includes('暫定賞金')));
 assert.deepEqual(updateWatch(b,snapshot(win(NOW-4000,row(1,100))),NOW),b);
 const c=updateWatch(b,snapshot(win(NOW-3000,row(0,0))),NOW);
 const d=updateWatch(c,snapshot(win(NOW-2000,row(1,100))),NOW);
 assert.equal(d.notices.length,3);
 assert.equal(updateWatch({...d,notices:[]},snapshot(win(NOW-1000,row(1,100))),NOW).notices.length,0);
});
test('unknown values are not zero; no stale, expired, duplicate or older observation notices',()=>{
 const a=updateWatch({favorites:['A']},snapshot(win(NOW-5000,row(null,null))),NOW);
 const b=updateWatch(a,snapshot(win(NOW-4000,row(2,100))),NOW);
 assert.equal(b.notices.length,2);assert.match(b.notices[0].text,/初確認/);
 assert.deepEqual(updateWatch(b,snapshot(win(NOW-6000,row(3,500))),NOW),b);
 assert.equal(updateWatch({favorites:['A']},snapshot(win(NOW-46*60000)),NOW).notices.length,0);
 const expired={...win(NOW-1000),end:NOW};
 assert.equal(updateWatch({favorites:['A']},snapshot(expired),NOW).notices.length,0);
 const duplicate={...win(NOW-1000),rows:[row(1,100),row(2,200)]};
 assert.equal(updateWatch({favorites:['A']},snapshot(duplicate),NOW).notices.length,0);
});
test('initial snapshot never invents a newly achieved VR or prize; persistence caps',()=>{
 const a=updateWatch({favorites:['A']},snapshot(win(NOW-1000,row(3,300))),NOW);
 assert.equal(a.notices.length,1);assert.match(a.notices[0].text,/参加を確認/);
 assert.equal(sanitizeWatch({favorites:Array.from({length:70},(_,i)=>'Player '+i)}).favorites.length,50);
 assert.equal(sanitizeWatch({notices:Array.from({length:110},()=>({text:'x',at:NOW}))}).notices.length,100);
});
