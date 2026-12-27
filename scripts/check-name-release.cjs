'use strict';
const {isDeepStrictEqual}=require('node:util');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
function expected(before,after){
 const previous=new Map(before.candidates.map(p=>[p.name,p]));
 const keys=new Set(),changes=[];
 for(const p of after.candidates){
  const old=previous.get(p.name);
  if(!old||keys.has(p.name))throw Error('選手キーが一致しません');
  keys.add(p.name);
  if(isDeepStrictEqual(old,p))continue;
  const log=p.nameHistory,prior=old.nameHistory||[],last=log?.at(-1);
  if(!last?.to||!last.epic||last.from!==(prior.at(-1)?.to||old.name)||
     !isDeepStrictEqual(log,[...prior,last])||!isDeepStrictEqual({...old,nameHistory:log},p))
    throw Error('名義履歴以外に差分があります');
  changes.push(p);
 }
 if(!changes.length||changes.length>50||keys.size!==previous.size||
    !isDeepStrictEqual({...before,candidates:after.candidates},after))throw Error('名義変更の対象外です');
 return changes;
}
function published(changes,live){
 return changes.length>0&&changes.every(p=>{
  const matches=live.candidates.filter(x=>x.name===p.name);
  return matches.length===1&&isDeepStrictEqual(matches[0].nameHistory,p.nameHistory);
 });
}
if(require.main===module){
 const old=JSON.parse(execFileSync('git',['show',process.env.GITHUB_SHA+':players.json'],{maxBuffer:16000000}));
 const changes=expected(old,JSON.parse(fs.readFileSync('players.json','utf8')));
 if(process.argv[2]==='--live'){
  const url='https://takezion62-hash.github.io/asia-on-tour/players.json?check='+process.env.GITHUB_RUN_ID+'-'+Date.now();
  fetch(url,{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(async r=>{
   if(!r.ok||!published(changes,await r.json()))process.exitCode=1;
  }).catch(()=>{process.exitCode=1});
 }else console.log('名義履歴のみ変更',changes.length);
}
module.exports={expected,published};
