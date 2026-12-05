'use strict';
// Owner supplied screenshots 2200,2201,2202,2203,2205,2208,2209 and exact Tracker profiles.
// This fixed, idempotent publication is rehearsed by the production preflight.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const ID='ch7s5-performance-evaluation-trios-all',EVENT='S43_PerformanceEvaluationTriosAll',DATE='2026-12-02',REGION='NAW';
const POLICY='owner-naw-performance-20261202';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-performance-evaluation-chapter-7-official-rules';
const MEMBERS=[
  [
    "Rise",
    "Rise",
    "635ed9f3-69cf-4720-b1ec-25e0575fd76b"
  ],
  [
    "yuma",
    "yuma",
    "72b80d98-d7d9-4670-ba31-ef9a208e2934"
  ],
  [
    "Koyota",
    "Koyota",
    "785aa4de-6a84-4a29-badb-195ba05a3e74"
  ],
  [
    "Rainy",
    "Rainy",
    "000b828c-e290-4e63-b1b0-dd5a5b8f67e2"
  ],
  [
    "Minipiyo",
    "Minipiyo",
    "022c1a1b-18ea-4c3e-a392-2a086b0b6dcf"
  ],
  [
    "Fuukun",
    "Fuukun",
    "fd65e10f-657e-42f5-9fe1-5d3a9348004a"
  ],
  [
    "Lily",
    "Lily",
    "2ca4c97a-0c31-4907-9930-2295d3bccedf"
  ],
  [
    "p1ng",
    "p1ng",
    "9766622e-ec65-443f-b8cf-2b860838c19d"
  ],
  [
    "Rura",
    "Rura",
    "d5e9dc74-c49e-4825-bd81-a9d69056c683"
  ],
  [
    "ぶどうあめ",
    "candied grapesǃ",
    "37311716-7fff-46c3-a784-644428f1ca25"
  ],
  [
    "313 raxǃ",
    "313 raxǃ",
    "44f5e80a-9d5a-4e10-be1a-fd13260a5c07"
  ],
  [
    "りくと",
    "AXIS りくとψ",
    "61442a75-0cc1-4859-82e8-85cf60777c4f"
  ],
  [
    "IPF STANDRY",
    "IPF STANDRY",
    "30b480d3-ac52-4342-aa46-1e911dff11a6"
  ],
  [
    "みんと",
    "ptt みんと我の屁は温泉卵臭",
    "44bf39ef-281e-40b7-bd2a-81d2f019f39c"
  ],
  [
    "version strike",
    "version strike",
    "868dfdc0-4abf-40b2-a15d-94b65fa86cfe"
  ]
];
const ROWS=[[2200,1,11,341,6,57,2,0],[2201,1,13,334,6,49,3,1],[2202,1,27,316,8,60,2,2],[2203,1,106,275,8,36,2,3],[2205,1,140,267,8,16,0,4],[2208,2,11,0,4,13,0,1],[2209,2,17,0,4,10,0,0]];
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const read=n=>JSON.parse(fs.readFileSync(path.join(ROOT,n),'utf8'));
const write=(n,d)=>fs.writeFileSync(path.join(ROOT,n),JSON.stringify(d,null,2)+'\n');
const ensure=(ok,msg)=>{if(!ok)throw Error('OWNER_NAW_PERFORMANCE '+msg)};
const window=round=>'S43_PerformanceEvaluationAll_Event1Round'+round+'_NAW';
const source=round=>'https://www.fortnite.com/competitive/events/'+EVENT+'/?region=NAW&round='+window(round);
const tracker=round=>'https://fortnitetracker.com/events/epicgames_'+EVENT+'_NAW?window='+window(round);
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];
const group=i=>MEMBERS.slice(i*3,i*3+3);
const rowId=t=>'owner-naw-performance-20261202-r'+t[1]+'-rank'+t[2];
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
 ensure(rule?.source===RULE&&rule.advance?.NAW===26&&rule.matchCaps?.['予選']===8&&rule.matchCaps?.['Performance決勝']===4&&rule.prizePerVictory===400&&rule.finalWinPoints===100&&rule.eventIds?.includes(EVENT),'official rules differ');
 ensure(cat?.team==='trio'&&cat.seasonId==='S43'&&cat.series==='performance-evaluation'&&cat.mode==='battle-royale'&&cat.sourceEventIds?.includes(EVENT),'catalog differs');
 const sessions=read('calendar-history/2026-12.json').sessions;
 for(const round of [1,2])ensure(sessions.filter(s=>s.dateJst===DATE&&s.region===REGION&&s.tournamentId===ID&&s.eventId===EVENT&&s.sourceWindowId===window(round)&&s.url===source(round)&&Date.parse(s.endUtc)-Date.parse(s.startUtc)===120*60000).length===1,'calendar mismatch');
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
    players.candidates.push({name,initials:name.slice(0,2).toUpperCase(),accent:'cyan',desc:'2026-12-02 NAW Fortnite Performance Evaluation、提供Tracker順位表と本人プロフィールを照合。',epicAccountVerified:true,epicAccountId:id});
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
 ensure(new Set(names.values()).size===15,'non-distinct roster identities');
 const fresh=[],skipped=[],stamp=new Date().toISOString();
 for(const t of ROWS){
  const [shot,round,rank,points,matches,kills,vrs,g]=t,ms=group(g),ids=ms.map(m=>norm(m[2])),people=ids.map(id=>names.get(id)),id=rowId(t);
  ensure(matches<=rule.matchCaps[kind(t)]&&vrs<=matches&& (round===1||rank<=26&&points===0&&vrs===0),'invalid score');
  const e={id,recordId:id,decision:'published',policy:POLICY,approvedAt:stamp,approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:source(round),rule:RULE,evidence:'Tracker screenshot #'+shot+'; three original UUID profile URLs; exact rank/points/matches/eliminations/VR; top 26 qualifier, finals 0 VR.'};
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
  require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:'2026-12-05',title:'12/2 NAW Performance Evaluation 予選・決勝戦績',description:'提供Tracker画像と本人プロフィールを照合。予選上位26組のみ突破、決勝0VRは$0。',recordIds:fresh.map(x=>x.id)});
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
if(require.main===module)console.log('OWNER_NAW_PERFORMANCE '+JSON.stringify(publish({dryRun:process.argv.includes('--dry-run')})));
