'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const regions=['OCE','ASIA','ME','EU','BR','NAE','NAW','NAC'];
const pos=n=>Number.isSafeInteger(n)&&n>0;
const clean=s=>typeof s==='string'&&s.trim().length&&s.length<=1500&&!/[<>\x00-\x08]/.test(s);
function keys(o,allowed){
 assert(o&&Object.getPrototypeOf(o)===Object.prototype);
 assert(Object.keys(o).every(k=>allowed.split(' ').includes(k)),'未対応の項目');
}
function https(s,official=false){
 assert(clean(s));const u=new URL(s);
 assert(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!/["'\s]/.test(s));
 if(official)assert(['www.fortnite.com','fortnite.com'].includes(u.hostname)&&u.pathname.startsWith('/competitive/rules-guidelines/rules-library/')&&u.pathname.split('/').pop(),'公式ルールURLが必要です');
}
function regional(map,fn){
 keys(map,regions.join(' '));assert(Object.keys(map).length);
 for(const v of Object.values(map))assert(fn(v),'地域別条件が不正');
}
function checkRule(c,r){
 keys(c,'id name chapter season seasonId sourceEventIds series mode subtype team platform unknownFields evidence');
 keys(r,'id chapter season seasonId series team evidence eventIds matchCaps source note autoApproval sessionMinutes finalSessionMinutes advance cosmeticRanks cosmeticPrizes cashPrizes registration');
 assert.equal(r.registration,'form-v1');
 assert.equal(r.autoApproval,'review-only');
 assert.equal(c.chapter,8);assert.equal(c.season,1);assert.equal(c.seasonId,'S44');
 assert(clean(c.name)&&clean(c.subtype)&&/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.subtype));
 assert.equal(c.id,'ch8s1-'+c.subtype);
 assert(Array.isArray(c.sourceEventIds)&&c.sourceEventIds.length===1&&typeof c.sourceEventIds[0]==='string'&&/^S44_[A-Za-z0-9_]+$/.test(c.sourceEventIds[0]));
 assert.deepEqual(c.sourceEventIds,r.eventIds);
 for(const k of ['id','chapter','season','seasonId','series','team','evidence'])assert.deepEqual(c[k],r[k]);
 assert.deepEqual(c.unknownFields,[]);
 https(r.source,true);assert(r.note===''||clean(r.note));
 assert(Array.isArray(c.evidence)&&c.evidence.some(e=>e.url===r.source));
 for(const e of c.evidence){keys(e,'text url');assert(clean(e.text));https(e.url)}
 assert(['skin-cup','cash-cup'].includes(c.series));
 const skin=c.series==='skin-cup',multi=!!r.matchCaps['予選'];
 const caps=skin?['スキン大会']:multi?['予選','賞金決勝']:['単一ラウンド'];
 keys(r.matchCaps,caps.join(' '));
 for(const stage of caps)assert(pos(r.matchCaps[stage])&&r.matchCaps[stage]<=40);
 assert(pos(r.sessionMinutes)&&r.sessionMinutes<=1440);
 if(multi){
  assert(pos(r.finalSessionMinutes)&&r.finalSessionMinutes<=1440);
  regional(r.advance,pos);
 }else assert(!('advance' in r||'finalSessionMinutes' in r));
 if(skin){
  assert(!('cashPrizes' in r));regional(r.cosmeticRanks,pos);
  const p=r.cosmeticPrizes;keys(p,'rankRewards spray minimumPoints');
  assert(Array.isArray(p.rankRewards)&&p.rankRewards.length&&p.rankRewards.every(clean));
  if('spray' in p||'minimumPoints' in p)assert(clean(p.spray)&&pos(p.minimumPoints));
 }else{
  assert(!('cosmeticRanks' in r||'cosmeticPrizes' in r));
  const p=r.cashPrizes;keys(p,'basis currency tiers');
  assert(p.basis==='per-player'&&p.currency==='USD');
  regional(p.tiers,a=>Array.isArray(a)&&a.length&&a.every((x,i)=>{
   keys(x,'through perPlayer');
   return pos(x.through)&&pos(x.perPlayer)&&(!i||(x.through>a[i-1].through&&x.perPlayer<=a[i-1].perPlayer));
  }));
 }
}
function merge(input,db){
 keys(input,'catalog rules sessions subtypeOptions');
 const [t,s,master]=structuredClone(db);
 for(const k of ['catalog','rules'])assert(Array.isArray(input[k])&&input[k].length===1);
 const [c]=input.catalog,[raw]=input.rules,r={...raw,registration:'form-v1'};
 assert(!('registration' in raw));checkRule(c,r);
 const event=r.eventIds[0],skin=c.series==='skin-cup';
 const same=v=>String(v).toLowerCase()===event.toLowerCase();
 assert(!t.catalog.some(x=>x.id===c.id||x.sourceEventIds?.some(same))&&!master.rules.some(x=>x.id===c.id||x.eventIds?.some(same))&&!s.sessions.some(x=>x.tournamentId===c.id||same(x.eventId)),'既存大会と重複');
 const options=t.axes.find(x=>x.key==='subtype').options;
 const extra=options.some(x=>x.id===c.subtype)?[]:[{id:c.subtype,label:c.name}];
 assert.deepEqual(input.subtypeOptions,extra);options.push(...extra);
 for(const a of t.axes)assert(c[a.key]!=='unknown'&&a.options.some(x=>x.id===c[a.key]));
 const sessions=input.sessions;
 assert(Array.isArray(sessions)&&sessions.length&&sessions.length<=100);
 const ids=new Set(s.sessions.map(x=>x.id)),seen=new Set();
 for(const x of sessions){
  keys(x,'id seasonId name eventId tournamentId region series mode round stage startUtc endUtc dateJst timeJst url evidence rewardType');
  for(const k of ['name','seasonId','series','mode'])assert.equal(x[k],c[k]);
  assert.equal(x.eventId,event);assert.equal(x.tournamentId,c.id);
  assert(regions.includes(x.region)&&clean(x.round)&&clean(x.stage));
  seen.add(x.region);
  assert.equal(x.url,'https://www.fortnite.com/competitive/events/'+event+'/?region='+x.region);https(x.evidence);
  assert.equal(x.rewardType,skin?'cosmetic':undefined);
  assert(skin?x.stage==='単一ラウンド':Object.hasOwn(r.matchCaps,x.stage));
  const start=Date.parse(x.startUtc),end=Date.parse(x.endUtc);
  for(const d of [x.startUtc,x.endUtc])assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/.test(d)&&new Date(d).toISOString()===d.replace('Z','.000Z'));
  assert.equal(end-start,60000*(x.stage==='賞金決勝'?r.finalSessionMinutes:r.sessionMinutes));
  const jst=new Date(start+32400000).toISOString();
  assert.equal(x.dateJst,jst.slice(0,10));assert.equal(x.timeJst,jst.slice(11,16));
  const slug=x.round.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  assert(slug);
  assert.equal(x.id,[event.toLowerCase(),x.region.toLowerCase(),x.startUtc.slice(0,10),x.startUtc.slice(11,16).replace(':',''),slug].join('-'));
  assert(!ids.has(x.id));ids.add(x.id);
  assert(!sessions.some(y=>y!==x&&y.region===x.region&&y.startUtc<x.endUtc&&y.endUtc>x.startUtc));
 }
 for(const m of [skin?r.cosmeticRanks:r.cashPrizes.tiers,r.advance].filter(Boolean))assert.deepEqual(new Set(Object.keys(m)),seen);
 if(r.advance)for(const region of seen){
  const a=sessions.filter(x=>x.region===region).sort((x,y)=>x.startUtc.localeCompare(y.startUtc));
  assert(a.length%2===0&&a.every((x,i)=>x.stage===(i%2?'賞金決勝':'予選')));
 }
 t.catalog.push(c);s.sessions.push(...sessions);master.rules.push(r);
 const errors=require('./validate-tournament-rules.cjs').validateRegistry(master,t);
 assert.deepEqual(errors,[]);
 return [t,s,master];
}
module.exports={merge,checkRule};
if(require.main===module){
 const paths=['tournaments.json','schedule.json','tournament-rules.json'];
 const result=merge(JSON.parse(fs.readFileSync(0,'utf8')),paths.map(p=>JSON.parse(fs.readFileSync(p,'utf8'))));
 paths.forEach((p,i)=>fs.writeFileSync(p,JSON.stringify(result[i],null,2)+'\n'));
}
