(() => {
  'use strict';
  const area=document.getElementById('auto-sync-status'),btn=document.getElementById('auto-sync-refresh'),candidates=document.getElementById('auto-sync-proposals');
  if(!area||!btn||!candidates)return;
  const base=new URL('.',document.currentScript?.src||document.baseURI);
  const fmt=v=>Number.isFinite(v)?v.toLocaleString('ja-JP'):'—';
  const field=(label,value)=>{const d=document.createElement('div');d.className='auto-sync-stat';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;d.append(a,b);return d};

  // Keep the reasons visible; an unverified prize and an unfinished scan
  // require very different operator actions.
  function appendReviewReasons(root,rows){
    if(!Array.isArray(rows)||!rows.length)return;
    const grouped=new Map();
    for(const row of rows){
      const reason=typeof row.reviewReason==='string'&&row.reviewReason.trim()?
        row.reviewReason.trim():'要追加確認';
      grouped.set(reason,(grouped.get(reason)||0)+1);
    }
    const box=document.createElement('section');box.className='auto-sync-coverage';
    const heading=document.createElement('strong');heading.textContent='確認待ちの理由（多い順）';box.append(heading);
    const list=document.createElement('ul');
    for(const [reason,count] of [...grouped].sort((a,b)=>b[1]-a[1]).slice(0,6)){
      const item=document.createElement('li');
      item.textContent=reason+'：'+fmt(count)+'件';list.append(item);
    }
    box.append(list);
    const note=document.createElement('p');
    note.textContent='未調査のページと、公式ルール・本人確認が必要な候補を区別して表示しているょ';
    box.append(note);root.append(box);
  }
  const seriesLabels={'victory-cup':'Victory Cup','cash-cup':'Cash Cup','fncs':'FNCS','performance-evaluation':'Performance Evaluation','skin-cup':'スキン大会','icon-cup':'Icon Cup','override-series':'Override','unreal-cup':'Unreal Cup','playstation-cup':'PlayStation Cup','test-cup':'Test Cup','ranked-cup':'Ranked Cup','mobile-series':'Mobile Series','unknown':'分類未確認'};
  const countOk=n=>Number.isSafeInteger(n)&&n>=0;
  const validCoverage=x=>x&&countOk(x.total)&&countOk(x.completed)&&x.completed<=x.total;
  const coverageRatio=x=>x.total>0?(100*x.completed/x.total).toFixed(1)+'%':'対象なし';
  const coverageText=x=>fmt(x.completed)+' / '+fmt(x.total)+'枠 · '+coverageRatio(x);
  const coverageNode=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=value;return e};
  function renderRankingCoverage(status){
    const target=document.getElementById('aot-coverage-content');
    if(!target)return;
    const c=status?.coverage;
    if(!validCoverage(c)){target.textContent='調査カバレッジは未確認です。';return;}
    target.replaceChildren(coverageNode('p','aot-coverage-summary',coverageText(c)));
    const checked=typeof status.checkedAt==='string'&&Number.isFinite(Date.parse(status.checkedAt))?
      new Date(status.checkedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未確認';
    target.append(coverageNode('p','aot-coverage-muted','最終確認 '+checked+'（JST） · 未完了 '+fmt(c.total-c.completed)+'枠 · 期間 '+(status.fromDate||'—')+' ～ '+(status.toDate||'—')));
    const states=[['未着手',c.notStarted],['途中',c.partial],['再試行待機',c.retryWaiting],['再試行可能',c.retryDue]];
    if(states.every(([,n])=>countOk(n))&&states.reduce((n,[,x])=>n+x,0)===c.total-c.completed)
      target.append(coverageNode('p','aot-coverage-muted',states.map(([label,n])=>label+' '+fmt(n)).join(' · ')));
    for(const [label,groups,axis] of [['地域別',c.byRegion,'region'],['シーズン別',c.bySeason,'season'],['大会シリーズ別',c.bySeries,'series']]){
      const box=coverageNode('details','aot-coverage-detail');
      box.append(coverageNode('summary',null,label));
      const entries=groups&&typeof groups==='object'&&!Array.isArray(groups)?Object.entries(groups):[];
      if(!entries.length||!entries.every(([,x])=>validCoverage(x))||
        entries.reduce((n,[,x])=>n+x.total,0)!==c.total||
        entries.reduce((n,[,x])=>n+x.completed,0)!==c.completed){
        box.append(coverageNode('p','aot-coverage-muted','内訳未確認。対応した次回の調査スナップショットで表示します。'));
      }else{
        entries.sort(([a],[b])=>axis==='season'?(Number(b.slice(1))||0)-(Number(a.slice(1))||0)||a.localeCompare(b):a.localeCompare(b));
        for(const [key,x] of entries){
          const name=axis==='series'?(seriesLabels[key]||key):key==='unknown'?'未確認':key;
          const row=coverageNode('div','aot-coverage-row');
          row.append(coverageNode('span',null,name),coverageNode('strong',null,coverageText(x)));
          if(x.total>0){
            const bar=document.createElement('progress');bar.max=x.total;bar.value=x.completed;bar.setAttribute('aria-label',name+' '+coverageText(x));row.append(bar);
          }
          box.append(row);
        }
      }
      target.append(box);
    }
  }
  function appendCoverage(root,c){
    if(!c||!Number.isFinite(c.total))return;
    for(const [label,value] of [
      ['調査完了',fmt(c.completed)+' / '+fmt(c.total)+'開催枠'],
      ['未着手',fmt(c.notStarted)+'開催枠'],
      ['調査途中',fmt(c.partial)+'開催枠'],
      ['再試行待機中',fmt(c.retryWaiting)+'開催枠'],
      ['再試行期限到来',fmt(c.retryDue)+'開催枠']
    ])root.append(field(label,value));
    const box=document.createElement('section');box.className='auto-sync-coverage';
    const heading=document.createElement('strong');heading.textContent='未完了の開催枠（抜粋）';box.append(heading);
    const note=document.createElement('p');note.textContent='対象は発見済み大会の順位表。選手の調査完了率ではありません';box.append(note);
    // Window coverage is not a player win rate.
    for(const [label,groups] of [['地域別',c.byRegion],['年別',c.byYear],['シーズン別',c.bySeason],['大会シリーズ別',c.bySeries]]){
      if(!groups||typeof groups!=='object')continue;
      const line=document.createElement('p');
      line.textContent=label+'：'+Object.entries(groups).sort(([a],[b])=>a.localeCompare(b)).map(
        ([key,x])=>key+' '+fmt(x.completed)+'/'+fmt(x.total)
      ).join(' · ');
      box.append(line);
    }
    const items=Array.isArray(c.samples)?c.samples:[];
    if(items.length){
      const list=document.createElement('ul'),labels={notStarted:'未着手',partial:'途中',retryWaiting:'待機',retryDue:'再試行対象'};
      for(const item of items){
        const li=document.createElement('li');
        li.textContent=[item.date,item.region,item.series,labels[item.status]||item.status,
          'ページ '+fmt(item.nextPage)+'/'+(item.totalPages==null?'?':fmt(item.totalPages)),
          item.errorCode||'',item.retryAfter?'再試行 '+new Date(item.retryAfter).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):''].filter(Boolean).join(' · ');
        list.append(li);
      }box.append(list);
    }else{const p=document.createElement('p');p.textContent='未完了の開催枠なし';box.append(p);}
    root.append(box);
  }

  const deltaArea=document.getElementById('new-player-backfill-status');
  const deltaBtn=document.getElementById('new-player-backfill-refresh');
  const safeCount=(number,suffix)=>Number.isSafeInteger(number)&&number>=0?fmt(number)+suffix:'—';
  const jst=text=>{
    const stamp=typeof text==='string'?Date.parse(text):NaN;
    return Number.isFinite(stamp)?new Date(stamp).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'—';
  };

  // The status is emitted by the existing historical scanner. This panel is
  // read-only: a newly discovered proposal is NOT necessarily a published row.
  function renderNewPlayerBackfill(status){
    if(!deltaArea)return;
    const data=status?.newPlayerBackfill;
    if(!data||typeof data!=='object'||Array.isArray(data)){
      deltaArea.textContent='差分調査の実行結果はまだありません。過去大会の初回実行後に表示されます。';
      return;
    }
    const values=[
      ['今回検出した新規Epic ID',safeCount(data.newAccounts,'件')],
      ['再調査待ちの開催枠',safeCount(data.pendingWindows,'枠')],
      ['今回確認した開催枠',safeCount(data.windowsVisited,'枠')],
      ['今回再調査が完了した枠',safeCount(data.windowsCompleted,'枠')],
      ['今回取得した順位表',safeCount(data.pagesScanned,'ページ')],
      ['今回発見した確認候補',safeCount(data.proposalsFound,'件')],
      ['今回の再試行保留',safeCount(data.heldWindows,'枠')],
      ['最新の過去大会チェック',jst(status.checkedAt)]
    ];
    deltaArea.replaceChildren(...values.map(([label,value])=>field(label,value)));
    const note=document.createElement('p');note.className='auto-sync-message';
    if(data.rateLimited===true){
      const retry=jst(data.retryAfter);
      note.textContent='APIアクセス制限により新規取得を中断しました。確認済みページと再調査の進捗は保持しています。再試行可能時刻：'+retry;
    }else if(data.initialized===true){
      note.textContent='初回登録済みEpic IDの基準化が完了。次回以降、新しく確認されたEpic IDが差分調査の対象になります。';
    }else if(Number.isSafeInteger(data.pendingWindows)&&data.pendingWindows>0){
      note.textContent='差分調査を段階的に実施中。直近2シーズンを優先し、APIの使用量を抑えて調査済み大会を再確認しています。';
    }else if(data.newAccounts===0&&data.pendingWindows===0){
      note.textContent='現在は新しい本人確認済みEpic IDの登録待ちです。登録後は過去に調査完了した大会も順次再確認します。';
    }else{
      note.textContent='直近の差分調査結果です。新規候補は既存の本人・大会・賞金審査を経てから掲載されます。';
    }
    deltaArea.append(note);
  }

  async function refresh(){
    btn.disabled=true;area.textContent='確認中…';candidates.textContent='候補を確認中…';
    try{
      const r=await fetch(new URL('auto-sync-status.json',base),{cache:'no-store'});
      if(!r.ok)throw Error('status HTTP '+r.status);
      const s=await r.json();if(s.version!==1)throw Error('unknown version');
      const time=s.checkedAt?new Date(s.checkedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未実行';
      area.replaceChildren(field('状態',s.state==='setup'?'初期設定待ち':s.mode==='publish'?'自動反映':'確認のみ'),field('最終チェック',time),field('連携済み選手',fmt(s.linkedPlayers)+'名'),field('直近の終了済みラウンド',fmt(s.trackedWindows)+'件'),field('新規候補',fmt(s.found)+'件'),field('今回の登録',fmt(s.imported)+'件'),field('VC以外の確認対象',fmt(s.reviewOnlyWindows||0)+'開催枠'),field('VC以外の確認待ち',fmt(s.reviewOnlyCandidates||0)+'件'),field('未登録の対象大会',fmt(s.unmappedEvents||0)+'種類'));
      const info=document.createElement('p');info.className='auto-sync-message';info.textContent=s.message||'';area.append(info);appendCoverage(area,s.coverage);
      try{
        const q=await fetch(new URL('auto-sync-review.json',base),{cache:'no-store'});
        if(!q.ok)throw Error('review');
        const v=await q.json();if(v.version!==1||!Array.isArray(v.proposals))throw Error('format');
        appendReviewReasons(area,v.proposals);
        if(!v.proposals.length)candidates.textContent='確認待ちの候補はありません';
        else {
          const ul=document.createElement('ul');ul.className='auto-sync-proposals';
          for(const x of v.proposals.slice(0,20)){
            const li=document.createElement('li');li.textContent=[x.date,x.region,x.player,x.event,x.rank?'#'+fmt(x.rank):'',x.reviewReason||(x.prize==null?'賞金未確認':'$'+fmt(x.prize))].filter(Boolean).join(' · ');ul.append(li);
          }
          candidates.replaceChildren(ul);
          if(v.proposals.length>20){const p=document.createElement('p');p.textContent='先頭20件のみ表示。全候補はGitHubで確認してください。';candidates.append(p);}
        }
      }catch{candidates.textContent='候補ファイルを読み込めませんでした';}
    }catch{area.textContent='更新情報を取得できません。ページを再表示してください。';candidates.textContent='—';}
    finally{btn.disabled=false;}
  }
  btn.addEventListener('click',refresh);refresh();
  const historyArea=document.getElementById('history-sync-status');
  const historyCandidates=document.getElementById('history-sync-proposals');
  const historyBtn=document.getElementById('history-sync-refresh');
  async function refreshHistory(){
    if(!historyArea||!historyCandidates||!historyBtn)return;
    historyBtn.disabled=true;
    if(deltaBtn)deltaBtn.disabled=true;
    historyArea.textContent='過去大会の調査状況を確認中…';
    if(deltaArea)deltaArea.textContent='差分調査の状況を確認中…';
    let coverageLoaded=false;
    try{
      const response=await fetch(new URL('history-sync-status.json',base),{cache:'no-store'});
      if(!response.ok)throw Error('history status HTTP '+response.status);
      const status=await response.json();
      if(status.version!==1||status.scope!=='history')throw Error('unknown history status');
      renderNewPlayerBackfill(status);
      renderRankingCoverage(status);coverageLoaded=true;
      const checked=status.checkedAt?new Date(status.checkedAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'未実行';
      historyArea.replaceChildren(
        field('対象期間',(status.fromDate||'—')+' ～ '+(status.toDate||'—')),
        field('最終チェック',checked),
        field('確認待ち候補',fmt(status.found)+'件'),
        field('今回の自動承認',fmt(status.imported||0)+'件'),
        field('累計自動承認',fmt(status.autoApprovedTotal||0)+'件'),
        field('数値矛盾の保留',fmt(status.invalidCachedCandidates||0)+'件'),
        field('照合後に登録済み',fmt(status.alreadyRegistered||0)+'件'),
        field('調査したページ（今回）',fmt(status.scannedPages)+'ページ'),
        field('調査対象ラウンド',fmt(status.trackedWindows)+'件'),
        field('VC以外の調査対象',fmt(status.reviewOnlyWindows||0)+'開催枠'),
        field('VC以外の確認候補',fmt(status.reviewOnlyCandidates||0)+'件'),
        field('完了ラウンド',fmt(status.completedWindows)+'件')
      );
      const message=document.createElement('p');message.className='auto-sync-message';
      message.textContent=status.message||'';historyArea.append(message);appendCoverage(historyArea,status.coverage);
      const response2=await fetch(new URL('history-sync-review.json',base),{cache:'no-store'});
      if(!response2.ok)throw Error('history review HTTP '+response2.status);
      const review=await response2.json();
      if(review.version!==1||!Array.isArray(review.proposals))throw Error('history review format');
      appendReviewReasons(historyArea,review.proposals);
      if(!review.proposals.length){historyCandidates.textContent='現在、確認候補はありません';}
      else{
        const ul=document.createElement('ul');ul.className='auto-sync-proposals';
        for(const item of review.proposals.slice(0,20)){
          const li=document.createElement('li');
          li.textContent=[item.date,item.region,item.player,item.event,item.round,'#'+fmt(item.rank),item.reviewReason|| (item.kind==='予選'?'通過未確認':item.prize==null?'賞金未確認':'賞金要確認')].join(' · ');
          ul.append(li);
        }
        historyCandidates.replaceChildren(ul);
        if(review.proposals.length>20){
          const p=document.createElement('p');p.textContent='先頭20件のみ表示。残りはGitHubの確認候補データを参照してください。';
          historyCandidates.append(p);
        }
      }
    }catch{
      if(!coverageLoaded)renderRankingCoverage(null);
      historyArea.textContent='過去大会の調査状況を取得できません。';
      historyCandidates.textContent='—';
      if(deltaArea)deltaArea.textContent='差分調査の情報を取得できませんでした。';
    }finally{
      historyBtn.disabled=false;
      if(deltaBtn)deltaBtn.disabled=false;
    }
  }
  if(historyBtn){historyBtn.addEventListener('click',refreshHistory);refreshHistory();}
  if(deltaBtn)deltaBtn.addEventListener('click',refreshHistory);
  btn.addEventListener('click',refreshHistory);

})();
