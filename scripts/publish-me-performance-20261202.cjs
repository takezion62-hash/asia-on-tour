'use strict';
// Owner supplied screenshots 2210–2217 and exact Tracker profiles.
// This fixed, idempotent publication is rehearsed by the production preflight.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const ID='ch7s5-performance-evaluation-trios-all',EVENT='S43_PerformanceEvaluationTriosAll',DATE='2026-12-02',REGION='ME';
const POLICY='owner-me-performance-20261202';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-performance-evaluation-chapter-7-official-rules';
const MEMBERS=[
  [
    "ましゅぴっぴ",
    "VRA Melon",
    "3a23d21a-c278-4b8a-9260-5a773f6230fb"
  ],
  [
    "ぴぃたこ",
    "ぴぃたこ",
    "6ecdddc1-b766-4695-9d49-d76b778f7660"
  ],
  [
    "そうと",
    "RYZ そうとなんよ",
    "a7fef16f-8ac7-4e23-82cc-e1899148c5e9"
  ],
  [
    "Herb merrymint",
    "Herb merrymint",
    "16e23c77-a545-4e43-84cd-69fc7fe135d7"
  ],
  [
    "NyaღNya",
    "NyaღNya",
    "2a2ed1f5-14ef-470d-a829-1aa305e03e5a"
  ],
  [
    "しゃか",
    "Herb しゃか",
    "a5995aa8-c11d-4db1-8c4f-6fa5c11f2a69"
  ],
  [
    "słr demönǃ",
    "słr demönǃ",
    "1c4bf0ae-fa18-45f6-83e7-e38720896d1d"
  ],
  [
    "CRS 利根川で恋したいあるかな",
    "CRS 利根川で恋したいあるかな",
    "777d19bf-bdd3-4778-9e82-4ef52df6a12e"
  ],
  [
    "Xero AsianReika7",
    "Xero ocean boss",
    "93ffce00-00b0-4481-a01c-e90562a7900c"
  ],
  [
    "GаLaPa",
    "GаLaPa",
    "4487b2ec-f783-4615-8e15-fce40bf550b8"
  ],
  [
    "Shirochan on PS4",
    "Shirochan on PS4",
    "6727836a-4b40-44f6-b699-960c0d9c993d"
  ],
  [
    "モバイル勢のまかろん",
    "モバイル勢のまかろん",
    "facede25-f8fd-4f47-be4d-ecb0796abd33"
  ],
  [
    "NEとりむむむむむむむむむむむむ",
    "NEとりむむむむむむむむむむむむ",
    "150c611f-ed8e-4209-97b5-8509a44675e6"
  ],
  [
    "GRE mxrxku 30ǃ",
    "GRE mxrxku 30ǃ",
    "aa976984-2d70-4c4c-b986-3c73fd03d0a7"
  ],
  [
    "らず",
    "Herbらずずずずずずずずずずず",
    "f62031de-4f25-43c5-9bd3-351debfea470"
  ],
  [
    "やわらちゃんねる",
    "やわらちゃんねる",
    "2d51da0c-1048-4b0b-b988-a5d7eeb15707"
  ],
  [
    "毒りんごジャム",
    "LYNX 毒りんごジャム",
    "b5b77071-6735-4080-8d14-25bb98aca0cf"
  ],
  [
    "はむたろう",
    "UC.はむたろう",
    "fdf1fe49-261b-471c-a326-03346bfa7e33"
  ],
  [
    "UC.ADMINMACHINE",
    "UC.ADMINMACHINE",
    "2c9f2338-1150-494b-829d-e21b3f9e541d"
  ],
  [
    "こはこっこ",
    "ZEN Gachikokko",
    "80d396e3-ef33-4606-83e0-0e0cc2624b2d"
  ],
  [
    "pöur up da 6",
    "pöur up da 6",
    "8817db9b-2339-4d09-aad6-92c8b092c8d9"
  ],
  [
    "Faze benjyfishyε",
    "Faze benjyfishyε",
    "191ce7a9-3e89-42c9-8bed-eb5745155c49"
  ],
  [
    "NBL ぐんさん PULISIC",
    "NBL ぐんさん PULISIC",
    "290d9299-7edd-4ca5-ae32-01f2dc94fca7"
  ],
  [
    "カクカクゆっくり視点",
    "カクカクゆっくり視点",
    "84f5ec1c-7172-4128-a532-7ff9a1e681f2"
  ]
];
const ROWS=[[2210,1,101,268,8,31,1,0],[2211,1,226,242,6,17,1,1],[2212,1,248,239,7,17,0,2],[2213,1,268,236,8,2,0,3],[2214,1,303,231,8,15,0,4],[2215,1,354,223,8,7,0,5],[2216,1,445,211,7,21,1,6],[2217,1,467,209,7,14,0,7]];
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const read=n=>JSON.parse(fs.readFileSync(path.join(ROOT,n),'utf8'));
const write=(n,d)=>fs.writeFileSync(path.join(ROOT,n),JSON.stringify(d,null,2)+'\n');
const ensure=(ok,msg)=>{if(!ok)throw Error('OWNER_ME_PERFORMANCE '+msg)};
const window=round=>'S43_PerformanceEvaluationAll_Event1Round'+round+'_ME';
const source=round=>'https://www.fortnite.com/competitive/events/'+EVENT+'/?region=ME&round='+window(round);
const tracker=round=>'https://fortnitetracker.com/events/epicgames_'+EVENT+'_ME?window='+window(round);
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];
const group=i=>MEMBERS.slice(i*3,i*3+3);
const rowId=t=>'owner-me-performance-20261202-r'+t[1]+'-rank'+t[2];
const label=t=>'Event 1 · Round '+t[1]+' / '+(t[1]===2?'Performance決勝':t[2]<=26?'予選突破':'予選');
const kind=t=>t[1]===2?'Performance決勝':'予選';
function validRow(r,e){
 const t=ROWS.find(x=>rowId(x)===r?.id);
 if(!t)return false;
 const m=group(t[7]);
 return e?.policy===POLICY&&e.recordId===r.id&&e.rule===RULE&&e.source===source(t[1])&&
 r.date===DATE&&r.region===REGION&&r.tournamentId===ID&&r.seasonId==='S43'&&r.event==='Fortnite Performance Evaluation'&&
 r.round===label(t)&&r.kind===kind(t)&&r.rank===t[2]&&r.points===t[3]&&r.matches===t[4]&&r.kills===t[5]&&r.vrs===t[6]&&
 r.prize===0&&r.prizePerPlayer===0&&r.verified===true&&r.source===source(t[1])&&
 Array.isArray(r.players)&&r.players.length===3&&r.player===r.players.join(' / ')&&
 Array.isArray(r.profiles)&&r.profiles.length===3&&m.every((p,i)=>r.profiles[i].name===r.players[i]&&
 r.profiles[i].url===profile(p))&&
 JSON.stringify(r.teamAccountIds)===JSON.stringify(m.map(p=>norm(p[2])));
}
function publish({dryRun=false}={}){
 const results=readResults(ROOT).rows,players=read('players.json'),tournaments=read('tournaments.json'),ledger=read('approval-history.json'),updates=read('updates.json');
 const rule=read('tournament-rules.json').rules.find(x=>x.id===ID);
 const cat=tournaments.catalog.find(x=>x.id===ID);
 ensure(rule?.source===RULE&&rule.advance?.ME===26&&rule.matchCaps?.['予選']===8&&rule.matchCaps?.['Performance決勝']===4&&rule.prizePerVictory===400&&rule.finalWinPoints===100&&rule.eventIds?.includes(EVENT),'official rules differ');
 ensure(cat?.team==='trio'&&cat.seasonId==='S43'&&cat.series==='performance-evaluation'&&cat.mode==='battle-royale'&&cat.sourceEventIds?.includes(EVENT),'catalog differs');
 const sessions=read('calendar-history/2026-12.json').sessions;
 for(const round of [1])ensure(sessions.filter(s=>s.dateJst===DATE&&s.region===REGION&&s.tournamentId===ID&&s.eventId===EVENT&&s.sourceWindowId===window(round)&&s.url===source(round)&&Date.parse(s.endUtc)-Date.parse(s.startUtc)===120*60000).length===1,'calendar mismatch');
 // Legacy team records use profileUrl for the first eligible member (the same
 // convention enforced by data-checks.cjs), not for the entire player string.
 // Normalize only the identity lookup projection; keep historical rows unchanged.
 const identityRows=results.map(row=>{
  if(!row.profileUrl||!Array.isArray(row.players)||row.players.length<2)return row;
  const {profileUrl,...rest}=row;
  return {...rest,profiles:[{name:row.players[0],url:profileUrl},...(row.profiles||[])]};
 });
 const linked=require('./osirion-sync.cjs').linkedAccounts({results:identityRows,players});
 const byId=new Map(linked.accounts.map(x=>[x.epicAccountId,x.player]));
 const byName=new Map();
 for(const x of linked.accounts){if(!byName.has(x.player))byName.set(x.player,new Set());byName.get(x.player).add(x.epicAccountId)}
 const known=new Set(players.candidates.map(p=>p.name));
 players.confirmedAliases ||= {};
 const aliasOwners=n=>new Set([...(known.has(n)?[n]:[]),...Object.entries(players.confirmedAliases).filter(([,v])=>v.includes(n)).map(([k])=>k)]);
 const names=new Map();let playerChanges=0;
 for(const m of MEMBERS){
  const [given,raw,uuid]=m,id=norm(uuid);
  ensure(!linked.conflicts.some(x=>x.idPrefix===id.slice(0,8)),'ambiguous UUID '+given);
  let name=byId.get(id);
  if(!name){
   const owners=aliasOwners(given);
   ensure(owners.size<=1,'ambiguous name '+given);
   name=owners.size===1?[...owners][0]:given;
   ensure(!byName.has(name)||byName.get(name).has(id),'different UUID under same name '+given);
   if(!known.has(name)){
    players.candidates.push({name,initials:name.slice(0,2).toUpperCase(),accent:'cyan',desc:'2026-12-02 ME Fortnite Performance Evaluation、提供Tracker順位表と本人プロフィールを照合。',epicAccountVerified:true,epicAccountId:id});
    known.add(name);playerChanges++;
   }
  }
  names.set(id,name);
  // Keep the existing canonical name if exact UUID already exists. Do not merge a namesake.
  for(const alias of new Set([given,raw])){
   if(alias===name)continue;
   const owners=aliasOwners(alias);
   if(owners.size&&(!owners.has(name)||owners.size!==1))continue;
   const list=players.confirmedAliases[name] ||= [];
   if(!list.includes(alias)){list.push(alias);playerChanges++}
  }
 }
 ensure(new Set(names.values()).size===24,'non-distinct roster identities');
 const fresh=[],skipped=[],stamp=new Date().toISOString();
 for(const t of ROWS){
  const [shot,round,rank,points,matches,kills,vrs,g]=t,ms=group(g),ids=ms.map(m=>norm(m[2])),people=ids.map(id=>names.get(id)),id=rowId(t);
  ensure(matches<=rule.matchCaps[kind(t)]&&vrs<=matches&& (round===1||rank<=26&&points===0&&vrs===0),'invalid score');
  const e={id,recordId:id,decision:'published',policy:POLICY,approvedAt:stamp,approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:source(round),rule:RULE,evidence:'Tracker screenshot #'+shot+'; three original UUID profile URLs; exact rank/points/matches/eliminations/VR; top 26 qualifier; ranks outside cutoff; zero prize.'};
  const r={id,date:DATE,region:REGION,player:people.join(' / '),playerRaw:ms.map(m=>m[1]).join(' / '),event:cat.name,round:label(t),rank,points,kills,vrs,prize:0,kind:kind(t),matches,seasonId:'S43',chapter:7,season:5,tournamentId:ID,source:source(round),verified:true,players:people,prizePerPlayer:0,teamAccountIds:ids,profiles:ms.map((m,i)=>({name:people[i],url:profile(m)})),note:'提供Tracker画像 #'+shot+' と3名の本人UUID付きプロフィールを照合。'+(round===1?(rank<=26?'上位26組以内で予選突破。':'突破圏外の予選成績。'):'決勝0VR。1VR個人$400の規則により賞金$0。')+' 出典: '+tracker(round)+' 規則: '+RULE};
  ensure(validRow(r,e),'locked proof mismatch');
  const hits=results.filter(x=>x.id===id||(x.date===DATE&&x.region===REGION&&x.tournamentId===ID&&x.source===r.source&&(x.rank===rank||(x.players||[x.player]).some(p=>people.includes(p)))));
  if(hits.length){
   ensure(hits.length===1,'multiple overlapping rows '+id);
   const old=hits[0];
   ensure(['rank','points','kills','vrs','matches','prize','kind','round'].every(k=>old[k]===r[k])&&
    JSON.stringify((old.players||[old.player]).slice().sort())===JSON.stringify(people.slice().sort()),'existing result differs '+id);
   if(old.id===id)ensure(validRow(old,ledger.entries.find(x=>x.recordId===id)),'existing manual proof differs');
   skipped.push(id);continue;
  }
  ensure(!ledger.entries.some(x=>x.id===id||x.recordId===id),'orphan approval');
  results.push(r);ledger.entries.push(e);fresh.push(r);
 }
 if(fresh.length){
  require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-05',title:'12/2 ME Performance Evaluation 予選8戦績',description:'提供Tracker画像と本人プロフィールを照合。予選上位26組のみ突破、対象8組は圏外、賞金$0。',recordIds:fresh.map(x=>x.id)});
  updates.entries.sort((a,b)=>b.date.localeCompare(a.date));
 }
 const errors=require('./data-checks.cjs').validateData({results,players,tournaments}).errors;
 ensure(!errors.length,JSON.stringify(errors.slice(0,5)));
 ensure(!require('./validate-approvals.cjs').audit(results,ledger,players).length,'approval audit failed');
 ensure(!require('./validate-updates.cjs').validateUpdateLog(results,updates).length,'update audit failed');
 if(!dryRun){
  if(fresh.length){publishResults(ROOT,results);write('approval-history.json',ledger);write('updates.json',updates)}
  if(playerChanges)write('players.json',players);
 }
 return {dryRun,added:fresh.map(x=>x.id),skipped,playerChanges,canonicalNames:MEMBERS.map(m=>[m[0],names.get(norm(m[2]))])};
}
// Export the audit verifier before CLI execution: validate-approvals loads it during publish.
module.exports={validRow,publish};
if(require.main===module)console.log('OWNER_ME_PERFORMANCE '+JSON.stringify(publish({dryRun:process.argv.includes('--dry-run')})));
