/* ASIA ON TOUR — verified teammate / lineup analysis (read-only). */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AsiaTeamChemistry=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const sizes={duo:2,trio:3,squad:4},regions=['ME','EU','NAC','NAW','OCE','BR'];
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 const roster=r=>Array.isArray(r.players)?r.players:[r.player];
 const sorted=a=>a.slice().sort((x,y)=>x.localeCompare(y,'ja'));
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>n==null?'—':n.toLocaleString('ja-JP',{maximumFractionDigits:2});
 const pct=n=>n==null?'—':fmt(n*100)+'%';
 const metrics=()=>({count:0,prize:0,prizeUnknown:0,vrs:0,matches:0,vrRecords:0,qualifiers:0,qualified:0,notQualified:0,regions:new Set(),lastDate:'',evidence:[]});
 function summarize(rows,player,filters={},deps={}){
  const groups=new Map(),byWindow=new Map();let excluded=0,duplicates=0;
  for(const r of rows||[]){
   if(!r||!roster(r).includes(player)||r.verified!==true||r.partial===true||r.reported===true||r.reviewOnly===true||r.participationOnly===true||r.kind==='参加確認')continue;
   const t=deps.classify?.(r),size=sizes[t?.team];
   if(!size||!regions.includes(r.region))continue;
   if(filters.team&&filters.team!=='all'&&filters.team!==t.team||filters.region&&filters.region!=='all'&&filters.region!==r.region||filters.mode&&filters.mode!=='all'&&filters.mode!==t.mode)continue;
   // Only the verified ASIA roster is used; do not infer the identity of external teammates.
   const people=roster(r);
   if(people.length!==size||new Set(people).size!==size||people.some(n=>typeof n!=='string'||!n.trim())){excluded++;continue}
   const source=deps.source?.(r);
   if(!source?.eventId||!source?.roundId||!r.date||!t.sourceEventIds?.includes(source.eventId)){excluded++;continue}
   const key=JSON.stringify([r.date,r.region,t.id,source.eventId,source.roundId]);
   const signature=JSON.stringify([sorted(people),r.rank,r.points,r.kills,r.vrs,r.matches,r.prize,r.prizePerPlayer,r.kind,r.round]);
   if(!byWindow.has(key))byWindow.set(key,{r,t,people,signature,conflict:false});
   else{const old=byWindow.get(key);if(old.signature===signature)duplicates++;else old.conflict=true}
  }
  for(const {r,t,people,conflict} of byWindow.values()){
   if(conflict){excluded++;continue}
   const partners=sorted(people.filter(n=>n!==player));
   const lists=filters.group==='lineup'?[partners]:partners.map(n=>[n]);
   let outcome=null;
   if(r.kind==='予選'){
    if(deps.qualification?.(r,t))outcome=true;
    else if(deps.outside?.(r,t))outcome=false;
   }
   for(const members of lists){
    const key=JSON.stringify(members),g=groups.get(key)||{members,...metrics()};
    g.count++;g.regions.add(r.region);if(r.date>g.lastDate)g.lastDate=r.date;
    const amount=deps.prize?.(r);
    // Unknown positive team shares and unknown cash are not zero.
    if(typeof r.prize!=='number'||!Number.isFinite(r.prize)||r.prize<0||r.prize>0&&(!(amount>0)||!Number.isFinite(amount)))g.prizeUnknown++;
    else if(Number.isFinite(amount)&&amount>=0)g.prize+=amount;
    if(integer(r.matches)&&r.matches>0&&integer(r.vrs)&&r.vrs<=r.matches){g.matches+=r.matches;g.vrs+=r.vrs;g.vrRecords++}
    if(r.kind==='予選'){g.qualifiers++;if(outcome===true)g.qualified++;if(outcome===false)g.notQualified++}
    g.evidence.push({date:r.date,region:r.region,event:r.event,round:r.round,rank:r.rank,source:r.source});
    groups.set(key,g);
   }
  }
  const result=[...groups.values()].map(g=>({...g,regions:[...g.regions].sort(),vrRate:g.matches?g.vrs/g.matches:null,
   qualifierKnown:g.qualified+g.notQualified,qualRate:g.qualified+g.notQualified?g.qualified/(g.qualified+g.notQualified):null,
   evidence:g.evidence.sort((a,b)=>b.date.localeCompare(a.date))}));
  const order=filters.sort||'count';
  result.sort((a,b)=>(order==='prize'?b.prize-a.prize:order==='vr'?(b.vrRate??-1)-(a.vrRate??-1):order==='qual'?(b.qualRate??-1)-(a.qualRate??-1):b.count-a.count)||b.count-a.count||a.members.join(' / ').localeCompare(b.members.join(' / '),'ja'));
  return {groups:result,excluded,duplicates};
 }
 function mount(host,rows,player,deps){
  const fold=document.createElement('details');fold.id='profile-chemistry';fold.className='profile-analysis-fold chemistry';
  fold.innerHTML='<summary><strong>🤝 相方・チーム相性分析</strong><span>共闘回数・賞金・VR率・予選突破率</span></summary><div class="chemistry-body"></div>';
  host.append(fold);
  const body=fold.querySelector('.chemistry-body');
  const state={team:'all',region:'all',mode:'all',group:'partner',sort:'count'};let limit=12,initialized=false;
  function select(label,key,choices){return '<label>'+esc(label)+'<select data-chemistry-filter="'+key+'">'+choices.map(([v,n])=>'<option value="'+esc(v)+'"'+(state[key]===v?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>'}
  function link(name){return '<a class="player-name-link" data-open-profile="'+esc(name)+'" href="#player='+esc(encodeURIComponent(name))+'">'+esc(name)+'</a>'}
  function safe(url){try{const u=new URL(url);return u.protocol==='https:'&&['fortnite.com','www.fortnite.com','fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)?u.href:null}catch{return null}}
  function render(){
   const report=summarize(rows,player,state,deps);
   body.innerHTML='<p class="chemistry-note">'+esc(deps.period||'選択中の集計期間')+' · 確認済み掲載戦績のみ。共闘は予選・決勝などのラウンド別件数で、同一大会でも別ラウンドは別件です。</p>'
    +'<div class="chemistry-filters">'+select('表示','group',[['partner','相方別'],['lineup','同一編成別']])+select('チーム形式','team',[['all','すべて'],['duo','デュオ'],['trio','トリオ'],['squad','スクワッド']])+select('地域','region',[['all','全地域'],...regions.map(r=>[r,r])])+select('ゲーム形式','mode',[['all','すべて'],...(deps.modes||[]).map(x=>[x.id,x.label])])+select('並び替え','sort',[['count','共闘回数'],['prize','本人獲得賞金'],['vr','VR率'],['qual','突破率（確認済みのみ）']])+'</div>'
    +'<p class="chemistry-note" role="status">'+fmt(report.groups.length)+'組・相方 ／ 不完全・矛盾のある開催枠等 '+fmt(report.excluded)+'件除外 ／ 同一記録 '+fmt(report.duplicates)+'件除外</p>'
    +(report.groups.length?'<div class="chemistry-grid">'+report.groups.slice(0,limit).map(g=>'<article class="chemistry-card"><header><h3>'+g.members.map(link).join(' / ')+'</h3><strong>'+fmt(g.count)+'件</strong></header><dl><div><dt>本人獲得賞金</dt><dd>$'+fmt(g.prize)+(g.prizeUnknown?' <small>未確認 '+g.prizeUnknown+'件</small>':'')+'</dd></div><div><dt>チームVR率</dt><dd>'+pct(g.vrRate)+'<small>'+fmt(g.vrs)+' VR / '+fmt(g.matches)+'試合</small></dd></div><div><dt>予選突破率</dt><dd>'+pct(g.qualRate)+'<small>'+g.qualified+' / '+g.qualifierKnown+'件確認・未判定 '+(g.qualifiers-g.qualifierKnown)+'件</small></dd></div><div><dt>共闘地域</dt><dd>'+esc(g.regions.join(' · '))+'<small>最終 '+esc(g.lastDate)+'</small></dd></div></dl><details><summary>直近の根拠戦績（最大10件）</summary><ul>'+g.evidence.slice(0,10).map(e=>{const url=safe(e.source);return '<li>'+esc(e.date+' '+e.region+' '+e.event+' '+e.round)+' · '+esc(e.rank==null?'順位未確認':e.rank+'位')+(url?' <a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">出典 ↗</a>':'')+'</li>'}).join('')+'</ul></details></article>').join('')+'</div>':'<p class="chemistry-note">該当する確認済みの完全チーム戦績はありません。</p>')
    +(report.groups.length>limit?'<button type="button" class="btn sm ghost" data-chemistry-more>さらに12件表示</button>':'')
    +'<p class="chemistry-note">※ VR率は試合数とVR数が両方確認された戦績のみ。突破率は通過・圏外を判定できた予選のみ（少数の記録は参考値）。相方別ではトリオ・スクワッドの同一戦績を複数の相方に計上するため、各カードの賞金を合算しないでください。未収集戦績や大会難易度は補正せず、実力・因果関係を断定しません。</p>';
  }
  fold.addEventListener('toggle',()=>{if(fold.open&&!initialized){initialized=true;render()}});
  body.addEventListener('change',e=>{const k=e.target.dataset.chemistryFilter;if(Object.hasOwn(state,k)){state[k]=e.target.value;limit=12;render();body.querySelector('[data-chemistry-filter="'+k+'"]')?.focus()}});
  body.addEventListener('click',e=>{if(e.target.closest('[data-chemistry-more]')){limit+=12;render()}});
  return fold;
 }
 return Object.freeze({summarize,mount});
});
