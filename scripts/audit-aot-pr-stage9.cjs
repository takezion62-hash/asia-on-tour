'use strict';
// Read-only, same-input comparison. Never publish or rewrite results.
const BASE='f4e55aa28f48e7bc25c9010922cf6fe1847d6fee';
const REGIONS=['EU','BR','NAC','NAE','ME','OCE','NAW'];
const parts=['attendance','placement','eliminations','bonus','qualificationBonus'];
const sum=(xs,fn)=>xs.reduce((n,x)=>n+fn(x),0);
const cents=x=>Math.round(x*100);
const rounded=x=>Math.round(x*100)/100;
const near=(a,b)=>Math.abs(a-b)<1e-6;
function requireThat(condition,message){if(!condition)throw Error(message)}
function compile(code,modules,URLImpl){
 const module={exports:{}};
 new Function('module','exports','require','URL',code)(module,module.exports,id=>{
   if(!Object.hasOwn(modules,id))throw Error('Unexpected module '+id);
   return modules[id];
 },URLImpl);
 return module.exports;
}
function setup(read,data,manifest,URLImpl){
 const registry=compile(read('aot-pr-rules.js'),{},URLImpl);
 const pr=compile(read('aot-pr.js'),{'./aot-pr-rules.js':registry},URLImpl);
 const bridge=compile(read('participation-pr.js'),{'./aot-pr.js':pr},URLImpl);
 const rankings=compile(read('rankings.js'),{},URLImpl);
 const source=read('app.js'),start=source.indexOf('    // CH7S4'),end=source.indexOf('    function selectedSeasonPlayers');
 requireThat(start>=0&&end>start,'Production helper boundary changed');
 const helpers=new Function('siteData','window','URL','manifest','records','initialSeason','fullResults',
   source.slice(start,end)+'\nreturn {names,individualPrize,classifyTournamentRecord,confirmedPrizeFinalRank,confirmedSkinReward,recordSeason};')
   (data,{AOTDiscovery:{VERSION:1}},URLImpl,manifest,data.results,'all',data.results);
 const options={names:helpers.names,classify:helpers.classifyTournamentRecord,individualPrize:helpers.individualPrize};
 const knownPlayers=new Set(data.players.candidates.map(p=>p.name));
 const merge=(published,archive)=>bridge.merge(published,archive,{classify:options.classify,sessionKey:pr.sessionKey,knownPlayers});
 return {pr,registry,helpers,options,rankings,merge};
}
function totals(report){
 return {players:report.playerCount,records:report.recordCount,score:rounded(sum(report.ranked,p=>p.score)),
   ...Object.fromEntries(parts.map(k=>[k,rounded(sum(report.ranked,p=>p[k]))])),
   appearances:sum(report.ranked,p=>p.appearances),qualificationCount:sum(report.ranked,p=>p.qualificationCount),
   archived:report.archivedParticipationIncluded??null,ignored:report.ignored,
   duplicateCount:report.duplicateCount,conflictingDuplicateCount:report.conflictingDuplicateCount,
   unknownTeamKills:report.unknownTeamKills??null};
}
function cashOracle(rows){
 const amounts=new Map();
 for(const row of rows){
   if(row.verified!==true||row.reported||row.partial||row.reviewOnly===true||
     !Number.isFinite(row.prize)||row.prize<=0||['予選','コスメ大会','スキン大会','Test Cup'].includes(row.kind))continue;
   const people=Array.isArray(row.players)&&row.players.length?row.players:[row.player];
   if(new Set(people).size!==people.length)continue;
   const total=cents(row.prize),share=people.length===1?total:cents(row.prizePerPlayer);
   if(!Number.isSafeInteger(share)||share<=0||share*people.length>total)continue;
   for(const p of people)amounts.set(p,(amounts.get(p)||0)+share);
 }
 return amounts;
}
function inspect(report,records,engine){
 const warnings=[],ids=new Map(records.map(r=>[r.id,r])),windows=new Map();
 let rowCount=0;
 for(const p of report.ranked){
   requireThat(near(p.score,sum(parts,k=>p[k])),'Component sum mismatch '+p.name);
   requireThat(near(p.score,sum(p.rows,r=>r.total)),'Row sum mismatch '+p.name);
   requireThat(p.qualificationCount===p.rows.filter(r=>r.qualificationBonus>0).length,'Qualification count mismatch '+p.name);
   requireThat(p.appearances===p.rows.filter(r=>r.attendance>0).length,'Attendance count mismatch '+p.name);
   for(const r of p.rows){
     rowCount++;
     requireThat(parts.every(k=>Number.isFinite(r[k])&&r[k]>=0)&&near(r.total,sum(parts,k=>r[k])),'Invalid score '+p.name+' '+r.id);
     const raw=ids.get(r.id);
     requireThat(raw&&raw.reviewOnly!==true,'Unapproved row '+r.id);
     if(raw.participationOnly===true)requireThat(r.bonus===0&&r.qualificationBonus===0,'Archive reward '+r.id);
     if(r.teamKnown===false)requireThat(r.eliminations===0,'Unknown team kill score '+r.id);
     const identity=engine.pr.officialWindowIdentity(raw,engine.options.classify(raw));
     if(!identity)continue;
     const key=JSON.stringify([p.name,raw.region,identity]);
     if(!windows.has(key))windows.set(key,[]);
     windows.get(key).push(r);
   }
 }
 // Same exact official window may have multiple published rows; report rather
 // than silently collapse ambiguous originals. Separate date-shift and award risk.
 for(const [key,rows] of windows){
   if(rows.length<2)continue;
   warnings.push({key,ids:rows.map(r=>r.id),dates:rows.map(r=>r.date),
     attendanceAwards:rows.filter(r=>r.attendance>0).length,
     cashAwards:rows.filter(r=>r.bonus>0).length,qualificationAwards:rows.filter(r=>r.qualificationBonus>0).length});
 }
 return {rowCount,exactWindowCollisions:warnings.length,
   multiAwardWindows:warnings.filter(w=>w.attendanceAwards>1||w.cashAwards>1||w.qualificationAwards>1).length,
   examples:warnings.slice(0,30)};
}
function cashCheck(engine,rows){
 const report=engine.rankings.buildRankings(rows,{metric:'prize'},engine.helpers);
 return {total:report.totalPrize,rows:report.rows,duplicateCount:report.duplicateCount};
}
function reconcileCash(engine,rows,expected){
 const current=cashCheck(engine,rows),oracle=cashOracle(rows);
 const actual=new Map(current.rows.map(p=>[p.name,cents(p.value)]));
 const mismatch=[...new Set([...actual.keys(),...oracle.keys()])].filter(name=>(actual.get(name)||0)!==(oracle.get(name)||0));
 return {ranking:current.total,oracle:sum([...oracle.values()],x=>x)/100,
   manifest:expected??null,mismatchCount:mismatch.length,mismatchExamples:mismatch.slice(0,20)};
}
function audit({oldRead,newRead,data,archive,manifest,URLImpl=URL}){
 const before=setup(oldRead,data,manifest,URLImpl),after=setup(newRead,data,manifest,URLImpl);
 const original=JSON.stringify([data,archive]);
 const compare=(rows,attendance,scope,region='all')=>{
   const oldMerge=before.merge(rows,attendance),newMerge=after.merge(rows,attendance);
   const old=before.pr.calculate(oldMerge.records,{...before.options,region});
   const now=after.pr.calculate(newMerge.records,{...after.options,region});
   const oldTotals=totals(old),newTotals=totals(now);
   return {scope,old,now,oldTotals,newTotals,newMerge,
     delta:rounded(newTotals.score-oldTotals.score),archiveCredits:[oldMerge.creditedRows,newMerge.creditedRows]};
 };
 const all=compare(data.results,archive,'all');
 const seasons=[];
 for(const id of manifest.seasonOrder){
   const rows=data.results.filter(r=>after.helpers.recordSeason(r).id===id);
   requireThat(rows.length===manifest.scopes[id].count,'Season count mismatch '+id);
   const s=compare(rows,archive.filter(r=>r.seasonId===id),id);
   seasons.push({scope:id,before:s.oldTotals,after:s.newTotals,delta:s.delta,archiveCredits:s.archiveCredits,cash:reconcileCash(after,rows,manifest.scopes[id].prizeTotal)});
 }
 const regional=[];
 for(const region of REGIONS){
   const s=compare(data.results,archive,region,region);
   regional.push({scope:region,before:s.oldTotals,after:s.newTotals,delta:s.delta,archiveCredits:s.archiveCredits,cash:reconcileCash(after,data.results.filter(r=>r.region===region))});
 }
 const names=new Set([...all.old.byName.keys(),...all.now.byName.keys()]);
 const deltas=[...names].map(name=>{
   const a=all.old.byName.get(name),b=all.now.byName.get(name);
   return {name,beforeRank:a?.rank??null,afterRank:b?.rank??null,before:rounded(a?.score||0),after:rounded(b?.score||0),
     delta:rounded((b?.score||0)-(a?.score||0)),
     components:Object.fromEntries(parts.map(k=>[k,rounded((b?.[k]||0)-(a?.[k]||0))]))};
 });
 const oldCash=cashCheck(before,data.results),newCash=cashCheck(after,data.results),oracle=cashOracle(data.results);
 const cashDisagreements=new Set([...oracle.keys(),...newCash.rows.map(p=>p.name)]);
 const moneyRows=new Map(newCash.rows.map(p=>[p.name,cents(p.value)]));
 const mismatches=[...cashDisagreements].filter(n=>(oracle.get(n)||0)!==(moneyRows.get(n)||0));
 const oracleTotal=sum([...oracle.values()],x=>x)/100;
 const rawKinds={};for(const r of data.results)rawKinds[r.kind]=(rawKinds[r.kind]||0)+1;
 const known=new Set(data.players.candidates.map(p=>p.name));
 const unregistered=[...new Set(data.results.flatMap(after.helpers.names))].filter(n=>!known.has(n));
 const result={baseline:BASE,versions:[before.pr.VERSION,after.pr.VERSION],policies:[Object.keys(before.registry.policies).length,Object.keys(after.registry.policies).length],
   input:{published:data.results.length,archive:archive.length,seasons:seasons.length,regions:REGIONS.length,rawKinds,unregisteredRosterNames:unregistered.length},
   before:all.oldTotals,after:all.newTotals,delta:all.delta,archiveCredits:all.archiveCredits,
   changedPlayers:deltas.filter(d=>d.delta!==0).length,rankChanged:deltas.filter(d=>d.beforeRank!==d.afterRank).length,
   top10:all.now.ranked.slice(0,10).map(p=>deltas.find(d=>d.name===p.name)),
   largestChanges:deltas.slice().sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,20),
   cash:{before:oldCash.total,after:newCash.total,oracle:oracleTotal,manifest:manifest.scopes.all.prizeTotal,
     mismatchCount:mismatches.length,mismatchExamples:mismatches.slice(0,20)},
   regions:regional,seasons,
   regionScoreDifference:rounded(all.newTotals.score-sum(regional,r=>r.after.score)),
   seasonScoreDifference:rounded(all.newTotals.score-sum(seasons,r=>r.after.score)),
   integrity:inspect(all.now,all.newMerge.records,after)};
 requireThat(JSON.stringify([data,archive])===original,'Input modified');
 return result;
}
function main(){
 const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
 const root=path.resolve(__dirname,'..');
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const {data,errors}=require('./data-checks.cjs').loadData(root);
 requireThat(!errors.length,'Canonical data load failed '+JSON.stringify(errors));
 const manifest=JSON.parse(read('season-data/manifest.json')),index=JSON.parse(read('participation-index.json'));
 const archive=index.months.flatMap(m=>{
   const a=JSON.parse(read('participation/'+m.month+'.json'));
   requireThat(a.entries.length===m.count,'Archive count mismatch '+m.month);
   return a.entries;
 });
 requireThat(archive.length===index.total&&data.results.length===manifest.total,'Snapshot count mismatch');
 data.schedule=JSON.parse(read('schedule.json'));
 const oldRead=p=>execFileSync('git',['show',BASE+':'+p],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
 const result=audit({oldRead,newRead:read,data,archive,manifest});
 result.head=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const out=path.join(root,'test-results','aot-pr-stage9-audit.json');
 fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({...result,seasons:result.seasons.map(s=>({scope:s.scope,delta:s.delta,cash:s.cash})),regions:result.regions.map(s=>({scope:s.scope,delta:s.delta,cash:s.cash}))},null,2));
 // A discrepancy is reported and blocks approval, not hidden by a tolerance.
 requireThat(result.cash.mismatchCount===0&&result.cash.after===result.cash.oracle&&result.cash.after===result.cash.manifest,'Cash reconciliation failed');
 for(const scope of [...result.seasons,...result.regions])requireThat(scope.cash.mismatchCount===0&&scope.cash.ranking===scope.cash.oracle&&(scope.cash.manifest===null||scope.cash.manifest===scope.cash.ranking),'Cash reconciliation failed '+scope.scope);
}
if(require.main===module)main();
module.exports={audit,BASE};
