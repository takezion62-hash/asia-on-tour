'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {prepare,verifyPromotion,correction,rankGuard}=require('../scripts/published-attendance-qualifier-apply.cjs');
const {POLICIES}=require('../scripts/published-attendance-qualifier-preview.cjs');
const {buildWindows}=require('../scripts/published-attendance-phase5.cjs');
function fixture(){
 const tournamentId='ch8s1-trios-cash-cup',p=POLICIES[tournamentId],eventId=p.event,windowId=eventId+'_Event1Round1_ME',key='epicgames_'+eventId+'_ME/'+windowId;
 const names=['A','B','C'],team=names.map((_,i)=>String(i+1).repeat(32));
 const id='auto-s44-'+crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,team])).digest('hex').slice(0,12);
 const source='https://www.fortnite.com/competitive/events/'+eventId+'/?region=ME&round='+windowId;
 const row={id,date:'2026-12-08',region:'ME',seasonId:'S44',tournamentId,event:'Trios Cash Cup',player:names.join(' / '),players:names,rank:65,points:200,kills:20,vrs:1,matches:6,source,kind:'参加確認',round:'Event 1 · Round 1 / 参加確認',prize:null,verified:true,teamAccountIds:team};
 const cat={id:tournamentId,name:row.event,seasonId:'S44',team:'trio',series:'cash-cup',mode:'battle-royale',sourceEventIds:[eventId]};
 const session={tournamentId,name:cat.name,seasonId:'S44',series:cat.series,eventId,sourceWindowId:windowId,region:'ME',dateJst:row.date,startUtc:'2026-12-08T07:00:00Z',endUtc:'2026-12-08T10:00:00Z',url:source};
 const windows=buildWindows([row],[cat],[session]);
 const rule={id:tournamentId,seasonId:'S44',series:'cash-cup',team:'trio',eventIds:[eventId],source:p.source+'?region=NAC',advance:{ME:33},matchCaps:{予選:11}};
 const cp={rankingOrderValid:true,nextPage:1,pages:1,totalPages:2,lastSeenRank:100,complete:false,lastSuccessAt:'2026-12-08T15:00:00Z',proposals:[structuredClone(row)]};
 const entry={id,recordId:id,source,decision:'published',policy:'attendance-only'};
 const s={data:{results:[row],players:{},tournaments:{catalog:[cat]},verifiedAccounts:names.map((player,i)=>({player,epicAccountId:team[i],confirmed:true}))},scans:{history:{windows:{[key]:cp}}},windows,ledger:{entries:[entry]},reviewedIds:[],now:Date.parse('2026-12-14T13:00:00Z')};
 const ctx={...s.data,sessions:()=>[session]};
 return {s,master:{rules:[rule]},row,entry,ctx,cp,history:{version:1,entries:[]}};
}
test('zero-cash correction preserves original ID, facts and ledger and replays frozen proof',()=>{
 const {s,master,row,entry,ctx,history}=fixture(),before=JSON.stringify(s);
 const p=prepare(s,master,history,ctx);
 assert.equal(p.changes.length,1);assert.equal(p.results.length,1);assert.equal(p.ranking.ok,true);
 const r=p.results[0];assert.equal(r.id,row.id);assert.equal(r.rank,row.rank);assert.equal(r.kills,row.kills);assert.equal(r.prize,0);
 assert.equal(r.kind,'予選');assert.equal(r.qualification,'outside-cutoff');assert.equal(r.status,'通過圏外');
 assert.equal(JSON.stringify(s),before);
 assert.ok(verifyPromotion(r,entry,{...ctx,results:p.results},master,p.history));
 const again=prepare({...s,data:{...s.data,results:p.results}},master,p.history,{...ctx,results:p.results});
 assert.equal(again.changes.length,0);
});
test('tampering with original approval, proof, facts or rule invalidates replay',()=>{
 const {s,master,entry,ctx,history}=fixture();
 const p=prepare(s,master,history,ctx),r=p.results[0],context={...ctx,results:p.results};
 assert.equal(verifyPromotion({...r,kills:99},entry,context,master,p.history),false);
 assert.equal(verifyPromotion(r,{...entry,decision:'other'},context,master,p.history),false);
 const bad=structuredClone(p.history);bad.entries[0].proof.scans.history.windows[Object.keys(bad.entries[0].proof.scans.history.windows)[0]].lastSeenRank=10;
 assert.equal(verifyPromotion(r,entry,context,master,bad),false);
 const changed=structuredClone(master);changed.rules[0].advance.ME=32;
 assert.equal(verifyPromotion(r,entry,context,changed,p.history),false);
});
test('no promotion for an already known positive cash record or a qualifying rank',()=>{
 const {s,master,row,ctx,history,cp}=fixture();
 row.rank=20;cp.proposals[0].rank=20;
 assert.equal(prepare(s,master,history,ctx).changes.length,0);
 assert.equal(correction({...row,prize:100},{result:'eliminated',suggested:{kind:'予選',prize:0},cutoff:10}),null);
});
test('ranking guard rejects points or bonus changes',()=>{
 const {s,row}=fixture();
 assert.equal(rankGuard([row],[{...row,kills:999}],s.data.tournaments).ok,false);
});

// In the CLI, phase5's exports are unavailable until its main body finishes.
// Emulate that state even though this test normally imports the finished module.
test('immutable replay does not require an initialized phase5 CLI export',()=>{
 const {s,master,ctx,history}=fixture();
 const cli=require.resolve('../scripts/published-attendance-phase5.cjs');
 const original=require.cache[cli].exports;
 try{
  require.cache[cli].exports={};
  const p=prepare(s,master,history,ctx);
  assert.equal(p.changes.length,1);
  assert.equal(p.held.length,0);
 }finally{require.cache[cli].exports=original}
});
