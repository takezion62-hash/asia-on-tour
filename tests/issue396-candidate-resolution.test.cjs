'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {planIssue396,SPECS}=require('../scripts/resolve-issue396-candidates.cjs');
const now=Date.parse('2026-12-17T14:30:00Z');
function fixture(id){
 const spec=SPECS[id],skin=!!spec.existing,region=spec.region,season=skin?'S43':'S39',date=skin?'2026-11-26':'2025-12-05';
 const event=skin?'S43_ScottPilgrimCup':'S39_ReloadCashVictoryCup_Dec',window=skin?event+'_'+region:'S39_ReloadCashVictoryCup_Event1Round1_OCE';
 const tournamentId=skin?'ch7s5-scott-pilgrim-cup-battle-royale':'ch7s1-reload-duos-victory',key='epicgames_'+event+'_'+region+'/'+window;
 const source='https://www.fortnite.com/competitive/events/'+event+'/?region='+region+'&round='+window;
 const name=skin?'Scott Pilgrim Cup Battle Royale':'Reload Duos Victory Cup',players=['A','B'],ids=spec.ids||['a'.repeat(32),'b'.repeat(32)];
 const [points,kills,vrs,matches]=spec.stats||[70,6,0,2];
 const row={id,date,region,seasonId:season,tournamentId,event:name,source,verified:true,rank:spec.rank,player:'A / B',players,teamAccountIds:ids,points,kills,vrs,matches,kind:skin?'参加確認':'予選',round:skin?'単一開催枠 / 参加確認':'Event 1 · Round 1 / 予選',prize:skin?null:0,reviewOnly:skin};
 const session={sourceWindowId:window,eventId:event,region,dateJst:date,tournamentId,seasonId:season,url:source,startUtc:skin?'2026-11-25T15:00:00.000Z':'2025-12-05T07:00:00.000Z',endUtc:skin?'2026-11-25T18:00:00.000Z':'2025-12-05T07:20:00.000Z'};
 const cp={rankingOrderValid:true,nextPage:8,pages:8,totalPages:skin?100:8,complete:true,lastSeenRank:800,lastSuccessAt:'2026-12-01T00:00:00Z',proposals:[structuredClone(row)]};
 const old={...row,id:spec.existing,kind:'スキン大会',prize:0,source:'https://fortnitetracker.com/events/epicgames_'+event+'_'+region+'?window='+window,profiles:players.map((n,i)=>({name:n,url:'https://fortnitetracker.com/profile/all/'+n+'/events?id='+ids[i]}))};
 const db={results:skin?[old]:[],ledger:{entries:[]},reviewed:{entries:[]},reviews:{auto:{proposals:[]},history:{proposals:[row]}},statuses:{auto:{},history:{}},scans:{auto:{windows:{}},history:{windows:{[key]:cp}}},tournaments:{catalog:[{id:tournamentId,name,team:'duo',seasonId:season,sourceEventIds:[event]}]},calendar:{[date.slice(0,7)]:[session]}};
 if(!skin)db.calendar['2025-12'].push({...session,sourceWindowId:'S39_ReloadCashVictoryCup_Event1Round1_mg_OCE',dateJst:'2025-12-06',startUtc:'2025-12-06T02:00:00.000Z',endUtc:'2025-12-06T04:00:00.000Z'});
 return {db,row,old,cp,key};
}
test('exact cosmetic duplicates resolve without mutating results, queues, or scores on input',()=>{
 for(const id of ['auto-s43-c9a6c9fdac23','auto-s43-f590483da611']){
  const {db}=fixture(id),before=structuredClone(db),p=planIssue396(db,{now});
  assert.equal(p.resolved.length,1);assert.equal(p.resolved[0].decision,'already-published');
  assert.equal(p.next.reviews.history.proposals.length,0);assert.deepEqual(db,before);
  assert.equal(planIssue396({...db,...p.next},{now}).resolved.length,0);
 }
});
test('four specifically voided candidates become non-publication decisions; replacement remains untouched',()=>{
 for(const id of Object.keys(SPECS).filter(x=>x.startsWith('auto-s39'))){
  const {db,row}=fixture(id);db.reviews.history.proposals.push({...row,id:'other',date:'2025-12-06'});
  const p=planIssue396(db,{now});
  assert.equal(p.resolved.length,1);assert.equal(p.resolved[0].decision,'voided-not-published');assert.equal(p.next.reviews.history.proposals[0].id,'other');
 }
});
test('rank, roster, saved feed, maturity and published-source conflicts stay pending',()=>{
 for(const edit of [
  ({old})=>old.rank++,
  ({old})=>old.profiles[0].url='https://fortnitetracker.com/profile/all/A/events?id='+'f'.repeat(32),
  ({cp})=>cp.lastSuccessAt='2026-11-25T18:01:00Z',
  ({db,cp,key})=>{db.scans.auto.windows[key]=structuredClone(cp);db.scans.auto.windows[key].proposals[0].rank++},
  ({old})=>old.source=old.source.replace('fortnitetracker.com','invalid.test')
 ]){
  const f=fixture('auto-s43-c9a6c9fdac23');edit(f);const p=planIssue396(f.db,{now});
  assert.equal(p.resolved.length,0);assert.equal(p.held.length,1);assert.equal(p.next.reviews.history.proposals.length,1);
 }
});
test('void decision refuses missing replacement and already published candidate',()=>{
 for(const edit of [({db})=>db.calendar['2025-12'].pop(),({db,row})=>db.results.push({...row})]){
  const f=fixture('auto-s39-8cf1ec947954');edit(f);assert.equal(planIssue396(f.db,{now}).resolved.length,0);
 }
});
test('rank discrepancy IDs outside the exact allowlist are never removed',()=>{
 const {db,row}=fixture('auto-s43-c9a6c9fdac23');row.id='auto-s44-abb2ba914880';
 assert.equal(planIssue396(db,{now}).resolved.length,0);
});
