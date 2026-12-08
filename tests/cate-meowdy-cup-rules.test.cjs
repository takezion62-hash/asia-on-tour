'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const registry=require('../tournament-rules.json'),tournaments=require('../tournaments.json');
const {validateRegistry}=require('../scripts/validate-tournament-rules.cjs');
const {cutoffForWindow,decide}=require('../scripts/automatic-cosmetic-approval.cjs');
const {discover}=require('../scripts/osirion-sync.cjs');
const prefix='ch8s1-champion-cate-meowdy-fncs-',base='S44_ChampionCateMeowdyFNCSCup';
const trioRanks={OCE:30,ASIA:30,ME:30,EU:350,BR:60,NAE:240,NAW:60};
const mobileRanks={OCE:30,ASIA:30,ME:30,EU:200,BR:30,NAE:150,NAW:30};
const variants=[
 ['cup-battle-royale',base,'trio',11,trioRanks],
 ['cup-zero-build',base+'_ZB','trio',11,trioRanks],
 ['mobile-cup',base+'_Mobile','solo',8,mobileRanks]
];
function fixture(v,region='NAE'){
 const [suffix,eventId,team,matches,ranks]=v,id=prefix+suffix,cat=tournaments.catalog.find(x=>x.id===id);
 const windowId=eventId+'_'+region,now=Date.now(),end=now-8*3600000,dateJst='2026-12-12';
 const win={key:'epicgames_'+eventId+'_'+region+'/'+windowId,eventId,windowId,tournamentId:id,seasonId:'S44',series:'skin-cup',kind:'参加確認',round:'単一開催枠 / 参加確認',region,dateJst,end};
 const names=team==='solo'?['A']:['A','B','C'],ids=names.map((_,i)=>['a','b','c'][i].repeat(32));
 const candidateId='auto-s44-'+crypto.createHash('sha256').update(JSON.stringify([eventId+'/'+windowId,ids])).digest('hex').slice(0,12);
 const row={id:candidateId,date:dateJst,region,player:names.join(' / '),players:names,teamAccountIds:ids,seasonId:'S44',chapter:8,season:1,tournamentId:id,event:cat.name,kind:win.kind,round:win.round,rank:ranks[region],points:200,kills:5,vrs:1,matches,prize:null,verified:true,reviewOnly:true,
 source:'https://www.fortnite.com/competitive/events/'+eventId+'/?region='+region+'&round='+windowId};
 const cp={complete:true,rankingOrderValid:true,pages:6,nextPage:6,totalPages:20,lastSeenRank:ranks[region]+1,lastSuccessAt:new Date(now-3600000).toISOString(),proposals:[row]};
 const data={results:[],players:{candidates:names.map(name=>({name}))},verifiedAccounts:names.map((player,i)=>({player,epicAccountId:ids[i],confirmed:true})),tournaments};
 return {id,cat,row,win,cp,data};
}
test('Cate Meowdy has three distinct official rules and rank vs point prizes',()=>{
 assert.deepEqual(validateRegistry(registry,tournaments),[]);
 for(const v of variants){
  const [suffix,event,team,matches,ranks]=v,r=registry.rules.find(x=>x.id===prefix+suffix);
  assert.deepEqual(r.eventIds,[event]);assert.deepEqual(r.cosmeticRanks,ranks);
  assert.equal(r.team,team);assert.equal(r.matchCaps['スキン大会'],matches);
  assert.equal(r.cosmeticPrizes.minimumPoints,team==='solo'?5:8);
  assert.equal(r.cosmeticPrizes.backBlingMinimumPoints,team==='solo'?20:40);
  for(const region of Object.keys(ranks).filter(r=>r!=='ASIA')){
   const {row,win,cp,data}=fixture(v,region);
   assert.equal(cutoffForWindow(win),ranks[region]);
   const result=decide(row,win,cp,data);
   assert.equal(result.approved,true,result.reason);
   assert.equal(result.record.prize,0);assert.equal(result.record.kind,'スキン大会');
   const beyond={...row,rank:ranks[region]+1};
   assert.equal(decide(beyond,win,{...cp,proposals:[beyond]},data).approved,false);
  }
 }
});
test('Cate Meowdy fails closed on NAC, swapped event, incomplete/malformed evidence, missing IDs, duplicate, or excessive matches',()=>{
 for(const v of variants){
  const {row,win,cp,data}=fixture(v);
  assert.equal(cutoffForWindow({...win,region:'NAC',windowId:win.eventId+'_NAC'}),null);
  assert.equal(decide(row,{...win,eventId:base+'_OTHER'},cp,data).approved,false);
  assert.equal(decide(row,win,{...cp,lastSeenRank:row.rank-1},data).approved,false);
  assert.equal(decide(row,win,{...cp,rankingOrderValid:false},data).approved,false);
  assert.equal(decide(row,{...win,end:Date.now()-3600000},cp,data).approved,false);
  assert.equal(decide(row,win,{...cp,proposals:[row,row]},data).approved,false);
  assert.equal(decide(row,win,cp,{...data,verifiedAccounts:data.verifiedAccounts.slice(0,-1)}).approved,false);
  assert.equal(decide(row,win,cp,{...data,results:[row]}).approved,false);
  const excess={...row,matches:row.matches+1};
  assert.equal(decide(excess,win,{...cp,proposals:[excess]},data).approved,false);
  const changed={...row,points:row.points+1};
  assert.equal(decide(changed,win,cp,data).approved,false);
  if(v[2]==='trio'){
   const short={...row,players:row.players.slice(0,2),player:row.players.slice(0,2).join(' / ')};
   assert.equal(decide(short,win,{...cp,proposals:[short]},data).approved,false);
  }
 }
});
test('recent and history discovery recognize all three NAE event IDs with existing cosmetic opt-in',()=>{
 for(const file of ['auto-sync-config.json','history-sync-config.json']){
  const cfg=require('../'+file);assert.equal(cfg.autoApproveCosmetic,true);assert.ok(cfg.reviewSeries.includes('skin-cup'));
  const now=Date.now(),all=variants.map(v=>({eventId:'epicgames_'+v[1]+'_NAE',eventWindows:[{eventWindowId:v[1]+'_NAE',beginTime:new Date(now-12*3600000).toISOString(),endTime:new Date(now-8*3600000).toISOString()}]}));
  const wins=discover(all,tournaments.catalog,{...cfg,fromDate:undefined,toDate:undefined,lookbackDays:7,regions:['NAE']},now);
  assert.equal(wins.length,3);assert.equal(new Set(wins.map(w=>w.tournamentId)).size,3);
 }
});
test('Cate Meowdy validator rejects changes to ranks, point rewards, team format and cash',()=>{
 for(const v of variants){
  for(const change of [r=>r.cosmeticRanks.NAE++,r=>r.cosmeticRanks.NAC=240,r=>r.cosmeticPrizes.minimumPoints++,r=>r.cosmeticPrizes.backBlingMinimumPoints++,r=>r.cashPrizes={currency:'USD'},r=>r.sessionMinutes++,r=>r.team='duo']){
   const copy=JSON.parse(JSON.stringify(registry));change(copy.rules.find(r=>r.id===prefix+v[0]));
   assert.ok(validateRegistry(copy,tournaments).some(e=>String(e).includes('S44 Cate Meowdy')));
  }
 }
});

test('NAE Cate Meowdy outside reward ranks can be archived as participation, never awarded a skin',()=>{
 const {toParticipation}=require('../scripts/participation-archive.cjs');
 for(const v of variants){
  const {row,win}=fixture(v);
  const outside={...row,rank:row.rank+1};
  const result=toParticipation(outside,win,null);
  assert.ok(result);assert.equal(result.status,'出場確認');
  assert.equal(result.prize,null);assert.equal(result.qualification,'unverified');
  assert.equal(toParticipation({...outside,seasonId:'S43'},win,null),null);
  assert.equal(toParticipation(outside,{...win,windowId:win.eventId+'_NAC'},null),null);
 }
});
