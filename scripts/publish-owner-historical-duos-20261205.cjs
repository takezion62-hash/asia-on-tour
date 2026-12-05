'use strict';
// Owner-provided Tracker screenshots (2026-12-05), exact original profile links and scores.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-historical-duos-20261205';
const MEMBERS=[
  [
    "Asuka",
    "Asuka",
    "c34fb8f4-e6da-4345-a26c-d5bf33847f52"
  ],
  [
    "Rabbit",
    "Rabbit",
    "ec15b328-67e6-418c-b4db-64f1490403bd"
  ],
  [
    "くあくあ",
    "くあくあまま",
    "a66b050f-ad52-47b8-ad30-440dc5cf71a2"
  ],
  [
    "神櫻神遊神楽舞",
    "神櫻神遊神楽舞",
    "1c3cbd9a-3184-4d4b-b21d-1caaf058692a"
  ],
  [
    "takayuki0910",
    "takayuki0910",
    "5ca31b00-cc01-4761-a0e2-0e6defbe6fc8"
  ],
  [
    "F1bêr.",
    "F1bêr.",
    "f9d525eb-772a-4797-af3d-ef9df501ce1e"
  ],
  [
    "Rainy",
    "Rainy",
    "000b828c-e290-4e63-b1b0-dd5a5b8f67e2"
  ],
  [
    "Qjac",
    "Qjac",
    "22b05da1-7e9b-460d-9874-e6426f271e45"
  ],
  [
    "孫 悟飯 スーパーサイヤ人２",
    "孫 悟飯 スーパーサイヤ人２",
    "81a3713e-7265-4c44-a671-11f30b061cc2"
  ],
  [
    "Myself the best",
    "Myself the best",
    "d6610e24-d327-4723-a71c-6aca7d65a584"
  ],
  [
    "ぽっちゃまǃǃ",
    "ぽっちゃまǃǃ",
    "0615240e-d3fe-4ba0-bb54-149bb75e6fc3"
  ],
  [
    "ギガトリケラトプス",
    "ギガトリケラトプス",
    "e0950011-15f0-4e1d-a2a9-1c4f243c5f8a"
  ],
  [
    "ばさぴっぴ",
    "What I Chose.",
    "586c72f2-107a-452b-9adc-1207ca191a66"
  ],
  [
    "万華鏡写輪眼須佐能乎",
    "万華鏡写輪眼須佐能乎",
    "74969249-6f64-487f-9ebd-06589f584fcf"
  ]
];
const TARGETS=[
  [
    2220,
    "S39",
    "2025-12-14",
    "NAC",
    3,
    34,
    7,
    [
      0,
      1
    ]
  ],
  [
    2221,
    "S39",
    "2025-12-20",
    "ME",
    6,
    14,
    5,
    [
      0,
      1
    ]
  ],
  [
    2222,
    "S28",
    "2024-01-22",
    "ME",
    6,
    16,
    11,
    [
      2
    ]
  ],
  [
    2223,
    "S28",
    "2024-01-22",
    "ME",
    6,
    25,
    4,
    [
      3,
      0
    ]
  ],
  [
    2224,
    "S26",
    "2023-09-18",
    "ME",
    2,
    4,
    27,
    [
      4,
      5
    ]
  ],
  [
    2225,
    "S26",
    "2023-09-18",
    "ME",
    2,
    9,
    22,
    [
      6,
      7
    ]
  ],
  [
    2226,
    "S26",
    "2023-09-18",
    "ME",
    2,
    18,
    11,
    [
      3,
      0
    ]
  ],
  [
    2227,
    "S26",
    "2023-09-18",
    "ME",
    2,
    19,
    10,
    [
      8,
      9
    ]
  ],
  [
    2228,
    "S26",
    "2023-09-18",
    "ME",
    2,
    22,
    7,
    [
      10,
      11
    ]
  ],
  [
    2229,
    "S26",
    "2023-09-18",
    "ME",
    2,
    23,
    7,
    [
      12,
      13
    ]
  ]
];
const META={
 S39:['ch7s1-reload-duos-victory','Reload Duos Victory Cup','S39_ReloadCashVictoryCup_Dec','S39_ReloadCashVictoryCup',7,1,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-1-official-rules'],
 S28:['ch5s1-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S28_DuosZBVictoryCashCup','S28_DuosZBVictoryCashCup',5,1,'https://www.fortnite.com/news/victory-cash-cups-chapter-5-season-1-official-rules'],
 S26:['ch4s4-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S26_DuosZBVictoryCashCup','S26_DuosZBVictoryCashCup',4,4,'https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-4-official-rules']
};
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_HISTORICAL_DUOS '+msg)};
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
 const [shot,s,date,region,event,rank,kills,indices]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),names=aliasMap(players),people=ms.map(m=>names.get(m[0]));
 const single=ms.length===1,expected=single?['User-32da0c3e0a',people[0]]:people;
 return people.every(Boolean)&&e?.policy===POLICY&&e.recordId===r.id&&e.source===source(t)&&e.rule===meta[6]&&
 r.date===date&&r.region===region&&r.seasonId===s&&r.chapter===meta[4]&&r.season===meta[5]&&r.tournamentId===meta[0]&&r.event===meta[1]&&r.round===label(t)&&r.kind==='賞金決勝'&&r.rank===rank&&r.points===100&&r.matches===3&&r.kills===kills&&r.vrs===1&&r.prize===ms.length*100&&r.teamPrize===200&&r.prizePerPlayer===100&&r.verified===true&&r.source===source(t)&&
 JSON.stringify(r.players)===JSON.stringify(people)&&r.player===people.join(' / ')&&(!single||JSON.stringify(r.teamPlayers)===JSON.stringify(expected))&&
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
 must(TARGETS.length===10&&TARGETS.reduce((n,t)=>n+t[7].length*100,0)===1900,'batch award total');
 for(const t of TARGETS){
  const [shot,s,date,region,event,rank,kills,indices]=t,meta=META[s],ms=indices.map(i=>MEMBERS[i]),people=ms.map(m=>aliases.get(m[0])),single=people.length===1;
  const cat=tournaments.catalog.find(x=>x.id===meta[0]);
  must(cat?.name===meta[1]&&cat.seasonId===s&&cat.team==='duo'&&cat.sourceEventIds.includes(meta[2]),'catalog mismatch '+id(t));
  if(s==='S39'){
   const rule=read('tournament-rules.json').rules.find(x=>x.id===meta[0]);must(rule?.source===meta[6]&&rule.prizePerVictory===100,'Reload payout rule');
   const slots=read('calendar-history/2025-12.json').sessions.filter(x=>x.sourceWindowId===window(t)&&x.dateJst===date&&x.region===region&&x.eventId===meta[2]);must(slots.length===1,'Reload session mismatch');
  }
  const r={id:id(t),date,region,event:meta[1],round:label(t),kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:single?'User-32da0c3e0a / '+ms[0][1]:ms.map(m=>m[1]).join(' / '),...(single?{teamPlayers:['User-32da0c3e0a',people[0]]}:{}),profiles:ms.map((m,i)=>({name:people[i],url:profile(m)})),teamAccountIds:ms.map(m=>norm(m[2])),rank,points:100,matches:3,kills,vrs:1,prize:people.length*100,teamPrize:200,prizePerPlayer:100,source:source(t),verified:true,seasonId:s,chapter:meta[4],season:meta[5],tournamentId:meta[0],note:'2026/12/5提供Tracker画像 '+shot+'・本人UUID・1VR各$100。'+(single?'相方User-32da0c3e0aの主地域・完全IDは不明、個人$100のみ集計。':'')+' 入金自体は未確認。規則: '+meta[6]};
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:meta[6],evidence:'Tracker screenshot '+shot+'; exact event, rank, team score, original profile UUIDs and $100 per VR per player.'};
  must(validRow(r,e,players),'proof mismatch '+r.id);
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===date&&x.region===region&&x.tournamentId===meta[0]&&(/Round\s*2|賞金決勝/.test(x.round||'')||x.kind==='賞金決勝')&&(x.rank===rank||roster(x).some(n=>people.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>ms.some(m=>uid(p.url)===norm(m[2]))))));
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result needs review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval '+r.id);
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected count/cash delta');
 if(added.length)require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-05',title:'2023–2025 ME/NAC デュオ賞金決勝10戦績',description:'提供Tracker画像10件、ASIA対象賞金$1,900（チーム賞金$2,000）。主地域不明の相方を賞金集計から除外。',recordIds:added.map(x=>x.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_HISTORICAL_DUOS '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
