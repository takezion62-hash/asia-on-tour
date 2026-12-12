'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('../scripts/attendance-award-recheck.cjs');
const ROOT=path.resolve(__dirname,'..');
const read=n=>JSON.parse(fs.readFileSync(path.join(ROOT,n),'utf8'));
const rule=read('tournament-rules.json').rules.find(r=>r.id==='ch7s5-playstation-cup-zero-build');
const row={id:'example',kind:'参加確認',round:'Qualifier / 参加確認',verified:true,prize:null,rank:80,region:'OCE',tournamentId:rule.id};
test('qualifying cutoff and positive official prizes only, never outside-cutoff or previously confirmed cash',()=>{
 assert.equal(M.route(row).kind,'qualifier');assert.equal(M.route({...row,rank:81}),null);
 assert.equal(M.route({...row,rank:0}),null);assert.equal(M.route({...row,kind:'予選',prize:0}),null);
 assert.equal(M.route({...row,round:'Final / 参加確認',rank:25}).kind,'cash');
 assert.equal(M.route({...row,round:'Final / 参加確認',rank:26}),null);
 assert.equal(M.route({...row,round:'Qualifier / 参加確認',rank:12,prize:0}),null);
});
test('only a complete, mature, exact saved prefix covering the official cutoff can correct a qualifier; cash requires all pages',()=>{
 const candidate={...row,reviewOnly:true,teamAccountIds:['a'.repeat(32)]};
 const cp={complete:true,rankingOrderValid:true,epicIdsRetained:true,pages:2,nextPage:2,totalPages:40,lastSeenRank:200,lastSuccessAt:'2026-11-24T02:00:00Z',proposals:[candidate]};
 const slot={endUtc:'2026-11-23T10:00:00Z'},now=Date.parse('2026-11-25T05:00:00Z');
 assert.ok(M.checkpointProof(cp,row,'qualifier',rule,slot,now));
 assert.equal(M.checkpointProof(cp,row,'cash',rule,slot,now),null);
 for(const bad of [{...cp,complete:false},{...cp,pages:1},{...cp,lastSeenRank:79},{...cp,retryAfter:'2026-11-26T00:00:00Z'},{...cp,lastSuccessAt:'2026-11-23T10:01:00Z'},{...cp,proposals:[{...candidate,rank:79}]},{...cp,proposals:[candidate,candidate]}])
  assert.equal(M.checkpointProof(bad,row,'qualifier',rule,slot,now),null);
});
test('production dry run checks actual saved evidence, preserves all IDs and leaves source and approval files untouched',()=>{
 const manifest='source-results/manifest.json',ledger='approval-history.json';
 const before=[manifest,ledger,M.HISTORY].map(n=>fs.existsSync(path.join(ROOT,n))?fs.readFileSync(path.join(ROOT,n),'utf8'):null);
 const context=M.loadContext(ROOT),out=M.run(ROOT,{dryRun:true});
 assert.deepEqual(out.results.map(r=>r.id),context.results.map(r=>r.id));
 const ids=new Set(out.changes.map(h=>h.id)),entries=new Map(read(ledger).entries.map(e=>[e.recordId,e]));
 for(let i=0;i<out.results.length;i++){
  const old=context.results[i],r=out.results[i];
  if(!ids.has(r.id)){assert.deepEqual(r,old);continue}
  assert.equal(old.kind,'参加確認');assert.equal(old.prize,null);
  for(const k of ['rank','points','kills','matches','vrs','player','source','teamAccountIds'])assert.deepEqual(r[k],old[k]);
  assert.ok(M.verifyPromotion(r,entries.get(r.id),{...context,results:out.results},out.history));
  assert.equal(M.verifyPromotion({...r,prize:r.prize+100},entries.get(r.id),{...context,results:out.results},out.history),false);
 }
 assert.deepEqual([manifest,ledger,M.HISTORY].map(n=>fs.existsSync(path.join(ROOT,n))?fs.readFileSync(path.join(ROOT,n),'utf8'):null),before);
});

test('NVIDIA positive prize prefix is frozen accurately; other cash still needs all pages',()=>{
 const nv=require('../scripts/automatic-nvidia-approval.cjs');
 const n=nv.RULES['ch7s1-nvidia-geforce-rtx-cup'];
 const slot=read('calendar-history/2025-12.json').sessions.find(x=>x.eventId==='S39_NvidiaCup'&&x.region==='NAW');
 const old={id:'auto-s39-example',kind:'参加確認',round:'単一開催枠 / 参加確認',verified:true,prize:null,rank:21,region:'NAW',seasonId:'S39',date:slot.dateJst,tournamentId:n.id};
 const candidate={...old,reviewOnly:true,teamAccountIds:['a'.repeat(32)]};
 const end=Date.parse(slot.endUtc),now=end+48*3600000;
 const cp={complete:false,rankingOrderValid:true,epicIdsRetained:true,pages:1,nextPage:1,totalPages:100,lastSeenRank:100,lastSuccessAt:new Date(end+5*3600000).toISOString(),proposals:[candidate]};
 const frozen=M.checkpointProof(cp,old,'cash',n,slot,now);
 assert.ok(frozen);assert.equal(frozen.complete,false);
 assert.equal(frozen.nextPage,1);assert.equal(frozen.totalPages,100);
 assert.deepEqual(M.checkpointProof(frozen,old,'cash',n,slot,now),frozen);
 assert.equal(M.checkpointProof({...cp,lastSeenRank:40},old,'cash',n,slot,now),null);
 assert.equal(M.checkpointProof({...cp,lastErrorCode:'429'},old,'cash',n,slot,now),null);
 assert.equal(M.checkpointProof(cp,old,'cash',rule,slot,now),null);
});

