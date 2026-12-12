'use strict';
// Owner-provided final Tracker screenshots 2282–2286 and ten exact profile URLs.
// The explicit secondary account for りむた never replaces his primary account.
const fs=require('node:fs'),path=require('node:path'),ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const POLICY='owner-kung-fu-panda-nae-zb-five-20261212';
const TID='ch8s1-kung-fu-panda-cup-zero-build-reload',EVENT='S44_KungFuPandaCup_ZB',WINDOW=EVENT+'_NAE',DATE='2026-12-12';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/kung-fu-panda-cup-fortnite-infinite-season-1-official-rules?region=NAC';
const MEMBERS=[
 ['berry','ptt resりよた','c71cf2eb-fc44-4431-8e76-e953d011768c'],
 ['シルス','wcr シルスだっちゃ','da998f2c-4b67-411e-888a-fce974baf9e1'],
 ['きらきらピカン','さらに向こうへプルスウルトラアァ','3a27f93b-dfce-4113-ab22-41a02969433b'],
 ['初恋をしたドラミ','Lit 初恋をしたドラミYT','898b7114-0ac9-48c5-acac-44bb4443f3fb'],
 ['えるやちぇ','えるやちぇとまろやちぇǃ','972d5d8d-e917-4e03-817c-e237b559bb10'],
 ['あーる','FTW CLUTCHあーる','cf5ec5e1-450a-412a-a075-361e9e4b12f2'],
 ['てつや','URZB てつや','05b0b185-de4c-4594-aa64-311c2331a546'],
 ['りむた','みにぴよの女','1033d7e2-1d6c-40dc-aa68-884afdace41e'],
 ['泥沼のルーデウス 18','泥沼のルーデウス 18','92c06cb3-9a75-4c84-9cc3-a4526b4a7ec0'],
 ['poteking_777','poteking_777','e6fe80e1-08cf-494c-bf3d-96fb2442c818']
];
// screenshot, placement, points, games, team eliminations, VR, profile slots, Tracker page.
const TARGETS=[[2282,115,556,11,81,3,[0,1],1],[2283,131,553,9,104,5,[2,3],1],[2284,151,551,12,93,1,[4,5],1],[2285,221,540,8,126,6,[6,7],2],[2286,262,538,12,75,2,[8,9],2]];
const must=(ok,msg)=>{if(!ok)throw Error('KUNG_FU_PANDA_NAE_ZB '+msg)};
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(x,null,2)+'\n');
const norm=s=>String(s||'').replace(/-/g,'').toLowerCase();
const uid=u=>{try{return norm(new URL(u).searchParams.get('id'))}catch{return ''}};
const profile=m=>'https://fortnitetracker.com/profile/all/'+encodeURIComponent(m[1])+'/events?id='+m[2];
const aliasMap=players=>{const m=new Map(players.candidates.map(p=>[p.name,p.name]));for(const [n,alts] of Object.entries(players.confirmedAliases||{}))for(const a of alts){must(!m.has(a)||m.get(a)===n,'ambiguous alias '+a);m.set(a,n)}return m};
const id=t=>POLICY+'-r'+t[1];
const source=t=>'https://fortnitetracker.com/events/epicgames_'+EVENT+'_NAE?window='+WINDOW+'&sm=window&page='+t[7];
function project(t,players){
 const [shot,rank,points,matches,kills,vrs,indices]=t,ms=indices.map(i=>MEMBERS[i]),aliases=aliasMap(players),people=ms.map(x=>aliases.get(x[0]));
 must(people.every(Boolean)&&new Set(people).size===2,'unresolved roster');
 return {id:id(t),date:DATE,region:'NAE',event:'Kung Fu Panda Cup Zero Build',round:'単一開催枠 / スキン獲得',kind:'スキン大会',player:people.join(' / '),players:people,playerRaw:ms.map(x=>x[1]).join(' / '),profiles:ms.map((x,i)=>({name:people[i],url:profile(x)})),teamAccountIds:ms.map(x=>norm(x[2])),rank,points,matches,kills,vrs,prize:0,source:source(t),verified:true,seasonId:'S44',chapter:8,season:1,tournamentId:TID,note:'2026/12/12提供Tracker画像 '+shot+'・本人プロフィールUUID。NAE上位350組の順位報酬対象（Po衣装・バックアクセサリー・ツルハシ）。現金賞金$0、実配布・資格審査は未確認。'+(shot===2285?'「みにぴよの女」は所有者確認済みのりむた別アカウント。':'')+' 規則: '+RULE};
}
function validRow(r,e,players){
 const t=TARGETS.find(t=>id(t)===r?.id);if(!t||!players)return false;
 try{const x=project(t,players);return e?.policy===POLICY&&e.recordId===r.id&&e.source===x.source&&e.rule===RULE&&Object.keys(x).filter(k=>k!=='note').every(k=>JSON.stringify(r[k])===JSON.stringify(x[k]))}catch{return false}
}
function publish(dry){
 const rows=readResults(ROOT).rows,players=read('players.json'),tournaments=read('tournaments.json'),ledger=read('approval-history.json'),updates=read('updates.json');
 players.confirmedAliases||={};
 const aliases=aliasMap(players),known=new Set(players.candidates.map(p=>p.name)),owners=new Map(),byName=new Map(),targetIds=new Set(MEMBERS.map(m=>norm(m[2])));
 function capture(account,name){const key=norm(account);if(!/^[0-9a-f]{32}$/.test(key)||!name)return;name=aliases.get(name)||name;
  if(targetIds.has(key)){if(!owners.has(key))owners.set(key,new Set());owners.get(key).add(name)}
  if(!byName.has(name))byName.set(name,new Set());byName.get(name).add(key);
 }
 for(const r of rows){const people=roster(r);for(const p of r.profiles||[])capture(uid(p.url),p.name);if(r.profileUrl)capture(uid(r.profileUrl),people[0]);if(r.teamAccountIds?.length===people.length)r.teamAccountIds.forEach((v,i)=>capture(v,people[i]));}
 for(const p of players.candidates){capture(p.epicAccountId,p.name);capture(uid(p.trackerProfileUrl),p.name)}
 const newPlayers=[],newAliases=[];
 for(const m of MEMBERS){
  const [given,raw,uuid]=m,key=norm(uuid),ids=owners.get(key)||new Set();
  must(ids.size<=1,'UUID has multiple owners '+given);
  const existing=ids.size?[...ids][0]:null,named=aliases.get(given)||aliases.get(raw);
  must(!existing||!named||existing===named,'UUID and provided name disagree '+given+' '+existing+' '+named);
  const name=existing||named||given;
  const explicitAlt=given==='りむた'&&name==='りむた'&&key===norm(MEMBERS[7][2]);
  must(explicitAlt||!byName.has(name)||byName.get(name).has(key),'different UUID under same name '+given);
  if(!known.has(name)){must(!aliases.has(name),'new canonical name is an alias');players.candidates.push({name,initials:Array.from(name.replace(/\s/gu,'')).slice(0,2).join(''),accent:'cyan',desc:'提供Tracker順位表・本人プロフィールに基づく2026/12/12 NAE Kung Fu Panda Cup Zero Build順位報酬。',trackerProfileUrl:profile(m),epicAccountId:key,epicAccountVerified:true});known.add(name);aliases.set(name,name);newPlayers.push(name);}
  for(const alt of new Set([given,raw])){must(!aliases.has(alt)||aliases.get(alt)===name,'alias conflict '+alt);if(!aliases.has(alt)){(players.confirmedAliases[name]??=[]).push(alt);aliases.set(alt,name);newAliases.push({name,alias:alt})}}
 }
 const cat=tournaments.catalog.find(x=>x.id===TID),rule=read('tournament-rules.json').rules.find(x=>x.id===TID);
 must(cat?.name==='Kung Fu Panda Cup Zero Build'&&cat.seasonId==='S44'&&cat.team==='duo'&&cat.mode==='reload-zero-build'&&cat.sourceEventIds.includes(EVENT),'catalog');
 must(rule?.source===RULE&&rule.cosmeticRanks?.NAE===350&&rule.matchCaps?.['スキン大会']===12&&rule.cosmeticPrizes?.rankRewards?.length===3,'official reward rule');
 const sessions=read('schedule.json').sessions.filter(x=>x.eventId===EVENT&&x.region==='NAE'&&x.dateJst===DATE&&x.tournamentId===TID);
 must(sessions.length===1,'calendar');
 const before=rows.length,allocated=arr=>arr.reduce((n,r)=>n+personalCents(r)*roster(r).length,0),cash=allocated(rows),added=[],present=[];
 must(TARGETS.length===5&&TARGETS.reduce((n,t)=>n+t[4],0)===479&&TARGETS.reduce((n,t)=>n+t[5],0)===17,'batch totals');
 for(const t of TARGETS){
  const r=project(t,players);
  must(r.rank<=350&&r.matches<=12&&r.vrs<=r.matches&&r.prize===0,'invalid reward or match cap');
  const e={id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:new Date().toISOString(),approvedBy:'ChatGPT / owner-provided Tracker screenshots',source:r.source,rule:RULE,evidence:'Owner Tracker screenshot '+t[0]+'; exact rank, score, roster and original profile UUID; NAE top 350.'};
  must(validRow(r,e,players),'proof mismatch');
  const overlaps=rows.filter(x=>x.id===r.id||(x.date===DATE&&x.region==='NAE'&&x.tournamentId===TID&&(x.rank===r.rank||roster(x).some(n=>r.players.includes(aliases.get(n)||n))||(x.profiles||[]).some(p=>r.teamAccountIds.includes(uid(p.url)))||(x.teamAccountIds||[]).some(v=>r.teamAccountIds.includes(norm(v))))));
  if(overlaps.length){
   const p=overlaps[0];
   const exact=overlaps.length===1&&p.verified===true&&p.kind==='スキン大会'&&p.prize===0&&['rank','points','matches','kills','vrs'].every(k=>p[k]===r[k])&&roster(p).length===2&&roster(p).every(n=>r.players.includes(aliases.get(n)||n))&&(p.teamAccountIds||[]).length===2&&p.teamAccountIds.every(v=>r.teamAccountIds.includes(norm(v)));
   must(exact&&(p.id!==r.id||validRow(p,ledger.entries.find(x=>x.recordId===r.id),players)),'overlapping record requires review '+r.id);
   present.push(p.id);continue;
  }
  must(!ledger.entries.some(x=>x.recordId===r.id||x.id===r.id),'orphan approval');
  rows.push(r);ledger.entries.push(e);added.push(r);
 }
 must(rows.length===before+added.length&&allocated(rows)===cash&&added.length+present.length===5,'count or cash changed');
 if(added.length){require('./reviewed-publication-core.cjs').upsertPublicationLog(updates,{id:POLICY,date:DATE,title:'NAE Kung Fu Panda Cup Zero Build スキン獲得5組',description:'ユーザー提供Tracker画像2282〜2286。NAE上位350組の順位報酬対象5組10名、計479K・17VR、現金賞金$0。りむた別アカウントを既存選手に照合。',recordIds:added.map(r=>r.id)});updates.entries.sort((a,b)=>b.date.localeCompare(a.date));}
 const errors=[...validateData({results:rows,players,tournaments}).errors,...require('./validate-approvals.cjs').audit(rows,ledger,players),...require('./validate-updates.cjs').validateUpdateLog(rows,updates)];
 must(!errors.length,JSON.stringify(errors.slice(0,10)));
 if(!dry){if(added.length){publishResults(ROOT,rows);write('approval-history.json',ledger);write('updates.json',updates)}if(newPlayers.length||newAliases.length)write('players.json',players)}
 const report={dry,added:added.length,present:present.length,newPlayers,newAliases,prize:0};console.log('KUNG_FU_PANDA_NAE_ZB '+JSON.stringify(report));return report;
}
module.exports={validRow,publish,project,TARGETS,MEMBERS,POLICY};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');publish(process.argv[2]==='--dry-run');}
