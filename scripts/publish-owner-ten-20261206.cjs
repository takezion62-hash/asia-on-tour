'use strict';
// Exact owner screenshots and original Fortnite Tracker UUIDs, 2026-12-06 JST.
const fs=require('node:fs'),path=require('node:path'),ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-ten-20261206';
const MEMBERS=[
  [
    "ぷろぼこ",
    "Puroboko",
    "7992a13b-46a2-4f30-a29b-4b6fa67c99e1"
  ],
  [
    "みやぐらーる",
    "みやぐらーる",
    "dff2ea39-6a1f-44e6-af71-c9d2aa28ebd0"
  ],
  [
    "かえん",
    "UC.かえん",
    "4dbef8dc-fe76-47ff-93cf-ba32fe549223"
  ],
  [
    "huggyfv",
    "huggyfv",
    "c640a465-776d-4417-bd9e-bedee4c68928"
  ],
  [
    "ちからV2",
    "ちからv2",
    "2512ed08-9c99-409f-b69d-2cc3de7c35c6"
  ],
  [
    "あおねこ",
    "Celis あおねこ416",
    "32fab8de-7cd0-41a1-aa87-fabf285e40f0"
  ],
  [
    "Xeno",
    "Xeno",
    "0a00aafa-f3e4-4dce-b1e6-9de37908e040"
  ],
  [
    "R1ze",
    "R1ze",
    "2fda3f8f-2c27-49f5-b57d-aee2c7c8b3f0"
  ],
  [
    "さかな",
    "Ary sakanaxyz",
    "5ef725c9-8356-4e41-84c2-bc7251d1814d"
  ],
  [
    "ゆったり",
    "ゆったり",
    "db893425-c285-4d81-a025-a5b4db45d266"
  ],
  [
    "Aster",
    "Aster",
    "0165b42f-4fa6-4033-852c-86b2c8fa2c71"
  ],
  [
    "rara",
    "rara",
    "3f961b08-6225-468a-acaa-8b6ba77cfb69"
  ],
  [
    "Jaemon",
    "Jaemon",
    "dcc5f4df-088a-4bca-b405-8b9b0fb2f97c"
  ],
  [
    "あーくじーじば",
    "あーくじーじば",
    "f51c103c-4d35-4fec-a109-731f76c6abc7"
  ],
  [
    "Spanky.K",
    "Blue_P Spanky.K",
    "5025a85e-213f-46f8-a18b-1141721b7415"
  ]
];
const TARGETS=[
  [
    "2264",
    "duo",
    "2025-12-06",
    "ME",
    1,
    11,
    100,
    3,
    0,
    1,
    200,
    [
      0,
      1
    ]
  ],
  [
    "051908",
    "duo",
    "2025-12-13",
    "ME",
    4,
    12,
    100,
    3,
    4,
    1,
    200,
    [
      2,
      3
    ]
  ],
  [
    "052345",
    "duo",
    "2025-12-06",
    "NAW",
    1,
    8,
    100,
    3,
    11,
    1,
    200,
    [
      4,
      5
    ]
  ],
  [
    "2267",
    "duo",
    "2025-12-10",
    "NAW",
    2,
    11,
    100,
    3,
    8,
    1,
    200,
    [
      6,
      7
    ]
  ],
  [
    "2268",
    "duo",
    "2025-12-10",
    "NAW",
    2,
    15,
    100,
    3,
    6,
    1,
    200,
    [
      8,
      9
    ]
  ],
  [
    "052917",
    "duo",
    "2025-12-15",
    "NAW",
    4,
    13,
    100,
    3,
    8,
    1,
    200,
    [
      10,
      1
    ]
  ],
  [
    "2270",
    "series",
    "2026-01-26",
    "ME",
    2,
    38,
    198,
    12,
    6,
    0,
    150,
    [
      11
    ]
  ],
  [
    "2271",
    "series",
    "2026-01-26",
    "ME",
    2,
    39,
    196,
    12,
    10,
    0,
    150,
    [
      12
    ]
  ],
  [
    "054316",
    "solo",
    "2024-06-24",
    "OCE",
    4,
    49,
    100,
    3,
    2,
    1,
    100,
    [
      13
    ]
  ],
  [
    "2273",
    "solo",
    "2024-08-12",
    "OCE",
    9,
    13,
    100,
    2,
    9,
    1,
    100,
    [
      14
    ]
  ]
];
const META={
 duo:['ch7s1-reload-duos-victory','Reload Duos Victory Cup','S39_ReloadCashVictoryCup_Dec','S39_ReloadCashVictoryCup','S39',7,1,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-1-official-rules'],
 series:['ch7s1-solo-series-finals','Solo Series Finals','S39_SoloSeriesCupFinal','S39_SoloSeriesCupFinal','S39',7,1,'https://fortnitetracker.com/events/epicgames_S39_SoloSeriesCupFinal_ME?window=S39_SoloSeriesCupFinal_Day2_ME&sm=S39_SoloSeriesCupFinal_CumulativeLeaderboardDef'],
 solo:['ch5s3-solo-victory-cup','Solo Victory Cup Battle Royale','S30_SoloVictoryCashCup','S30_SoloVictoryCashCup','S30',5,3,'https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-3-official-rules']
};
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_TEN '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];

const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};
const id=t=>POLICY+'-'+t[1]+'-'+t[3].toLowerCase()+'-'+t[2]+'-r'+t[5];
const window=t=>META[t[1]][3]+'_'+(t[1]==='series'?'Day2':'Event'+t[4]+'Round2')+'_'+t[3];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+META[t[1]][2]+'_'+t[3]+'?window='+window(t)+(t[1]==='series'?'&sm=S39_SoloSeriesCupFinal_CumulativeLeaderboardDef':'');
function project(t,players){
 const [shot,type,date,region,event,rank,points,matches,kills,vrs,prize,indices]=t,m=META[type],ms=indices.map(i=>MEMBERS[i]),aliases=aliasMap(players),people=ms.map(x=>aliases.get(x[0]));
 must(people.every(Boolean)&&new Set(people).size===people.length,'unresolved roster');
 return {id:id(t),date,region,event:m[1],round:type==='series'?'Day 1–2 Finals / 賞金決勝':'Event '+event+' · Round 2 / 賞金決勝',kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:ms.map(x=>x[1]).join(' / '),profiles:ms.map((x,i)=>({name:people[i],url:profile(x)})),teamAccountIds:ms.map(x=>norm(x[2])),rank,points,matches,kills,vrs,prize,...(type==='duo'?{teamPrize:prize,prizePerPlayer:100}:{}),source:source(t),verified:true,seasonId:m[4],chapter:m[5],season:m[6],tournamentId:m[0],note:'2026/12/6提供Tracker画像 '+shot+'・本人プロフィールUUID。'+(type==='series'?'2026/01/25〜26（JST）2日間の累計最終結果。Day 2終了日に1件のみ計上。個人$150。':'決勝1VR・個人$100。')+' 実際の入金は未確認。出典: '+m[7]};
}
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 try{const x=project(t,players);return e?.policy===POLICY&&e.recordId===r.id&&e.source===x.source&&e.rule===META[t[1]][7]&&Object.keys(x).filter(k=>k!=='note').every(k=>JSON.stringify(r[k])===JSON.stringify(x[k]))}catch{return false}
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

 const before=rows.length,allocated=arr=>arr.reduce((n,r)=>n+personalCents(r)*roster(r).length,0),cash=allocated(rows),added=[],present=[];
 must(TARGETS.length===10&&TARGETS.reduce((n,t)=>n+t[10],0)===1700,'batch total');
 for(const t of TARGETS){
  const r=project(t,players),m=META[t[1]],cat=tournaments.catalog.find(x=>x.id===m[0]);
  must(cat?.name===m[1]&&cat.seasonId===m[4]&&cat.team===(t[1]==='duo'?'duo':'solo')&&cat.sourceEventIds.includes(m[2]),'catalog '+r.id);
  if(t[1]==='series')must(r.matches===12&&r.rank>=26&&r.rank<=50&&r.prize===150,'ME cumulative payout');
  else {const rule=read('tournament-rules.json').rules.find(x=>x.id===m[0]);must(rule?.prizePerVictory===100&&r.points===100&&r.vrs===1&&r.matches<=3,'VR payout');}
  if(t[1]!=='solo'){const slots=read('calendar-history/'+r.date.slice(0,7)+'.json').sessions.filter(x=>x.sourceWindowId===window(t)&&x.dateJst===r.date&&x.region===r.region&&x.eventId===m[2]);must(slots.length===1,'calendar '+r.id);}
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:m[7],evidence:'Owner Tracker screenshot '+t[0]+'; exact leaderboard, scores, profile links and individual payout.'};
  must(validRow(r,e,players),'proof mismatch '+r.id);
  const sameWindow=x=>{try{const u=new URL(x.source);return (u.searchParams.get('window')||u.searchParams.get('round'))===window(t)}catch{return false}};
  const overlaps=rows.filter(x=>x.id===r.id||(x.region===r.region&&x.tournamentId===r.tournamentId&&x.date===r.date&&x.kind==='賞金決勝'&&(sameWindow(x)||t[1]==='series'||/Round\s*2/.test(x.round||''))&&(x.rank===r.rank||roster(x).some(n=>r.players.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>r.teamAccountIds.includes(uid(p.url)))||(x.teamAccountIds||[]).some(v=>r.teamAccountIds.includes(norm(v))))));
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result requires review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval');
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected cash/count delta');
 if(added.length)require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-06',title:'ME/NAW/OCE 過去大会10戦績',description:'提供Tracker画像10件、ASIA賞金$1,700。S39 Reloadデュオ決勝6件、Solo Series Finals 2日間合計2件、S30ソロ決勝2件。',recordIds:added.map(r=>r.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_TEN '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
