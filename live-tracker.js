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
 function buildSessions(schedule,history,now,region='all',knownWindows={}){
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
   const cached=knownWindows[key(s)];
   const verified=Array.isArray(cached)&&cached.length===1&&cached[0].start===start&&Number.isFinite(cached[0].end)&&cached[0].end>start?cached[0]:null;
   const end=verified?verified.end:parse(exact?.endUtc);
   const validEnd=Number.isFinite(end)&&end>start;
   const state=start>now?'upcoming':validEnd?(end>now?'scheduled-active':'ended'):'unknown';
   if(state==='ended'||(state==='unknown'&&start<now-6*HOUR))return;
   const k=key(s);if(seen.has(k))return;seen.add(k);
   rows.push({eventId:s.eventId,name:s.name,region:s.region,round:s.round||'ラウンド未確認',start,end:validEnd?end:null,state,url:s.url||exact?.url||null,sourceWindowId:verified?.windowId||exact?.sourceWindowId||null});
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
 const FRESH=45*60000;
 function remainingText(end,now){
  const minutes=Math.max(0,Math.ceil((end-now)/60000));
  return (minutes>=60?Math.floor(minutes/60)+'時間':'')+(minutes%60)+'分';
 }
 function snapshotWindows(snapshot,now,region='all'){
  if(snapshot?.version!==1||!Array.isArray(snapshot.windows))return [];
  return snapshot.windows.filter(w=>w&&REGIONS.includes(w.region)&&(region==='all'||w.region===region)&&
   typeof w.eventId==='string'&&typeof w.windowId==='string'&&typeof w.name==='string'&&
   Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.start<=now&&w.end>now&&
   Number.isFinite(w.fetchedAt)&&w.fetchedAt>=w.start&&w.fetchedAt<=now&&Array.isArray(w.rows)&&
   Number.isSafeInteger(w.totalPages)&&w.totalPages>=1&&Number.isSafeInteger(w.pagesScanned)&&w.pagesScanned>=1&&w.pagesScanned<=5&&w.pagesScanned<=w.totalPages)
   .map(w=>({...w,stale:now-w.fetchedAt>FRESH,rows:w.rows.filter(r=>r&&Array.isArray(r.players)&&r.players.length&&r.players.every(p=>typeof p==='string')&&Number.isSafeInteger(r.rank)&&r.rank>0&&Number.isSafeInteger(r.points)&&r.points>=0)}));
 }
 let generation=0,interval=null,refreshInterval=null,region='all',state=null;
 async function refreshSnapshot(token,loadJSON){
  let snapshot;
  try{
   // Pages builds are not guaranteed on bot commits; fetch the public snapshot itself on production.
   if(location.hostname==='takezion62-hash.github.io'){
    const res=await fetch('https://raw.githubusercontent.com/takezion62-hash/asia-on-tour/main/live-snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error('snapshot unavailable');
    snapshot=await res.json();
   }else snapshot=await loadJSON('live-snapshot.json');
   if(snapshot?.version!==1||!Array.isArray(snapshot.windows))throw Error('invalid snapshot');
   if(token!==generation||!state)return;
   state.snapshot=snapshot;state.snapshotError=false;
  }catch{
   if(token!==generation||!state)return;
   state.snapshotError=true;
  }
  if(token===generation&&state)render();
 }
 function renderSnapshots(now){
  const target=document.getElementById('live-snapshot-list');
  const status=document.getElementById('live-snapshot-status');
  target.replaceChildren();
  const windows=snapshotWindows(state.snapshot,now,region);
  const checked=parse(state.snapshot?.checkedAt);
  const label={checked:'取得処理済み','rate-limited':'API制限で停止','shared-cooldown-or-recovery':'API制限・回復待ち','daily-budget':'24時間の取得上限に到達','provider-error':'取得エラー','no-scheduled-window':'予定上の対象なし',idle:'未取得','not-collected':'未取得'};
  status.textContent=(state.snapshotError?'最新データの読み込み失敗 / ':'')+(label[state.snapshot?.state]||'未取得')+(Number.isFinite(checked)?' · 最終処理 '+stamp(checked)+' JST':'');
  if(!windows.length){target.append(el('p','live-empty','現在表示できる順位表は未取得です。参加者がいないことを意味しません。'));return;}
  for(const w of windows){
   const card=el('article','live-event');
   card.append(el('div','live-region',w.region+' · '+(w.stale||state.snapshotError?'古い取得結果 / 更新未確認':'暫定順位表')),
    el('h3',null,w.name),el('p','live-timing',w.round+' · '+stamp(w.fetchedAt)+' JST取得 / '+w.pagesScanned+' / '+w.totalPages+' ページ（最大5ページ）'));
   card.append(el('p','live-timing','終了まで '+remainingText(w.end,now)+' / '+stamp(w.end)+' JST予定'));
   const table=el('table','live-results-table');
   const head=el('thead'),tr=el('tr');
   for(const text of ['順位','ASIA選手','PT','チームK','VR','試合'])tr.append(el('th',null,text));
   head.append(tr);table.append(head);
   const body=el('tbody');
   for(const r of w.rows){
    const row=el('tr');
    for(const value of [r.rank,r.players.join(' / '),r.points,r.kills,r.vrs,r.matches])row.append(el('td',null,value==null?'—':String(value)));
    body.append(row);
   }
   table.append(body);
   if(w.rows.length){const scroll=el('div','live-table-scroll');scroll.append(table);card.append(scroll);}
   else card.append(el('p','live-empty','取得ページに本人確認済みのASIA選手は見つかりませんでした。大会全体の不参加を意味しません。'));
   target.append(card);
  }
 }
 function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
 function render(){
  if(!state)return;
  const now=Date.now();renderSnapshots(now);
  const rows=buildSessions(state.schedule.sessions,state.history,now,region,state.snapshot?.knownWindows||{});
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
    const footer=el('div','live-event-footer');
    const hasSnapshot=snapshotWindows(state.snapshot,now,region).some(w=>w.eventId===r.eventId&&w.region===r.region&&w.start===r.start);
    footer.append(el('span','live-unavailable',hasSnapshot?'暫定順位表を上に表示':'順位表・ASIA勢の成績：未取得'));
    if(r.state==='upcoming')card.append(el('p','live-timing','開始まで '+remainingText(r.start,now)));
    else if(r.end)card.append(el('p','live-timing','終了まで '+remainingText(r.end,now)));
    const url=safeOfficialUrl(r.url);if(url){const a=el('a','text-link','公式大会ページ ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';footer.append(a);}
    card.prepend(meta,title,timing);card.append(footer);target.append(card);
   }
  }
 }
 async function enter(schedule,months,loadJSON){
  const token=++generation;clearInterval(interval);clearInterval(refreshInterval);interval=null;refreshInterval=null;state=null;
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
  refreshSnapshot(token,loadJSON);
  refreshInterval=setInterval(()=>refreshSnapshot(token,loadJSON),60000);
 }
 function leave(){generation++;clearInterval(interval);clearInterval(refreshInterval);interval=null;refreshInterval=null;state=null;}
 function bind(){
  const select=document.getElementById('live-region-filter');
  select.addEventListener('change',()=>{region=REGIONS.includes(select.value)?select.value:'all';render();});
 }
 return {buildSessions,safeOfficialUrl,snapshotWindows,remainingText,enter,leave,bind};
});
