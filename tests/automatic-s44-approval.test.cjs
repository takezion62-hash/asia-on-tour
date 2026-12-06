'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {prepare,applyProposals}=require('../scripts/auto-sync-core.cjs');
const {runApprovals}=require('../scripts/tournament-approval-router.cjs');
const {rules}=require('../tournament-rules.json');
const tournaments=require('../tournaments.json'),schedule=require('../schedule.json');
const cash=require('../scripts/automatic-cash-approval.cjs'),perf=require('../scripts/automatic-performance-approval.cjs');
const rule=id=>rules.find(r=>r.id==='ch8s1-'+id);
const flags={autoApproveCash:true,autoApprovePerformance:true};
function fixture(id,region,round,{rank=1,matches=1,vrs=1,points=100}={}){
 const r=rule(id),cat=tournaments.catalog.find(t=>t.id===r.id);
 const s=schedule.sessions.find(s=>s.tournamentId===r.id&&s.region===region&&s.round.endsWith('Round '+round));
 assert.ok(s,'real calendar fixture '+id+' '+region+' '+round);
 const windowId=(r.windowIdPrefix||s.eventId)+'_Event'+s.round.match(/Event (\d+)/)[1]+'Round'+round+'_'+region;
 const win={...s,key:'epicgames_'+s.eventId+'_'+region+'/'+windowId,windowId,round:s.round+' / 参加確認',kind:'参加確認',end:Date.parse(s.endUtc)};
 const accounts=Array.from({length:r.team==='trio'?3:2},(_,i)=>({player:'Fixture '+i,epicAccountId:String(i+1).repeat(32),confirmed:true}));
 const data={results:[],players:{candidates:accounts.map(a=>({name:a.player}))},verifiedAccounts:accounts,tournaments,schedule,updates:{entries:[]}};
 const row=prepare({entries:[{eventId:win.eventId,windowId,teamAccountIds:accounts.map(a=>a.epicAccountId),rank,matches,vrs,points,kills:4}]},{version:1,accounts,windows:[win]},data).proposals[0];
 assert.ok(row,'candidate creation with '+region);
 const now=win.end+5*3600000;
 const cp={proposals:[row],complete:true,rankingOrderValid:true,pages:1,nextPage:1,totalPages:1,lastSeenRank:Math.max(rank,40),lastSuccessAt:new Date(now).toISOString()};
 return {r,win,row,cp,data,now};
}
const decision=f=>(f.r.series==='performance-evaluation'?perf:cash).decide(f.row,f.win,f.cp,f.data,f.now);
test('S44 exact NAE and EU Performance 33-team qualification and individual VR cash',()=>{
 for(const region of ['EU','NAE']){
  const q=fixture('performance-evaluation-trios',region,1,{rank:33});
  assert.equal(perf.qualifierCutoff(q.win),33);
  assert.equal(decision(q).record.prize,0);
  assert.match(decision(q).record.round,/予選突破/);
  const outside=fixture('performance-evaluation-trios',region,1,{rank:34});
  assert.equal(decision(outside).approved,false);
  const final=fixture('performance-evaluation-trios',region,2,{rank:3,vrs:2,matches:4,points:200});
  assert.equal(decision(final).record.prize,2400);
  assert.equal(decision(final).record.prizePerPlayer,800);
  assert.equal(decision(final).record.kind,'Performance決勝');
  const noWin=fixture('performance-evaluation-trios',region,2,{rank:20,vrs:0,points:0});
  assert.equal(decision(noWin).record.prize,0);
 }
});
test('S44 cash rules distinguish qualifiers and cash; retain zero-prize standings',()=>{
 const q=fixture('trios-cash-cup','OCE',1,{rank:34,matches:11});
 assert.equal(decision(q).record.prize,0);
 assert.equal(decision(q).record.kind,'予選');
 assert.doesNotMatch(decision(q).record.round,/突破/);
 const final=fixture('trios-cash-cup','OCE',2,{rank:1,matches:6});
 assert.equal(decision(final).record.prize,900);
 const reload=fixture('reload-duos-cash-cup','EU',1,{rank:1,matches:12});
 assert.equal(decision(reload).record.prize,2000);
 assert.equal(decision(reload).record.kind,'賞金決勝');
 const zero=fixture('reload-duos-cash-cup','EU',1,{rank:21,matches:12});
 assert.equal(decision(zero).record.prize,0);
 const zbq=fixture('reload-zero-build-duos-cash-cup','ME',1,{rank:20,matches:12});
 assert.match(decision(zbq).record.round,/予選突破/);
 const zbf=fixture('reload-zero-build-duos-cash-cup','ME',2,{rank:1,matches:6});
 assert.equal(decision(zbf).record.prize,600);
});
test('S44 fails closed for region, time, identity, rank, match cap, duplicate, and incomplete final',()=>{
 const fresh=()=>fixture('performance-evaluation-trios','NAE',2,{rank:1,matches:4});
 const modify=fn=>{const f=fresh();fn(f);assert.equal(decision(f).approved,false)};
 modify(f=>{f.win.region='NAC'});
 modify(f=>{f.win.end-=60000});
 modify(f=>{f.data.verifiedAccounts.pop()});
 modify(f=>{f.row.matches=5});
 modify(f=>{f.row.points=200});
 modify(f=>{f.row.rank=34});
 modify(f=>{f.now=f.win.end+3600000});
 modify(f=>{f.cp.complete=false;f.cp.totalPages=2});
 modify(f=>{f.cp.proposals.push({...f.row})});
 modify(f=>{f.data.results.push({...f.row,id:'manual-existing'})});
 const f=fixture('performance-evaluation-trios','NAE',1,{rank:33});
 f.cp.totalPages=4;f.cp.lastSeenRank=40;
 assert.equal(decision(f).approved,true);
 f.cp.lastSeenRank=33;
 assert.equal(decision(f).approved,false);
});
test('router respects opt-in flags and publishes S44 records via existing approval pipeline',()=>{
 // Use a calendar-backed fixture and the injected clock for the adapter;
 // no real future tournament is considered finished.
 const f=fixture('performance-evaluation-trios','NAE',2);
 const load=p=>({evaluate:(rows,windows,cps,data)=>{
  if(p.id!=='performance')return {approved:[],held:[]};
  const out=perf.decide(rows[0],windows[0],cps[f.win.key],data,f.now);
  return out.approved?{approved:[out.record],held:[]}:{approved:[],held:[{id:f.row.id,reason:out.reason}]};
 }});
 const run=config=>runApprovals([f.row],[f.win],{[f.win.key]:f.cp},f.data,config,{load});
 assert.equal(run({}).approved.length,0);
 const out=run(flags);assert.equal(out.approved.length,1);
 assert.equal(applyProposals(f.data,out.approved,new Date(f.now).toISOString()),1);
 assert.equal(f.data.results[0].prize,1200);
 assert.equal(f.data.results[0].teamAccountIds,undefined);
});
