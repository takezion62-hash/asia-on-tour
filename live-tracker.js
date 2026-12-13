(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AOTLiveTracker=api;
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 const REGIONS=['OCE','ME','EU','BR','NAC','NAE', 'NAW'];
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
   const scheduledEnd=s.timingSource&&s.sourceWindowId?parse(s.endUtc):NaN;
   const end=verified?verified.end:Number.isFinite(parse(exact?.endUtc))?parse(exact.endUtc):scheduledEnd;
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
 const FRESH=45*60000,DELAY=30*60000;
 function refreshHealth(sessions,snapshot,now,failed=false,manual=false){
  const active=sessions.filter(s=>s.start<=now&&(s.state==='scheduled-active'||s.state==='unknown'&&now-s.start<4*HOUR));
  const checked=parse(snapshot?.checkedAt);
  const age=Number.isFinite(checked)&&checked<=now?Math.floor((now-checked)/60000):null;
  if(failed)return {level:'error',message:'LIVEデータの通信失敗。最新状態を確認できません。',age,missing:active.length};
  if(!active.length)return {level:'idle',message:'選択地域に開催予定上の追跡対象なし。',age,missing:0};
  const windows=snapshotWindows(snapshot,now);
  const missing=active.filter(s=>!windows.some(w=>w.eventId===s.eventId&&w.region===s.region&&w.start===s.start&&now-w.fetchedAt<=DELAY));
  if(!missing.length)return {level:'ok',message:'追跡対象の順位表を30分以内に取得済み（取得範囲内）。',age,missing:0};
  const overdue=missing.filter(s=>now-s.start>=DELAY);
  if(['rate-limited','shared-cooldown-or-recovery','daily-budget','provider-error'].includes(snapshot?.state))
   return {level:'warning',message:'一部の順位表が未更新：API制限・取得上限・取得エラーの状態を確認してください。',age,missing:missing.length};
  if(manual)return {level:'pending',message:'手動更新待ち：最新の順位表は管理者の取得操作で更新されます。',age,missing:missing.length};
  if(overdue.length)return {level:'warning',message:'更新遅延：'+overdue.map(s=>s.region+' '+s.name).join(' / ')+' の30分以内の順位表取得を確認できません。',age,missing:missing.length};
  return {level:'pending',message:'大会開始直後・順位表取得待ち。',age,missing:missing.length};
 }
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
 const WATCH_KEY='aot-live-watch-v1',MAX_FAVORITES=50,MAX_NOTICES=100,MAX_OBSERVATIONS=500;
 const playerName=n=>typeof n==='string'&&n.trim()&&n.length<=200;
 const emptyWatch=()=>({favorites:[],observations:[],notices:[]});
 function sanitizeWatch(raw){
  const v=raw&&typeof raw==='object'?raw:{};
  return {favorites:[...new Set((Array.isArray(v.favorites)?v.favorites:[]).filter(playerName))].slice(0,MAX_FAVORITES),
   observations:(Array.isArray(v.observations)?v.observations:[]).filter(x=>x&&playerName(x.player)&&typeof x.key==='string'&&x.key.length<=500&&Number.isFinite(x.at)&&Number.isFinite(x.end)&&(x.vrs===null||isAmount(x.vrs))&&(x.prize===null||isAmount(x.prize))).slice(-MAX_OBSERVATIONS),
   notices:(Array.isArray(v.notices)?v.notices:[]).filter(x=>x&&typeof x.text==='string'&&x.text.length<=700&&Number.isFinite(x.at)).slice(0,MAX_NOTICES)};
 }
 function updateWatch(raw,windows,now){
  const v=sanitizeWatch(raw),favorites=new Set(v.favorites),observations=new Map(),notices=[];
  for(const o of v.observations)if(favorites.has(o.player)&&o.end>now-24*HOUR&&o.at<=now)observations.set(o.key,o);
  const seen=new Set();
  for(const w of windows){
   if(w.stale||w.fetchedAt>now||w.end<=now||seen.has(w.windowId))continue;
   seen.add(w.windowId);
   const counts=new Map();
   for(const r of w.rows)for(const player of new Set(r.players))counts.set(player,(counts.get(player)||0)+1);
   for(const r of w.rows)for(const player of new Set(r.players)){
    if(!favorites.has(player)||counts.get(player)!==1)continue;
    const k=JSON.stringify([w.eventId,w.region,w.windowId,w.start,player]);
    const prev=observations.get(k);
    if(prev&&w.fetchedAt<=prev.at)continue;
    const vr=isAmount(r.vrs)?r.vrs:null,prize=validPrize(r)?.perPlayer??null;
    const add=t=>notices.push({at:w.fetchedAt,text:player+' · '+w.region+' '+w.name+'：'+t});
    if(!prev)add('参加を確認（取得範囲内）');
    else{
     if(vr!==null&&prev.vrs!==null&&vr>prev.vrs)add('新たなVRを観測（累計 '+vr+'）');
     if(prize!==null&&prev.prize!==null&&prize>prev.prize)add('暫定賞金見込みが増加（各 '+usd(prize)+'）');
     else if(prize!==null&&prize>0&&prev.prize===null)add('暫定賞金見込みを初確認（各 '+usd(prize)+'）');
    }
    observations.set(k,{key:k,player,at:w.fetchedAt,end:w.end,vrs:vr===null?prev?.vrs??null:Math.max(vr,prev?.vrs??0),prize:prize===null?prev?.prize??null:Math.max(prize,prev?.prize??0)});
   }
  }
  return {...v,observations:[...observations.values()].sort((a,b)=>a.at-b.at).slice(-MAX_OBSERVATIONS),notices:[...notices.reverse(),...v.notices].slice(0,MAX_NOTICES)};
 }
 function favoriteRows(rows,favorites){
  const names=new Set(favorites);
  return rows.slice().sort((a,b)=>Number(b.players.some(n=>names.has(n)))-Number(a.players.some(n=>names.has(n)))||a.rank-b.rank);
 }
 let watch=emptyWatch(),storageOK=true;
 function readWatch(){try{watch=sanitizeWatch(JSON.parse(localStorage.getItem(WATCH_KEY)||'null'));}catch{storageOK=false;watch=emptyWatch();}}
 function saveWatch(){try{localStorage.setItem(WATCH_KEY,JSON.stringify(watch));}catch{storageOK=false;}}
 function observe(){if(!state||state.snapshotError)return;const next=updateWatch(watch,snapshotWindows(state.snapshot,Date.now()),Date.now());if(JSON.stringify(next)!==JSON.stringify(watch)){watch=next;saveWatch();}renderWatch();}
 function toggleFavorite(name){
  if(!playerName(name))return;
  if(watch.favorites.includes(name)){watch.favorites=watch.favorites.filter(x=>x!==name);watch.observations=watch.observations.filter(x=>x.player!==name);}
  else if(watch.favorites.length<MAX_FAVORITES)watch.favorites.push(name);
  else{document.getElementById('live-watch-status').textContent='お気に入りは最大50人です。';return;}
  saveWatch();observe();renderWatch();if(state){state.snapshotRenderKey=null;render();}
 }
 function renderWatch(){
  const list=document.getElementById('live-favorites-list'),log=document.getElementById('live-notices');
  if(!list||!log)return;
  const chips=watch.favorites.map(n=>{const b=el('button','live-favorite-chip','★ '+n+' ×');b.type='button';b.setAttribute('aria-label',n+' をお気に入りから解除');b.onclick=()=>toggleFavorite(n);return b;});
  list.replaceChildren(...(chips.length?chips:[el('p','live-empty','お気に入り未登録')]));
  log.replaceChildren(...(watch.notices.length?watch.notices.map(n=>el('li',null,stamp(n.at)+' JST · '+n.text)):[el('li','live-empty','通知はまだありません。')]));
  document.getElementById('live-watch-status').textContent=watch.favorites.length+' / 50 人'+(storageOK?' · このブラウザに保存':' · 保存不可（この画面内のみ）');
 }
 let generation=0,interval=null,refreshInterval=null,region='all',state=null,activeRefresh=null,visibilityHandler=null;
 async function refreshSnapshot(token,loadJSON){
  if(token!==generation||!state||document.hidden||activeRefresh===token)return;
  activeRefresh=token;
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
   if(JSON.stringify(state.snapshot)!==JSON.stringify(snapshot)){state.snapshot=snapshot;state.snapshotRevision++;}
   state.snapshotError=false;observe();
  }catch{
   if(token!==generation||!state)return;
   state.snapshotError=true;
  }finally{if(activeRefresh===token)activeRefresh=null;}
  if(token!==generation||!state)return;
  // The ordinary result scan is a separate, slower static JSON feed.
  // A fetch failure here must never invalidate the active LIVE snapshot.
  if(!state.partialCheckedAt||Date.now()-state.partialCheckedAt>=5*60000){
   state.partialCheckedAt=Date.now();
   try{
    const doc=location.hostname==='takezion62-hash.github.io'?
     await fetch('https://raw.githubusercontent.com/takezion62-hash/asia-on-tour/main/auto-sync-status.json',{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('recent status unavailable');return r.json();}):
     await loadJSON('auto-sync-status.json');
    if(token===generation&&state){state.recentPartial=doc?.partialTeams||[];state.partialError=false;}
   }catch{if(token===generation&&state)state.partialError=true;}
  }
  if(token===generation&&state)render();
 }
 function partialRows(snapshot,recent,now,region='all',registered=new Set()){
  const map=new Map();
  for(const r of [...(Array.isArray(snapshot)?snapshot:[]),...(Array.isArray(recent)?recent:[])]){
   if(!r||typeof r.id!=='string'||!REGIONS.includes(r.region)||(region!=='all'&&r.region!==region)||
    !Number.isFinite(r.observedAt)||r.observedAt>now||r.observedAt<=now-21*24*HOUR||
    !Number.isSafeInteger(r.teamSize)||!Array.isArray(r.players)||!r.players.length||
    !Array.isArray(r.teammates)||!r.teammates.length||r.players.length+r.teammates.length!==r.teamSize||
    !r.teammates.every(t=>typeof t?.epicId==='string'&&/^[a-f0-9]{32}$/.test(t.epicId))||
    !['live','finished'].includes(r.origin)||!Number.isFinite(r.end))continue;
   if(r.teammates.every(t=>registered.has(t.epicId)))continue;
   const old=map.get(r.id);
   if(!old||r.origin==='finished'&&old.origin==='live'||r.origin===old.origin&&r.observedAt>=old.observedAt)map.set(r.id,r);
  }
  return [...map.values()].sort((a,b)=>b.observedAt-a.observedAt||a.id.localeCompare(b.id));
 }
 function renderPartialTeams(now){
  const target=document.getElementById('live-partial-teams');if(!target)return;
  const list=partialRows(state.snapshot?.partialTeams,state.recentPartial,now,region,state.registeredIds);
  const key=JSON.stringify([list,state.partialError,state.snapshotError]);
  if(key===state.partialKey)return;state.partialKey=key;
  target.replaceChildren();
  target.append(el('p','live-timing',list.length+' 組（直近21日・取得範囲内） / 本人確認・主戦場調査待ち。確定戦績・賞金集計とは別枠。'+(state.partialError?' 終了後データの取得に失敗。':'')));
  if(!list.length){target.append(el('p','live-empty','現在、取得済みの部分確認チームはありません。'));return;}
  for(const r of list.slice(0,30)){
   const card=el('details','live-event live-partial-team');
   const summary=el('summary',null,r.region+' · '+r.name+' · '+r.rank+'位 / '+r.players.length+'/'+r.teamSize+'人確認');
   card.append(summary,el('p','live-timing',r.date+' · '+r.round+' · '+(r.origin==='finished'?'終了後取得（未承認）':'LIVE時点の暫定記録')+' · '+stamp(r.observedAt)+' JST'));
   card.append(el('p',null,'確認済みASIA選手：'+r.players.join(' / ')));
   card.append(el('p','live-timing','チーム '+r.points+' PT'+(Number.isSafeInteger(r.kills)?' / '+r.kills+' K / '+r.vrs+' VR / '+r.matches+'試合':'')));
   for(const t of r.teammates){
    const line=el('div','live-partial-member');
    line.append(el('span',null,(t.name||'表示名不明')+'（'+(state.registeredIds.has(t.epicId)?'登録済み・再取得待ち':'主戦場未確認')+'）'),el('code',null,t.epicId));
    card.append(line);
   }
   const url=safeOfficialUrl(r.source);if(url){const a=el('a','text-link','公式順位表 ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}
   target.append(card);
  }
  if(list.length>30)target.append(el('p','live-timing','最新30組を表示（保存上限あり）。'));
 }
 function playerHistory(history,player){
  if(!Array.isArray(history))return [];
  return history.filter(p=>p&&Number.isFinite(p.at)&&Array.isArray(p.rows)).slice(-32).map(p=>{
   const rows=p.rows.filter(r=>Array.isArray(r.players)&&r.players.includes(player)&&Number.isSafeInteger(r.rank)&&r.rank>0&&Number.isSafeInteger(r.points)&&r.points>=0);
   return {at:p.at,rank:rows.length===1?rows[0].rank:null,points:rows.length===1?rows[0].points:null};
  }).sort((a,b)=>a.at-b.at);
 }
 function borderGap(row,cutoff){
  if(!cutoff||!Number.isSafeInteger(cutoff.rank)||cutoff.rank<1)return null;
  return {inside:row.rank<=cutoff.rank,rankGap:row.rank-cutoff.rank,
   pointGap:Number.isSafeInteger(cutoff.points)&&cutoff.points>=0?row.points-cutoff.points:null};
 }
 function ruleUrl(value){
  try{const u=new URL(value);return u.protocol==='https:'&&['www.fortnite.com','fortnitetracker.com'].includes(u.hostname)?u.href:null;}catch{return null;}
 }
 function rankChart(samples){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 300 104');svg.setAttribute('role','img');svg.setAttribute('aria-label','順位推移（上ほど高順位）');svg.classList.add('live-rank-chart');
  const observed=samples.filter(p=>p.rank!==null);
  if(observed.length<2)return null;
  const lo=Math.min(...observed.map(p=>p.rank)),hi=Math.max(...observed.map(p=>p.rank)),range=Math.max(1,hi-lo);
  const first=samples[0].at,last=samples.at(-1).at;
  const x=p=>40+(p.at-first)/Math.max(1,last-first)*250;
  const y=p=>15+(p.rank-lo)/range*67;
  function node(tag,attrs,txt){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(txt!==undefined)e.textContent=txt;svg.append(e);}
  node('text',{x:2,y:18,fill:'currentColor','font-size':10},'#'+lo);
  if(hi!==lo)node('text',{x:2,y:85,fill:'currentColor','font-size':10},'#'+hi);
  node('line',{x1:40,y1:15,x2:290,y2:15,stroke:'currentColor','stroke-opacity':.18});
  node('line',{x1:40,y1:82,x2:290,y2:82,stroke:'currentColor','stroke-opacity':.18});
  samples.forEach((p,i)=>{
   if(p.rank===null)return;
   const prev=samples[i-1];
   if(prev&&prev.rank!==null)node('line',{x1:x(prev),y1:y(prev),x2:x(p),y2:y(p),stroke:'#56e7ee','stroke-width':2});
   node('circle',{cx:x(p),cy:y(p),r:3,fill:'#56e7ee'});
  });
  node('text',{x:40,y:100,fill:'currentColor','font-size':9},stamp(first));
  node('text',{x:290,y:100,fill:'currentColor','font-size':9,'text-anchor':'end'},stamp(last));
  return svg;
 }
 function renderAnalysis(w,card,open){
  const cutoff=w.cutoff;
  if(cutoff&&Number.isSafeInteger(cutoff.rank)&&cutoff.rank>0){
   const box=el('div','live-analysis-box');
   box.append(el('strong',null,'予選ボーダー：上位 '+cutoff.rank+' 組/人'),
    el('p','live-timing',Number.isSafeInteger(cutoff.points)?'暫定ボーダー '+cutoff.points+' PT（同点時は順位・タイブレークに注意）':'ボーダーポイント未取得（取得範囲内に該当順位がないか、判定不能）'));
   const url=ruleUrl(cutoff.source);
   if(url){const a=el('a','text-link','通過条件の出典 ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';box.append(a);}
   card.append(box);
  }else if(w.stage==='予選')card.append(el('p','live-timing','予選通過条件：未確認'));
  for(const r of favoriteRows(w.rows,watch.favorites)){
   const details=el('details','live-player-details');const key=JSON.stringify([w.windowId,r.players]);details.dataset.liveDetail=key;details.open=open.has(key);
   details.append(el('summary',null,r.players.join(' / ')+' の順位推移・試合別成績'));
   let built=false;
   const populate=()=>{if(built)return;built=true;
   const gap=borderGap(r,cutoff);
   if(gap)details.append(el('p','live-timing',(gap.inside?'暫定通過圏内':'暫定通過圏外')+' / '+(gap.rankGap>0?'あと '+gap.rankGap+' 順位':gap.rankGap===0?'ボーダー順位':'ボーダーより '+(-gap.rankGap)+' 順位上')+(gap.pointGap===null?' / PT差未取得':' / ボーダーとの差 '+(gap.pointGap>0?'+':'')+gap.pointGap+' PT')));
   for(const player of r.players){
    const samples=playerHistory(w.history,player);
    details.append(el('h4',null,player+' · 順位推移'));
    const graph=rankChart(samples);if(graph)details.append(graph);
    if(samples.length){const log=el('div','live-history-log');
     for(const p of samples.slice().reverse())log.append(el('p',null,stamp(p.at)+' JST · '+(p.rank===null?'取得範囲内で確認できず':'#'+p.rank+' / '+p.points+' PT')));
     details.append(log);
    }else details.append(el('p','live-empty','順位推移はまだ未取得です。'));
   }
   details.append(el('h4',null,'試合別成績（取得元の掲載順・時系列未確認）'));
   const sessions=Array.isArray(r.sessions)?r.sessions.filter(m=>m&&Number.isSafeInteger(m.index)&&m.index>0&&Number.isSafeInteger(m.kills)&&m.kills>=0&&[0,1].includes(m.vr)):[];
   if(sessions.length){const list=el('div','live-match-list');
    for(const m of sessions)list.append(el('p',null,'記録 '+m.index+' · チーム '+m.kills+' K · '+(m.vr?'Victory Royale':'VRなし')));
    details.append(list);
   }else details.append(el('p','live-empty','個別試合の確実な記録は未取得です。'));
   };
   if(details.open)populate();
   details.addEventListener('toggle',()=>{if(details.open)populate();});
   card.append(details);
  }
 }
 const isAmount=n=>Number.isSafeInteger(n)&&n>=0;
 const usd=n=>String.fromCharCode(36)+n.toLocaleString('en-US');
 function validPrize(r){
  const p=r.prize;
  if(!p||p.currency!=='USD'||!['rank','vr','no-cash'].includes(p.basis)||!isAmount(p.perPlayer)||
    !isAmount(p.team)||!isAmount(p.asia)||!Number.isSafeInteger(r.teamSize)||r.teamSize<1||r.teamSize>4||
    r.players.length<1||r.players.length>r.teamSize||new Set(r.players).size!==r.players.length||
    p.team!==p.perPlayer*r.teamSize||p.asia!==p.perPlayer*r.players.length||
    (p.basis==='no-cash'&&p.perPlayer!==0))return null;
  return p;
 }
 function liveLeaders(windows){
  const seen=new Set(),groups={1:[],2:[],3:[],4:[]},prizes=[];
  let total=0,unknown=0,known=0;
  for(const w of windows){
   if(w.stale||seen.has(w.windowId))continue;
   seen.add(w.windowId);
   for(const r of w.rows){
    const entry={...r,event:w.name,region:w.region,windowId:w.windowId,fetchedAt:w.fetchedAt};
    if(Object.hasOwn(groups,r.teamSize)&&isAmount(r.kills))groups[r.teamSize].push(entry);
    const p=validPrize(r);
    if(!p){unknown++;continue;}
    known++;total+=p.asia;
    if(p.asia>0)prizes.push({...entry,prize:p});
   }
  }
  for(const group of Object.values(groups))group.sort((a,b)=>b.kills-a.kills||a.rank-b.rank||a.windowId.localeCompare(b.windowId));
  prizes.sort((a,b)=>b.prize.asia-a.prize.asia||a.rank-b.rank);
  return {total:known&&Number.isSafeInteger(total)?total:null,known,unknown,groups,prizes};
 }
 function renderLeaders(windows){
  const panel=document.getElementById('live-leader-list'),summary=document.getElementById('live-prize-total');
  panel.replaceChildren();
  const data=liveLeaders(state.snapshotError?[]:windows);
  summary.textContent=data.total===null?'未取得':usd(data.total);
  const help=el('p','live-timing',state.snapshotError?'通信失敗のため集計停止中':'取得済み・45分以内の開催中成績のみ集計。未取得・不明・古いデータは除外。全大会の実績や確定賞金ではありません。');
  panel.append(help);
  if(data.known||data.unknown)panel.append(el('p','live-timing','賞金算定可能 '+data.known+' チーム / 未算定 '+data.unknown+' チーム（選択地域）'));
  const hasRankings=data.prizes.length>0||Object.values(data.groups).some(list=>list.length>0);
  panel.closest('.live-panel')?.classList.toggle('live-compact-panel',!hasRankings);
  if(!hasRankings){
   panel.append(el('p','live-empty',state.snapshotError?'通信失敗：暫定賞金・キルランキングを表示できません。':data.known||data.unknown?'取得範囲内のプラス賞金見込み・キルランキング対象データはありません。':'暫定賞金・キルランキングは未取得です。参加者や賞金が0という意味ではありません。'));
   return;
  }
  const prize=el('div','live-analysis-box');prize.append(el('strong',null,'暫定賞金ランキング（ASIA選手分・チーム別）'));
  if(!data.prizes.length)prize.append(el('p','live-empty','取得範囲内のプラス賞金見込みは未確認。'));
  else for(const r of data.prizes.slice(0,10))prize.append(el('p','live-timing',r.players.join(' / ')+' · '+r.region+' '+r.event+' · '+usd(r.prize.asia)+'（各 '+usd(r.prize.perPlayer)+'）'));
  panel.append(prize);
  for(const size of [1,2,3,4]){
   const box=el('div','live-analysis-box');
   box.append(el('strong',null,['','ソロ・個人K','デュオ・チームK','トリオ・チームK','スクワッド・チームK'][size]));
   const list=data.groups[size];
   if(!list.length)box.append(el('p','live-empty','取得済みのキルデータなし'));
   let position=0,last=null;
   list.slice(0,10).forEach((r,i)=>{
    if(r.kills!==last)position=i+1;last=r.kills;
    box.append(el('p','live-timing','#'+position+' '+r.players.join(' / ')+' · '+r.kills+' K · '+r.region+' '+r.event+'（'+stamp(r.fetchedAt)+' JST）'));
   });
   panel.append(box);
  }
 }
 function renderSnapshots(now,windows){
  const target=document.getElementById('live-snapshot-list');
  const status=document.getElementById('live-snapshot-status');
  const renderKey=JSON.stringify([state.snapshotRevision,region,state.snapshotError,watch.favorites,windows.map(w=>[w.windowId,w.stale])]);
  if(state.snapshotRenderKey===renderKey){for(const n of target.querySelectorAll('[data-live-end]'))n.textContent='終了まで '+remainingText(Number(n.dataset.liveEnd),now)+' / '+stamp(Number(n.dataset.liveEnd))+' JST予定';return;}
  state.snapshotRenderKey=renderKey;
  const open=new Set([...target.querySelectorAll('details[open]')].map(d=>d.dataset.liveDetail));
  target.replaceChildren();
  renderLeaders(windows);
  const checked=parse(state.snapshot?.checkedAt);
  const label={checked:'取得処理済み','rate-limited':'API制限で停止','shared-cooldown-or-recovery':'API制限・回復待ち','daily-budget':'24時間の取得上限に到達','provider-error':'取得エラー','no-scheduled-window':'予定上の対象なし',idle:'未取得','not-collected':'未取得'};
  status.textContent=(state.snapshotError?'最新データの読み込み失敗 / ':'')+(label[state.snapshot?.state]||'未取得')+(Number.isFinite(checked)?' · 最終処理 '+stamp(checked)+' JST':'');
  target.closest('.live-panel')?.classList.toggle('live-compact-panel',!windows.length);
  if(!windows.length){target.append(el('p','live-empty','現在表示できる順位表は未取得です。参加者がいないことを意味しません。'));return;}
  for(const w of windows){
   const card=el('article','live-event');
   card.append(el('div','live-region',w.region+' · '+(w.stale||state.snapshotError?'古い取得結果 / 更新未確認':'暫定順位表')),
    el('h3',null,w.name),el('p','live-timing',w.round+' · '+stamp(w.fetchedAt)+' JST取得 / '+w.pagesScanned+' / '+w.totalPages+' ページ（最大5ページ）'));
   const countdown=el('p','live-timing','終了まで '+remainingText(w.end,now)+' / '+stamp(w.end)+' JST予定');countdown.dataset.liveEnd=String(w.end);card.append(countdown);
   const table=el('table','live-results-table');
   const head=el('thead'),tr=el('tr');
   for(const text of ['順位','ASIA選手','PT','チームK','VR','試合','暫定賞金/人'])tr.append(el('th',null,text));
   head.append(tr);table.append(head);
   const body=el('tbody');
   for(const r of favoriteRows(w.rows,watch.favorites)){
    const row=el('tr');
    const prize=validPrize(r),names=el('td');
    row.append(el('td',null,String(r.rank)),names);
    if(r.players.some(n=>watch.favorites.includes(n)))row.classList.add('live-favorite-row');
    for(const name of r.players){const b=el('button','live-star',(watch.favorites.includes(name)?'★ ':'☆ ')+name);b.type='button';b.setAttribute('aria-pressed',String(watch.favorites.includes(name)));b.setAttribute('aria-label',name+' をお気に入り'+(watch.favorites.includes(name)?'から解除':'に追加'));b.onclick=()=>toggleFavorite(name);names.append(b);}
    if(r.players.length<r.teamSize){
     const p=state.snapshot?.partialTeams?.find(t=>t.origin==='live'&&t.windowId===w.windowId&&t.fullEventId===w.fullEventId&&t.observedAt===w.fetchedAt&&t.rank===r.rank&&JSON.stringify(t.players)===JSON.stringify(r.players));
     names.append(el('span','live-unconfirmed',r.players.length+'/'+r.teamSize+'人確認'+(p?' / 未確認：'+p.teammates.map(t=>t.name||'表示名不明').join(' / '):'')));
    }
    for(const value of [r.points,r.kills,r.vrs,r.matches,prize?usd(prize.perPlayer):null])row.append(el('td',null,value==null?'—':String(value)));
    body.append(row);
   }
   table.append(body);
   if(w.rows.length){const scroll=el('div','live-table-scroll');scroll.append(table);card.append(scroll);}
   else card.append(el('p','live-empty','取得ページに本人確認済みのASIA選手は見つかりませんでした。大会全体の不参加を意味しません。'));
   const sourceRow=w.rows.find(r=>validPrize(r));
   if(sourceRow){
    const p=validPrize(sourceRow);
    const url=ruleUrl(p.source);
    const note=el('p','live-timing',p.basis==='rank'?'賞金は現在順位のまま終了した場合の見込み（各選手）。':p.basis==='vr'?'賞金は取得済みVR数に基づく暫定計算（各選手）。':'公式ルール上の賞金なしラウンド。');
    if(url){const link=el('a','text-link',' 賞金規則 ↗');link.href=url;link.target='_blank';link.rel='noopener noreferrer';note.append(link);}
    card.append(note);
   }
   renderAnalysis(w,card,open);
   target.append(card);
  }
 }
 function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
 function render(){
  if(!state)return;
  const now=Date.now(),windows=snapshotWindows(state.snapshot,now,region);renderSnapshots(now,windows);renderPartialTeams(now);
  const rows=buildSessions(state.schedule.sessions,state.history,now,region,state.snapshot?.knownWindows||{});
  const active=rows.filter(r=>r.state==='scheduled-active'),unknown=rows.filter(r=>r.state==='unknown'),upcoming=rows.filter(r=>r.state==='upcoming');
  const health=refreshHealth(rows,state.snapshot,now,state.snapshotError,true);
  const indicator=document.getElementById('live-refresh-health');
  if(indicator){
   const message=health.message+' / 最終処理 '+(health.age===null?'未確認':health.age+'分前');
   if(indicator.textContent!==message)indicator.textContent=message;
   indicator.dataset.level=health.level;
  }
  document.getElementById('live-active-count').textContent=String(active.length);
  document.getElementById('live-upcoming-count').textContent=String(upcoming.length);
  document.getElementById('live-clock').textContent=stamp(now)+' JST';
  const possibleCount=unknown.filter(r=>now-r.start<4*HOUR).length;
  document.getElementById('live-now-count').textContent=
   `計${active.length+unknown.length}件 · 予定上は開催中 ${active.length}件 / 進行中の可能性 ${possibleCount}件 / 終了時刻不明 ${unknown.length-possibleCount}件`;
  // A date-only snapshot has no known fetch time. Compare calendar days in JST.
  const source=document.getElementById('live-schedule-source');
  const checked=state.schedule.checkedAt,ms=parse(checked);
  const day=Number.isFinite(ms)?dateJst(ms):null;
  const age=day?(parse(dateJst(now))-parse(day))/(24*HOUR):null;
  const when=!day?'不明':checked===day?day+'（時刻未記録）':day+' '+stamp(ms).split(' ').pop()+' JST';
  source.dataset.stale=String(age===null||age>=1);
  source.textContent='大会予定取得日時：'+when+
   (age>0?` · ${age}日前の取得。最新の日程と異なる可能性があります。`:age===0?' · 本日取得':' · 鮮度不明')+
   ' / 予定は手動更新'+(state.historyIncomplete?' / 開催枠詳細の一部が未取得':'');
  for(const [id,list] of [['live-current-list',[...active,...unknown]],['live-upcoming-list',upcoming]]){
   const target=document.getElementById(id);target.replaceChildren();
   if(!list.length){target.append(el('p','live-empty',id==='live-current-list'?'開催予定時刻に該当する大会は見つかりません。開催中の大会がないと確定したわけではありません。':'今後48時間の掲載予定はありません。'));continue;}
   for(const r of list){
    const card=el('article','live-event');const meta=el('div','live-event-meta');
    // A scheduled start is not proof of a match in progress.
    const possible=r.state==='unknown'&&now-r.start<4*HOUR;
    const statusText=r.state==='upcoming'?'開催予定':r.state==='scheduled-active'?'● 予定上は開催中':possible?'● 進行中の可能性':'終了時刻不明';
    meta.append(el('span','live-region',r.region),el('span','live-state '+r.state+(possible?' possible-active':''),statusText));
    const title=el('h3',null,r.name);
    const timing=el('p','live-timing',r.round+' · '+stamp(r.start)+' JST'+(r.end?' ～ '+stamp(r.end)+' JST':r.state==='unknown'?' / 開始予定時刻経過・終了時刻不明':' / 終了時刻未確認'));
    const footer=el('div','live-event-footer');
    const hasSnapshot=windows.some(w=>w.eventId===r.eventId&&w.region===r.region&&w.start===r.start);
    footer.append(el('span','live-unavailable',hasSnapshot?'暫定順位表を上に表示':'順位表・ASIA勢の成績：未取得'));
    if(r.state==='upcoming')card.append(el('p','live-timing','開始まで '+remainingText(r.start,now)));
    else if(r.end)card.append(el('p','live-timing','終了まで '+remainingText(r.end,now)));
    const url=safeOfficialUrl(r.url);if(url){const a=el('a','text-link','公式大会ページ ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';footer.append(a);}
    card.prepend(meta,title,timing);card.append(footer);target.append(card);
   }
  }
 }
 async function enter(schedule,months,loadJSON,players=[]){
  leave();const token=++generation;readWatch();renderWatch();
  const names=document.getElementById('live-watch-names');names.replaceChildren(...[...new Set(players.map(p=>p?.name).filter(playerName))].sort((a,b)=>a.localeCompare(b,'ja')).map(n=>{const option=el('option');option.value=n;return option;}));
  document.getElementById('live-current-list').replaceChildren(el('p','live-empty','大会予定を確認中…'));
  document.getElementById('live-upcoming-list').replaceChildren();
  const now=Date.now();
  const needed=new Set([dateJst(now-6*HOUR).slice(0,7),dateJst(now).slice(0,7),dateJst(now+48*HOUR).slice(0,7)]);
  const history=[];let historyIncomplete=false;
  await Promise.all([...needed].map(async month=>{
   // Index availability differs across deployments; attempt only known month IDs.
   const exists=months.some(m=>(typeof m==='string'?m:m?.month)===month);
   if(!exists){historyIncomplete=true;return;}
   try{const j=await loadJSON('calendar-history/'+month+'.json');if(!Array.isArray(j.sessions))throw Error('invalid sessions');history.push(...j.sessions);}catch{historyIncomplete=true;}
  }));
  if(token!==generation)return;
  const registeredIds=new Set(players.filter(p=>p?.epicAccountVerified===true&&/^[a-f0-9]{32}$/i.test(p.epicAccountId||'')).map(p=>p.epicAccountId.toLowerCase()));
  for(const p of players){const match=String(p?.trackerProfileUrl||'').match(/[?&]id=([a-f0-9-]{36})(?:&|$)/i);if(match)registeredIds.add(match[1].replace(/-/g,'').toLowerCase());}
  state={schedule,history,historyIncomplete,snapshotRevision:0,registeredIds};render();
  interval=setInterval(()=>{if(!document.hidden)render();},30000);
  refreshSnapshot(token,loadJSON);
  refreshInterval=setInterval(()=>refreshSnapshot(token,loadJSON),60000);
  visibilityHandler=()=>{if(!document.hidden){render();refreshSnapshot(token,loadJSON);}};document.addEventListener('visibilitychange',visibilityHandler);
 }
 function leave(){generation++;clearInterval(interval);clearInterval(refreshInterval);interval=null;refreshInterval=null;if(visibilityHandler)document.removeEventListener('visibilitychange',visibilityHandler);visibilityHandler=null;state=null;}
 function bind(){
  const select=document.getElementById('live-region-filter');
  select.addEventListener('change',()=>{region=REGIONS.includes(select.value)?select.value:'all';render();});
  document.getElementById('live-watch-add').addEventListener('click',()=>{const input=document.getElementById('live-watch-input'),name=input.value.trim();const allowed=[...document.getElementById('live-watch-names').options].some(o=>o.value===name);if(!allowed){document.getElementById('live-watch-status').textContent='名鑑から選手名を選んでください。';return;}if(!watch.favorites.includes(name))toggleFavorite(name);input.value='';});
  document.getElementById('live-notices-clear').addEventListener('click',()=>{watch.notices=[];saveWatch();renderWatch();});
 }
 return {buildSessions,safeOfficialUrl,snapshotWindows,partialRows,remainingText,playerHistory,borderGap,validPrize,liveLeaders,refreshHealth,sanitizeWatch,updateWatch,favoriteRows,enter,leave,bind};
});
