'use strict';
// Owner confirmed the new Tracker name. The UUID is already present in
// three published S42 rows; this is not an inferred nickname match.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const {readResults,publishResults}=require('./source-results-store.cjs');
const {renameRow}=require('./confirmed-player-renames-20261126.cjs');
const OLD='明太釜玉うどん4玉とり天追加で',NEW='らす',RAW='IGNUM-S らすǃǃǃǃ';
const UUID='1d214403-23b5-477e-b10e-ca571caa7c34',ID=UUID.replace(/-/g,'');
const PROFILE='https://fortnitetracker.com/profile/all/'+encodeURIComponent(RAW)+'/events?id='+UUID;
const read=n=>JSON.parse(fs.readFileSync(path.join(ROOT,n),'utf8'));
const write=(n,d)=>fs.writeFileSync(path.join(ROOT,n),JSON.stringify(d,null,2)+'\n');
const ensure=(ok,msg)=>{if(!ok)throw Error('RAS_RENAME '+msg)};
const names=r=>r.players||[r.player];
const account=url=>{try{return new URL(url).searchParams.get('id')?.replace(/-/g,'').toLowerCase()}catch{return null}};
function run({dryRun=true}={}){
 const original=readResults(ROOT).rows,players=read('players.json'),ledger=read('approval-history.json'),updates=read('updates.json'),tournaments=read('tournaments.json');
 const old=players.candidates.find(p=>p.name===OLD),fresh=players.candidates.find(p=>p.name===NEW);
 ensure(!(old&&fresh),'two canonical names already exist');
 ensure(old||fresh,'no registered identity');
 const evidence=original.flatMap(r=>[...(r.profileUrl?[{name:names(r)[0],url:r.profileUrl}]:[]),...(r.profiles||[])]);
 ensure(evidence.some(p=>[OLD,NEW].includes(p.name)&&account(p.url)===ID),'original profile UUID not found');
 ensure(evidence.every(p=>account(p.url)!==ID||[OLD,NEW].includes(p.name)||(players.confirmedAliases[OLD]||[]).includes(p.name)||(players.confirmedAliases[NEW]||[]).includes(p.name)),'UUID also belongs to another player');
 ensure(evidence.every(p=>![OLD,NEW].includes(p.name)||!account(p.url)||account(p.url)===ID),'old name has another UUID');
 for(const p of players.candidates)if(![OLD,NEW].includes(p.name))ensure(p.epicAccountId?.replace(/-/g,'').toLowerCase()!==ID&&account(p.trackerProfileUrl)!==ID,'UUID owned by other candidate');
 for(const [owner,aliases] of Object.entries(players.confirmedAliases))if(![OLD,NEW].includes(owner))ensure(![OLD,NEW,RAW].some(n=>aliases.includes(n)),'conflicting alias');
 if(fresh)ensure((players.confirmedAliases[NEW]||[]).includes(OLD),'missing old-name alias');
 const p=old||fresh;
 p.name=NEW;p.initials='らす';p.epicAccountId=ID;p.epicAccountVerified=true;p.trackerProfileUrl=PROFILE;
 players.confirmedAliases[NEW]=[...new Set([...(players.confirmedAliases[NEW]||[]),...(players.confirmedAliases[OLD]||[]),OLD,RAW])].filter(n=>n!==NEW);
 delete players.confirmedAliases[OLD];
 const map=new Map([[OLD,NEW]]);
 const results=original.map(r=>renameRow(r,map));
 const changed=results.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(original[i])).length;
 const updateId='player-rename-ras-20261205';
 if(!updates.entries.some(e=>e.id===updateId))updates.entries.unshift({id:updateId,date:'2026-12-05',type:'site',title:'らすの掲載名義を更新',description:'明太釜玉うどん4玉とり天追加で → らす。既存TrackerプロフィールのEpic UUIDと提供されたIGNUM-S らすのUUIDが完全一致。らずとは別アカウント。旧名義・戦績・賞金・承認証拠を保持。',recordIds:[]});
 updates.entries.sort((a,b)=>b.date.localeCompare(a.date));
 const errors=require('./data-checks.cjs').validateData({results,players,tournaments}).errors;
 ensure(!errors.length,JSON.stringify(errors.slice(0,10)));
 const audit=require('./validate-approvals.cjs').audit(results,ledger,players);ensure(!audit.length,JSON.stringify(audit.slice(0,10)));
 const logs=require('./validate-updates.cjs').validateUpdateLog(results,updates);ensure(!logs.length,JSON.stringify(logs.slice(0,10)));
 if(!dryRun){if(changed)publishResults(ROOT,results);write('players.json',players);write('updates.json',updates)}
 console.log('RAS_RENAME '+JSON.stringify({dryRun,changed,oldName:OLD,newName:NEW,uuid:UUID}));
 return {changed};
}
module.exports={run};
if(require.main===module){ensure(['--dry-run','--apply'].includes(process.argv[2]),'invalid argument');run({dryRun:process.argv[2]!=='--apply'})}
