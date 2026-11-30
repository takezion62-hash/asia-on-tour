(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AOTLiveTracker=api;
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 const REGIONS=['OCE','ME','EU','BR','NAC','NAW'];
 const HOUR=3600000;
 const dateJst=ms=>new Date(ms+9*HOUR).toISOString().slice(0,10);
 const stamp=ms=>new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
 const parse=s=>typeof s==='string'?Date.parse(s):NaN;
 const key=s=>JSON.stringify([s.eventId,s.region,parse(s.startUtc)]);
 function buildSessions(schedule,history,now,region='all'){
  const byKey=new Map();
  for(const s of history||[]){
   if(!s||!s.eventId||!REGIONS.includes(s.region)||!Number.isFinite(parse(s.startUtc)))continue;
   const k=key(s);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(s);
  }
  const seen=new Set(),rows=[];
  function add(s,exact){
   if(!s||typeof s.eventId!=='string'||typeof s.name!=='string'||!REGIONS.includes(s.region))return;
   if(region!=='all'&&s.region!==region)return;
   const start=parse(s.startUtc);if(!Number.isFinite(start)||start>now+48*HOUR)return;
   const end=parse(exact?.endUtc);
   const validEnd=Number.isFinite(end)&&end>start;
   const state=start>now?'upcoming':validEnd?(end>now?'scheduled-active':'ended'):'unknown';
   if(state==='ended'||(state==='unknown'&&start<now-6*HOUR))return;
   const k=key(s);if(seen.has(k))return;seen.add(k);
   rows.push({name:s.name,region:s.region,round:s.round||'ラウンド未確認',start,end:validEnd?end:null,state,url:s.url||exact?.url||null,sourceWindowId:exact?.sourceWindowId||null});
  }
  // Exact event, region and start only; ambiguous history never supplies an end time.
  for(const s of schedule||[]){
   if(!s)continue;const matches=byKey.get(key(s))||[];
   add(s,matches.length===1?matches[0]:null);
  }
  for(const group of byKey.values())if(group.length===1)add(group[0],group[0]);
  return rows.sort((a,b)=>a.start-b.start||a.region.localeCompare(b.region)||a.name.localeCompare(b.name));
 }
 function safeOfficialUrl(value){
  try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='www.fortnite.com'&&u.pathname.startsWith('/competitive/events/')?u.href:null;}catch{return null;}
 }
 let generation=0,interval=null,region='all',state=null;
 function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
 function render(){
  if(!state)return;
  const now=Date.now(),rows=buildSessions(state.schedule.sessions,state.history,now,region);
  const active=rows.filter(r=>r.state==='scheduled-active'),unknown=rows.filter(r=>r.state==='unknown'),upcoming=rows.filter(r=>r.state==='upcoming');
  document.getElementById('live-active-count').textContent=String(active.length);
  document.getElementById('live-upcoming-count').textContent=String(upcoming.length);
  document.getElementById('live-clock').textContent=stamp(now)+' JST';
  document.getElementById('live-schedule-source').textContent='大会予定取得日時：'+(Number.isFinite(parse(state.schedule.checkedAt))?stamp(parse(state.schedule.checkedAt))+' JST':'不明')+(state.historyIncomplete?' / 開催枠詳細の一部が未取得':'');
  for(const [id,list] of [['live-current-list',[...active,...unknown]],['live-upcoming-list',upcoming]]){
   const target=document.getElementById(id);target.replaceChildren();
   if(!list.length){target.append(el('p','live-empty',id==='live-current-list'?'開催予定時刻に該当する大会は見つかりません。開催中の大会がないと確定したわけではありません。':'今後48時間の掲載予定はありません。'));continue;}
   for(const r of list){
    const card=el('article','live-event');const meta=el('div','live-event-meta');
    meta.append(el('span','live-region',r.region),el('span','live-state '+r.state,r.state==='upcoming'?'開催予定':r.state==='scheduled-active'?'予定上は開催中':'開始予定時刻経過・終了時刻不明'));
    const title=el('h3',null,r.name);
    const timing=el('p','live-timing',r.round+' · '+stamp(r.start)+' JST'+(r.end?' ～ '+stamp(r.end)+' JST':' / 終了時刻未確認'));
    const footer=el('div','live-event-footer');footer.append(el('span','live-unavailable','順位表・ASIA勢の成績：未取得'));
    const url=safeOfficialUrl(r.url);if(url){const a=el('a','text-link','公式大会ページ ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';footer.append(a);}
    card.append(meta,title,timing,footer);target.append(card);
   }
  }
 }
 async function enter(schedule,months,loadJSON){
  const token=++generation;clearInterval(interval);interval=null;state=null;
  document.getElementById('live-current-list').replaceChildren(el('p','live-empty','大会予定を確認中…'));
  document.getElementById('live-upcoming-list').replaceChildren();
  const now=Date.now();
  const needed=new Set([dateJst(now-6*HOUR).slice(0,7),dateJst(now).slice(0,7),dateJst(now+48*HOUR).slice(0,7)]);
  const history=[];let historyIncomplete=false;
  for(const month of needed){
   // Index availability differs across deployments; attempt only known month IDs.
   const exists=months.some(m=>(typeof m==='string'?m:m?.month)===month);
   if(!exists){historyIncomplete=true;continue;}
   try{const j=await loadJSON('calendar-history/'+month+'.json');if(!Array.isArray(j.sessions))throw Error('invalid sessions');history.push(...j.sessions);}catch{historyIncomplete=true;}
  }
  if(token!==generation)return;
  state={schedule,history,historyIncomplete};render();
  interval=setInterval(render,30000);
 }
 function leave(){generation++;clearInterval(interval);interval=null;state=null;}
 function bind(){
  const select=document.getElementById('live-region-filter');
  select.addEventListener('change',()=>{region=REGIONS.includes(select.value)?select.value:'all';render();});
 }
 return {buildSessions,safeOfficialUrl,enter,leave,bind};
});