test('registered PlayStation final partial proof is frozen, but cannot authorize a qualifier or wrong regional boundary',()=>{
 // Synthetic unit-test window: the live archive may not yet contain the
 // final. Production inspect() still requires a real, unique archived slot.
 const eventId=rule.eventIds[0];
 const slot={eventId,sourceWindowId:eventId+'_'+rule.roundWindows.final+'_OCE',
  dateJst:'2026-11-24',startUtc:'2026-11-24T07:00:00Z',endUtc:'2026-11-24T10:00:00Z'};
 const old={...row,round:'Final / 参加確認',rank:20,seasonId:rule.seasonId,date:slot.dateJst};
 const candidate={...old,reviewOnly:true,teamAccountIds:['a'.repeat(32)]};
 const end=Date.parse(slot.endUtc),now=end+48*3600000;
 const cp={complete:false,rankingOrderValid:true,epicIdsRetained:true,pages:1,nextPage:1,totalPages:10,lastSeenRank:100,lastSuccessAt:new Date(end+5*3600000).toISOString(),proposals:[candidate]};
 const frozen=M.checkpointProof(cp,old,'cash',rule,slot,now);
 assert.ok(frozen);assert.equal(frozen.complete,false);assert.deepEqual(M.checkpointProof(frozen,old,'cash',rule,slot,now),frozen);
 assert.equal(M.checkpointProof({...cp,lastSeenRank:25},old,'cash',rule,slot,now),null);
 assert.equal(M.checkpointProof(cp,old,'qualifier',rule,slot,now),null);
});

test('Post Malone attendance is eligible only in the official regional reward ranks',()=>{
 const rules=read('tournament-rules.json').rules.filter(r=>r.id.startsWith('ch8s1-post-malone-icon-'));
 for(const rule of rules)for(const [region,rank] of Object.entries(rule.cosmeticRanks)){
  const row={tournamentId:rule.id,kind:'参加確認',round:'単一開催枠 / 参加確認',verified:true,prize:null,region,rank};
  assert.equal(M.route(row)?.kind,'cosmetic');
  assert.equal(M.route({...row,rank:rank+1}),null);
  assert.equal(M.route({...row,verified:false}),null);
 }
});
test('Post Malone correction accepts only mature exact saved evidence covering the reward boundary',()=>{
 const rule=read('tournament-rules.json').rules.find(r=>r.id==='ch8s1-post-malone-icon-cup-reload');
 const row={id:'test',kind:'参加確認',rank:12,region:'NAW',verified:true,prize:null};
 const candidate={...row,reviewOnly:true};
 const slot={endUtc:'2026-12-10T04:30:00Z'},now=Date.parse('2026-12-11T12:00:00Z');
 const cp={complete:false,rankingOrderValid:true,pages:2,nextPage:2,totalPages:100,lastSeenRank:200,lastSuccessAt:'2026-12-10T10:00:00Z',proposals:[candidate]};
 assert.ok(M.checkpointProof(cp,row,'cosmetic',rule,slot,now));
 assert.equal(M.checkpointProof({...cp,lastSeenRank:99},row,'cosmetic',rule,slot,now),null);
 assert.equal(M.checkpointProof({...cp,proposals:[{...candidate,rank:13}]},row,'cosmetic',rule,slot,now),null);
});

test('original Post Malone OCE mobile reward remains verifiable after Rimuta secondary account is registered',()=>{
 const id='auto-s44-140d2ca2d089',context=M.loadContext(ROOT,{withScans:false});
 const history=read(M.HISTORY),entry=read('approval-history.json').entries.find(e=>e.recordId===id),row=context.results.find(r=>r.id===id);
 assert.ok(row&&entry&&history.entries.some(x=>x.id===id));
 assert.equal(M.verifyPromotion(row,entry,context,history),true);
 const alt='1033d7e21d6c40dcaa68884afdace41e';
 const accounts=context.verifiedAccounts.filter(a=>a.epicAccountId!==alt);
 assert.equal(M.verifyPromotion(row,entry,{...context,verifiedAccounts:[...accounts,{player:'りむた',epicAccountId:alt,confirmed:true}]},history),true);
 assert.equal(M.verifyPromotion(row,entry,{...context,verifiedAccounts:[...accounts.filter(a=>a.player!=='りむた'),{player:'りむた',epicAccountId:alt,confirmed:true}]},history),false);
});
