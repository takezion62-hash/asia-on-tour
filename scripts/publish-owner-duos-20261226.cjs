'use strict';
// Owner-provided Tracker screenshots (2026-12-26), exact original profile links and scores.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-duos-20261226';
const MEMBERS=[
 ["ナルトのかぐやを探しています","ナルトのかぐやを探しています","a48e6562-6921-423d-96f2-f53c6ea42546"],
 ["Jaemon","Jaemon","dcc5f4df-088a-4bca-b405-8b9b0fb2f97c"],
 ["らいりー","gents-c らいりーやけん","45154de4-6607-4676-9af4-b1240ee0ac7e"],
 ["えあるやけん","えあるやけん","6f99feed-c68c-4e54-84dd-8eb54beaea88"],
 ["えるし","えるし","e42a1bf1-e8b2-4e6a-bf80-3dc97c073061"],
 ["wickesy","wickesy","b2b0fbd1-cf4e-4b51-b01d-83f8c5d03cc0"],
 ["はひふへほちょちょちょ","はひふへほちょちょちょ","c4591ed4-fd0f-45bd-8a16-75eae51fbb22"],
 ["Rqzrim3","Rqzrim3","5995a0b9-03a9-49a2-94fb-b13fd3e0a08b"],
 ["FLC kyousuke","FLC kyousuke","f9eefaa9-4745-4b61-8cc2-89a72b598316"],
 ["ぱやぱやの和田もひ","VRS ダークネスもひ次郎","35ac3b8d-870d-40d5-b25d-aec767721188"],
 ["Vall","Vallhd","c3cbde22-018a-40a2-87c7-d4969aa2d83f"],
 ["Michael","Michael","e4d80acb-6e73-4dba-96d5-6aae0e5ac103"],
 ["VocalJupiter547","VocalJupiter547","b67663bb-439e-4781-a17b-55a71cd6fbde"],
 ["kurockyy","kurockyy","f3c80d1d-ca05-456f-a33b-d13fa33b80dd"],
 ["Jaemon","Jaemon.K","dcc5f4df-088a-4bca-b405-8b9b0fb2f97c"]
];
// Image, season, JST date, region, event, rank, team kills, roster, points, matches, individual USD
const TARGETS=[
 [1,"S39","2025-12-21","NAC",1,770,43,[0,14],270,10,50],
 [2,"S39","2025-12-21","NAC",1,807,18,[2,3],269,10,50],
 [3,"S39","2025-12-21","ME",1,114,27,[1,4],294,9,50],
 [4,"S29","2024-04-01","NAC",4,51,12,[5,1],100,3,100],
 [5,"S29","2024-03-23","NAC",2,98,1,[6,1],100,2,100],
 [6,"S26","2023-09-24","OCE",3,8,23,[7,8],100,3,100],
 [7,"S26","2023-09-24","OCE",3,14,12,[9,1],100,2,100],
 [8,"S26","2023-09-24","OCE",3,20,13,[10,11],100,3,100],
 [9,"S26","2023-09-24","OCE",3,25,7,[12,13],100,2,100]
];
const META={
 S39:['ch7s1-one-million-unreal-cup','$1 Million Unreal Cup','S39_1MillionUnrealCup','S39_1MillionUnrealCup',7,1,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-unreal-cup-chapter-7-season-1-official-rules'],
 S29:['ch5s2-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S29_DuosZBVictoryCashCup','S29_DuosZBVictoryCashCup',5,2,'https://www.fortnite.com/news/victory-cash-cups-chapter-5-season-2-official-rules'],
 S26:['ch4s4-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S26_DuosZBVictoryCashCup','S26_DuosZBVictoryCashCup',4,4,'https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-4-official-rules']
};
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_DUOS_20261226 '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];
const id=t=>POLICY+'-'+t[1].toLowerCase()+'-'+t[3].toLowerCase()+'-e'+t[4]+'-r'+t[5];
const window=t=>t[1]==='S39'?'S39_1MillionUnrealCup_'+t[3]:META[t[1]][3]+'_Event'+t[4]+'Round2_'+t[3];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+META[t[1]][2]+'_'+t[3]+'?window='+window(t);
const label=t=>t[1]==='S39'?'Session 1 / 賞金決勝':'Event '+t[4]+' · Round 2 / 賞金決勝';
const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 const [shot,s,date,region,event,rank,kills,indices,points,matches,each]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),names=aliasMap(players),people=ms.map(m=>names.get(m[0]));

 return people.every(Boolean)&&e?.policy===POLICY&&e.recordId===r.id&&e.source===source(t)&&e.rule===meta[6]&&
 r.date===date&&r.region===region&&r.seasonId===s&&r.chapter===meta[4]&&r.season===meta[5]&&r.tournamentId===meta[0]&&r.event===meta[1]&&r.round===label(t)&&r.kind==='賞金決勝'&&r.rank===rank&&r.points===points&&r.matches===matches&&r.kills===kills&&r.vrs===1&&r.prize===2*each&&r.teamPrize===2*each&&r.prizePerPlayer===each&&r.verified===true&&r.source===source(t)&&
 JSON.stringify(r.players)===JSON.stringify(people)&&r.player===people.join(' / ')&&r.playerRaw===ms.map(m=>m[1]).join(' / ')&&
 JSON.stringify(r.teamAccountIds)===JSON.stringify(ms.map(m=>norm(m[2])))&&Array.isArray(r.profiles)&&r.profiles.length===ms.length&&ms.every((m,i)=>r.profiles[i].name===people[i]&&r.profiles[i].url===profile(m));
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
 must(TARGETS.length===9&&TARGETS.reduce((n,t)=>n+t[7].length*t[10],0)===1500,'batch award total');
 for(const t of TARGETS){
  const [shot,s,date,region,event,rank,kills,indices,points,matches,each]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),people=ms.map(m=>aliases.get(m[0]));
  const cat=tournaments.catalog.find(x=>x.id===meta[0]);
  must(cat?.name===meta[1]&&cat.seasonId===s&&cat.team==='duo'&&cat.sourceEventIds.includes(meta[2]),'catalog mismatch '+id(t));
  if(s==='S39'){
   const rule=read('tournament-rules.json').rules.find(x=>x.id===meta[0]);must(rule?.source===meta[6]&&rule.cashPrizes.tiers[region].find(x=>rank<=x.through)?.perTeam===2*each,'Unreal payout rule');
   const slots=read('calendar-history/2025-12.json').sessions.filter(x=>x.sourceWindowId===window(t)&&x.dateJst===date&&x.region===region&&x.eventId===meta[2]);must(slots.length===1,'Unreal session mismatch');
  }
  const r={id:id(t),date,region,event:meta[1],round:label(t),kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:ms.map(m=>m[1]).join(' / '),profiles:ms.map((m,i)=>({name:people[i],url:profile(m)})),teamAccountIds:ms.map(m=>norm(m[2])),rank,points,matches,kills,vrs:1,prize:2*each,teamPrize:2*each,prizePerPlayer:each,source:source(t),verified:true,seasonId:s,chapter:meta[4],season:meta[5],tournamentId:meta[0],note:'2026/12/26提供Tracker画像 '+shot+'・本人UUID・'+(s==='S39'?'順位賞金':'決勝1VR')+' 各$'+each+'。入金自体は未確認。規則: '+meta[6]};
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:meta[6],evidence:'Tracker screenshot '+shot+'; exact event, rank, team score, original profile UUIDs and USD '+each+' per player.'};
  must(validRow(r,e,players),'proof mismatch '+r.id);
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===date&&x.region===region&&x.tournamentId===meta[0]&&(/Round\s*2|賞金決勝/.test(x.round||'')||x.kind==='賞金決勝')&&(x.rank===rank||roster(x).some(n=>people.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>ms.some(m=>uid(p.url)===norm(m[2]))))));
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result needs review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval '+r.id);
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected count/cash delta');
 if(added.length)require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-26',title:'Unreal Cupとゼロビルドデュオ決勝の9戦績',description:'NAC・MEのUnreal Cup 3組、NAC・OCEのZero Build Duos Victory Cup 6組。賞金合計$1,500。',recordIds:added.map(x=>x.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_DUOS_20261226 '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
