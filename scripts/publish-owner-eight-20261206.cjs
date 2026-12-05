'use strict';
// Exact owner screenshots and original Fortnite Tracker UUIDs, 2026-12-06 JST.
const fs=require('node:fs'),path=require('node:path'),ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-eight-20261206';
const MEMBERS=[
  [
    "番犬でぐ",
    "番犬でぐ",
    "d407a7f4-2cba-4e75-8b00-03d56eb3d510"
  ],
  [
    "はむたろう",
    "UC.はむたろう",
    "fdf1fe49-261b-471c-a326-03346bfa7e33"
  ],
  [
    "ぺぐかろん",
    "ぺぐかろん",
    "61fadde5-c4c3-4677-8418-5648c4ca1f50"
  ],
  [
    "Hakkun",
    "TGR はっくん",
    "63826005-a9c2-4444-b113-589813cde1d8"
  ],
  [
    "MAT4DOR.",
    "MAT4DOR.",
    "17b382b1-e9be-42a1-b8d5-b961c04fa963"
  ],
  [
    "ちからV2",
    "ちからv2",
    "2512ed08-9c99-409f-b69d-2cc3de7c35c6"
  ],
  [
    "Rura",
    "Rura",
    "d5e9dc74-c49e-4825-bd81-a9d69056c683"
  ],
  [
    "れふとはんどぴーく",
    "れふとはんどぴーく",
    "bbf76952-b9ce-453f-8c83-abcedb21918f"
  ],
  [
    "huggyfv",
    "huggyfv",
    "c640a465-776d-4417-bd9e-bedee4c68928"
  ],
  [
    "Flot0r",
    "Flot0r",
    "77591e40-1646-49cb-9c0e-9ce84555cc21"
  ],
  [
    "Teddy",
    "Teddy",
    "bc21ab3c-0a5f-4da8-b83c-7b085084aae0"
  ],
  [
    "時給1170円MARCH志望",
    "時給1170円MARCH志望",
    "ecb9144a-4b14-4afa-aa7f-71af51b272fb"
  ],
  [
    "もらい建設",
    "もらい建設",
    "42702136-8616-4e68-97b2-1bc6538928d9"
  ],
  [
    "Lily",
    "Lily",
    "2ca4c97a-0c31-4907-9930-2295d3bccedf"
  ],
  [
    "Zagou",
    "Zagou",
    "704bab00-912e-458e-b97f-3d6db6a6031a"
  ]
];
const TARGETS=[
  [
    "2230",
    "S26",
    "2023-09-18",
    "ME",
    "Event2Round2",
    24,
    100,
    3,
    6,
    1,
    [
      0,
      1
    ]
  ],
  [
    "20261205-155719",
    "S28",
    "2023-12-23",
    "NAC",
    "MakeGood3Round2",
    53,
    100,
    3,
    14,
    1,
    [
      2,
      3
    ]
  ],
  [
    "2242",
    "S36",
    "2025-06-21",
    "NAW",
    "Event2Round2",
    7,
    100,
    3,
    13,
    1,
    [
      4,
      3
    ]
  ],
  [
    "2243",
    "S36",
    "2025-06-21",
    "NAW",
    "Event2Round2",
    9,
    100,
    3,
    12,
    1,
    [
      5,
      6
    ]
  ],
  [
    "2244",
    "S36",
    "2025-06-21",
    "NAW",
    "Event2Round2",
    12,
    100,
    3,
    8,
    1,
    [
      7,
      8
    ]
  ],
  [
    "2245",
    "S24",
    "2023-04-03",
    "EU",
    "Event1Round2",
    36,
    100,
    2,
    7,
    1,
    [
      9,
      10,
      11
    ]
  ],
  [
    "20261205-161130",
    "S29",
    "2024-03-23",
    "ME",
    "Event2Round2",
    14,
    100,
    3,
    17,
    1,
    [
      12,
      10
    ]
  ],
  [
    "20261205-161612",
    "S43",
    "2026-11-08",
    "NAW",
    "Event1",
    9,
    456,
    9,
    91,
    2,
    [
      13,
      14,
      10
    ]
  ]
];
const META={
 S26:['ch4s4-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S26_DuosZBVictoryCashCup',4,4,'https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-4-official-rules'],
 S28:['ch5s1-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S28_DuosZBVictoryCashCup',5,1,'https://www.fortnite.com/news/victory-cash-cups-chapter-5-season-1-official-rules'],
 S29:['ch5s2-zero-build-duos-victory-cup','Zero Build Duos Victory Cup','S29_DuosZBVictoryCashCup',5,2,'https://www.fortnite.com/news/fortnite-battle-royale-chapter-5-season-2-competitive-details?lang=en-US'],
 S36:['ch6s3-console-duos-victory','Duos Console Victory Cash Cup','S36_VictoryDuosCup',6,3,'https://www.fortnite.com/news/fortnite-duos-console-victory-cash-cups-chapter-6-season-3-official-rules'],
 S24:['ch4s2-zb-trios-victory-cash-cup','ZB Trios Victory Cash Cup','S24_TriosZBVictoryCashCup',4,2,'https://www.fortnite.com/news/victory-cash-cups-chapter-4-season-2-official-rules'],
 S43:['ch7s5-trios-cash-cup','Trios Cash Cup Battle Royale','S43_TriosCashCup',7,5,'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-trios-cash-cups-chapter-7-mini-season-official-rules']
};
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_EIGHT '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];

