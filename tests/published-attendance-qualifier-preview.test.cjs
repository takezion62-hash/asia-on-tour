'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {plan,POLICIES}=require('../scripts/published-attendance-qualifier-preview.cjs');
function fixture(rank=34){
 const tournamentId='ch8s1-trios-cash-cup',p=POLICIES[tournamentId],eventId=p.event,windowId=eventId+'_Event1Round1_ME',key='epicgames_'+eventId+'_ME/'+windowId;
 const names=['A','B','C'],team=names.map((_,i)=>String(i+1).repeat(32));
 const id='auto-s44-'+crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,team])).digest('hex').slice(0,12);
 const source='https://www.fortnite.com/competitive/events/'+eventId+'/?region=ME&round='+windowId;
 const row={id,date:'2026-12-08',region:'ME',seasonId:'S44',tournamentId,event:'Trios Cash Cup',player:names.join(' / '),players:names,rank,points:200,kills:20,vrs:1,matches:6,source,kind:'参加確認',round:'Event 1 · Round 1 / 参加確認',prize:null,verified:true,teamAccountIds:team};
 const win={key,eventId,windowId,region:'ME',dateJst:row.date,seasonId:'S44',tournamentId,series:'cash-cup',round:row.round,end:Date.parse('2026-12-08T10:00:00Z')};
 const rule={id:tournamentId,seasonId:'S44',series:'cash-cup',team:'trio',eventIds:[eventId],source:p.source+'?region=NAC',advance:{ME:33},matchCaps:{予選:11}};
 const cp={rankingOrderValid:true,nextPage:1,pages:1,totalPages:2,lastSeenRank:100,complete:false,lastSuccessAt:'2026-12-08T15:00:00Z',proposals:[structuredClone(row)]};
 const ledger={entries:[{id,recordId:id,source,decision:'published',policy:'attendance-only'}]};
 const s={data:{results:[row],players:{},tournaments:{catalog:[{id:tournamentId,name:row.event,seasonId:'S44',team:'trio'}]},verifiedAccounts:names.map((player,i)=>({player,epicAccountId:team[i],confirmed:true}))},scans:{history:{windows:{[key]:cp}}},windows:[win],ledger,reviewedIds:[],now:Date.parse('2026-12-14T13:00:00Z')};
 return {s,master:{rules:[rule]},row,cp,win,rule};
}
test('exact cutoff and first excluded rank remain distinct; preview preserves data and original approval',()=>{
 for(const [rank,result,label] of [[33,'qualified','予選突破'],[34,'eliminated','予選敗退']]){
  const {s,master}=fixture(rank),before=JSON.stringify(s),r=plan(s,master);
  assert.equal(r.proposed,1);assert.equal(r.counts[result],1);
  assert.equal(r.proposals[0].suggested.round,'Event 1 · Round 1 / '+label);
  assert.equal(r.proposals[0].suggested.prize,0);
  assert.equal(r.changesAuthorized,0);assert.equal(r.rankingImpactVerified,false);
  assert.equal(JSON.stringify(s),before);
 }
});
test('cutoff not crossed is held even if scan has a completion marker',()=>{
 const {s,master,cp}=fixture(33);cp.lastSeenRank=33;cp.complete=true;
 assert.equal(plan(s,master).holds[0].reason,'qualifier-boundary-unproven');
});
test('changed or absent official rule is never silently replaced by old cutoff',()=>{
 const {s,master,rule}=fixture();rule.advance.ME=32;
 assert.equal(plan(s,master).holds[0].reason,'rule-registry-mismatch');
 assert.equal(plan(s,{rules:[]}).holds[0].reason,'rule-registry-mismatch');
});
test('finals, unknown regions, unsupported dates and excessive matches stay held',()=>{
 for(const [field,value,reason] of [['round','Event 1 · Round 2 / 参加確認','not-supported-qualifier-window'],['region','NAC','rule-scope-mismatch'],['date','2026-12-04','rule-scope-mismatch']]){
  const {s,master,row}=fixture();row[field]=value;
  assert.equal(plan(s,master).holds[0].reason,reason);
 }
 const {s,master,row,cp}=fixture();row.matches=12;cp.proposals[0].matches=12;
 assert.equal(plan(s,master).holds[0].reason,'qualifier-window-or-match-cap-mismatch');
});
test('conflicting saved proof and protected non-attendance policies remain held',()=>{
 const {s,master,cp}=fixture();cp.proposals[0].rank=99;
 assert.equal(plan(s,master).holds[0].reason,'conflicting-checkpoint');
 cp.proposals[0].rank=34;s.ledger.entries[0].policy='verified-rule';
 assert.equal(plan(s,master).holds[0].reason,'policy-specific-replay-required');
});
test('contradictory final and duplicate record fail closed',()=>{
 const {s,master,row}=fixture();
 s.data.results.push({...row,id:'final',date:'2026-12-09',kind:'賞金決勝',round:'Event 1 · Round 2 / 賞金決勝',source:row.source.replace('Round1','Round2')});
 assert.equal(plan(s,master).holds[0].reason,'contradictory-final-record');
 s.data.results.pop();s.data.results.push({...row});
 assert.equal(plan(s,master).proposed,0);assert.equal(plan(s,master).holds.length,2);
});
test('unknown tournament remains in the denominator, not a guessed qualification',()=>{
 const {s,master,row}=fixture();row.tournamentId='unknown';
 const r=plan(s,master);
 assert.equal(r.total,1);assert.equal(r.proposed,0);assert.equal(r.holds[0].reason,'rule-not-in-initial-batch');
});
