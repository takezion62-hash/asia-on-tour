/* ASIA ON TOUR | Read-only, lazy partner / lineup analysis. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.AsiaTeamChemistry=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const sizes={duo:2,trio:3,squad:4};
 const regions=['ME','EU','NAC','NAW','OCE','BR'];
 const modes=['battle-royale','zero-build','reload','reload-zero-build'];
 const nonneg=n=>Number.isSafeInteger(n)&&n>=0;
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 const roster=r=>Array.isArray(r.players)&&r.players.length?r.players:[r.player];
 const sortNames=a=>a.slice().sort((x,y)=>x.localeCompare(y,'ja'));
 const json=JSON.stringify;
 function prepare(records,name,{classify,sourceOf,personalPrize}){
  const groups=new Map();
  let excluded=0;
  for(const r of records){
   if(!r||r.verified!==true||r.reported||r.partial||r.reviewOnly||!roster(r).includes(name))continue;
   const t=classify(r),size=sizes[t?.team];
   if(!size)continue;
   if(!regions.includes(r.region)||!modes.includes(t.mode)||!t.id){excluded++;continue}
   const eligible=roster(r),members=Array.isArray(r.teamPlayers)?r.teamPlayers:eligible;
   if(members.length!==size||new Set(members).size!==size||members.some(n=>typeof n!=='string'||!n.trim())||
      eligible.some(n=>!members.includes(n))){excluded++;continue}
   const source=sourceOf(r)||{};
   // A verified event + round identifies one appearance for this player.
   // For older sources without a window, use explicit round labels and ID.
   const numbered=String(r.round||'').match(/(?:Event|Day)\s*\d+.*Round\s*[12]/i);
   const key=source.eventId&&source.roundId?json([r.date,r.region,source.eventId,source.roundId]):
    numbered?json([r.date,r.region,t.id,numbered[0]]):null;
   if(!r.id){excluded++;continue}
   // In mixed-region team records, a single eligible member is still a
   // team participant. Never treat the entire team prize as their cash.
   const share=r.prizePerPlayer, amount=personalPrize(r);
   const cash=r.prize===0?0:
    Number.isFinite(amount)&&amount>0&&Number.isFinite(share)&&share>0&&
    share*eligible.length<=r.prize+0.001?share:null;
   const appearance={id:r.id,key,team:t.team,mode:t.mode,region:r.region,members:sortNames(members.filter(n=>n!==name)),
    matches:positive(r.matches)&&nonneg(r.vrs)&&r.vrs<=r.matches?r.matches:null,
    vrs:positive(r.matches)&&nonneg(r.vrs)&&r.vrs<=r.matches?r.vrs:null,
    cash,
    qualify:r.kind==='予選'&&positive(r.rank)?
      /(?:予選突破|予選通過)\s*$/.test(String(r.round||''))?true:
      /突破圏外|通過圏外|予選敗退/.test(String(r.round||'')+' '+String(r.note||''))?false:null:null,
    date:r.date,rank:r.rank,points:r.points,kills:r.kills,kind:r.kind};
   const signature=json([appearance.key,appearance.team,appearance.mode,appearance.region,appearance.members,
    appearance.matches,appearance.vrs,appearance.cash,appearance.qualify,appearance.date,appearance.rank,appearance.points,appearance.kills,appearance.kind]);
   // Multiple overlapping rows with inconsistent evidence are excluded, not averaged.
   const bucketKey=key||'id:'+r.id;
   if(!groups.has(bucketKey))groups.set(bucketKey,[]);
   groups.get(bucketKey).push({appearance,signature});
  }
  const byId=new Map(),conflictedIds=new Set();
  for(const bucket of groups.values())for(const item of bucket){
   const prev=byId.get(item.appearance.id);
   if(prev!==undefined&&prev!==item.signature)conflictedIds.add(item.appearance.id);
   byId.set(item.appearance.id,item.signature);
  }
  const rows=[];
  for(const bucket of groups.values()){
   if(bucket.some(x=>conflictedIds.has(x.appearance.id))||new Set(bucket.map(x=>x.signature)).size!==1){excluded+=bucket.length;continue}
   rows.push(bucket[0].appearance);
  }
  return {rows,excluded};
 }
 function analyze(prepared,{team='duo',region='all',mode='all',view='partners',sort='count'}={}){
  const map=new Map();
  const rows=prepared.rows.filter(r=>r.team===team&&(region==='all'||r.region===region)&&(mode==='all'||r.mode===mode));
  for(const r of rows){
   const entries=view==='lineups'?[r.members]:r.members.map(n=>[n]);
   for(const people of entries){
    const key=json(people);
    if(!map.has(key))map.set(key,{people,count:0,cents:0,cashKnown:0,matches:0,vrs:0,vrKnown:0,qualified:0,qualKnown:0,regions:new Set()});
    const p=map.get(key);p.count++;p.regions.add(r.region);
    if(r.cash!==null){p.cashKnown++;p.cents+=Math.round(r.cash*100)}
    if(r.matches!==null){p.vrKnown++;p.matches+=r.matches;p.vrs+=r.vrs}
    if(r.qualify!==null){p.qualKnown++;if(r.qualify)p.qualified++}
   }
  }
  const entries=[...map.values()].map(p=>({...p,regions:regions.filter(x=>p.regions.has(x)),
    cash:p.cashKnown?p.cents/100:null,vrRate:p.matches?p.vrs/p.matches:null,
    qualifyRate:p.qualKnown?p.qualified/p.qualKnown:null}));
  entries.sort((a,b)=>(sort==='cash'?(b.cash??-1)-(a.cash??-1):0)||b.count-a.count||a.people.join(' / ').localeCompare(b.people.join(' / '),'ja'));
  return {entries,count:rows.length,excluded:prepared.excluded};
 }
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
 const fmt=n=>n.toLocaleString('ja-JP');
 const pct=n=>n===null?'—':(n*100).toFixed(1)+'%';
 function mount(host,options){
  if(!host)return;
  const fold=el('details','chemistry-fold');
  fold.id='profile-team-chemistry';fold.append(el('summary','','相方・チーム相性分析を開く'));
  const body=el('div','chemistry-body');fold.append(body);host.append(fold);
  let initialized=false;
  fold.addEventListener('toggle',()=>{
   if(!fold.open||initialized)return;initialized=true;
   const prepared=prepare(options.records,options.name,options);
   const available=Object.keys(sizes).filter(t=>prepared.rows.some(r=>r.team===t));
   const state={team:available.includes('duo')?'duo':available[0]||'duo',region:'all',mode:'all',view:'partners',sort:'count'};
   const controls=el('div','chemistry-controls');
   const addSelect=(key,label,items)=>{
    const wrap=el('label','chemistry-control',label),select=el('select','');
    select.setAttribute('aria-label',label);select.dataset.chemistryFilter=key;
    for(const [value,text] of items){const o=el('option','',text);o.value=value;select.append(o)}
    select.value=state[key];select.addEventListener('change',()=>{state[key]=select.value;limit=5;render()});
    wrap.append(select);controls.append(wrap);
   };
   addSelect('team','編成',[['duo','デュオ'],['trio','トリオ'],['squad','スクワッド']]);
   addSelect('region','地域',[['all','全地域'],...regions.map(r=>[r,r])]);
   addSelect('mode','形式',[['all','全形式'],['battle-royale','通常BR'],['zero-build','ゼロビルド'],['reload','Reload'],['reload-zero-build','Reload ZB']]);
   addSelect('view','集計',[['partners','相方別'],['lineups','編成別']]);
   addSelect('sort','並び順',[['count','共闘数'],['cash','個人賞金']]);
   const status=el('p','chemistry-status');status.setAttribute('aria-live','polite');
   const list=el('div','chemistry-list');
   const more=el('button','btn sm ghost','さらに10件表示');more.type='button';
   let limit=5;more.addEventListener('click',()=>{limit+=10;render()});
   const note=el('p','profile-snapshot-note','掲載済み・確認済み戦績のみ。共闘数は予選・決勝を別々の開催枠として数えます。賞金は閲覧選手本人の確認済み個人分。VR率はチームVR÷試合数、突破率は突破・圏外を明示確認できた予選のみ（母数を併記）。未確認値は0にせず、相方別集計の賞金や戦績は足し合わせないでください。相性や因果関係を断定するものではありません。');
   body.append(el('p','chemistry-period',options.periodLabel+' · 公開戦績に基づく参考傾向'),controls,status,list,more,note);
   function metric(label,value,detail){
    const box=el('div','chemistry-metric');box.append(el('span','',label),el('strong','',value),el('small','',detail));return box;
   }
   function render(){
    const report=analyze(prepared,state);
    status.textContent=fmt(report.count)+'開催枠 / '+fmt(report.entries.length)+'組・名'+(report.excluded?' · 全条件で照合不足・矛盾 '+fmt(report.excluded)+'件除外':'');
    list.replaceChildren();
    if(!report.entries.length)list.append(el('p','profile-snapshot-empty','この条件の確認済みチーム戦績はありません'));
    for(const p of report.entries.slice(0,limit)){
     const card=el('article','chemistry-row'),head=el('div','chemistry-name');
     p.people.forEach((name,i)=>{
      if(i)head.append(document.createTextNode(' / '));
      if(options.isKnown(name)){const a=el('a','',name);a.href=options.href(name);a.dataset.openProfile=name;head.append(a)}
      else head.append(el('span','',name));
     });
     head.append(el('small','chemistry-regions',p.regions.join(' · ')));
     const grid=el('div','chemistry-metrics');
     grid.append(metric('共闘',fmt(p.count)+'枠','掲載戦績'),
      metric('個人賞金',p.cash===null?'—':'$'+fmt(p.cash),p.cashKnown+'/'+p.count+'枠確認'),
      metric('チームVR率',pct(p.vrRate),p.matches?p.vrs+'VR / '+p.matches+'試合':'試合数未確認'),
      metric('予選突破率',pct(p.qualifyRate),p.qualKnown?p.qualified+'/'+p.qualKnown+'枠':'判定根拠不足'));
     card.append(head,grid);list.append(card);
    }
    more.hidden=report.entries.length<=limit;
   }
   render();
  });
 }
 return {prepare,analyze,mount};
});