const id=t=>POLICY+'-'+t[1].toLowerCase()+'-'+t[3].toLowerCase()+'-'+t[4].toLowerCase()+'-r'+t[5];
const window=t=>META[t[1]][2]+'_'+t[4]+'_'+t[3];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+META[t[1]][2]+'_'+t[3]+'?window='+window(t);
const label=t=>t[1]==='S43'?'Event 1 / 賞金決勝':t[4].startsWith('MakeGood')?'MakeGood 3 · Round 2 / 賞金決勝':'Event '+t[4].match(/Event(\d+)/)[1]+' · Round 2 / 賞金決勝';
const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};

function project(t,players){
 const [shot,s,date,region,stage,rank,points,matches,kills,vrs,indices]=t,m=META[s],ms=indices.map(i=>MEMBERS[i]),aliases=aliasMap(players),people=ms.map(x=>aliases.get(x[0]));
 must(people.every(Boolean)&&new Set(people).size===people.length,'unresolved roster');
 return {id:id(t),date,region,event:m[1],round:label(t),kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:ms.map(x=>x[1]).join(' / '),profiles:ms.map((x,i)=>({name:people[i],url:profile(x)})),teamAccountIds:ms.map(x=>norm(x[2])),rank,points,matches,kills,vrs,prize:people.length*100,teamPrize:people.length*100,prizePerPlayer:100,source:source(t),verified:true,seasonId:s,chapter:m[3],season:m[4],tournamentId:m[0],note:'2026/12/6提供Tracker画像 '+shot+'・本人UUID・'+(s==='S43'?'NAW 9位の順位賞金':'決勝1VR')+'各$100。入金自体は未確認。規則: '+m[5]};
}
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 try{const x=project(t,players);return e?.policy===POLICY&&e.recordId===r.id&&e.source===x.source&&e.rule===META[t[1]][5]&&Object.keys(x).filter(k=>k!=='note').every(k=>JSON.stringify(r[k])===JSON.stringify(x[k]));}catch{return false}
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
 must(TARGETS.length===8&&TARGETS.reduce((n,t)=>n+t[10].length*100,0)===1800,'batch total');
 for(const t of TARGETS){
  const r=project(t,players),m=META[t[1]],cat=tournaments.catalog.find(x=>x.id===m[0]);
  must(cat?.name===m[1]&&cat.seasonId===t[1]&&cat.team===(r.players.length===2?'duo':'trio')&&cat.sourceEventIds.includes(m[2]),'catalog '+r.id);
  if(t[1]==='S43'){const rule=read('tournament-rules.json').rules.find(x=>x.id===m[0]);must(rule?.cashPrizes?.tiers?.NAW?.find(x=>r.rank<=x.through)?.perPlayer===100,'rank payout rule');}
  else must(r.points===100&&r.vrs===1&&r.matches<=3,'victory scoring');
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:m[5],evidence:'Owner Tracker screenshot '+t[0]+'; original profiles, exact event, team scores and cash.'};
  must(validRow(r,e,players),'proof mismatch');
  const sameWindow=x=>{try{const u=new URL(x.source);return (u.searchParams.get('window')||u.searchParams.get('round'))===window(t)}catch{return false}};
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===r.date&&x.region===r.region&&x.tournamentId===r.tournamentId&&(sameWindow(x)||(!x.source&&x.kind===r.kind))&&(x.rank===r.rank||roster(x).some(n=>r.players.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>r.teamAccountIds.includes(uid(p.url)))||(x.teamAccountIds||[]).some(v=>r.teamAccountIds.includes(norm(v))))));
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result requires review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval');
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected cash/count delta');
 if(added.length)require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-06',title:'ME/NAC/NAW/EU 過去大会8戦績',description:'提供Tracker画像8件、ASIA賞金$1,800。S24ゼロビルドトリオ・S26/S28/S29デュオ・S36コンソール・S43トリオ賞金。',recordIds:added.map(r=>r.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_EIGHT '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
