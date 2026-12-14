'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {inventory}=require('../scripts/published-attendance-evidence.cjs');
function fixture(){
 const eventId='S44_TriosCashCup',windowId=eventId+'_Event1Round1_ME',key='epicgames_'+eventId+'_ME/'+windowId;
 const names=['A','B','C'],team=names.map((_,i)=>String(i+1).repeat(32));
 const id='auto-s44-'+crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,team])).digest('hex').slice(0,12);
 const source='https://www.fortnite.com/competitive/events/'+eventId+'/?region=ME&round='+windowId;
 const row={id,date:'2026-12-08',region:'ME',seasonId:'S44',tournamentId:'trios',event:'Trios Cash Cup',player:names.join(' / '),players:names,rank:65,points:200,kills:20,vrs:1,matches:6,source,kind:'参加確認',round:'Event 1 · Round 1 / 参加確認',prize:null,verified:true,teamAccountIds:team};
 const win={key,eventId,windowId,region:'ME',dateJst:row.date,seasonId:'S44',tournamentId:'trios',series:'cash-cup',round:row.round,end:Date.parse('2026-12-08T10:00:00Z')};
 const rule={id:'trios',seasonId:'S44',series:'cash-cup',eventIds:[eventId],source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/example'};
 const cp={rankingOrderValid:true,nextPage:1,pages:1,totalPages:2,lastSeenRank:100,complete:false,lastSuccessAt:'2026-12-08T15:00:00Z',proposals:[structuredClone(row)]};
 const ledger={entries:[{id,recordId:id,source,decision:'published',policy:'attendance-only'}]};
 const s={data:{results:[row],players:{},tournaments:{catalog:[{id:'trios',name:row.event,seasonId:'S44',team:'trio'}]},verifiedAccounts:names.map((player,i)=>({player,epicAccountId:team[i],confirmed:true}))},scans:{history:{windows:{[key]:cp}}},windows:[win],ledger,reviewedIds:[],now:Date.parse('2026-12-14T13:00:00Z')};
 return {s,rule,row,cp,win,key};
}
test('protected attendance-only record is eligible for evidence review without changing any record or approval',()=>{
 const {s,rule}=fixture(),before=JSON.stringify(s),r=inventory(s,[rule]);
 assert.equal(r.total,1);assert.equal(r.protected,1);assert.equal(r.evidenceReady,1);
 assert.equal(r.entries[0].reason,'rule-registered');assert.equal(r.entries[0].coverage.kind,'partial');
 assert.equal(r.changesAuthorized,0);assert.equal(r.additionalProviderRequests,0);
 assert.equal(JSON.stringify(s),before);assert.equal(JSON.stringify(r).includes('1'.repeat(32)),false);
});
test('absent regional/tournament rule never becomes a classification or payout',()=>{
 const {s}=fixture(),r=inventory(s,[]);
 assert.equal(r.entries[0].reason,'rule-review-required');assert.equal(r.changesAuthorized,0);
 assert.equal(r.entries[0].ruleSource,null);
});
test('other protected policies and prior correction histories stay protected',()=>{
 const {s,rule,row}=fixture();s.ledger.entries[0].policy='verified-rule';
 assert.equal(inventory(s,[rule]).entries[0].reason,'policy-specific-replay-required');
 s.ledger.entries[0].policy='attendance-only';s.reviewedIds.push(row.id);
 assert.equal(inventory(s,[rule]).entries[0].reason,'prior-review-protected');
});
test('conflicting checkpoint, stale scan and duplicate approvals fail closed',()=>{
 const {s,rule,cp,key}=fixture();
 s.scans.auto={windows:{[key]:{...structuredClone(cp),proposals:[{...cp.proposals[0],rank:66}]}}};
 assert.equal(inventory(s,[rule]).entries[0].reason,'conflicting-checkpoint');
 delete s.scans.auto;cp.lastSuccessAt='2026-12-08T12:00:00Z';
 assert.equal(inventory(s,[rule]).entries[0].reason,'mature-ranking-proof-missing');
 s.ledger.entries.push({...s.ledger.entries[0]});
 assert.equal(inventory(s,[rule]).entries[0].reason,'ambiguous-approval');
});
test('verified roster and deterministic original ID cannot be replaced',()=>{
 const {s,rule,cp}=fixture();cp.proposals[0].teamAccountIds.reverse();
 assert.equal(inventory(s,[rule]).entries[0].reason,'identity-proof-missing-or-conflicting');
});
test('calendar ambiguity and published collisions remain held',()=>{
 const {s,rule,win,row}=fixture();s.windows.push({...win});
 assert.equal(inventory(s,[rule]).entries[0].reason,'missing-or-ambiguous-window');
 s.windows.pop();s.data.results.push({...row,id:'other-record',kind:'予選'});
 assert.equal(inventory(s,[rule]).entries[0].reason,'published-collision');
});
test('all attendance rows appear exactly once in report and duplicate source IDs fail closed',()=>{
 const {s,rule,row}=fixture();s.data.results.push({...row});
 const r=inventory(s,[rule]);assert.equal(r.total,2);assert.equal(r.evidenceReady,0);
 assert.equal(r.counts['invalid-published-record'],2);assert.equal(r.bySeason.S44.total,2);
});
