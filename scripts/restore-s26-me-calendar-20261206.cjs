'use strict';
// Tracker historical schedule for S26 ME Event 2: Round 2 2023-09-17 15:00–16:00 UTC,
// corroborated by owner screenshot showing the first match after midnight JST.
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const eventId='S26_DuosZBVictoryCashCup',region='ME',sourceWindowId=eventId+'_Event2Round2_ME';
const row={id:'epicgames_'+eventId+'_'+region+'/'+sourceWindowId,seasonId:'S26',name:'Zero Build Duos Victory Cup',eventId,region,tournamentId:'ch4s4-zero-build-duos-victory-cup',series:'victory-cup',mode:'zero-build',round:'Event 2 · Round 2',stage:'決勝',sourceWindowId,startUtc:'2023-09-17T15:00:00.000Z',endUtc:'2023-09-17T16:00:00.000Z',dateJst:'2023-09-18',timeJst:'00:00',url:'https://www.fortnite.com/competitive/events/'+eventId+'/?region=ME&round='+sourceWindowId};
function add(doc){
 if(!Array.isArray(doc.sessions))throw Error('invalid calendar');
 const hits=doc.sessions.filter(s=>s.id===row.id||s.sourceWindowId===sourceWindowId);
 if(hits.length){if(hits.length!==1||Object.keys(row).some(k=>hits[0][k]!==row[k]))throw Error('conflicting calendar session');return false}
 doc.sessions.push(row);doc.sessions.sort((a,b)=>a.startUtc.localeCompare(b.startUtc)||a.id.localeCompare(b.id));return true;
}
function main(dry){
 const files=['calendar-history.json','calendar-history/2023-09.json'];
 for(const file of files){const p=path.join(root,file),exists=fs.existsSync(p),doc=exists?JSON.parse(fs.readFileSync(p,'utf8')):{version:1,month:'2023-09',sessions:[]};
 const changed=add(doc);
 if(file==='calendar-history.json'&&doc.fromDate>row.dateJst)doc.fromDate=row.dateJst;
 if(!dry&&changed){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(doc)+'\n')}
 console.log('OWNER_S26_CALENDAR '+JSON.stringify({file,changed,dry}));}
}
if(require.main===module)main(process.argv.includes('--dry-run'));
module.exports={add,row};
