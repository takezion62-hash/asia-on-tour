(() => {
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
  const fmt=v=>Number.isSafeInteger(v)?v.toLocaleString('ja-JP'):'—';
  const root=new URL('.',document.currentScript?.src||document.baseURI);
  const load=async file=>{
    const response=await fetch(new URL(file,root),{cache:'no-store'});
    if(!response.ok)throw Error('記録を取得できません ('+response.status+')');
    return response.json();
  };
  let indexPromise=null,profileSequence=0;
  const months=new Map();
  const getIndex=()=>indexPromise||(indexPromise=load('participation-index.json').then(data=>{
    if(data.version!==1||!Array.isArray(data.months)||!Array.isArray(data.players))throw Error('出場記録の形式が不正です');
    return data;
  }).catch(error=>{indexPromise=null;throw error}));
  const getMonth=month=>{
    if(!/^\d{4}-\d{2}$/.test(month))return Promise.reject(Error('月の指定が不正です'));
    if(!months.has(month))months.set(month,load('participation/'+month+'.json').then(data=>{
      if(data.version!==1||data.month!==month||!Array.isArray(data.entries))throw Error('月別データの形式が不正です');
      return data.entries;
    }).catch(error=>{months.delete(month);throw error}));
    return months.get(month);
  };
  const members=r=>Array.isArray(r.players)&&r.players.length?r.players:[r.player];
  const heading=r=>r.stage==='予選'?(r.qualification==='outside-cutoff'?'予選（通過圏外）':'予選（参加確認）'):r.qualification==='outside-cutoff'?'通過圏外':'出場確認';
  // Keep one semantic table and one set of tracker details. On narrow screens
  // the same cells form cards, with only the other team members shown.
  const rowHtml=(r,name)=>{
    const team=members(r),partners=team.filter(n=>n!==name);
    const metric=(label,value)=>'<td role="cell" class="participation-card-metric"><span class="participation-mobile-label">'+label+'</span>'+fmt(value)+'</td>';
    return '<tr role="row"><td role="cell" class="participation-card-date">'+esc(r.date)+'</td><td role="cell" class="participation-card-region">'+esc(r.region)+'</td><td role="cell" class="participation-card-rank">'+(Number.isSafeInteger(r.rank)?'#'+fmt(r.rank):'—')+'</td>'
      +'<td role="cell" class="participation-card-team'+(partners.length?'':' is-solo')+'"><span class="participation-full-team">'+esc(team.join(' / '))+'</span><span class="participation-mobile-team">相方：'+esc(partners.join(' / '))+'</span></td>'
      +'<td role="cell" class="participation-card-event"><strong>'+esc(r.event)+'</strong><small>'+esc(r.round)+'</small>'
      +(typeof AotTrackerSummary!=='undefined'?'<details class="participation-tracker-details"><summary>基本スタッツ</summary>'+AotTrackerSummary.render(r)+'</details>':'')+'</td>'
      +metric('Pt',r.points)+metric('キル',r.kills)+metric('VR',r.vrs)+metric('試合',r.matches)
      +'<td role="cell" class="participation-card-status"><span class="participation-tag">'+esc(heading(r))+'</span></td>'
      +'<td role="cell" class="participation-card-source"><a target="_blank" rel="noopener noreferrer" href="'+esc(r.source)+'">出典 ↗</a></td></tr>';
  };
  const buildTable=(rows,name)=>{
    if(!rows.length)return '<p class="participation-empty">この条件の出場戦績はまだありません</p>';
    return '<div class="participation-scroll"><table class="participation-table" role="table" aria-label="海外大会の出場戦績（新しい順）"><thead role="rowgroup"><tr role="row">'+['日付','地域','順位','選手','大会 / ラウンド','Pt','キル','VR','試合','区分','出典'].map(label=>'<th scope="col" role="columnheader">'+label+'</th>').join('')+'</tr></thead><tbody role="rowgroup">'+rows.map(r=>rowHtml(r,name)).join('')+'</tbody></table></div>';
  };
  const sortRows=rows=>rows.slice().sort((a,b)=>b.date.localeCompare(a.date)||a.rank-b.rank||a.event.localeCompare(b.event));

  async function renderProfile(name){
    const host=document.getElementById('profile-content');
    if(!host)return;
    profileSequence++;
    const requestId=profileSequence;
    const section=document.createElement('section');
    section.className='participation-panel participation-profile';
    section.id='participation-profile';
    section.innerHTML='<div class="participation-heading"><div><p class="participation-kicker">AUTO-VERIFIED PARTICIPATION</p><h2>海外大会の出場戦績 <span>（順位と通過状況）</span></h2></div></div>'
      +'<p class="participation-note">公式順位表に基づく順位と、確認できた通過状況を掲載。賞金・称号には加算されません。AOT PRには、正式戦績との重複を除いた参加・順位・キルの基本ポイントのみ反映します。</p>'
      +'<div class="participation-profile-body" aria-live="polite">出場記録を確認中…</div>';
    host.append(section);
    const target=section.querySelector('.participation-profile-body');
    try{
      const index=await getIndex();
      const player=index.players.find(p=>p.name===name);
      if(!player){if(requestId===profileSequence&&section.isConnected)target.textContent='まだ出場記録の登録はありません';return}
      const results=await Promise.all(player.months.map(getMonth));
      if(requestId!==profileSequence||!section.isConnected)return;
      const rows=sortRows(results.flat().filter(r=>members(r).includes(name)));
      target.innerHTML='<p class="participation-count">'+fmt(rows.length)+'件の出場戦績 · 新しい順</p>'+buildTable(rows.slice(0,40),name);
      if(rows.length>40)target.insertAdjacentHTML('beforeend','<p class="participation-note">新しい順に40件表示。全件は通常の遠征結果で確認できます。</p>');
    }catch(error){if(requestId===profileSequence&&section.isConnected)target.textContent=error.message}
  }
  async function loadStatus(){
    const node=document.getElementById('participation-status');
    if(!node)return;
    try{
      const [status,index]=await Promise.all([load('participation-status.json'),getIndex()]);
      if(status.version!==1)throw Error('形式不正');
      const checked=status.checkedAt?new Date(status.checkedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'初回実行待ち';
      node.textContent='出場記録 '+fmt(index.total)+'件 / 照合ID '+fmt(status.linkedPlayers)+' / 取得ページ '+fmt(status.pagesScanned)+' / 部分調査で終了 '+fmt(status.partialWindows)+'開催枠 / 最終確認 '+checked;
    }catch{node.textContent='調査状況を読み込めません'}
  }
  let prRows=[],prLoaded=false,prFailed=false;
  const prSubscribers=new Set();
  const subscribePR=callback=>{
    if(typeof callback!=='function')return ()=>{};
    prSubscribers.add(callback);
    if(prLoaded)callback(prRows);
    return ()=>prSubscribers.delete(callback);
  };
  const getPRRecords=()=>prRows;
  async function loadForPR(){
    try{
      const index=await getIndex();
      const list=index.months.map(x=>x.month).filter(m=>/^\d{4}-\d{2}$/.test(m));
      const gathered=[];
      // Four months at a time keeps network and memory load bounded as the
      // historical archive grows. Everything remains read-only on the site.
      for(let start=0;start<list.length;start+=4){
        const group=await Promise.all(list.slice(start,start+4).map(getMonth));
        for(const entries of group)gathered.push(...entries);
      }
      prRows=gathered;
      prLoaded=true;
      for(const callback of prSubscribers)callback(prRows);
    }catch(error){
      console.warn('AOT PR participation could not be loaded; verified results remain available:',error);
      prFailed=true;
      const pending=document.getElementById('home-pr-pending');
      if(pending)pending.textContent='参加記録を取得できず、PRは未集計です。再読み込みしてください。';
      const target=document.getElementById('unified-participation-status');
      if(target)target.textContent='参加記録を取得できませんでした。通常の掲載戦績は表示しています。再読み込みしてください。';
    }
  }
  window.AOTParticipation={renderProfile,subscribePR,getPRRecords,get prFailed(){return prFailed}};
  const initialize=()=>{loadStatus();loadForPR()};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize()
})();
