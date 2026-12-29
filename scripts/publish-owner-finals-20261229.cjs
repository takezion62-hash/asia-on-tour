'use strict';
// Owner-provided Tracker screenshots (2026-12-29), exact original profile links and scores.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-finals-20261229';
const MEMBERS=[
 ["XSET Сurve1x","XSET Сurve1x","7d153870-0713-48c7-815e-27c8c1ff0c92"],
 ["しこぴよフォートナイト","しこぴよフォートナイト","b23d3ab8-2739-446c-8e67-87a874a11e01"],
 ["Razl","Razl","aacd8650-a0de-4b90-8d70-0115f31df180"],
 ["RADWIMPSǃ","RADWIMPSǃ","b19b9ef8-3cea-4ecc-ba6e-5746173fd1b8"],
 ["Peterpan","Peterpan","679f00c2-4334-47e6-9fe0-f9a1baab23a9"],
 ["bloom","bloom","e84714dd-e0e6-403d-a707-894cc96bc7f9"],
 ["Chocoluv","Chocoluv","57eed6e8-cc2f-42f8-b26b-b8b0229e50ed"],
 ["Harukiyo","Harukiyo","f2a3b26d-f951-4fac-90bf-56304a512f62"],
 ["Stain","Stain","268fddd5-9748-458e-a78b-23ad3bae9ac5"],
 ["clxxer","clxxer","a6631ebd-1b7a-4449-8c53-4f2467cc1c95"],
 ["Kame","Kame","20be8b17-b7eb-4b7d-b2b4-69004da9abaa"],
 ["Minipiyo","Minipiyo","022c1a1b-18ea-4c3e-a392-2a086b0b6dcf"],
 ["Swillium","Swillium","7c0e7c43-8f1d-4bb7-bf6a-ba65426eb220"],
 ["Zerokun","Zerokun","a1d57f4a-c6fd-4aa6-bb58-2cc933677f9e"],
 ["みずるん","A_α みずるんだǃ","be3e638a-499d-4096-ad0f-a23f746233f5"],
 ["ギガトリケラトプス","ギガトリケラトプス","e0950011-15f0-4e1d-a2a9-1c4f243c5f8a"]
];
// Screenshot, season, date JST, region, event, rank, team eliminations, members, points, games, USD each, wins
const TARGETS=[
 [1,'S30','2024-08-11','ME',3,9,22,[0,1],246,6,100,0],
 [2,'S30','2024-08-11','ME',3,26,6,[2,3],104,5,100,0],
 [3,'S11','2019-12-22','NAW',2,175,37,[4,5],121,12,300,2],
 [4,'S11','2019-12-22','NAW',2,323,36,[6,7],116,15,250,1],
 [5,'S30','2024-07-26','ME',6,18,14,[8,9],134,6,100,0],
 [6,'S30','2024-07-26','ME',6,37,4,[10,7],50,6,100,0],
 [7,'S22','2022-10-23','NAW',4,7,113,[11,12,13,7],555,10,150,1],
 [8,'S29','2024-03-18','ME',1,16,9,[6,7],100,2,100,1],
 [9,'S29','2024-03-18','ME',1,19,8,[14,15],100,2,100,1]
];
const META={
  "S30": [
    "ch5s3-duos-console-cash-cup",
    "Duos Console Cash Cup",
    "S30_ConsoleCashCups",
    "S30_ConsoleCashCups_Event3Round2_ME",
    5,
    3,
    "https://fortnitetracker.com/events/epicgames_S30_ConsoleCashCups_ME?window=S30_ConsoleCashCups_Event3Round2_ME"
  ],
  "S11": [
    "ch2s1-winter-royale-pc",
    "WINTER ROYALE",
    "S11_WinterRoyale_PC",
    "S11_WinterRoyale_PC_NAW_Event2",
    2,
    1,
    "https://fortnitetracker.com/events/epicgames_S11_WinterRoyale_PC_NAW?window=S11_WinterRoyale_PC_NAW_Event2"
  ],
  "S22": [
    "ch3s4-zero-build-squads-cash-cup",
    "Zero Build Cash Cup",
    "S22_ZBMCashCup",
    "S22_ZBMCashCup_NAW_Event4",
    3,
    4,
    "https://fortnitetracker.com/events/epicgames_S22_ZBMCashCup_NAW?window=S22_ZBMCashCup_NAW_Event4"
  ],
  "S29": [
    "ch5s2-zero-build-duos-victory-cup",
    "Zero Build Duos Victory Cup",
    "S29_DuosZBVictoryCashCup",
    "S29_DuosZBVictoryCashCup_Event1Round2_ME",
    5,
    2,
    "https://www.fortnite.com/competitive/rules-guidelines/rules-library/victory-cash-cups-chapter-5-season-2-official-rules?lang=en-US&region=NAC"
  ],
  "cash": [
    "ch5s3-duos-cash",
    "Duos Cash Cup",
    "S30_DuosCashCup",
    "S30_DuosCashCup_Event6Round2_ME",
    5,
    3,
    "https://fortnitetracker.com/events/epicgames_S30_DuosCashCup_ME?window=S30_DuosCashCup_Event6Round2_ME"
  ]
};
const existingIds={5:'auto-s30-a526e7cf8c5b',6:'auto-s30-7b7f047dfdee'};
const info=t=>META[existingIds[t[0]]?'cash':t[1]];
const must=(ok,msg)=>{if(!ok)throw Error('OWNER_FINALS_20261229 '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1]+(['Kame','Zerokun'].includes(m[1])?' ':''))+'/events?id='+m[2];
const id=t=>existingIds[t[0]]||POLICY+'-'+t[1].toLowerCase()+'-'+t[3].toLowerCase()+'-e'+t[4]+'-r'+t[5];
const window=t=>info(t)[3];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+info(t)[2]+'_'+t[3]+'?window='+window(t);
const label=t=>'Event '+t[4]+(['S11','S22'].includes(t[1])?' / 賞金決勝':' · Round 2 / 賞金決勝');
const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 const [shot,s,date,region,event,rank,kills,indices,points,matches,each,vrs]=t,meta=info(t),ms=indices.map(i=>MEMBERS[i]),names=aliasMap(players),people=ms.map(m=>names.get(m[0]));

 return people.every(Boolean)&&e?.policy===POLICY&&e.recordId===r.id&&e.source===source(t)&&e.rule===meta[6]&&
 r.date===date&&r.region===region&&r.seasonId===s&&r.chapter===meta[4]&&r.season===meta[5]&&r.tournamentId===meta[0]&&r.event===meta[1]&&r.round===label(t)&&r.kind==='賞金決勝'&&r.rank===rank&&r.points===points&&r.matches===matches&&r.kills===kills&&r.vrs===vrs&&r.prize===ms.length*each&&r.teamPrize===ms.length*each&&r.prizePerPlayer===each&&r.verified===true&&r.source===source(t)&&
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
 must(TARGETS.length===9&&TARGETS.reduce((n,t)=>n+t[7].length*t[10],0)===2900,'batch award total');
 for(const t of TARGETS){
  const [shot,s,date,region,event,rank,kills,indices,points,matches,each,vrs]=t,meta=info(t),ms=indices.map(i=>MEMBERS[i]),people=ms.map(m=>aliases.get(m[0]));
  const cat=tournaments.catalog.find(x=>x.id===meta[0]);
  must(cat?.name===meta[1]&&cat.seasonId===s&&cat.team===(ms.length===4?'squad':'duo')&&cat.sourceEventIds.includes(meta[2]),'catalog mismatch '+id(t));
  const r={id:id(t),date,region,event:meta[1],round:label(t),kind:'賞金決勝',player:people.join(' / '),players:people,playerRaw:ms.map(m=>m[1]).join(' / '),profiles:ms.map((m,i)=>({name:people[i],url:profile(m)})),teamAccountIds:ms.map(m=>norm(m[2])),rank,points,matches,kills,vrs,prize:ms.length*each,teamPrize:ms.length*each,prizePerPlayer:each,source:source(t),verified:true,seasonId:s,chapter:meta[4],season:meta[5],tournamentId:meta[0],note:'2026/12/29提供Tracker画像 '+shot+'・各$'+each+'。'+(s==='S29'?'決勝1VRにつき選手各$100。':s==='S22'?'当時のSwilliumを含む全員がASIA集計対象と提供者が確認。':'順位賞金。')+'入金自体は未確認。出典: '+meta[6]};
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:meta[6],evidence:'Tracker screenshot '+shot+'; exact event, rank, team score, original profile UUIDs and USD '+each+' per player.'};
  must(validRow(r,e,players),'proof mismatch '+r.id);
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===date&&x.region===region&&x.tournamentId===meta[0]&&(['S11','S22'].includes(s)||/Round\s*2|賞金決勝/.test(x.round||'')||x.kind==='賞金決勝')&&(x.rank===rank||roster(x).some(n=>people.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>ms.some(m=>uid(p.url)===norm(m[2]))))));
  if(existingIds[shot]){
   const old=overlaps[0], prior=ledger.entries.find(x=>x.recordId===r.id);
   must(overlaps.length===1&&old.id===r.id&&prior,'missing or ambiguous attendance '+r.id);
   if(validRow(old,prior,players)){present.push(r.id);continue}
   must(prior.policy==='attendance-only'&&prior.decision==='published'&&old.verified===true&&
    old.source===prior.source&&old.source.endsWith('&round='+window(t))&&old.kind==='参加確認'&&old.prize===null&&
    ['date','region','seasonId','tournamentId','rank','points','matches','kills','vrs','player'].every(k=>old[k]===r[k])&&
    JSON.stringify(old.players)===JSON.stringify(people),'attendance mismatch '+r.id);
   e.previousApproval={...prior};
   Object.assign(old,r,{attendancePlayerRaw:old.playerRaw});
   Object.assign(prior,e);
   added.push(r);continue;
  }
  if(overlaps.length){must(overlaps.length===1&&overlaps[0].id===r.id&&validRow(overlaps[0],ledger.entries.find(x=>x.recordId===r.id),players),'existing overlapping result needs review '+r.id+' '+overlaps.map(x=>x.id));present.push(r.id);continue;}
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval '+r.id);
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.filter(x=>!Object.values(existingIds).includes(x.id)).length&&allocated(rows)-cash===added.reduce((n,r)=>n+r.prize*100,0),'unexpected count/cash delta');
 const fresh=added.filter(x=>!Object.values(existingIds).includes(x.id));
 if(fresh.length){
  require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-29',title:'ME・NAWの7戦績追加とMEデュオ決勝2組の賞金更新',description:'WINTER ROYALE、Zero Build Cash Cup、Duos Console Cash Cup、Zero Build Duos Victory Cupの戦績を追加。7月26日のDuos Cash Cupは18位と37位の各選手に$100を計上。',recordIds:fresh.map(x=>x.id)});
  updates.entries.sort((a,b)=>b.date.localeCompare(a.date));
 }
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(changes)write('players.json',players)}
 console.log('OWNER_FINALS_20261229 '+JSON.stringify({dry,added:added.length,present:present.length,changes,prize:added.reduce((n,r)=>n+r.prize,0)}));
}
module.exports={validRow,publish};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
