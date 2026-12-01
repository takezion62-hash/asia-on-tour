'use strict';
// Public leaderboard observations, NOT result records or ASIA nationality proof.
// Keep unconfirmed IDs out of published rosters, prizes and normal approval queues.
const crypto=require('node:crypto');
const TTL=21*86400000,LIMIT=200;
const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
const epicId=x=>typeof x==='string'&&/^[0-9a-f]{32}$/i.test(x)?x.toLowerCase():null;
const name=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=64&&!/[\u0000-\u001f\u007f<>]/u.test(x)&&!['__proto__','constructor','prototype','非公開'].includes(x)?x:null;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const source=(event,region,window)=>'https://www.fortnite.com/competitive/events/'+encodeURIComponent(event)+'/?region='+region+'&round='+encodeURIComponent(window);
function exact(w){
 return w&&REGIONS.includes(w.region)&&typeof w.eventId==='string'&&/^S\d+_[A-Za-z0-9_]+$/.test(w.eventId)&&
 w.fullEventId==='epicgames_'+w.eventId+'_'+w.region&&typeof w.windowId==='string'&&/^[A-Za-z0-9_]+$/.test(w.windowId)&&w.windowId.startsWith(w.eventId.split('_')[0]+'_')&&w.windowId.endsWith('_'+w.region);
}
function split(entry,accounts,size){
 if(!Array.isArray(entry?.players)||entry.players.length<2||entry.players.length>4||(size&&entry.players.length!==size))return null;
 const ids=entry.players.map(p=>epicId(p?.accountId));
 if(ids.some(id=>!id)||new Set(ids).size!==ids.length)return null;
 const known=ids.filter(id=>accounts.has(id)),unknown=ids.filter(id=>!accounts.has(id));
 if(!known.length||!unknown.length)return null;
 const players=known.map(id=>accounts.get(id));
 if(players.some(p=>typeof p!=='string'||!p.trim())||new Set(players).size!==players.length)return null;
 const teammates=entry.players.filter(p=>!accounts.has(epicId(p.accountId))).map(p=>({epicId:epicId(p.accountId),name:name(p.username)}));
 return {ids,players:players.sort(),teammates};
}
function observations(entries,w,accounts,now,{size,origin='live',normalize}={}){
 if(!exact(w)||!Array.isArray(entries)||!Number.isFinite(now))return [];
 const start=Number.isFinite(w.start)?w.start:Date.parse(w.startUtc),end=w.end;
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||now<start||
  (origin==='live'?now>=end:now<end+4*3600000))return [];
 const counts=new Map();
 for(const e of entries)for(const id of new Set((Array.isArray(e?.players)?e.players:[]).map(p=>epicId(p?.accountId)).filter(Boolean)))counts.set(id,(counts.get(id)||0)+1);
 const result=[];
 for(const e of entries){
  const m=split(e,accounts,size);
  if(!m||m.ids.some(id=>counts.get(id)!==1)||!int(e.rank)||e.rank<1||!int(e.pointsEarned))continue;
  const stats=normalize?normalize(e,w):null;
  if(origin==='finished'&&(!stats||!int(stats.matches)||stats.matches<1||!int(stats.kills)||!int(stats.vrs)||stats.vrs>stats.matches))continue;
  const id=crypto.createHash('sha256').update(JSON.stringify([w.fullEventId,w.windowId,m.ids.slice().sort()])).digest('hex').slice(0,24);
  result.push({id,eventId:w.eventId,fullEventId:w.fullEventId,windowId:w.windowId,region:w.region,
   name:String(w.name||w.catalog?.name||w.eventId),round:String(w.round||''),
   start,end,observedAt:now,date:new Date(start+9*3600000).toISOString().slice(0,10),origin,
   rank:e.rank,points:e.pointsEarned,teamSize:m.ids.length,players:m.players,teammates:m.teammates,
   ...(stats?{matches:stats.matches,kills:stats.kills,vrs:stats.vrs}:{}),source:source(w.eventId,w.region,w.windowId)});
 }
 return result;
}
function valid(r,now){
 return exact(r)&&/^[0-9a-f]{24}$/.test(r.id||'')&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>r.start&&
  Number.isFinite(r.observedAt)&&r.observedAt<=now&&r.observedAt>now-TTL&&r.observedAt>=r.start&&
  (r.origin==='live'?r.observedAt<r.end:r.origin==='finished'&&r.observedAt>=r.end+4*3600000)&&
  r.date===new Date(r.start+9*3600000).toISOString().slice(0,10)&&r.source===source(r.eventId,r.region,r.windowId)&&
  int(r.rank)&&r.rank>0&&int(r.points)&&[2,3,4].includes(r.teamSize)&&Array.isArray(r.players)&&r.players.length>0&&
  r.players.every(n=>typeof n==='string'&&n.trim())&&new Set(r.players).size===r.players.length&&Array.isArray(r.teammates)&&r.teammates.length>0&&
  r.players.length+r.teammates.length===r.teamSize&&r.teammates.every(t=>t&&epicId(t.epicId)!==null&&epicId(t.epicId)===t.epicId&&(t.name===null||name(t.name)))&&
  new Set(r.teammates.map(t=>t.epicId)).size===r.teammates.length;
}
function retain(previous,fresh,now,accounts){
 const map=new Map();
 for(const r of [...(Array.isArray(previous)?previous:[]),...(Array.isArray(fresh)?fresh:[])]){
  if(!valid(r,now)||(accounts&&r.teammates.every(t=>accounts.has(t.epicId))))continue;
  const old=map.get(r.id);
  if(!old||r.origin==='finished'&&old.origin==='live'||r.origin===old.origin&&r.observedAt>=old.observedAt)map.set(r.id,r);
 }
 return [...map.values()].sort((a,b)=>b.observedAt-a.observedAt||a.id.localeCompare(b.id)).slice(0,LIMIT);
}
module.exports={split,observations,retain,valid,LIMIT};
