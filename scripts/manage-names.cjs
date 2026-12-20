'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {linkedAccounts}=require('./osirion-sync.cjs');
const {apply}=require('../name-desk.js');
const players=require('../players.json');
const results=require('./source-results-store.cjs').readResults(process.cwd()).rows;
const automatic=process.env.GITHUB_EVENT_NAME==='schedule';
const input=automatic?[]:JSON.parse(fs.readFileSync(0,'utf8'));
const {next,changes}=apply(players,results,input,Date.now(),automatic);
const {accounts,conflicts}=linkedAccounts({players,results});
for(const change of changes){
 const matches=accounts.filter(x=>x.player===change.key);
 assert(matches.length===1&&matches[0].epicAccountId===change.epic&&!conflicts.some(x=>x.name===change.key||x.names?.includes(change.key)),'Epic account conflict');
 if(automatic){
  const solo=new Set(require('../tournaments.json').catalog.filter(x=>x.team==='solo').map(x=>x.id));
  const last=players.candidates.find(x=>x.name===change.key).nameHistory.at(-1);
  const proof=results.filter(x=>x.verified===true&&/^auto-s\d+-/.test(x.id)&&solo.has(x.tournamentId)&&x.player===change.key&&x.playerRaw===change.to&&x.date>last.recorded&&x.date<=change.recorded&&x.date>=new Date(Date.now()-30*86400000).toISOString().slice(0,10)&&x.source?.startsWith('https://www.fortnite.com/competitive/events/'));
  assert(new Set(proof.map(x=>x.date)).size>=2&&new Set(proof.map(x=>x.source)).size>=2,'Independent solo evidence required');
 }
 console.log(JSON.stringify([change.key,change.from,change.to,change.auto]));
}
if(changes.length)fs.writeFileSync('players.json',JSON.stringify(next,null,2)+'\n');
console.log('Changes:',changes.length);
