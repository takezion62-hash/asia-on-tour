'use strict';
(function(root){
const norm=x=>String(x).normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}]/gu,'');
const valid=x=>typeof x==='string'&&x===x.trim()&&x.length<=64&&norm(x)&&!/[<>&"'/\\\p{Cc}\p{Cf}]/u.test(x)&&!['非公開','anonymous','unknown','null','undefined','constructor','__proto__','prototype'].includes(norm(x))&&!/^anonymous\s*\d*/i.test(x);
const check=(v,m)=>{if(!v)throw Error(m)};
const today=now=>new Date(now+32400000).toISOString().slice(0,10);
function tracker(s){
 try{
  const u=new URL(s);
  if(u.protocol==='https:'&&/^(www\.)?fortnitetracker\.com$/.test(u.hostname)&&u.pathname.startsWith('/profile/all/'))
   return u.searchParams.get('id')?.replaceAll('-','').toLowerCase();
 }catch{}
}
function model(data,results,now=Date.now()){
 const people=new Map(),owners=new Map(),ids=new Map(),bad=new Set();
 function claim(name,key){
  if(!owners.has(norm(name)))owners.set(norm(name),new Set());
  owners.get(norm(name)).add(key);
 }
 for(const p of data.candidates){
  const key=p.name,history=p.nameHistory||[],last=history.at(-1);
  const person={key,history,current:last?.to||key,revision:history.length,auto:!!last?.auto,aliases:[...(data.confirmedAliases[key]||[]),...history.map(x=>x.to)],ids:new Set(),records:0,observations:[]};
  people.set(key,person);
  for(const n of [key,...person.aliases])claim(n,key);
 }
 for(const [key,list] of Object.entries(data.confirmedAliases)){
  claim(key,key);for(const n of list)claim(n,key);
 }
 function attach(key,id){
  if(!/^[a-f0-9]{32}$/.test(id))return;
  if(!ids.has(id))ids.set(id,new Set());
  ids.get(id).add(key);people.get(key)?.ids.add(id);
 }
 for(const p of data.candidates)if(p.epicAccountVerified===true){
  const a=p.epicAccountId?.toLowerCase(),b=tracker(p.trackerProfileUrl);
  if((a&&b&&a!==b)||(p.trackerProfileUrl&&!b)||(a&&!/^[a-f0-9]{32}$/.test(a)))bad.add(p.name);
  attach(p.name,a);attach(p.name,b);
 }
 for(const row of results){
  const names=row.players?.length?row.players:[row.player];
  for(const n of names){claim(n,n);if(people.has(n))people.get(n).records++}
  for(const profile of [...(row.profiles||[]),{name:row.player,url:row.profileUrl}]){
   const id=tracker(profile.url);
   if(!id)continue;
   const owner=owners.get(norm(profile.name));
   attach(owner?.size===1?[...owner][0]:profile.name,id);
  }
  if(row.verified!==true||!/^auto-s\d+-/.test(row.id)||!row.playerRaw||!row.date||row.date>today(now)||!/^https:\/\/www\.fortnite\.com\/competitive\/events\//.test(row.source))continue;
  const raw=row.playerRaw.split(' / ');
  if(raw.length!==names.length||row.player!==names.join(' / '))continue;
  names.forEach((n,i)=>{
   if(!people.has(n)||!valid(raw[i]))return;
   people.get(n).observations.push({name:raw[i],date:row.date,source:row.source,solo:names.length===1&&row.player===n});
  });
 }
 for(const p of people.values()){
  const id=[...p.ids][0],last=p.history.at(-1);
  if(owners.get(norm(p.key))?.size===1&&p.ids.size===1&&ids.get(id).size===1&&!bad.has(p.key)&&(!last||last.epic===id))p.epic=id;
  const recent=p.observations.filter(o=>o.date>(last?.recorded||'')&&now-Date.parse(o.date+'T00:00:00+09:00')<30*86400000).sort((a,b)=>b.date.localeCompare(a.date));
  const top=recent[0];
  if(!top||top.name===p.current||recent.some(x=>x.date===top.date&&x.name!==top.name))continue;
  p.suggestion=top;
  const same=recent.filter(x=>x.name===top.name&&x.solo);
  p.eligible=!!(p.auto&&p.epic&&top.solo&&!owners.has(norm(top.name))&&recent.every(x=>x.name===top.name)&&new Set(same.map(x=>x.date)).size>=2&&new Set(same.map(x=>x.source)).size>=2&&now-Date.parse(top.date+'T00:00:00+09:00')<7*86400000);
 }
 return {people,owners};
}
function apply(data,results,requests,now=Date.now(),automatic=false){
 const {people,owners}=model(data,results,now);
 if(automatic)requests=[...people.values()].filter(p=>p.eligible).map(p=>({key:p.key,from:p.current,epic:p.epic,revision:p.revision,to:p.suggestion.name,source:p.suggestion.source,reason:'自動検出',auto:true}));
 check(Array.isArray(requests)&&requests.length<=50&&(automatic||requests.length),'1〜50件を指定してください');
 const next=structuredClone(data),used=new Set(),changes=[];
 for(const r of requests){
  const p=people.get(r.key);
  check(p&&!used.has(p.key)&&p.revision===r.revision&&p.current===r.from,'同じ選手の重複または古い申請です');
  check(p.epic&&p.epic===r.epic,'Epic ID未確認・複数・不一致のため保留');
  const undo=r.reason==='差し戻し',last=p.history.findLast(x=>x.from!==x.to);
  check(undo?last&&r.to===last.from:valid(r.to),'名義または差し戻し先を確認してください');
  check(['通常変更','チーム加入','チーム脱退','誤表記訂正','差し戻し','自動設定',...(automatic?['自動検出']:[])].includes(r.reason),'変更理由が不正です');
  check(typeof r.auto==='boolean'&&(r.reason==='自動設定'?r.to===p.current&&r.auto!==p.auto:r.to!==p.current),'名義または自動設定に変更がありません');
  const taken=owners.get(norm(r.to));
  check(!taken||[...taken].every(k=>k===p.key),'別選手の現在名・旧名と重複しています');
  check(typeof r.source==='string'&&r.source.length<=700&&/^https:\/\/(www\.)?(fortnitetracker\.com|fortnite\.com|x\.com|twitter\.com|twitch\.tv|youtube\.com)\//i.test(r.source)&&!/[<>"'\s]/.test(r.source),'公開プロフィール等のHTTPS出典が必要です');
  const u=new URL(r.source);
  if(u.hostname.endsWith('fortnitetracker.com')&&u.searchParams.has('id'))check(tracker(r.source)===p.epic,'出典のEpic IDが一致しません');
  const date=r.date||null;
  if(date)check(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().startsWith(date)&&date<=today(now),'変更日が不正です');
  const row={from:p.current,to:r.to,reason:r.reason,date,recorded:today(now),epic:p.epic,source:r.source,auto:undo?false:r.auto};
  (next.candidates.find(x=>x.name===p.key).nameHistory??=[]).push(row);
  owners.set(norm(r.to),new Set([p.key]));used.add(p.key);changes.push({key:p.key,...row});
 }
 return {next,changes};
}
const api={model,apply,norm};
if(typeof module!=='undefined')module.exports=api;else root.NameDesk=api;
})(globalThis);
