'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {decide,overlaps,stageFor}=require('../scripts/automatic-s38-team-victory-approval.cjs');
const {runApprovals}=require('../scripts/tournament-approval-router.cjs');
const {recheckSaved}=require('../scripts/saved-candidate-recheck.cjs');
const {validateRegistry}=require('../scripts/validate-tournament-rules.cjs');
const rules=require('../tournament-rules.json'),tournaments=require('../tournaments.json');
const now=Date.parse('2026-12-01T00:00:00Z');
function fixture(team='duo',round=2,region='NAW',rank=7,vrs=1){
 const size=team==='duo'?2:4,names=['A','B','C','D'].slice(0,size),ids=names.map(n=>n.toLowerCase().repeat(32));
 const group=team==='duo'?'Duos':'Squads',eventId='S38_'+group+'VictoryCup',tournamentId='ch6mini2-'+group.toLowerCase()+'-victory-cash-cup';
 const kind=round===1?'予選':'賞金決勝',label='Day 1 · Round '+round,windowId=eventId+'_Round'+round+'_Day1_'+region,key='epicgames_'+eventId+'_'+region+'/'+windowId;
 const id='auto-s38-'+crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,ids])).digest('hex').slice(0,12);
 const source='https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region+'&round='+windowId;
 const date=team==='duo'?'2025-11-09':'2025-11-10',startUtc=date+'T02:00:00Z',end=Date.parse(startUtc)+(round===1?120:60)*60000;
 const row={id,date,region,player:names.join(' / '),players:[...names],...(team==='duo'?{teamAccountIds:[...ids]}:{}),event:group+' Victory Cash Cup',round:label+' / '+kind,kind,tournamentId,seasonId:'S38',rank,vrs,points:round===1?200:vrs*100,kills:20,matches:round===1?7:3,prize:round===1?0:null,source,verified:true};
 const win={key,eventId,windowId,region,dateJst:date,seasonId:'S38',tournamentId,series:'victory-cup',kind,round:row.round,startUtc,end};
 const cp={complete:true,rankingOrderValid:true,totalPages:3,nextPage:3,pages:3,lastSeenRank:500,lastSuccessAt:date+'T08:00:00Z',proposals:[{...row}]};
 const data={results:[],players:{candidates:names.map(name=>({name})),confirmedAliases:{}},tournaments,verifiedAccounts:ids.map((epicAccountId,i)=>({epicAccountId,player:names[i],confirmed:true})),consoleCalendarSessions:[{id:key,sourceWindowId:windowId,eventId,tournamentId,seasonId:'S38',name:row.event,region,dateJst:date,series:'victory-cup',mode:'battle-royale',round:label,stage:round===1?'予選':'決勝',startUtc,endUtc:new Date(end).toISOString(),url:source}]};
 return {row,win,cp,data};
}
const check=x=>decide(x.row,x.win,x.cp,x.data,now);
const editRow=(x,k,v)=>{x.row[k]=v;x.cp.proposals[0][k]=v};
test('S38 all regional qualification boundaries, no cash in qualifiers and correct out-of-cutoff labels',()=>{
 for(const team of ['duo','squad'])for(const region of ['EU','NAC','NAW','ME','BR','OCE']){
  const cutoff=(team==='duo'?200:100)*(['EU','NAC'].includes(region)?2:1);
  for(const rank of [cutoff,cutoff+1]){
   const x=fixture(team,1,region,rank),out=check(x);
   assert.equal(out.approved,true,JSON.stringify(out));assert.equal(out.record.round.endsWith('予選突破'),rank===cutoff);
   assert.equal(out.record.prize,0);assert.equal(out.record.prizePerPlayer,0);
  }
 }
});
test('S38 0-3 VR cash is per player, team total exactly doubles or quadruples',()=>{
 for(const team of ['duo','squad'])for(const vrs of [0,1,2,3]){
  const x=fixture(team,2,'NAW',7,vrs),before=JSON.stringify(x),out=check(x);
  assert.equal(out.approved,true,JSON.stringify(out));
  assert.equal(out.record.prizePerPlayer,100*vrs);assert.equal(out.record.prize,(team==='duo'?200:400)*vrs);
  assert.equal(out.record.teamAccountIds,undefined);assert.equal(JSON.stringify(x),before);
 }
});
test('existing historical router and zero-API saved recheck both reach dedicated S38 approval',()=>{
 for(const [team,round,rank,vrs] of [['duo',1,192,1],['squad',1,138,2],['duo',2,80,0],['squad',2,7,2]]){
  const x=fixture(team,round,'NAW',rank,vrs);
  Object.assign(x.cp,{complete:false,totalPages:100,nextPage:2,pages:2,lastSeenRank:200});
  const config={autoApproveVerified:true},cps={[x.win.key]:x.cp};
  const route=runApprovals([x.row],[x.win],cps,x.data,config,{historical:true});
  assert.equal(route.approved.length,1,JSON.stringify(route.reasons));
  assert.equal(runApprovals([x.row],[x.win],cps,x.data,config,{historical:false}).approved.length,0);
  const offline=recheckSaved({queue:{proposals:[x.row]},checkpoints:cps,windows:[x.win],data:x.data,config,now});
  assert.equal(offline.approved.length,1);assert.equal(offline.next.length,0);
 }
});
test('wrong day/region/IDs, calendar, rank, payout, checkpoint and duplicate cannot publish',()=>{
 for(const edit of [
  x=>x.data.verifiedAccounts.pop(),x=>delete x.row.teamAccountIds,
  x=>editRow(x,'id','auto-s38-000000000000'),x=>x.data.consoleCalendarSessions=[],
  x=>x.data.consoleCalendarSessions.push({...x.data.consoleCalendarSessions[0]}),
  x=>x.win.windowId=x.win.windowId.replace('Day1','Day4'),x=>x.win.region='EU',
  x=>x.win.end++,x=>editRow(x,'points',99),x=>editRow(x,'rank',201),
  x=>editRow(x,'matches',4),x=>x.cp.lastSuccessAt=x.win.startUtc,
  x=>x.cp.lastErrorCode='429',x=>x.cp.proposals[0].kills++,x=>x.cp.rankingOrderValid=false,
  x=>editRow(x,'prize',0),x=>editRow(x,'source','https://example.com/'),
  x=>x.data.results.push({...x.row,id:'manual-mixed',player:'A',players:['A']})
 ]){
  const x=fixture();edit(x);assert.equal(check(x).approved,false,edit.toString());
 }
 const squad=fixture('squad');squad.data.verifiedAccounts.push({...squad.data.verifiedAccounts[0],epicAccountId:'e'.repeat(32)});
 assert.equal(check(squad).approved,false);
 const x=fixture(),cps={[x.win.key]:x.cp,other:x.cp};
 assert.equal(runApprovals([x.row],[x.win],cps,x.data,{autoApproveVerified:true},{historical:true}).approved.length,0);
 const old={...x.row,id:'manual-qualifier',round:'Day 1 · Round 1 / 予選突破'};
 assert.equal(overlaps(old,x.row),false);
});
test('rule master rejects wrong S38 payouts, cutoffs and event identity',()=>{
 assert.deepEqual(validateRegistry(rules,tournaments),[]);
 for(const key of ['ch6mini2-duos-victory-cash-cup','ch6mini2-squads-victory-cash-cup']){
  for(const mutate of [r=>r.teamPrizePerVictory=50,r=>r.advance.NAW=999,r=>r.finalWinPoints=1,r=>r.eventIds=['S43_SquadsVictoryCup'],r=>r.autoApproval=undefined]){
   const clone=JSON.parse(JSON.stringify(rules));mutate(clone.rules.find(r=>r.id===key));assert.ok(validateRegistry(clone,tournaments).length);
  }
 }
});
