'use strict';
// Owner-provided Tracker screenshots (2026-12-27), exact original profile links and scores.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-finals-20261227';
const MEMBERS=[
 ["ぱやぱやの和田もひ","VRS ダークネスもひ次郎","35ac3b8d-870d-40d5-b25d-aec767721188"],
 ["Jaemon","Jaemon","dcc5f4df-088a-4bca-b405-8b9b0fb2f97c"],
 ["やわらちゃんねる","やわらちゃんねる","2d51da0c-1048-4b0b-b988-a5d7eeb15707"],
 ["ティルトしない","ティルトしない","49079bfd-d3d1-47f4-8c0e-41426e305106"],
 ["Lnano","Lnano","ad807754-b8fa-405e-8e3b-3f71c9a5b47e"],
 ["Rickdayo","Rickdayo","ecf7e7ad-f137-4a39-a9ad-c6739168f9c7"],
 ["Cafe","Cafe","917816c4-7f6e-4d21-b9b6-0e73918ccf08"],
 ["potfren","potfren","1e43b44a-91c4-4587-a051-8f3f84999023"],
 ["TELEGRAM_DEMON_X","TELEGRAM_DEMON_X","3197539a-0661-4c52-b974-2352f5de4654"],
 ["ごっとこた","ごっとこた","353403dd-1bd0-4a9f-8d1f-bc85471d3bad"],
 ["Raito","Raito","83558d8a-3873-485d-a25c-7f0787ec70c6"],
 ["TEITEI","TEITEI","b410ecc8-6342-4e7b-96a1-43815cbd2a0d"],
 ["Fuukun","Fuukun","fd65e10f-657e-42f5-9fe1-5d3a9348004a"],
 ["Rise","Rise","635ed9f3-69cf-4720-b1ec-25e0575fd76b"],
 ["Job","Job","dcd62fd5-78bb-4381-9c33-ac13c0138164"],
 ["RADWIMPSǃ","RADWIMPSǃ","b19b9ef8-3cea-4ecc-ba6e-5746173fd1b8"]
];
// Image, season, JST date, region, event, rank, team kills, members, points, matches, individual USD, VR
const TARGETS=[
 [1,"S26","2023-09-17","OCE",2,8,17,[0,1],100,2,100,1],
 [2,"S26","2023-09-17","OCE",2,23,12,[2,3],100,3,100,1],
 [3,"S26","2023-09-17","OCE",2,25,10,[4,5],100,3,100,1],
 [4,"S25","2023-07-23","OCE",4,18,12,[6,1],100,3,100,1],
 [5,"S25","2023-07-23","OCE",4,24,7,[7,8],100,3,100,1],
 [6,"S24","2023-04-09","OCE",2,8,23,[9,6,1],100,3,100,1],
 [7,"S37","2025-08-09","NAC",1,3,14,[10,11,12],100,4,400,1],
 [8,"S35","2025-05-22","NAW",2,24,7,[13,11,14],78,6,100,0],
 [9,"S29","2024-05-24","ME",4,3,27,[15,11],311,6,150,1]
];
// Tracker event and window prefixes differ for FNCS Showdown.
const META={
  "S24": [
    "ch4s2-zb-trios-victory-cash-cup",
    "ZB Trios Victory Cash Cup",
    "S24_TriosZBVictoryCashCup",
    "S24_TriosZBVictoryCashCup",
    4,
    2,
    "https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-2-official-rules"
  ],
  "S25": [
    "ch4s3-zero-build-duos-victory-cup",
    "Zero Build Duos Victory Cup",
    "S25_DuosZBVictoryCashCup",
    "S25_DuosZBVictoryCashCup",
    4,
    3,
    "https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-3-official-rules"
  ],
  "S26": [
    "ch4s4-zero-build-duos-victory-cup",
    "Zero Build Duos Victory Cup",
    "S26_DuosZBVictoryCashCup",
    "S26_DuosZBVictoryCashCup",
    4,
    4,
    "https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-4-official-rules"
  ],
  "S37": [
    "ch6s4-performance-evaluation-trios",
    "Fortnite Performance Evaluation",
    "S37_PerformanceEvaluation",
    "S37_PerformanceEvaluation",
    6,
    4,
    "https://www.fortnite.com/competitive/events/S37_PerformanceEvaluation?region=NAC&round=S37_PerformanceEvaluation_Event1Round2_NAC"
  ],
  "S35": [
    "ch6s2-fncs-showdown",
    "FNCS Showdown",
    "S35_FNSCShowdown",
    "S35_FNCSShowdown",
    6,
    2,
    "https://www.fortnite.com/competitive/events/S35_FNSCShowdown?region=NAW&round=S35_FNCSShowdown_Event2Round2_NAW"
  ],
  "S29": [
    "ch5s2-duos-console-zb-cash-cup",
    "Duos Console ZB Cash Cup",
    "S29_ConsoleCashCupsZB",
    "S29_ConsoleCashCupsZB",
    5,
    2,
    "https://www.fortnite.com/competitive/rules-guidelines/rules-library/console-cash-cups-chapter-5-season-2-official-rules?lang=en-US&region=NAC"
  ]
};
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_FINALS_20261227 '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];
const id=t=>POLICY+'-'+t[1].toLowerCase()+'-'+t[3].toLowerCase()+'-e'+t[4]+'-r'+t[5];
const window=t=>META[t[1]][3]+'_Event'+t[4]+'Round2_'+t[3];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+META[t[1]][2]+'_'+t[3]+'?window='+window(t);
const label=t=>'Event '+t[4]+' · Round 2 / 賞金決勝';
const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 const [shot,s,date,region,event,rank,kills,indices,points,matches,each,vrs]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),names=aliasMap(players),people=ms.map(m=>names.get(m[0]));

 return people.every(Boolean)&&e?.policy===POLICY&&e.recordId===r.id&&e.source===source(t)&&e.rule===meta[6]&&
 r.date===date&&r.region===region&&r.seasonId===s&&r.chapter===meta[4]&&r.season===meta[5]&&r.tournamentId===meta[0]&&r.event===meta[1]&&r.round===label(t)&&r.kind==='賞金決勝'&&r.rank===rank&&r.points===points&&r.matches===matches&&r.kills===kills&&r.vrs===vrs&&r.prize===ms.length*each&&r.teamPrize===ms.length*each&&r.prizePerPlayer===each&&r.verified===true&&r.source===source(t)&&
 JSON.stringify(r.players)===JSON.stringify(people)&&r.player===people.join(' / ')&&r.playerRaw===ms.map(m=>m[1]).join(' / ')&&
 JSON.stringify(r.teamAccountIds)===JSON.stringify(ms.map(m=>norm(m[2])))&&Array.isArray(r.profiles)&&r.profiles.length===ms.length&&ms.every((m,i)=>r.profiles[i].name===people[i]&&r.profiles[i].url===profile(m));
}
// Verified session before the calendar reclassified the new catalog entry.
// https://github.com/takezion62-hash/asia-on-tour/blob/cc442005b8a9885c654cd0b07d37cd7333536666/calendar-history/2025-05.json
const archivedShowdown={"id":"epicgames_S35_FNSCShowdown_NAW/S35_FNCSShowdown_Event2Round2_NAW","seasonId":"S35","name":"FNCS Showdown","eventId":"S35_FNSCShowdown","region":"NAW","tournamentId":"S35_FNSCShowdown","series":"unknown","mode":"unknown","round":"Event 2 · Round 2","stage":"決勝","sourceWindowId":"S35_FNCSShowdown_Event2Round2_NAW","startUtc":"2025-05-22T01:00:00.000Z","endUtc":"2025-05-22T04:00:00.000Z","dateJst":"2025-05-22","timeJst":"10:00","url":"https://www.fortnite.com/competitive/events/S35_FNSCShowdown/?region=NAW&round=S35_FNCSShowdown_Event2Round2_NAW"};
function verifySession(sessions,t){
 const [,season,date,region]=t,eventId=META[season][2],sourceWindowId=window(t);
 const matches=sessions.filter(x=>x.sourceWindowId===sourceWindowId||x.id==='epicgames_'+eventId+'_'+region+'/'+sourceWindowId);
 if(!matches.length&&sourceWindowId===archivedShowdown.sourceWindowId)matches.push(archivedShowdown);
 const x=matches[0];
 must(matches.length===1&&x.sourceWindowId===sourceWindowId&&x.eventId===eventId&&x.region===region&&x.dateJst===date&&x.stage==='決勝'&&
      (season!=='S35'||(x.startUtc===archivedShowdown.startUtc&&x.endUtc===archivedShowdown.endUtc)),'calendar mismatch '+id(t));
}
function publish(dry){
 const rows=readResults(ROOT).rows,players=read('players.json'),tournaments=read('tournaments.json'),ledger=read('approval-history.json'),updates=read('updates.json');
 players.confirmedAliases ||= {};
 const aliases=aliasMap(players),known=new Set(players.candidates.map(p=>p.name)),owners=new Map(),byName=new Map(),targetIds=new Set(MEMBERS.map(m=>norm(m[2])));
 function capture(id,name){id=norm(id);if(!/^[0-9a-f]{32}$/.test(id)||!name)return;name=aliases.get(name)||name;
  if(targetIds.has(id)){if(!owners.has(id))owners.set(id,new Set());owners.get(id).add(name)}
  if(!byName.has(name))byName.set(name,new Set());byName.get(name).add(id);
 }
 for(const r of rows){const people=roster(r);for(const p of r.profiles||[])capture(uid(p.url),p.name);if(r.profileUrl)capture(uid(r.profileUrl),people[0]);if(r.teamAccountIds?.length===people.length)r.teamAccountIds.forEach((v,i)=>capture(v,people[i]));}
 for(const p of players.candidates){capture(p.epicAccountId,p.name);capture(uid(p.trackerProfileUrl),p.name)}
 let changes=0;
 for(const m of MEMBERS){const [given,raw,uuid]=m,key=norm(uuid),ids=owners.get(key)||new Set();
  must(ids.size<=1,'UUID has multiple owners '+given);
  const existing=ids.size?[...ids][0]:null;
  const named=aliases.get(given)||aliases.get(raw);
  must(!existing||!named||existing===named,'UUID and provided name disagree '+given+' '+existing+' '+named);
  const name=existing||named||given;
  must(!byName.has(name)||byName.get(name).has(key),'different UUID under same name '+given);
  if(!known.has(name)){must(!aliases.has(name),'new canonical name is an alias');players.candidates.push({name,initials:Array.from(name.replace(/\s/gu,'')).slice(0,2).join(''),accent:'cyan',desc:'提供Fortnite Tracker順位表と本人プロフィールに基づく海外賞金戦績。',trackerProfileUrl:profile(m),epicAccountId:key,epicAccountVerified:true});known.add(name);aliases.set(name,name);changes++;}
  for(const alias of new Set([given,raw])){must(!aliases.has(alias)||aliases.get(alias)===name,'alias conflict '+alias);if(!aliases.has(alias)){(players.confirmedAliases[name]??=[]).push(alias);aliases.set(alias,name);changes++}}
 }
 const before=rows.length,allocated=arr=>arr.reduce((n,r)=>n+personalCents(r)*roster(r).length,0),cash=allocated(rows);
 const added=[],present=[];
 must(TARGETS.length===9&&TARGETS.reduce((n,t)=>n+t[7].length*t[10],0)===3100,'batch award total');
 for(const t of TARGETS){
  const [shot,s,date,region,event,rank,kills,indices,points,matches,each,vrs]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),people=ms.map(m=>aliases.get(m[0]));
  const cat=tournaments.catalog.find(x=>x.id===meta[0]);
  must(cat?.name===meta[1]&&cat.seasonId===s&&cat.team===(ms.length===3?'trio':'duo')&&cat.sourceEventIds.includes(meta[2]),'catalog mismatch '+id(t));
  if(s==='S35'||s==='S37'){
   verifySession(read('calendar-history/'+date.slice(0,7)+'.json').sessions,t);
  }
  const r={id:id(t),date,region,event:meta[1],round:label(t),kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:ms.map(m=>m[1]).join(' / '),profiles:ms.map((m,i)=>({name:people[i],url:profile(m)})),teamAccountIds:ms.map(m=>norm(m[2])),rank,points,matches,kills,vrs,prize:ms.length*each,teamPrize:ms.length*each,prizePerPlayer:each,source:source(t),verified:true,seasonId:s,chapter:meta[4],season:meta[5],tournamentId:meta[0],note:'2026/12/27提供Tracker画像 '+shot+'・本人UUID・'+(s==='S29'||s==='S35'?'順位賞金':'決勝1VR')+' 各$'+each+'。'+(shot===2?'やわらちゃんねるは提供者の確認により既存の選手IDに紐付け。':'')+'入金自体は未確認。出典: '+meta[6]};
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:meta[6],evidence:'Tracker screenshot '+shot+'; exact event, rank, team score, original profile UUIDs and USD '+each+' per player.'};
  must(validRow(r,e,players),'proof mismatch '+r.id);
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===date&&x.region===region&&x.tournamentId===meta[0]&&(/Round\s*2|賞金決勝/.test(x.round||'')||x.kind==='賞金決勝')&&(x.rank===rank||roster(x).some(n=>people.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>ms.some(m=>uid(p.url)===norm(m[2]))))));
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result needs review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval '+r.id);
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected count/cash delta');
 if(added.length)require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-27',title:'OCE・NAC・NAW・MEのデュオ／トリオ決勝9戦績',description:'OCEのゼロビルド6組、NAC Performance Evaluation、NAW FNCS Showdown、ME Duos Console ZB Cash Cup。賞金合計$3,100。',recordIds:added.map(x=>x.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_FINALS_20261227 '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish,verifySession};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
