'use strict';
const fs=require('node:fs'),path=require('node:path');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {audit}=require('./validate-approvals.cjs');
const {validateUpdateLog}=require('./validate-updates.cjs');
const {upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const V=require('./verified-unreal-naw-s39-part2-20261129.cjs');
const root=path.resolve(__dirname,'..'),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const write=(f,x)=>fs.writeFileSync(path.join(root,f),JSON.stringify(x,null,2)+'\n');
const must=(ok,msg)=>{if(!ok)throw Error('UNREAL_NAW_S39_PART2_NOV29 '+msg)};
const windowOf=source=>{try{const u=new URL(source);return u.searchParams.get('window')||u.searchParams.get('round')}catch{return null}};
function run(dry){
 const rows=readResults(root).rows,players=read('players.json'),tournaments=read('tournaments.json'),ledger=read('approval-history.json'),updates=read('updates.json');
 const known=new Set(players.candidates.map(p=>p.name)),aliases=new Map([...known].map(n=>[n,n]));
 for(const [n,alts] of Object.entries(players.confirmedAliases))for(const a of alts){must(!aliases.has(a)||aliases.get(a)===n,'alias conflict '+a);aliases.set(a,n)}
 const sum=x=>x.reduce((a,r)=>a+Math.round((r.prize||0)*100),0);
 const personal=x=>x.reduce((a,r)=>a+personalCents(r)*roster(r).length,0);
 const before={count:rows.length,cash:sum(rows),personal:personal(rows)},added=[],already=[],existing=[];
 must(V.GOLD.length===10&&V.GOLD.reduce((a,x)=>a+V.project(x).prize,0)===1000&&Object.keys(V.profiles).length===20,'batch total mismatch');
 const owners=new Map(),targetIds=new Set(Object.values(V.profiles).map(x=>x[1]));
 const compactIds=new Map([...targetIds].map(id=>[id.replace(/-/g,''),id]));
 const captureId=(id,name)=>{const uid=compactIds.get(String(id).replace(/-/g,'').toLowerCase());if(!uid)return;const owner=aliases.get(name)||name;must(!owners.has(uid)||owners.get(uid)===owner,'UUID owner conflict '+uid);owners.set(uid,owner);};
 function capture(url,name){
  const id=V.uuid(url);if(!targetIds.has(id))return;
  const owner=aliases.get(name)||name;must(!owners.has(id)||owners.get(id)===owner,'UUID owner conflict '+id);owners.set(id,owner);
 }
 for(const r of rows){for(const p of r.profiles||[])capture(p.url,p.name);if(r.profileUrl&&roster(r).length===1)capture(r.profileUrl,roster(r)[0]);if(Array.isArray(r.teamAccountIds)&&r.teamAccountIds.length===roster(r).length)r.teamAccountIds.forEach((id,i)=>captureId(id,roster(r)[i]));}
 for(const p of players.candidates){
  if(p.trackerProfileUrl)capture(p.trackerProfileUrl,p.name);
  if(typeof p.epicAccountId==='string'){
   const compact=p.epicAccountId.replace(/-/g,'').toLowerCase();
   for(const id of targetIds)if(id.replace(/-/g,'')===compact){
    const owner=aliases.get(p.name)||p.name;
    must(!owners.has(id)||owners.get(id)===owner,'UUID owner conflict '+id);owners.set(id,owner);
   }
  }
 }
 for(const [name,[raw,uid]] of Object.entries(V.profiles)){
  must(!owners.has(uid)||owners.get(uid)===name,'distinct existing UUID owner '+name+' => '+owners.get(uid)+' ('+uid+')');
  must(!aliases.has(name)||aliases.get(name)===name,'distinct alias owner '+name);
  if(!known.has(name)){
   must(Object.hasOwn(V.profiles,name),'unexpected missing canonical player '+name);
   must(!owners.has(uid),'existing UUID requires manual reconciliation '+name);
   players.candidates.push({name,initials:name.slice(0,2),accent:'cyan',desc:'2025/12/21 NAW $1 Million Unreal Cup。ユーザー提供画像・Tracker Epic UUIDで本人照合。',trackerProfileUrl:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(raw)+'/events?id='+uid});
   known.add(name);aliases.set(name,name);
  }
  must(!aliases.has(raw)||aliases.get(raw)===name,'raw alias owned by another player '+raw);
  if(raw!==name&&!aliases.has(raw)){(players.confirmedAliases[name]??=[]).push(raw);aliases.set(raw,name);}
  must(aliases.get(raw)===name,'raw name not confirmed '+raw);
  owners.set(uid,name);
 }
 const seen=new Set();
 for(const x of V.GOLD){
  const r=V.project(x),a=V.approval(x),u=new URL(r.source),window=u.searchParams.get('window'),eventId='S39_1MillionUnrealCup';
  must(!seen.has(r.id)&&V.verifyRow(r,a),'locked proof mismatch');seen.add(r.id);
  const t=tournaments.catalog.find(t=>t.id===r.tournamentId);
  must(t&&t.team==='duo'&&t.platform==='cross-platform'&&t.name===r.event&&t.seasonId===r.seasonId&&t.sourceEventIds.includes(eventId)&&t.mode==='battle-royale','catalog conflict '+r.id);
  const sessions=read('calendar-history/'+r.date.slice(0,7)+'.json').sessions.filter(s=>s.sourceWindowId===window&&s.eventId===eventId&&s.region===r.region&&s.dateJst===r.date&&s.seasonId===r.seasonId&&s.tournamentId===r.tournamentId);
  must(sessions.length===1,'session not unique '+r.id);
  must(V.awardValid(x),'official prize mismatch '+r.id);
  {const rule=read('tournament-rules.json').rules.find(z=>z.id===r.tournamentId);const tiers=rule?.cashPrizes?.tiers?.NAW;must(rule?.cashPrizes?.basis==='per-team'&&rule.cashPrizes.teamSize===2&&rule.cashPrizes.individualShare==='equal'&&rule.matchCaps?.['単一ラウンド']===10&&tiers?.find(t=>r.rank<=t.through)?.perTeam===r.prize,'Unreal Cup rule mismatch');}
  const ids=new Set(r.profiles.map(p=>V.uuid(p.url)));
  const sameSession=z=>windowOf(z.source)===window||(z.tournamentId===r.tournamentId&&(!windowOf(z.source)||z.tournamentId===r.tournamentId));
  const overlaps=rows.filter(z=>z.id===r.id||(z.date===r.date&&z.region===r.region&&sameSession(z)&&
   (z.rank===r.rank||roster(z).some(n=>r.players.includes(aliases.get(n)||n))||
    (z.profiles||[]).some(p=>ids.has(V.uuid(p.url)))||ids.has(V.uuid(z.profileUrl))||
    (z.teamAccountIds||[]).some(id=>ids.has(compactIds.get(String(id).replace(/-/g,'').toLowerCase()))))));
  must(overlaps.length<=1,'overlapping rows '+r.id);
  if(overlaps.length){
   const prior=overlaps[0];
   if(prior.id===r.id){const entries=ledger.entries.filter(e=>e.recordId===r.id);must(entries.length===1&&V.verifyRow(prior,entries[0]),'published proof changed '+r.id);already.push(r.id);}
   else{
    const oldIds=new Set([prior.profileUrl,...(prior.profiles||[]).map(p=>p.url)].map(V.uuid).filter(Boolean));
    for(const id of prior.teamAccountIds||[]){const uid=compactIds.get(String(id).replace(/-/g,'').toLowerCase());if(uid)oldIds.add(uid);}
    must(prior.verified===true&&prior.kind===r.kind&&sameSession(prior)&&roster(prior).length===r.players.length&&roster(prior).every(n=>r.players.includes(aliases.get(n)||n))&&
     ['rank','points','matches','kills','vrs','prize'].every(k=>prior[k]===r[k])&&
     JSON.stringify(prior.teamPlayers||roster(prior))===JSON.stringify(r.teamPlayers||r.players)&&
     [...ids].every(id=>oldIds.has(id)),
     'existing different result requires manual review '+prior.id);
    existing.push(prior.id);
   }
   continue;
  }
  must(!ledger.entries.some(e=>e.recordId===r.id),'orphan approval '+r.id);
  rows.push(r);ledger.entries.push(a);added.push(r);
 }
 const delta=sum(added);
 must(rows.length===before.count+added.length&&sum(rows)===before.cash+delta&&personal(rows)===before.personal+delta,'prior count or awards changed');
 if(added.length)upsertPublicationLog(updates,{id:'owner-unreal-naw-s39-part2-20261129',date:'2026-11-29',title:'NAW $1 Million Unreal Cup 追加第2弾 10戦績・$1,000',description:'提供画像2184〜2193。NAWデュオ10組（394〜491位）、ASIA選手20名、各$50、チーム$100×10、合計$1,000。',existingDescription:()=> '提供画像10枚。NAW Unreal Cupの本人ID・順位賞金を照合。',recordIds:added.map(r=>r.id)});
 const errors=[...validateData({results:rows,players,tournaments}).errors,...audit(rows,ledger,players),...validateUpdateLog(rows,updates)];
 must(!errors.length,'validation '+JSON.stringify(errors.slice(0,10)));
 if(!dry&&added.length){publishResults(root,rows);write('players.json',players);write('approval-history.json',ledger);write('updates.json',updates);}
 console.log('UNREAL_NAW_S39_PART2_NOV29 '+JSON.stringify({dry,added:added.length,already:already.length,existing,prize:delta/100,rows:added.map(r=>({id:r.id,player:r.player,rank:r.rank,prize:r.prize}))}));
}
if(require.main===module){const arg=process.argv[2];must(process.argv.length===3&&['--dry-run','--apply'].includes(arg),'usage');run(arg==='--dry-run');}
module.exports={run};
