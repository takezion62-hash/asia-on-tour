(async () => {
    'use strict';
    const baseUrl=new URL('.',document.currentScript?.src||document.baseURI);
    const loadJSON=async filename=>{
      const response=await fetch(new URL(filename,baseUrl),{cache:'no-cache'});
      if(!response.ok)throw new Error(filename+' could not be loaded (HTTP '+response.status+')');
      return response.json();
    };
    // Initial navigation fetches only one season shard; the canonical JSON is never fetched.
    const [manifest,scheduleData]=await Promise.all([loadJSON('season-data/manifest.json'),loadJSON('schedule.json')]);
    if(manifest?.format!==1||!manifest.scopes||!Array.isArray(manifest.seasonOrder))
      throw new Error('Invalid season data manifest');
    const requestId=new URL(window.location.href).searchParams.get('season');
    const latestRegisteredSeason=manifest.seasonOrder.find(id=>/^S\d+$/.test(id)&&Object.hasOwn(manifest.scopes,id))||'all';
    const scheduledSeason=scheduleData?.seasonId;
    const preferredSeason=typeof scheduledSeason==='string'&&/^S\d+$/.test(scheduledSeason)&&Object.hasOwn(manifest.scopes,scheduledSeason)?scheduledSeason:latestRegisteredSeason;
    const initialSeason=Object.hasOwn(manifest.scopes,requestId)?requestId:preferredSeason;
    const seasonPromises=new Map(),seasonRankingsCache=new Map();
    let fullResults=null,fullResultsPromise=null;
    async function fetchSeason(id){
      const entry=manifest.scopes[id],file=entry?.file;
      if(!file)throw new Error('Unknown season: '+id);
      if(!seasonPromises.has(id))seasonPromises.set(id,loadJSON(file).then(rows=>{
        if(!Array.isArray(rows)||rows.length!==entry.count)throw new Error('Incomplete season data: '+id);
        return rows;
      }).catch(error=>{seasonPromises.delete(id);throw error}));
      return seasonPromises.get(id);
    }
    function ensureAllResults(){
      if(fullResults)return Promise.resolve(fullResults);
      if(!fullResultsPromise)fullResultsPromise=Promise.all(manifest.seasonOrder.map(fetchSeason))
        .then(chunks=>{
          const rows=chunks.flat().sort((a,b)=>a.__aotOrder-b.__aotOrder);
          if(rows.length!==manifest.total)throw new Error('Incomplete full results archive');
          return fullResults=rows;
        }).catch(error=>{fullResultsPromise=null;throw error});
      return fullResultsPromise;
    }
    const [records,playerData,tournamentData,updateData,historyCalendarIndex,legacyHistory]=await Promise.all([
      initialSeason==='all'?ensureAllResults():fetchSeason(initialSeason),
      loadJSON('players.json'),loadJSON('tournaments.json'),loadJSON('updates.json'),loadJSON('calendar-history-index.json'),loadJSON('calendar-history-legacy.json').catch(()=>({version:1,sessions:[]}))
    ]);
    const officialHistoryMonths=new Set(historyCalendarIndex.months.map(x=>x.month));
    const legacyByMonth=new Map();
    for(const e of legacyHistory.version===1&&Array.isArray(legacyHistory.sessions)?legacyHistory.sessions:[]){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(e.dateJst)||typeof e.sourceWindowId!=='string')continue;
      const month=e.dateJst.slice(0,7);
      if(!legacyByMonth.has(month))legacyByMonth.set(month,[]);
      legacyByMonth.get(month).push(e);
    }
    for(const [month,sessions] of legacyByMonth)if(!officialHistoryMonths.has(month))historyCalendarIndex.months.push({month,count:sessions.length});
    const siteData={results:records,players:playerData,tournaments:tournamentData,updates:updateData,schedule:scheduleData,calendarHistory:historyCalendarIndex};
    if(!Array.isArray(siteData.results)||!Array.isArray(siteData.players.candidates)||!Array.isArray(siteData.tournaments.catalog)||!Array.isArray(siteData.updates.entries)||!Array.isArray(siteData.schedule.sessions)||!Array.isArray(siteData.calendarHistory.months))
      throw new Error('Invalid ASIA ON TOUR data files');

    // CH7S4 / Override · 2026-08-20 through 2026-10-18 (snapshot, not exhaustive)
    // Every record includes the intended match-region in its source round ID; some official result URLs use a generic region query parameter.
    let builtIn=siteData.results;
    const updateEntries=siteData.updates?.entries||[];
    const candidates=siteData.players.candidates;
    // All calculations, links and archival rows keep their original player key.
    const renameLog=new Map(candidates.filter(p=>p.nameHistory?.length).map(p=>[p.name,p.nameHistory]));
    const currentLabel=key=>renameLog.get(key)?.at(-1)?.to||key;
    const displayAliases={...siteData.players.confirmedAliases};
    for(const [key,log] of renameLog){
      displayAliases[key]=[...new Set([...(displayAliases[key]||[]),key,...log.map(x=>x.to)])];
    }
    function nameTimeline(key){
      if(!renameLog.has(key))return '';
      return '<details class="profile-name-history"><summary>名義変更履歴</summary>'+renameLog.get(key).slice().reverse().map(x=>'<p>'+escape(x.date||'変更日不明')+'　'+escape(x.from)+' → '+escape(x.to)+' ／ '+escape(x.reason)+'（記録 '+escape(x.recorded)+'）</p>').join('')+'</details>';
    }
    const regions=['ME','EU','NAC','NAE', 'NAW','OCE','BR'];
    const discovery=window.AOTDiscovery;
    if(!discovery||discovery.VERSION!==1)throw new Error('Unified discovery module missing');
    const $=s=>document.querySelector(s);
    const rawAll=()=>fullResults||builtIn;
    let selectedSeason=initialSeason;
    // Published records are immutable during a page session. Reuse each season's
    // filtered array instead of scanning the entire archive on every UI render.
    const seasonRowsCache=new Map([[initialSeason,records]]);
    async function ensureSeason(id){
      if(id==='all')return ensureAllResults();
      if(!seasonRowsCache.has(id))seasonRowsCache.set(id,await fetchSeason(id));
      return seasonRowsCache.get(id);
    }
    const all=()=>{
      if(selectedSeason==='all')return rawAll();
      if(!seasonRowsCache.has(selectedSeason))throw new Error('Season not loaded: '+selectedSeason);
      return seasonRowsCache.get(selectedSeason);
    };
    const seasonPlayerIndexes=new WeakMap();
    // Immutable arrays are indexed once, avoiding a full archive scan per player card.
    function playerIndex(rows){
      if(!seasonPlayerIndexes.has(rows)){
        const byName=new Map();
        for(const row of rows){
          for(const name of new Set(names(row))){
            if(!byName.has(name))byName.set(name,[]);
            byName.get(name).push(row);
          }
        }
        seasonPlayerIndexes.set(rows,{byName});
      }
      return seasonPlayerIndexes.get(rows);
    }
    function seasonPlayerIndex(){return playerIndex(all())}
    function lifetimePlayerIndex(){return playerIndex(rawAll())}
    const escape=s=>String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const format=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('ja-JP'):'—';
    const names=e=>Array.isArray(e.players)&&e.players.length?e.players:[e.player];
    const verificationLabel=e=>e.reported?'報告あり・詳細未確認':e.partial?'通過確認・詳細未確認':e.verified?'出典確認':'詳細未確認';
    const rankLabel=e=>Number.isInteger(e.rank)?'#'+format(e.rank):e.reported?'確認中':'通過';
    const prizeLabel=e=>typeof e.prize==='number'?('$'+format(e.prize)+(e.prizePerPlayer?' チーム合計（各$'+format(e.prizePerPlayer)+'）':'')):'—';

    // Only explicitly verified cash payouts are counted. A duo payout MUST have
    // a known per-player share, otherwise it is not assigned to individuals.
    const isPrizeWin=e=>typeof e.prize==='number'&&Number.isFinite(e.prize)&&e.prize>0&&e.verified===true&&!e.reported&&!e.partial&&e.reviewOnly!==true&&!['予選','コスメ大会','スキン大会','Test Cup'].includes(e.kind);
    const individualPrize=e=>{
      if(!isPrizeWin(e))return 0;
      const roster=names(e);
      if(roster.length===1)return e.prize;
      if(typeof e.prizePerPlayer!=='number'||!Number.isFinite(e.prizePerPlayer)||e.prizePerPlayer<=0)return 0;
      if(e.prizePerPlayer*roster.length>e.prize+0.001)return 0;
      return e.prizePerPlayer;
    };
    // WeakMap caches follow the immutable array identity. Both ranking summaries
    // and hundreds of player cards can share one prize calculation per season.
    const prizeTotalsCache=new WeakMap();
    const prizeLookupCache=new WeakMap();
    function prizeTotals(rows=all()){
      const previous=prizeTotalsCache.get(rows);
      if(previous)return previous;
      const totals=new Map();
      for(const e of rows){
        const amount=individualPrize(e);
        if(!amount)continue;
        for(const n of new Set(names(e))){
          const current=totals.get(n)||{name:n,total:0,events:0};
          current.total+=amount;
          current.events++;
          totals.set(n,current);
        }
      }
      const ranked=[...totals.values()].sort((a,b)=>b.total-a.total||b.events-a.events||a.name.localeCompare(b.name,'ja'));
      prizeTotalsCache.set(rows,ranked);
      return ranked;
    }
    function playerPrizeTotal(name,rows=all()){
      if(!prizeLookupCache.has(rows)){
        prizeLookupCache.set(rows,new Map(prizeTotals(rows).map(p=>[p.name,p.total])));
      }
      return prizeLookupCache.get(rows).get(name)||0;
    }
    const tournamentAxes=siteData.tournaments.axes;
    const tournamentCatalog=siteData.tournaments.catalog;
    // Classification is separate from immutable published results. Match both
    // the explicit season/source identity and exact registered tournament name.
    // Results do not mutate during a page session. Parsing the same official
    // event URL on each classification/ranking/profile redraw is unnecessary.
    const tournamentSourceCache=new WeakMap();
    function tournamentSource(e){
      if(!e||typeof e!=='object')return resolveTournamentSource(e);
      const cached=tournamentSourceCache.get(e);
      if(cached)return cached;
      const parsed=resolveTournamentSource(e);
      tournamentSourceCache.set(e,parsed);
      return parsed;
    }
    function resolveTournamentSource(e){
      try{
        const u=new URL(e.source);const parts=u.pathname.split('/').filter(Boolean);
        if(!['https:','http:'].includes(u.protocol)||!['fortnite.com','www.fortnite.com','fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname.toLowerCase()))return {eventId:null,roundId:null,seasonId:'unknown'};
        let eventId=parts.find(p=>/^S\d+_/i.test(p))||parts.find(p=>/^epicgames_S\d+_/i.test(p))?.replace(/^epicgames_/i,'')||null;
        if(eventId){const suffix=eventId.split('_').at(-1);if(regions.includes(suffix))eventId=eventId.slice(0,-suffix.length-1)}
        const roundId=u.searchParams.get('window')||u.searchParams.get('round')||null;
        const eventSeason=eventId?.match(/^S\d+/i)?.[0]?.toUpperCase();
        const roundSeason=roundId?.match(/^S\d+/i)?.[0]?.toUpperCase();
        if(eventSeason&&roundSeason&&eventSeason!==roundSeason)return {eventId:null,roundId:null,seasonId:'unknown',seasonConflict:true};
        const seasonId=(eventId||roundId||'').match(/^S\d+/i)?.[0]?.toUpperCase()||'unknown';
        return {eventId,roundId,seasonId};
      }catch{return {eventId:null,roundId:null,seasonId:'unknown'}}
    }
    // Keep the exact conservative tournament classifier, but resolve each
    // published record only once. Unknown mappings remain unknown, never guessed.
    const tournamentClassificationCache=new WeakMap();
    function classifyTournamentRecord(e){
      if(e&&typeof e==='object'&&tournamentClassificationCache.has(e))
        return tournamentClassificationCache.get(e);
      const source=tournamentSource(e);
      const known=tournamentCatalog.find(t=>t.seasonId===source.seasonId&&t.name===e.event&&t.sourceEventIds.includes(source.eventId));
      const period=recordSeason(e);
      const periodId=period.id==='unknown'?source.seasonId:period.seasonId;
      const classified=known&&period.id===known.seasonId?known:
        {id:'unconfirmed-'+encodeURIComponent([periodId,e.event,source.eventId||e.id].join('|')),name:e.event||'大会名未確認',chapter:period.chapter,season:period.season,seasonId:periodId,sourceEventIds:source.eventId?[source.eventId]:[],series:'unknown',mode:'unknown',subtype:'unknown',team:'unknown',platform:'unknown',evidence:[{text:'登録名・出典の識別子に一致する確認済み分類がないため、各項目を未確認としています。'}]};
      if(e&&typeof e==='object')tournamentClassificationCache.set(e,classified);
      return classified;
    }
    // Season identity is explicit metadata, never inferred from dates or S-number arithmetic.
    const currentSeasonId=manifest.seasonOrder.length
      ? (manifest.seasonOrder.includes(siteData.schedule?.seasonId)?siteData.schedule.seasonId:manifest.seasonOrder.find(id=>/^S\d+$/.test(id))||'all')
      : (siteData.schedule?.seasonId||'all');
    const unknownSeason=()=>({id:'unknown',seasonId:'unknown',chapter:null,season:null,label:'未確認'});
    // Display aliases only: preserve the verified numeric schema and source IDs.
    const seasonDisplayLabel=(id,fallback)=>id==='S35'?'CH6 MS1（GALACTIC BATTLE）':fallback;
    function buildSeasonMetadata(){
      const definitions=new Map(),conflicts=new Set();
      for(const row of [...tournamentCatalog,...Object.values(manifest.scopes).filter(s=>s.chapter!=null).map(s=>({...s,seasonId:s.id})),...rawAll()]){
        if(!/^S\d+$/.test(row.seasonId||'')||!Number.isInteger(row.chapter)||row.chapter<1||!Number.isInteger(row.season)||row.season<1)continue;
        const item={id:row.seasonId,seasonId:row.seasonId,chapter:row.chapter,season:row.season,label:seasonDisplayLabel(row.seasonId,`CH${row.chapter} S${row.season}`)};
        const previous=definitions.get(item.id);
        if(previous&&(previous.chapter!==item.chapter||previous.season!==item.season))conflicts.add(item.id);
        else definitions.set(item.id,item);
      }
      for(const id of conflicts)definitions.delete(id);
      return definitions;
    }
    const seasonMetadata=buildSeasonMetadata();
    const recordSeasonCache=new WeakMap();
    function recordSeason(e){
      if(!recordSeasonCache.has(e))recordSeasonCache.set(e,resolveRecordSeason(e));
      return recordSeasonCache.get(e);
    }
    function resolveRecordSeason(e){
      const source=tournamentSource(e);
      if(source.seasonConflict)return unknownSeason();
      const explicit=e.seasonId;
      if(explicit!=null&&!/^S\d+$/.test(explicit))return unknownSeason();
      if(explicit&&source.seasonId!=='unknown'&&explicit!==source.seasonId)return unknownSeason();
      const definition=seasonMetadata.get(explicit||source.seasonId);
      if(!definition||(e.chapter!=null&&e.chapter!==definition.chapter)||(e.season!=null&&e.season!==definition.season))return unknownSeason();
      return definition;
    }
    let cachedSeasonOptions=null;
    function seasonOptions(){
      if(cachedSeasonOptions)return cachedSeasonOptions;
      cachedSeasonOptions=[{id:'all',label:'全期間'},...manifest.seasonOrder.map(id=>manifest.scopes[id]).filter(Boolean).map(s=>({id:s.id,label:seasonDisplayLabel(s.id,s.label),chapter:s.chapter,season:s.season}))];
      // Mini-season followed S34; retain other manifest ordering.
      const mini=cachedSeasonOptions.findIndex(s=>s.id==='S35'),lawless=cachedSeasonOptions.findIndex(s=>s.id==='S34');
      if(mini>lawless&&lawless>=0)cachedSeasonOptions.splice(lawless,0,cachedSeasonOptions.splice(mini,1)[0]);
      return cachedSeasonOptions;
    }
    function defaultSeason(){return seasonOptions().some(s=>s.id===currentSeasonId)?currentSeasonId:'all'}
    function sanitizeSeason(value){return seasonOptions().some(s=>s.id===value)?value:defaultSeason()}
    function seasonFromUrl(){return sanitizeSeason(new URL(window.location.href).searchParams.get('season'))}
    function seasonLabel(){return seasonOptions().find(s=>s.id===selectedSeason)?.label||'未確認'}
    function seasonScope(){return selectedSeason==='all'?'全期間（登録済み全シーズン）':selectedSeason==='unknown'?'シーズン未確認の記録':seasonLabel()}
    function seasonPrizeLabel(){return selectedSeason==='all'?'全期間の確認済み海外獲得賞金':`${seasonLabel()}の確認済み海外獲得賞金`}
    function seasonStamp(e){return `<span class="record-season" data-record-season="${escape(recordSeason(e).id)}">${escape(recordSeason(e).label)}</span>`}
    function confirmedSkinReward(e){return e.verified===true&&['スキン大会','コスメ大会'].includes(e.kind)&&String(e.round||'').split(/[\/／·・|｜]/u).some(part=>/^(?:スキン|スキン報酬)獲得(?:済み)?$/.test(part.trim()))}
    function confirmedPrizeFinalRank(e){
      if(e.verified!==true||e.reported||e.partial||e.reviewOnly===true||e.kind!=='賞金決勝'||!Number.isInteger(e.rank)||e.rank<1)return null;
      const t=classifyTournamentRecord(e);
      return /practice/i.test(t.subtype||'')||t.series==='skin-cup'?null:e.rank;
    }
    const candidateNames=new Set(candidates.map(p=>p.name));
    function selectedSeasonPlayers(){
      const active=seasonPlayerIndex().byName;
      return playerRegistry().filter(p=>selectedSeason==='all'||active.has(p.name)||(selectedSeason===currentSeasonId&&candidateNames.has(p.name)));
    }
    function renderSeasonControl(){
      const scope=seasonScope();
      $('#season-select').innerHTML=seasonOptions().map(s=>`<option value="${escape(s.id)}"${s.id===selectedSeason?' selected':''}>${escape(s.label)}</option>`).join('');
      $('#season-select').value=selectedSeason;
      $('#season-scope').textContent=`集計対象：${scope}`;
      $('#home-season-label').textContent=selectedSeason==='all'?'ALL SEASONS · OVERSEAS ARCHIVE':`${seasonLabel()} · OVERSEAS ARCHIVE`;
      $('#home-season-description').textContent=`${scope}の海外サーバー挑戦を記録する`;
      $('#archive-season-description').textContent=`${scope}の海外大会アーカイブ。掲載済みの戦績を検索・閲覧できます。`;
      $('#players-season-description').textContent=`${scope}の掲載選手。今シーズンは追跡対象の選手を戦績0件でも表示します。紹介文は作成時点の情報で、集計値は選択期間に対応します。`;
      $('#home-earnings-title').innerHTML=`🏆 ${escape(seasonPrizeLabel())} <span style="color:#e8c383">TOP 5</span>`;
      $('#ranking-season-description').textContent=`${scope} · 個人の確認済み賞金額（USD）`;
      $('#ranking-completeness').textContent='このランキングは、ASIA ON TOURに掲載されている海外大会戦績をもとに集計しています。未掲載の大会があるため、選手の実際の全成績とは異なる場合があります。公式ランキングではありません。';
    }
    async function changeSeason(value){
      const nextSeason=sanitizeSeason(value);
      if(nextSeason===selectedSeason)return;
      const token=++navigationToken;
      try{
        await ensureSeason(nextSeason);
        if(['profile','compare','updates','calendar'].includes(currentView.page))await ensureAllResults();
        if(token!==navigationToken)return;
      }catch(error){
        console.error('Unable to change season:',error);
        $('#season-select').value=selectedSeason;
        return;
      }
      const previous=captureView();
      window.history.replaceState({aot:true,depth:routeDepth,view:previous},'',window.location.href);
      const next={...previous,season:nextSeason,results:{...previous.results,page:1}};
      archivePage=1;
      selectedSeason=nextSeason;
      // A different season may have no sessions in the old calendar month.
      if(next.page==='calendar'){
        const latestResult=calendarIndexedRows().latestDate;
        next.calendar={...sanitizeCalendarFilters(next.calendar),month:latestResult?latestResult.slice(0,7):calendarDefaultMonth(),date:latestResult};
        calendarBrowse={...next.calendar};
      }
      const url=new URL(window.location.href);url.searchParams.set('season',nextSeason);
      if(next.page==='calendar')url.hash=calendarHash(next.calendar);
      routeDepth++;
      window.history.pushState({aot:true,depth:routeDepth,view:next},'',url.href);
      refresh();showView(next,true);
    }

    const tournamentForRecord=classifyTournamentRecord;
    const tournamentDefaultFilters=()=>({series:'all',mode:'all',subtype:'all',team:'all',platform:'all',stage:'all',q:'',date:'',region:'all',player:''});
    // Results and taxonomy are immutable within a page session. Never rescan
    // and reclassify the full archive for each filter, tag link, or route.
    const tournamentStageOptionsCache=new Map();
    let tournamentBrowseFilters=tournamentDefaultFilters();
    function tournamentLabel(axis,value){return tournamentAxes.find(a=>a.key===axis)?.options.find(o=>o.id===value)?.label||'未確認'}
    const tournamentAxisValues=(t,key)=>key==='series'?[t.series,...(Array.isArray(t.additionalSeries)?t.additionalSeries:[])]:[t[key]];
    function sanitizeTournamentFilters(filters={}){
      const result=tournamentDefaultFilters();
      for(const axis of tournamentAxes)if(axis.options.some(o=>o.id===filters[axis.key]))result[axis.key]=filters[axis.key];
      if(filters.stage&&filters.stage!=='all'&&tournamentViewStageOptions().some(o=>o.id===filters.stage))result.stage=filters.stage;
      result.q=typeof filters.q==='string'?filters.q.slice(0,160):'';
      result.date=typeof filters.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(filters.date)
        &&Number.isFinite(Date.parse(filters.date))
        &&new Date(filters.date).toISOString().slice(0,10)===filters.date?filters.date:'';
      result.region=regions.includes(filters.region)?filters.region:'all';
      result.player=typeof filters.player==='string'?filters.player.slice(0,80):'';
      return result;
    }
    function tournamentSearchHash(filters={}){
      const f=sanitizeTournamentFilters(filters),params=new URLSearchParams();
      for(const key of [...tournamentAxes.map(a=>a.key),'stage','q','date','region','player'])
        if(f[key]&&f[key]!=='all')params.set(key,f[key]);
      return '#tournaments'+(params.size?'?'+params.toString():'');
    }

    // Round labels describe the session; advancement and cash are per-player outcomes.
    // Keep explicit advancement evidence on each record (and in AotPR) while sharing
    // one calendar/tournament session for the same qualifying leaderboard.
    // A tournament session is a single leaderboard, regardless of the player's
    // cash/qualification/cosmetic outcome. Do not merge distinct numbered rounds.
    // A Round 1 / PlayStation Qualifier is one leaderboard, even when the
    // source publisher recorded an individual as attendance-only ($0).
    // This is display/session grouping ONLY: do not rewrite verified kind,
    // promotion evidence, results, approval ledger, prizes or AOT PR.
    // Only the DISPLAY stage is normalized: attendance on a qualifier board
    // does not establish promotion, change a verified result, or grant AOT PR.
    // Do not relabel Round 2, paid finals, FNCS Division 1 match days,
    // generic one-session events, or unsupported/ambiguous stage names.
    function reloadSingleLabel(tournamentId,round,source=''){
      if(tournamentId!=='ch8s1-reload-duos-cash-cup')return null;
      let u;try{u=new URL(source)}catch{}
      if(u&&u.origin==='https://www.fortnite.com'&&!u.username&&!u.password&&!u.hash&&u.pathname==='/competitive/events/S44_ReloadDuosCashCup/'){
        const w=(u.searchParams.get('round')||'').match(/^S44_ReloadDuosCashCup_Event([1-9][0-9]*)_?Round1_(OCE|ME|EU|BR|NAE|NAW|ASIA)$/u);
        if(w&&u.searchParams.get('region')===w[2])return 'Event '+Number(w[1])+' · 単一開催枠';
      }
      // Already normalized internal calendar/detail scopes have no source URL.
      if(!source){const label=String(round||'').match(/^Event ([1-9][0-9]*) · 単一開催枠(?: \/ 単一ラウンド)?$/u);if(label)return 'Event '+Number(label[1])+' · 単一開催枠'}
      return null;
    }
    function isQualifyingParticipation(kind,tournamentId,round,source=''){
      if(kind!=='参加確認'||reloadSingleLabel(tournamentId,round,source))return false;
      if(legacySoloQualifier(tournamentId,source))return true;
      if(playStationRecordStage(kind,tournamentId,source,round)?.kind==='予選')return true;
      if(touchOnlyDisplayStage(tournamentId,source)?.kind==='予選')return true;
      const series=tournamentCatalog.find(t=>t.id===tournamentId)?.series;
      const label=String(round||'').trim();
      if(!series)return false;
      // Explicit qualifiers also occur under PlayStation icon cup catalog
      // entries, not just the standard PlayStation Cup series.
      if(/^Qualifier(?:\s+\d+)?\s*\/\s*参加確認$/iu.test(label))return true;
      if(['cash-cup','victory-cup','performance-evaluation',
          'playstation-cup','console-champions-cup'].includes(series)
        &&/^(?:(?:Event|Day|Week)\s*\d+\s*·\s*)?Round\s*1\s*\/\s*参加確認$/iu.test(label))
        return true;
      // Older PlayStation Cup source windows say "Qualifier1", although
      // historical imports display their round as "単一開催枠".
      if(series==='playstation-cup'
        &&/^単一開催枠\s*\/\s*参加確認$/u.test(label)
        &&/^https:\/\/(?:www\.)?(?:fortnite\.com|fortnitetracker\.com)\//iu.test(String(source||''))){
        const windowId=String(source).match(/[?&](?:round|window)=([^&#]+)/iu)?.[1]||'';
        return /Qualifier\d*(?:[_-]|$)/iu.test(windowId);
      }
      return false;
    }
    // Exact 2024 Solo Victory round identity, including attendance-only labels.
    // Group the same Round 1 without granting qualification or altering cash.
    function legacySoloQualifier(tournamentId,source){
      const ids={'ch5s3-solo-victory-cup':'S30_SoloVictoryCashCup','ch5s4-solo-victory-cup':'S31_SoloVictoryCashCup','ch5s5-solo-victory-cup':'S32_SoloVictoryCashCup',
        'ch5s3-zb-solo-victory':'S30_SoloZBVictoryCashCup','ch5s4-zb-solo-victory':'S31_SoloZBVictoryCashCup','ch5s5-zb-solo-victory':'S32_SoloZBVictoryCashCup'};
      const base=ids[tournamentId];if(!base)return null;
      let u;try{u=new URL(String(source||''))}catch{return null}
      if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;
      const w=u.searchParams.get('round')||u.searchParams.get('window')||'';
      if(!w.startsWith(base+'_'))return null;
      const m=w.slice(base.length+1).match(/^Event([1-9][0-9]*)_?Round1_(ME|EU|NAC|NAW|OCE|BR)$/u);
      if(!m)return null;
      const epic=['www.fortnite.com','fortnite.com'].includes(u.hostname)&&u.pathname==='/competitive/events/'+base+'/'&&u.searchParams.get('region')===m[2];
      const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&u.pathname==='/events/epicgames_'+base+'_'+m[2];
      return epic||tracker?'Event '+Number(m[1])+' · Round 1 / 予選':null;
    }
    function soloSeriesDay(tournamentId,source){
      if(tournamentId!=='ch7s1-solo-series-finals')return null;
      let u;try{u=new URL(String(source||''))}catch{return null}
      if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;
      const m=(u.searchParams.get('round')||u.searchParams.get('window')||'').match(/^S39_SoloSeriesCupFinal_Day([12])_(ME|EU|NAC|NAW|OCE|BR)$/u);
      if(!m)return null;
      const epic=['www.fortnite.com','fortnite.com'].includes(u.hostname)&&u.pathname==='/competitive/events/S39_SoloSeriesCupFinal/'&&u.searchParams.get('region')===m[2];
      const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&u.pathname==='/events/epicgames_S39_SoloSeriesCupFinal_'+m[2];
      return epic||tracker?Number(m[1]):null;
    }
    // An explicitly named Finals window is a Finals session even when a source
    // uploader saved its participant as attendance-only. Display-only: never
    // turn an unknown individual prize into $0 or a confirmed paid award.
    function isFinalParticipation(kind,tournamentId,round,source=''){
      if(kind!=='参加確認')return false;
      if(soloSeriesDay(tournamentId,source))return false;
      if(touchOnlyDisplayStage(tournamentId,source)?.kind==='賞金決勝')return true;
      const series=tournamentCatalog.find(t=>t.id===tournamentId)?.series;
      if(!['playstation-cup','victory-cup','cash-cup',
            'performance-evaluation','console-champions-cup'].includes(series))return false;
      let url;
      try{url=new URL(String(source||''))}catch{return false}
      if(url.protocol!=='https:'||url.username||url.password||
        !['www.fortnite.com','fortnite.com','fortnitetracker.com','www.fortnitetracker.com'].includes(url.hostname))
        return false;
      const windowId=url.searchParams.get('round')||url.searchParams.get('window')||'';
      if(!windowId)return false;
      // 'S33_PlaystationCupFinal_ME' and 'S30_PlaystationCupZBJune_Final_OCE'
      // are both unmistakably finals; a single unnumbered Nvidia session is not.
      if(series==='playstation-cup'&&/Final(?:[_-]|$)/iu.test(windowId))return true;
      if(['victory-cup','cash-cup','performance-evaluation',
          'console-champions-cup'].includes(series)
         &&/(?:Round_?2|Final)(?:[_-]|$)/iu.test(windowId))return true;
      return false;
    }
    // Exact February mobile window. Round 2/3/4 are weekly qualifiers,
    // not finals; an explicit Final is the paired cash-eligible board.
    function touchOnlyDisplayStage(tournamentId,source){
      if(tournamentId!=='ch7s1-touch-only-test-cup')return null;
      let u;
      try{u=new URL(String(source||''))}catch{return null}
      if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;
      const m=(u.searchParams.get('round')||u.searchParams.get('window')||'').match(/^S39_MobileTestCup_(Round[1-4]|Final[2-4]?)_(EU|NAC)$/u);
      if(!m)return null;
      const epic=['www.fortnite.com','fortnite.com'].includes(u.hostname)&&u.pathname==='/competitive/events/S39_MobileTestCup/'&&u.searchParams.get('region')===m[2];
      const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&u.pathname==='/events/epicgames_S39_MobileTestCup_'+m[2];
      if(!epic&&!tracker)return null;
      const q=m[1].startsWith('Round'),n=Number(m[1].slice(5)||1);
      return {round:q?'Round '+n:n===1?'Final':'Final '+n,kind:q?'予選':'賞金決勝'};
    }
    // Stage labels from exact PlayStation event/window IDs only. Raw records,
    // qualification eligibility, prize values and approval hashes stay unchanged.
    function playStationDisplayStage(tournamentId,source){
      let u;try{u=new URL(String(source||''))}catch{return null}
      if(u.protocol!=='https:'||u.username||u.password||u.hash)return null;
      const w=u.searchParams.get('round')||u.searchParams.get('window')||'';
      const ids={"S30_PlaystationCupZBJune":"ch5s3-playstation-cup-zb","S30_PlaystationCupJune":"ch5s3-playstation-cup-br","S31_PlaystationSypherPKCup":"ch5s4-playstation-sypherpk-cup","S33_PlaystationCup":"ch6s1-playstation-cup","S34_PlaystationCup":"ch6s2-playstation-cup","S36_PlayStationCup":"ch6s3-playstation-cup","S37_PlayStationCup":"ch6s4-playstation-cup","S38_PlayStationCupReload":"S38_PlayStationCupReload","S39_PlayStationCup":"S39_PlayStationCup","S39_PlayStationCupZB":"S39_PlayStationCupZB","S40_PlayStationCupMrSavage_Qualifier":"S40_PlayStationCupMrSavage_Qualifier","S40_PlayStationCupMrSavage_Final":"S40_PlayStationCupMrSavage_Final","S40_PlayStationCupMrSavageZB":"S40_PlayStationCupMrSavageZB","S40_PlayStationCupClix":"ch7s2-playstation-clix-cup-br","S40_PlayStationCupClixZB":"S40_PlayStationCupClixZB","S41_PSCupDaysOfPlay":"ch7s3-days-of-play-playstation-cup-br","S41_PSCupDaysOfPlay_ZB":"ch7s3-days-of-play-playstation-cup-zb","S41_PSTypicalGamer":"ch7s3-playstation-typical-gamer-icon-cup-battle-royale","S41_PSTypicalGamer_ZB":"S41_PSTypicalGamer_ZB","S42_PSNickEh30":"ch7s4-playstation-nickeh30-icon-cup","S42_PSNickEh30_ZB":"S42_PSNickEh30_ZB","S43_PlayStationCup":"ch7s5-playstation-cup-battle-royale","S43_PlayStationCup_ZB":"ch7s5-playstation-cup-zero-build"};
      for(const [event,id] of Object.entries(ids)){
        const cat=tournamentCatalog.find(t=>t.id===tournamentId);
        if(id!==tournamentId&&!cat?.sourceEventIds?.includes(event))continue;
        if(!w.startsWith(event))continue;
        const m=w.slice(event.length).match(/^_?(Qualifier[12]?|Final|Round[12])?_(ME|EU|NAC|NAW|NAE|OCE|BR|ASIA)$/u);
        if(!m)continue;
        const epic=['www.fortnite.com','fortnite.com'].includes(u.hostname)&&u.pathname.replace(/\/$/u,'')==='/competitive/events/'+event&&u.searchParams.get('region')===m[2];
        const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&u.pathname.replace(/\/$/u,'')==='/events/epicgames_'+event+'_'+m[2];
        if(!epic&&!tracker)continue;
        const token=m[1]||(event.endsWith('_Qualifier')?'Qualifier':event.endsWith('_Final')?'Final':'');
        if(token==='Final')return {round:'Final',kind:'賞金決勝',region:m[2]};
        if(/^Qualifier[12]?$/u.test(token))return {round:token.replace(/([12])$/u,' $1'),kind:'予選',region:m[2]};
        // 2025 Reload Cup has two qualification stages, then a separate Final.
        if(event==='S38_PlayStationCupReload'&&/^Round[12]$/u.test(token))return {round:token.replace(/([12])$/u,' $1'),kind:'予選',region:m[2]};
      }
      return null;
    }
    function playStationRecordStage(kind,tournamentId,source,round){
      // Only repair legacy ambiguous labels. Keep explicit advancement and final labels intact.
      if(kind!=='参加確認'||!/^単一開催枠\s*\/\s*参加確認$/u.test(String(round||'')))return null;
      return playStationDisplayStage(tournamentId,source);
    }
    function playStationCalendarStage(e){
      if(!e)return e;
      const ps=playStationDisplayStage(e.tournamentId,e.url);
      return ps&&ps.region===e.region?{...e,round:ps.round,stage:ps.kind==='予選'?'予選':'決勝'}:e;
    }
    function canonicalTournamentRound(round,kind,tournamentId,date,region,source=''){
      const single=reloadSingleLabel(tournamentId,round,source);if(single)return single+' / 単一ラウンド';
      const ps=playStationRecordStage(kind,tournamentId,source,round);
      if(ps&&(!region||ps.region===region))return ps.round+' / '+ps.kind;
      const touch=touchOnlyDisplayStage(tournamentId,source);
      if(touch)return touch.round+' / '+touch.kind;
      let label=String(round||'').trim();
      const legacy=legacySoloQualifier(tournamentId,source);
      if(legacy&&['参加確認','予選'].includes(kind))return legacy;
      const seriesDay=soloSeriesDay(tournamentId,source);
      if(seriesDay&&kind==='参加確認')return 'Day '+seriesDay+' Finals / 参加確認';
      if(tournamentId==='ch7s1-one-million-unreal-cup'&&/^(?:Session\s*1|単一開催枠)\s*\//iu.test(label))
        return 'Session 1 / 賞金決勝';
      if(tournamentCatalog.some(t=>t.id===tournamentId&&(t.series==='skin-cup'||t.additionalSeries?.includes('skin-cup')))
         &&/^(?:Session\s*1|単一開催枠)\s*\//iu.test(label))
        return 'Session 1 / スキン大会';
      if(tournamentId==='ch7s2-fncs-division-1'
         &&/^Week\s*\d+\s*·\s*Final\s*\//iu.test(label))
        return label.replace(/\/\s*(?:参加確認|賞金決勝)$/u,'/ 賞金決勝');
      if(isFinalParticipation(kind,tournamentId,label,source)){
        // Explicit Finals and legacy unnumbered imports share the original
        // Finals leaderboard, regardless of whether an individual won cash.
        if(/^単一開催枠\s*\/\s*参加確認$/u.test(label))
          return 'Final / 賞金決勝';
        return label.replace(/\/\s*参加確認$/u,'/ 賞金決勝');
      }
      if(isQualifyingParticipation(kind,tournamentId,label,source)
         &&/^単一開催枠\s*\/\s*参加確認$/u.test(label)){
        // Keep explicit Qualifier1 / Qualifier2 windows distinct if an
        // historical importer omitted the numbered stage in its label.
        const windowId=String(source||'').match(/[?&](?:round|window)=([^&#]+)/iu)?.[1]||'';
        const qualifierNo=windowId.match(/Qualifier(\d+)(?:[_-]|$)/iu)?.[1];
        return 'Qualifier'+(qualifierNo?' '+qualifierNo:'')+' / 予選';
      }
      if(kind==='予選'||isQualifyingParticipation(kind,tournamentId,label,source))
        label=label.replace(/\/\s*(?:予選(?:突破|通過)?|参加確認)$/u,'/ 予選');
      const unnamed=label.match(/^Round\s*(\d+)\s*\/\s*賞金決勝（Event番号未確認）$/iu);
      if(unnamed&&date&&region&&tournamentId){
        // Adopt a numbered event ONLY when this date/region/tournament has exactly
        // one explicit match. Preserve uncertainty when multiple events exist.
        const numbered=new Set(all().filter(x=>x.date===date&&x.region===region
          &&classifyTournamentRecord(x).id===tournamentId)
          .map(x=>String(x.round||'').match(new RegExp('^(Event\\s*\\d+\\s*·\\s*Round\\s*'+Number(unnamed[1])+')\\s*\\/','i'))?.[1])
          .filter(Boolean));
        if(numbered.size===1)label=[...numbered][0]+' / 賞金決勝';
      }
      if(kind==='決勝'&&/\/\s*(?:決勝(?:（賞金なし）)?|本戦（賞金なし）)$/u.test(label)){
        const series=tournamentCatalog.find(t=>t.id===tournamentId)?.series;
        if(['victory-cup','cash-cup','unreal-cup','playstation-cup'].includes(series)
          &&/(?:Round\s*2|Final|Session\s*1)/iu.test(label))
          label=label.replace(/\/\s*(?:決勝(?:（賞金なし）)?|本戦（賞金なし）)$/u,'/ 賞金決勝');
      }
      return label;
    }
    function canonicalTournamentKind(kind,tournamentId,round,source=''){
      if(reloadSingleLabel(tournamentId,round,source))return '単一ラウンド';
      const ps=playStationRecordStage(kind,tournamentId,source,round);
      if(ps)return ps.kind;
      const touch=touchOnlyDisplayStage(tournamentId,source);
      if(touch)return touch.kind;
      if(isQualifyingParticipation(kind,tournamentId,round,source))return '予選';
      if(isFinalParticipation(kind,tournamentId,round,source))return '賞金決勝';
      if(tournamentId==='ch7s1-one-million-unreal-cup'&&/^(?:Session\s*1|単一開催枠)\s*\//iu.test(String(round||'')))return '賞金決勝';
      if(tournamentCatalog.some(t=>t.id===tournamentId&&(t.series==='skin-cup'||t.additionalSeries?.includes('skin-cup')))
        &&/^(?:Session\s*1|単一開催枠)\s*\//iu.test(String(round||'')))return 'スキン大会';
      if(tournamentId==='ch7s2-fncs-division-1'
        &&/^Week\s*\d+\s*·\s*Final\s*\//iu.test(String(round||'')))return '賞金決勝';
      if(kind==='決勝'){
        const series=tournamentCatalog.find(t=>t.id===tournamentId)?.series;
        if(['victory-cup','cash-cup','unreal-cup','playstation-cup'].includes(series)
          &&/(?:Round\s*2|Final|Session\s*1)/iu.test(String(round||'')))return '賞金決勝';
      }
      return kind;
    }
    // Presentation only: a confirmed appearance in a qualifying session is
    // not confirmation of advancement. Never mutate the source row or PR inputs.
    const qualifierDisplayCache=new WeakMap();
    function qualifierParticipationDisplay(e){
      if(e.kind!=='参加確認'&&!e.participationOnly)return null;
      if(qualifierDisplayCache.has(e))return qualifierDisplayCache.get(e);
      const id=classifyTournamentRecord(e).id;
      const proven=!reloadSingleLabel(id,e.round,e.source)&&(e.participationOnly&&e.stage==='予選'
        ||isQualifyingParticipation(e.kind,id,e.round,e.source));
      const result=proven?{
        kind:'予選',
        round:canonicalTournamentRound(e.round,e.kind,id,e.date,e.region,e.source)
          .replace(/\/\s*参加確認$/u,'/ 予選'),
        label:e.status==='通過圏外'||e.qualification==='outside-cutoff'?'予選（通過圏外）':'予選（参加確認）'
      }:null;
      qualifierDisplayCache.set(e,result);return result;
    }
    const touchDisplayRound=e=>{const single=reloadSingleLabel(classifyTournamentRecord(e).id,e.round,e.source);if(single)return single+' / '+e.kind;const q=qualifierParticipationDisplay(e);if(q)return q.round;const t=playStationRecordStage(e.kind,e.tournamentId,e.source,e.round)||touchOnlyDisplayStage(e.tournamentId,e.source);return t?t.round+' / '+t.kind:e.round};
    const touchDisplayKind=e=>qualifierParticipationDisplay(e)?.kind||playStationRecordStage(e.kind,e.tournamentId,e.source,e.round)?.kind||touchOnlyDisplayStage(e.tournamentId,e.source)?.kind||e.kind;
    // Calendar-only result scope; other tournament links remain full archive.
    function tournamentSessionScope(value,tournamentId=''){
      if(!value||!validCalendarDate(value.date)||!regions.includes(value.region)
         ||typeof value.round!=='string'||!value.round.trim()
         ||typeof value.kind!=='string'||!value.kind.trim())return null;
      const id=tournamentId||value.tournamentId||value.id||'';
      return {date:value.date,region:value.region,
        round:canonicalTournamentRound(value.round,value.kind,id,value.date,value.region,value.source),
        kind:canonicalTournamentKind(value.kind,id,value.round,value.source),
        ...((typeof value.window==='string'&&/^(?:S\d+_[A-Za-z0-9_-]+|unknown-window)$/u.test(value.window))?{window:value.window}:{})};
    }
    function tournamentSessionKey(value){
      const session=tournamentSessionScope(value);
      return session?JSON.stringify([session.date,session.region,session.round,session.kind,session.window||'']):'';
    }
    function tournamentRecordInScope(row,scope){
      if(row.date!==scope.date||row.region!==scope.region)return false;
      if(scope.window&&(tournamentSource(row).roundId||'unknown-window')!==scope.window)return false;
      const id=classifyTournamentRecord(row).id;
      return canonicalTournamentRound(row.round,row.kind,id,row.date,row.region,row.source)
          ===canonicalTournamentRound(scope.round,scope.kind,id,scope.date,scope.region)
        &&canonicalTournamentKind(row.kind,id,row.round,row.source)===canonicalTournamentKind(scope.kind,id,scope.round);
    }
    function tournamentHref(id,session=null,dateFilter=''){
      const base='#tournament='+encodeURIComponent(id),scope=tournamentSessionScope(session,id);
      if(scope){
        const params=new URLSearchParams();
        for(const key of ['date','region','round','kind'])params.set(key,scope[key]);
        if(scope.window)params.set('window',scope.window);
        return base+'?'+params.toString();
      }
      return validCalendarDate(dateFilter)?base+'?date='+encodeURIComponent(dateFilter):base;
    }
    function tournamentSearchHref(axis,value,context=currentView.page==='tournaments'){const base=context?{...currentView.filters}:tournamentDefaultFilters();base[axis]=base[axis]===value?'all':value;return tournamentSearchHash(base)}
    function tournamentTags(e,compact=false){
      const t=classifyTournamentRecord(e),seen=new Set();
      const tags=tournamentAxes.flatMap(axis=>tournamentAxisValues(t,axis.key).flatMap(value=>{
        const label=tournamentLabel(axis.key,value);
        const duplicate=value!=='unknown'&&seen.has(label);
        if(value!=='unknown')seen.add(label);
        if(duplicate&&compact)return [];
        // Keep independent facet links in results and profiles even when their short labels match.
        const visible=duplicate?label+'（'+axis.label+'）':label;
        return [`<a class="tournament-tag${value==='unknown'?' is-unknown':''}" data-axis="${escape(axis.key)}" data-tournament-tag="${escape(axis.key+':'+value)}" href="${escape(tournamentSearchHref(axis.key,value,false))}" title="${escape(axis.label+'：'+label)}"><span class="sr-only">${escape(axis.label)}：</span>${escape(visible)}</a>`];
      }));
      return `<div class="tournament-tags" data-record-classification="${escape(e.id)}">${tags.join('')}</div>`;
    }
    function tournamentRecordsMatch(e,filters,skipAxis){
      const t=classifyTournamentRecord(e);
      if(!tournamentAxes.every(axis=>axis.key===skipAxis||filters[axis.key]==='all'||tournamentAxisValues(t,axis.key).includes(filters[axis.key]))
         ||filters.stage!=='all'&&canonicalTournamentKind(e.kind,t.id,e.round,e.source)!==filters.stage)return false;
      return discovery.matchRecord(e,filters,{
        tournament:t,
        aliases:displayAliases,
        labels:[...tournamentAxes.flatMap(a=>tournamentAxisValues(t,a.key).map(value=>tournamentLabel(a.key,value))),
          {ME:'中東',EU:'ヨーロッパ',NAC:'北米中部',NAE:'北米東部',NAW:'北米西部',OCE:'オセアニア',BR:'ブラジル'}[e.region]||'']
      });
    }
    function tournamentFilterCounts(axis,filters={}){
      const f=sanitizeTournamentFilters(filters),counts=new Map();
      // Count every facet in one pass instead of rescanning for every option.
      for(const row of displayRows()){
        if(!tournamentRecordsMatch(row,f,axis))continue;
        for(const value of new Set(tournamentAxisValues(classifyTournamentRecord(row),axis))){
          counts.set(value,(counts.get(value)||0)+1);
        }
      }
      return (tournamentAxes.find(a=>a.key===axis)?.options||[])
        .map(o=>({id:o.id,label:o.label,count:counts.get(o.id)||0}));
    }
    function skinWindowGroups(records,category){
      const slots=new Map();
      if(category.series!=='skin-cup'&&!category.additionalSeries?.includes('skin-cup'))return slots;
      for(const row of records){
        const source=tournamentSource(row),round=canonicalTournamentRound(row.round,row.kind,category.id,row.date,row.region,row.source);
        if(!source.roundId)continue;
        const key=JSON.stringify([row.date,row.region,round]);
        if(!slots.has(key))slots.set(key,new Set());
        slots.get(key).add(source.roundId);
      }
      return slots;
    }
    function skinWindowDisambiguator(row,category,slots,round){
      if(category.series!=='skin-cup'&&!category.additionalSeries?.includes('skin-cup'))return '';
      const windows=slots.get(JSON.stringify([row.date,row.region,round]));
      if(!windows||windows.size<=1)return '';
      return tournamentSource(row).roundId||'unknown-window';
    }
    function tournamentSessions(t,records){
      const groups=new Map(),skinSlots=skinWindowGroups(records,t);
      for(const e of records){
        const source=tournamentSource(e);
        const round=canonicalTournamentRound(e.round,e.kind,t.id,e.date,e.region,e.source);
        const kind=canonicalTournamentKind(e.kind,t.id,e.round,e.source);
        const explicitLabel=/(?:Event|Day|Week|Session)\s*\d+/i.test(round);
        const uncertain=!source.roundId&&!explicitLabel;
        const sourceId=source.roundId||(explicitLabel?'label:'+round:'unknown-round');
        // Without a source window, use the shared date/region/round label rather
        // than creating one bogus session card per player ID.
        const key=JSON.stringify([t.id,e.region,e.date,round||null,kind||null,explicitLabel?'labeled':sourceId,skinWindowDisambiguator(e,t,skinSlots,round)]);
        if(!groups.has(key))groups.set(key,{id:key,label:round||'ラウンド未確認',region:e.region,date:e.date,round,kind,sourceId,uncertain,records:[]});
        else if(source.roundId&&!groups.get(key).sourceId?.startsWith('S'))groups.get(key).sourceId=source.roundId;
        groups.get(key).records.push(e);
      }
      return [...groups.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.region.localeCompare(b.region)||String(a.round).localeCompare(String(b.round),'ja'));
    }
    function tournamentInfo(id,subset,preGrouped=false){
      const records=preGrouped?subset:(subset||displayRows()).filter(e=>classifyTournamentRecord(e).id===id);
      const catalog=tournamentCatalog.find(t=>t.id===id)||records[0]&&classifyTournamentRecord(records[0]);
      if(!catalog)return null;
      const sorted=records.slice().sort((a,b)=>b.date.localeCompare(a.date)||(a.rank??Infinity)-(b.rank??Infinity));
      return {...catalog,records:sorted,recordCount:sorted.length,sessions:tournamentSessions(catalog,sorted),regions:regions.filter(r=>sorted.some(e=>e.region===r)),latestDate:sorted[0]?.date||''};
    }
    function tournamentSummaries(filters={}){
      const f=sanitizeTournamentFilters(filters),grouped=new Map();
      // Reuse filtered groups instead of filtering the full archive per tournament.
      for(const row of displayRows()){
        if(!tournamentRecordsMatch(row,f))continue;
        const id=classifyTournamentRecord(row).id;
        if(!grouped.has(id))grouped.set(id,[]);
        grouped.get(id).push(row);
      }
      return [...grouped].map(([id,rows])=>tournamentInfo(id,rows,true))
        .sort((a,b)=>b.latestDate.localeCompare(a.latestDate)||a.name.localeCompare(b.name));
    }

    // Archive dates and official future session times are different sources;
    // scheduled sessions have their own JST dates and never become results.
    const validCalendarDate=date=>{
      if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
      const [year,month,day]=date.split('-').map(Number);
      return year>=2000&&year<=2100&&month>=1&&month<=12&&new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10)===date;
    };
    function calendarTokyoToday(){
      const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      const value=type=>parts.find(part=>part.type===type)?.value||'';
      return value('year')+'-'+value('month')+'-'+value('day');
    }
    // Records never change during a page session. Index valid published dates
    // once per season instead of rescanning the entire archive on every day tap.
    const calendarMonthRowsCache=new WeakMap();
    function calendarIndexedRows(){
      const rows=displayRows();
      if(!calendarMonthRowsCache.has(rows)){
        const byMonth=new Map();let latestDate='';
        for(const row of rows){
          if(!validCalendarDate(row.date))continue;
          const month=row.date.slice(0,7);
          if(!byMonth.has(month))byMonth.set(month,[]);
          byMonth.get(month).push(row);
          if(row.date>latestDate)latestDate=row.date;
        }
        calendarMonthRowsCache.set(rows,{byMonth,latestDate});
      }
      return calendarMonthRowsCache.get(rows);
    }
    function calendarDefaultMonth(){
      const today=calendarTokyoToday().slice(0,7);
      const {byMonth,latestDate}=calendarIndexedRows();
      // With an explicit historic season, default to its own latest published
      // month; explicit shared months and schedule cards retain their scope.
      if(selectedSeason!=='all'&&selectedSeason!==currentSeasonId&&latestDate)return latestDate.slice(0,7);
      const upcoming=siteData.schedule.sessions.filter(e=>validCalendarDate(e.dateJst)&&e.dateJst>=today).map(e=>e.dateJst).sort();
      if(upcoming.some(date=>date.startsWith(today)))return today;
      return byMonth.has(today)?today:upcoming[0]?.slice(0,7)||latestDate.slice(0,7)||today;
    }
    const calendarRegions=[...regions,'ASIA'];
    const isTimedSkinCalendar=e=>e?.series==='skin-cup'&&['S44_ChaniCup','S44_ChaniCup_ZB','S44_ChaniCup_Mobile','S44_SantaPeterCup','S44_SantaPeterCup_ZB','S44_SantaPeterCup_Mobile'].includes(e.eventId);
    const calendarDefaultFilters=()=>({month:calendarDefaultMonth(),date:'',region:'all',series:'all',mode:'all',stage:'all',scope:'all'});
    let calendarBrowse={month:'',date:'',region:'all',series:'all',mode:'all',stage:'all',scope:'all'};
    function sanitizeCalendarFilters(value={}){
      const f=calendarDefaultFilters();
      if(typeof value.month==='string'&&/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(value.month))f.month=value.month;
      if(validCalendarDate(value.date)&&value.date.startsWith(f.month+'-'))f.date=value.date;
      if(calendarRegions.includes(value.region))f.region=value.region;
      for(const axis of ['series','mode'])
        if(tournamentAxes.find(item=>item.key===axis)?.options.some(option=>option.id===value[axis])||(axis==='series'&&value[axis]==='ranked-cup'))f[axis]=value[axis];
      if(value.stage==='単一ラウンド'||(value.stage&&value.stage!=='all'&&tournamentViewStageOptions().some(o=>o.id===value.stage)))f.stage=value.stage;
      if(['all','scheduled','results'].includes(value.scope))f.scope=value.scope;
      return f;
    }
    function calendarHash(filters={}){
      const f=sanitizeCalendarFilters(filters),params=new URLSearchParams();
      params.set('month',f.month);
      for(const key of ['date','region','series','mode','stage','scope'])if(f[key]&&f[key]!=='all')params.set(key,f[key]);
      return '#calendar?'+params.toString();
    }
    function calendarShiftMonth(month,offset){
      const [year,m]=month.split('-').map(Number);
      const date=new Date(Date.UTC(year,m-1+offset,1));
      return date.getUTCFullYear()+'-'+String(date.getUTCMonth()+1).padStart(2,'0');
    }
    function calendarSessions(filters){
      const groups=new Map(),monthRows=calendarIndexedRows().byMonth.get(filters.month)||[],skinSlotsById=new Map();
      for(const record of monthRows){
        if(filters.region!=='all'&&record.region!==filters.region)continue;
        const info=classifyTournamentRecord(record);
        const kind=canonicalTournamentKind(record.kind,info.id,record.round,record.source);
        if(filters.stage!=='all'&&kind!==filters.stage)continue;
        if(filters.series!=='all'&&!tournamentAxisValues(info,'series').includes(filters.series))continue;
        if(filters.mode!=='all'&&info.mode!==filters.mode)continue;
        const round=canonicalTournamentRound(record.round,record.kind,info.id,record.date,record.region,record.source);
        if((info.series==='skin-cup'||info.additionalSeries?.includes('skin-cup'))&&!skinSlotsById.has(info.id))skinSlotsById.set(info.id,skinWindowGroups(monthRows.filter(r=>classifyTournamentRecord(r).id===info.id),info));
        const window=skinWindowDisambiguator(record,info,skinSlotsById.get(info.id),round);
        const key=JSON.stringify([record.date,record.region,info.id,round||'',kind||'',window]);
        if(!groups.has(key))groups.set(key,{date:record.date,region:record.region,id:info.id,name:info.name,round:round||'ラウンド未確認',kind:kind||'区分未確認',window,records:[]});
        groups.get(key).records.push(record);
      }
      return [...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)||regions.indexOf(a.region)-regions.indexOf(b.region)||a.name.localeCompare(b.name,'ja')||a.round.localeCompare(b.round,'ja'));
    }
    function calendarSelectMarkup(label,key,options,selected){
      return '<div class="calendar-filter-field"><label for="calendar-'+key+'">'+escape(label)+'</label><select id="calendar-'+key+'" data-calendar-filter="'+escape(key)+'">'
        +options.map(option=>'<option value="'+escape(option.id)+'"'+(option.id===selected?' selected':'')+'>'+escape(option.label)+'</option>').join('')+'</select></div>';
    }

    // Distinct scheduled sessions: never passed to AOT PR, player profiles,
    // prize totals, tournament histories, achievements or registered results.
    // Read calendar history a month at a time, so the 11k+ historic sessions do
    // not slow down every visit to the homepage or a player profile.
    const calendarHistoryCache=new Map(),calendarHistoryLoading=new Set();
    function ensureCalendarHistoryMonth(month){
      if(calendarHistoryCache.has(month)||calendarHistoryLoading.has(month))return;
      const entry=siteData.calendarHistory.months.find(x=>x.month===month);
      const legacy=legacyByMonth.get(month)||[];
      if(!entry||!officialHistoryMonths.has(month)){calendarHistoryCache.set(month,legacy);return}
      calendarHistoryLoading.add(month);
      loadJSON('calendar-history/'+month+'.json').then(data=>{
        if(data.version!==1||data.month!==month||!Array.isArray(data.sessions)||data.sessions.some(x=>x.dateJst.slice(0,7)!==month))throw Error('Invalid historic calendar month: '+month);
        const officialIds=new Set(data.sessions.map(e=>e.sourceWindowId+'|'+e.region+'|'+e.dateJst));
        calendarHistoryCache.set(month,[...data.sessions,...legacy.filter(e=>!officialIds.has(e.sourceWindowId+'|'+e.region+'|'+e.dateJst))].map(e=>{
          const touch=touchOnlyDisplayStage(e.tournamentId,e.url);
          return touch?{...e,round:touch.round,stage:touch.kind==='予選'?'予選':'決勝'}:e;
        }));
        if(currentView.page==='calendar'&&calendarBrowse.month===month){
          if(calendarBrowse.date===month+'-01'
             &&!data.sessions.some(x=>x.dateJst===calendarBrowse.date)
             &&!all().some(x=>x.date===calendarBrowse.date))calendarBrowse.date='';
          renderCalendar();
        }
      }).catch(err=>{console.warn('過去大会の開催履歴を取得できません',err)})
        .finally(()=>calendarHistoryLoading.delete(month));
    }
    // Historic tournament sessions are calendar metadata, never AOT match records.
    const calendarRoundSignature=value=>{
      const s=String(value||'');
      const day=s.match(/Day\s*(\d+).*Round\s*(\d+)/iu),event=s.match(/Event\s*(\d+).*Round\s*(\d+)/iu),week=s.match(/Week\s*(\d+).*Round\s*(\d+)/iu);
      if(day)return 'day'+Number(day[1])+'-round'+Number(day[2]);
      if(event)return 'event'+Number(event[1])+'-round'+Number(event[2]);
      if(week)return 'week'+Number(week[1])+'-round'+Number(week[2]);
      return s.replace(/\s*\/.*$/u,'').trim().toLowerCase();
    };
    function calendarUpcomingSessions(filters) {
      if(filters.scope==='results')return [];
      const published=calendarSessions({...filters,scope:'all'});
      const uniqueHistory=new Set();
      // ISO representations with and without milliseconds can denote the same instant.
      const history=calendarHistoryCache.get(filters.month)||[];
      const slot=e=>JSON.stringify([e.eventId,e.region,Date.parse(e.startUtc)]);
      // Only reconcile an unambiguous event/region/start match. Keep the
      // archived window ID and official URL; use schedule display metadata
      // to fill gaps, not to overwrite confirmed historical stages.
      const schedule=siteData.schedule.sessions;
      const groups=list=>{
        const map=new Map();
        for(const e of list){
          if(!e?.eventId||!Number.isFinite(Date.parse(e.startUtc))||e.timeConfirmed===false)continue;
          const key=slot(e);if(!map.has(key))map.set(key,[]);map.get(key).push(e);
        }
        return map;
      };
      const historyByStart=groups(history),scheduleByStart=groups(schedule),consumed=new Set();
      const archived=history.map(e=>{
        const key=slot(e),matches=scheduleByStart.get(key)||[];
        const p=matches.length===1&&historyByStart.get(key)?.length===1?matches[0]:null;
        if(!p||p.seasonId!==e.seasonId||p.dateJst!==e.dateJst||
          (p.tournamentId&&e.tournamentId&&p.tournamentId!==e.tournamentId)||
          (p.sourceWindowId&&e.sourceWindowId&&p.sourceWindowId!==e.sourceWindowId)||
          (p.endUtc&&e.endUtc&&Date.parse(p.endUtc)!==Date.parse(e.endUtc)))return {...e,historic:true};
        consumed.add(p);
        return {...e,historic:true,rewardType:e.rewardType||p.rewardType,
          displayRound:e.round==='ラウンド詳細未確認'&&p.round?p.round:undefined};
      });
      return [...archived,...schedule.filter(e=>!consumed.has(e))].map(e=>{
        if(!e)return e;
        e=playStationCalendarStage(e);
        if(e.tournamentId==='ch8s1-reload-duos-cash-cup'&&e.eventId==='S44_ReloadDuosCashCup'&&e.stage==='単一ラウンド'){
          const label=reloadSingleLabel(e.tournamentId,e.round,e.url)||(/^Event [1-9][0-9]* · Round 1$/u.test(e.round)?e.round.replace('Round 1','単一開催枠'):null);
          if(label)return {...e,round:label,stage:'単一ラウンド'};
        }
        const soloDay=soloSeriesDay(e.tournamentId,e.url);
        if(soloDay)return {...e,round:'Day '+soloDay+' Finals',stage:'決勝'};
        const legacy=legacySoloQualifier(e.tournamentId,e.url);
        return legacy?{...e,round:legacy.replace(/\s*\/\s*予選$/u,''),stage:'予選'}:e;
      }).filter(e=>{
        if(!e||!validCalendarDate(e.dateJst)||!e.dateJst.startsWith(filters.month+'-'))return false;
        const historic=e.historic;
        if(!historic&&e.seasonId!==siteData.schedule.seasonId)return false;
        const cateCosmeticCup=e.series==='skin-cup'&&['S44_ChampionCateMeowdyFNCSCup','S44_ChampionCateMeowdyFNCSCup_ZB','S44_ChampionCateMeowdyFNCSCup_Mobile'].includes(e.eventId);
        if(!(regions.includes(e.region)||(e.region==='ASIA'&&isTimedSkinCalendar(e)))||(/fncs/i.test(e.name)&&!/fncs\s+division\s*1/i.test(e.name)&&!cateCosmeticCup))return false;
        if((filters.region!=='all'&&e.region!==filters.region)
          ||(filters.series!=='all'&&e.series!==filters.series)
          ||(filters.mode!=='all'&&e.mode!==filters.mode)
          ||(filters.stage!=='all'&&((()=>{const ps=playStationDisplayStage(e.tournamentId,e.url);return ps?.region===e.region?ps.kind:touchOnlyDisplayStage(e.tournamentId,e.url)?.kind||e.stage})())!==filters.stage&&!(filters.stage==='決勝'&&e.stage==='決勝')))return false;
        // Do not show a redundant schedule card when this exact round has published AOT results.
        if(historic&&filters.scope!=='scheduled'&&published.some(p=>p.date===e.dateJst&&p.region===e.region&&p.id===e.tournamentId
          &&(!p.window||p.window===e.sourceWindowId)
          &&(calendarRoundSignature(p.round)===calendarRoundSignature(e.round)
            ||(e.tournamentId==='ch7s1-solo-series-finals'&&e.round==='Day 2 Finals'&&p.round==='Day 1–2 Finals / 賞金決勝')
            ||(e.round==='ラウンド詳細未確認'
              &&published.filter(q=>q.date===e.dateJst&&q.region===e.region&&q.id===e.tournamentId).length===1
              &&!/(?:Round\s*[12])/iu.test(p.round)))))return false;
        // Two API event aliases may resolve to the exact same official
        // start/end, tournament, region and stage. Display only one calendar card.
        // Schedules without a catalog tournamentId still have distinct official event IDs.
        // Never collapse unrelated events just because their region and start time match.
        const tournamentIdentity=e.tournamentId||e.eventId||e.id;
        const key=JSON.stringify([e.dateJst,e.region,tournamentIdentity,e.startUtc,e.endUtc,e.round,e.stage,e.mode]);
        if(uniqueHistory.has(key))return false;
        uniqueHistory.add(key);
        return true;
      }).sort((a,b)=>a.startUtc.localeCompare(b.startUtc)||a.region.localeCompare(b.region));
    }

    // Exact official event IDs and poster URLs observed on Epic's own
    // competitive pages on 2026-12-09; no guessed URLs or cross-season reuse.
    // https://www.fortnite.com/competitive/?lang=en-US&region=NAC
    // https://www.fortnite.com/competitive/events/S44_TriosCashCup/?region=ASIA
    // https://www.fortnite.com/competitive/events/S44_ReloadZBDuosCashCup/?region=ASIA
    const calendarOfficialArt=Object.freeze({
  "S44_KungFuPandaCup": "https://cdn2.unrealengine.com/fneco-44-00-stringer-competetab-solotexture-800x800-800x800-2b8efb3efd10.jpg",
  "S44_KungFuPandaCup_ZB": "https://cdn2.unrealengine.com/fneco-44-00-stringer-competetab-solotexture-800x800-800x800-2b8efb3efd10.jpg",
  "S44_KungFuPandaCup_Mobile": "https://cdn2.unrealengine.com/fneco-44-00-stringer-competetab-solotexture-800x800-800x800-2b8efb3efd10.jpg",
  // Official Icon Series poster. Rights gate blocks third-party likeness until reviewed.
  "S44_HotRanchCup": "https://cdn2.unrealengine.com/fnsp-44-00-hotranch-competitivecup-competetab-solotexture-800x800-800x800-5fb72e528742.jpg",
  "S44_HotRanchCup_ZB": "https://cdn2.unrealengine.com/fnsp-44-00-hotranch-competitivecup-competetab-solotexture-800x800-800x800-5fb72e528742.jpg",
  "S44_HotRanchCup_Mobile": "https://cdn2.unrealengine.com/fnsp-44-00-hotranch-competitivecup-competetab-solotexture-800x800-800x800-5fb72e528742.jpg",
  // Shared official poster verified at https://www.fortnite.com/competitive/watch?region=ASIA
  "S44_ChampionCateMeowdyFNCSCup": "https://cdn2.unrealengine.com/fnce-44-00-ccmeowdy-fncs-cup-competetab-solotexture-800x800-800x800-217a6b52f97b.jpg",
  "S44_ChampionCateMeowdyFNCSCup_ZB": "https://cdn2.unrealengine.com/fnce-44-00-ccmeowdy-fncs-cup-competetab-solotexture-800x800-800x800-217a6b52f97b.jpg",
  "S44_ChampionCateMeowdyFNCSCup_Mobile": "https://cdn2.unrealengine.com/fnce-44-00-ccmeowdy-fncs-cup-competetab-solotexture-800x800-800x800-217a6b52f97b.jpg",
  "S44_RankedCupSolo": "https://cdn2.unrealengine.com/fnce-33-30-tileview-ranked-cups-03-800x800-800x800-80182e6bd7c7.jpg",
  "S44_RankedCupSolo_ZB": "https://cdn2.unrealengine.com/fnce-33-30-tileview-ranked-cups-03-800x800-800x800-80182e6bd7c7.jpg",
  "S44_RankedCupReloadDuos": "https://cdn2.unrealengine.com/fnce-33-30-tileview-ranked-cups-01-800x800-800x800-b9eb4b356288.jpg",
  "S44_RankedCupReloadDuos_ZB": "https://cdn2.unrealengine.com/fnce-33-30-tileview-ranked-cups-01-800x800-800x800-b9eb4b356288.jpg",
  "S44_TriosCashCup": "https://cdn2.unrealengine.com/fnce-33-30-tileview-cash-cups-02-800x800-800x800-baa0f8fb2457.jpg",
  "S44_ReloadDuosCashCup": "https://cdn2.unrealengine.com/fnce-33-30-tileview-cash-cups-03-800x800-800x800-7faafb03fe9e.jpg",
  "S44_ReloadZBDuosCashCup": "https://cdn2.unrealengine.com/fnce-33-30-tileview-cash-cups-01-800x800-800x800-e6de82228dc1.jpg",
  "S44_PerformanceEvaluationTrios": "https://cdn2.unrealengine.com/fnce-33-30-tileview-performance-cup-01-800x800-800x800-3e3bf91766c6.jpg"
});
    // Owner-supplied Japanese event banners, saved through Yahoo! image search.
    // Kept separate from direct Epic CDN evidence: exact source image bytes
    // could not be independently retrieved. Display only with explicit opt-in.
    const calendarProvidedArt=Object.freeze({
  "S44_TriosPRCup": "./assets/calendar/s44-battle-royale-pr-cup.jpg",
  "S44_ReloadDuosPRCup": "./assets/calendar/s44-reload-pr-cup.jpg",
  "S44_ReloadZBDuosPRCup": "./assets/calendar/s44-reload-zero-build-pr-cup.jpg",
  "S44_ArenasCircuit": "./assets/calendar/s44-arenas-circuit.jpg"
});
    function calendarArtId(item){
      if(item.eventId)return item.eventId;
      const ids=[...new Set((item.records||[]).map(r=>tournamentSource(r).eventId).filter(Boolean))];
      return ids.length===1?ids[0]:null;
    }
    // Fail closed unless the owner explicitly enables the policy after confirming
    // non-commercial operation and reviewing Epic's terms and image rights.
    // Unreviewed third-party collaboration art stays outside the approved map.
    function calendarArtAllowed(id){
      const policy=window.AOTCalendarArtPolicy;
      return policy?.enabled===true&&Array.isArray(policy.blockedEventIds)&&
        !policy.blockedEventIds.includes(id)&&(Object.hasOwn(calendarOfficialArt,id)||
          (Object.hasOwn(calendarProvidedArt,id)&&Array.isArray(policy.allowedProvidedEventIds)&&policy.allowedProvidedEventIds.includes(id)));
    }
    function calendarSameOfficialEvent(id,link){
      if(!id||!link)return false;
      try{const u=new URL(link);return u.origin==='https://www.fortnite.com'&&u.pathname.replace(/\/$/,'')==='/competitive/events/'+encodeURIComponent(id)&&!u.hash&&[...u.searchParams.keys()].every(k=>k==='region');}catch{return false;}
    }
    function calendarArtMarkup(id,detail=false,sourceLink=null){
      if(!calendarArtAllowed(id)){
        // Link to the official page rather than embedding third-party likeness artwork.
        if(detail&&['S44_ChaniCup','S44_ChaniCup_ZB','S44_ChaniCup_Mobile','S44_SantaPeterCup','S44_SantaPeterCup_ZB','S44_SantaPeterCup_Mobile','S44_HotRanchCup','S44_HotRanchCup_ZB','S44_HotRanchCup_Mobile','S44_KungFuPandaCup','S44_KungFuPandaCup_ZB','S44_KungFuPandaCup_Mobile'].includes(id))
          return '<p class="calendar-art-credit">公式ポスター：<a href="'+escape(sourceLink||('https://www.fortnite.com/competitive/events/'+encodeURIComponent(id)+'/'))+'" target="_blank" rel="noopener noreferrer">Epic公式大会ページで確認 ↗</a>（外部画像の掲載許諾未確認）</p>';
        return '';
      }
      const provided=Object.hasOwn(calendarProvidedArt,id);
      const img='<img class="calendar-official-art'+(detail?' is-detail':'')+(provided?' is-wide':'')+'" src="'+escape(provided?calendarProvidedArt[id]:calendarOfficialArt[id])+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" '+(provided?'width="1920" height="1080"':'width="800" height="800"')+'>';
      if(!detail)return img;
      const source=sourceLink||('https://www.fortnite.com/competitive/events/'+encodeURIComponent(id)+'/');
      return img+'<p class="calendar-art-credit">'+(provided?'提供画像：大会アート（Yahoo!画像検索経由・公式原本未照合） / ':'画像出典：Epic Games / ')+'<a href="'+escape(source)+'" target="_blank" rel="noopener noreferrer">公式大会ページ</a></p>';
    }
    function calendarPreviews(items){
      const groups=new Map();
      for(const e of items){
        const id=calendarArtId(e);
        const key=id||e.tournamentId||e.id||e.name;
        if(!groups.has(key))groups.set(key,{id,name:e.name,regions:new Set(),times:new Set()});
        const group=groups.get(key);
        if(e.region)group.regions.add(e.region);
        if(e.timeConfirmed!==false&&e.timeJst)group.times.add(e.timeJst);
      }
      const groupsList=[...groups.values()];
      if(!groupsList.length)return '';
      return '<span class="calendar-previews" aria-hidden="true">'+groupsList.slice(0,3).map(g=>{
        const time=g.times.size===1&&g.regions.size===1?[...g.times][0]:'';
        return '<span class="calendar-preview"'+(g.id?' data-calendar-preview-event="'+escape(g.id)+'"':'')+'>'+calendarArtMarkup(g.id)
          +'<span class="calendar-preview-name">'+escape(g.name)+'</span>'
          +(time?'<span class="calendar-preview-time">'+escape(time)+'</span>':'')
          +'</span>';
      }).join('')+(groupsList.length>3?'<span class="calendar-preview-more">ほか '+(groupsList.length-3)+'大会</span>':'')+'</span>';
    }
    // A missing remote image must never hide a tournament or its text.
    document.addEventListener('error',event=>{
      if(event.target instanceof HTMLImageElement&&event.target.classList.contains('calendar-official-art'))event.target.hidden=true;
    },true);

    function renderUpcomingCalendar(filters,publishedByDate=new Map()) {
      const root=$('#calendar-content'),scheduled=calendarUpcomingSessions(filters),byDate=new Map();
      for(const e of scheduled){
        if(!byDate.has(e.dateJst))byDate.set(e.dateJst,[]);
        byDate.get(e.dateJst).push(e);
      }
      const selector=root.querySelector('#calendar-series');
      if(selector){
        if(!selector.querySelector('option[value="ranked-cup"]'))selector.insertAdjacentHTML('beforeend','<option value="ranked-cup">Ranked Cup</option>');
        selector.value=filters.series;
      }
      const stage=root.querySelector('#calendar-stage');
      if(stage){
        if(!Array.from(stage.options).some(o=>o.value==='単一ラウンド'))stage.insertAdjacentHTML('beforeend','<option value="単一ラウンド">単一ラウンド</option>');
        stage.value=filters.stage;
      }
      root.querySelector('.calendar-filter-grid').insertAdjacentHTML('beforeend',
        '<div class="calendar-filter-field"><label for="calendar-scope">表示内容</label>'
        +'<select id="calendar-scope" data-calendar-filter="scope">'
        +[['all','結果＋開催履歴＋予定'],['scheduled','開催日程・履歴のみ'],['results','登録済み結果のみ']]
          .map(([id,label])=>'<option value="'+id+'"'+(id===filters.scope?' selected':'')+'>'+label+'</option>').join('')
        +'</select></div>');
      const past=scheduled.filter(e=>!!e.historic).length,future=scheduled.length-past;
      root.querySelector('.calendar-month-head small').textContent+=' · 開催履歴'+format(past)+'枠 · 予定'+format(future)+'枠';
      for(const button of root.querySelectorAll('[data-calendar-day]')){
        const day=button.dataset.calendarDay,items=byDate.get(day)||[];
        const previews=calendarPreviews([...items,...(publishedByDate.get(day)||[])]);
        if(previews)button.insertAdjacentHTML('beforeend',previews);
        const pastItems=items.filter(e=>!!e.historic).length,upcomingItems=items.length-pastItems;
        const resultCount=(publishedByDate.get(day)||[]).length;
        const total=resultCount+pastItems+upcomingItems;
        if(total)button.insertAdjacentHTML('beforeend','<span class="calendar-mobile-count" aria-hidden="true"><span class="calendar-mobile-total">'+format(total)+'</span><span class="calendar-mobile-dots">'+(resultCount?'<i class="is-result"></i>':'')+(pastItems?'<i class="is-history"></i>':'')+(upcomingItems?'<i class="is-upcoming"></i>':'')+'</span></span>');
        if(!items.length)continue;
        button.classList.add('has-upcoming');
        button.insertAdjacentHTML('beforeend','<span class="calendar-day-upcoming-count">'+(pastItems?'履歴 '+format(pastItems):'')+(pastItems&&upcomingItems?' · ':'')+(upcomingItems?'予定 '+format(upcomingItems):'')+'</span>');
        button.setAttribute('aria-label',button.getAttribute('aria-label')+'、開催履歴'+pastItems+'枠、今季予定'+upcomingItems+'枠');
      }
      const entries=byDate.get(filters.date)||[];
      if(filters.scope==='scheduled')for(const elem of root.querySelectorAll('.calendar-event,.calendar-day-count'))elem.hidden=true;
      const list=root.querySelector('.calendar-event-list');
      if(entries.length&&list.querySelector('.calendar-empty'))list.querySelector('.calendar-empty').remove();
      const cards=entries.map(e=>{
        const historic=!!e.historic,now=Date.now(),status=isTimedSkinCalendar(e)&&Number.isFinite(Date.parse(e.endUtc))?(now<Date.parse(e.startUtc)?'開催予定':now<Date.parse(e.endUtc)?'開催中':'終了'):historic?'開催履歴':now<Date.parse(e.startUtc)?'開催予定':'開始時刻経過';
        const link=safeUrl(e.url),time=typeof e.timeJst==='string'?e.timeJst:'—';
        const timeLabel=e.timeConfirmed===false?'開始時刻未確認':isTimedSkinCalendar(e)&&Number.isFinite(Date.parse(e.endUtc))?'日本時間 '+time+'〜'+new Date(Date.parse(e.endUtc)+9*3600000).toISOString().slice(11,16):'日本時間 '+time+' 開始';
        const linkLabel=e.evidenceType==='verified-result-date'?'大会結果・出典 ↗':'Epic大会ページ ↗';
        const artId=calendarArtId(e),sameOfficial=calendarSameOfficialEvent(artId,link);
        const art=calendarArtMarkup(artId,true,sameOfficial?link:null);
        const combinedLink=sameOfficial&&art.includes('calendar-art-credit');
        return '<article class="calendar-upcoming-event'+(historic?' is-history':'')+'" data-scheduled-id="'+escape(e.id)+'" data-calendar-event-id="'+escape(e.eventId||'')+'" data-calendar-origin="'+(historic?'history':'schedule')+'">'
          +'<div class="calendar-event-top"><span class="calendar-event-tag '+(historic?'is-history':'is-upcoming')+'">'+status+'</span>'
          +'<span class="calendar-event-tag is-region">'+escape(e.region)+'</span>'
          +'<span class="calendar-event-tag">'+escape(e.stage)+'</span>'
          +(e.rewardType==='cosmetic'?'<span class="calendar-event-tag">コスメ報酬</span>':'')+'</div>'
          +art
          +'<h3>'+escape(e.name)+'</h3>'
          +'<p><strong>'+escape(timeLabel)+'</strong> · '+escape(e.displayRound||e.round)+'</p>'
          +(e.tournamentId==='ch7s1-solo-series-finals'&&e.round==='Day 1 Finals'?'<p>2日間の大会・総合順位と賞金はDay 2終了日に1回だけ集計</p>':'')
          +(link&&!combinedLink?'<p><a href="'+escape(link)+'" target="_blank" rel="noopener noreferrer">'+linkLabel+'</a></p>':'')
          +'<p class="calendar-upcoming-note">'+(historic?(e.evidenceType==='verified-result-date'?'掲載済み戦績の出典から開催日・ラウンドを確認。開始時刻未確認':e.evidenceType==='verified-historical-window'?'個別の開催枠を出典から確認。':'過去の大会開催日をAPIで確認。ASIA選手の出場・戦績・賞金は未確認'):'開催日程のみ確認。出場・結果・賞金獲得は未確認')+'</p></article>';
      }).join('');
      list.insertAdjacentHTML('beforeend',cards);
      root.querySelector('.calendar-detail-head h2').textContent=filters.date.replace(/-/g,'/')+' の大会';
      const posted=publishedByDate.get(filters.date)||[];
      const historyCount=entries.filter(e=>e.historic).length;
      root.querySelector('.calendar-detail-head p').textContent=
        `合計 ${posted.length+entries.length}枠 ＝ 結果掲載 ${posted.length}枠（${posted.reduce((n,x)=>n+x.records.length,0)}戦績）＋ 開催履歴 ${historyCount}枠 ＋ 予定 ${entries.length-historyCount}枠`;
      root.querySelector('.calendar-intro p:last-child').textContent='登録済みの海外戦績に加えて、履歴と予定を掲載。単一開催枠は予選・決勝に分かれない1回の開催です。';
      root.querySelector('.calendar-note').textContent='※ 開催履歴はOsirion大会APIの終了済みウィンドウと出典確認済みの過去大会戦績（時刻未確認の場合あり）、開催予定は今季の日程（'+siteData.schedule.checkedAt+'時点）から取得。公式大会ID・開始日時を根拠とし、FNCS Division 1以外のFNCS予選は対象外。開催履歴・予定は戦績や獲得賞金・AOT PR・称号に加算しません。';
      root.querySelector('.calendar-legend').textContent='掲載結果・過去の開催履歴・今季予定は別データ。開催履歴があることは、ASIA選手の参加や賞金獲得を意味しません。月間カード（PC）は最大3大会のプレビュー。画像はEpic Games公式大会アートまたは提供された大会画像（非公式ファンサイト）。提供画像は公式原本との照合状況を明記し、未承認画像は文字表示。';
      const legend=root.querySelector('.calendar-legend');
      legend.insertAdjacentHTML('beforebegin','<div class="calendar-mobile-legend" aria-hidden="true"><span>合計＝結果＋履歴＋予定</span><span><i class="is-result"></i>結果</span><span><i class="is-history"></i>履歴</span><span><i class="is-upcoming"></i>予定</span></div>');
      root.append(legend);
      root.querySelector('.calendar-legend').insertAdjacentHTML('afterend','<aside class="calendar-art-legal" aria-label="大会画像の出典と権利">'+(window.AOTCalendarArtPolicy?.enabled===true?'':'<p>公式大会画像は利用条件の確認が完了するまで表示を停止しています。</p>')+"<p class=\"aot-legal-disclaimer\">使用されている素材の一部は、Epic Games, Inc. の商標ならびに著作物です。Epicは無断転用を禁じます。本素材はEpicの公式素材ではなく、Epicにより承認されていません。</p><p>大会画像出典：Epic Games / <a href=\"https://www.fortnite.com/competitive/\" target=\"_blank\" rel=\"noopener noreferrer\">Fortnite公式競技ページ</a> · <a href=\"https://legal.epicgames.com/epicgames/fan-art-policy?lang=ja\" target=\"_blank\" rel=\"noopener noreferrer\">ファンコンテンツに関するポリシー</a> · <a href=\"https://github.com/takezion62-hash/asia-on-tour/issues/new\" target=\"_blank\" rel=\"noopener noreferrer\">権利に関する連絡（公開Issue）</a></p>"+'</aside>');
    }
    function renderCalendar(){
      const filters=sanitizeCalendarFilters(calendarBrowse);
      ensureCalendarHistoryMonth(filters.month);
      const sessions=filters.scope==='scheduled'?[]:calendarSessions(filters);
      const byDay=new Map();
      for(const session of sessions){
        if(!byDay.has(session.date))byDay.set(session.date,[]);
        byDay.get(session.date).push(session);
      }
      const today=calendarTokyoToday();
      const historyDates=calendarUpcomingSessions({...filters,scope:'scheduled'}).map(x=>x.dateJst);
      const dates=[...new Set([...byDay.keys(),...historyDates])].sort();
      const nextScheduled=siteData.schedule.sessions.filter(e=>e.dateJst>=today&&e.dateJst.startsWith(filters.month+'-')&&(!calendarRegions.includes(filters.region)||e.region===filters.region)).map(e=>e.dateJst).sort()[0];
      filters.date=(validCalendarDate(filters.date)&&filters.date.startsWith(filters.month+'-'))?filters.date:(nextScheduled||dates.at(-1)||((today.startsWith(filters.month+'-'))?today:filters.month+'-01'));
      calendarBrowse={...filters};
      if(currentView.page==='calendar')currentView.calendar={...filters};
      const [year,month]=filters.month.split('-').map(Number);
      const firstOffset=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
      const lastDay=new Date(Date.UTC(year,month,0)).getUTCDate();
      const cellCount=Math.ceil((firstOffset+lastDay)/7)*7;
      const cells=[];
      for(let pos=0;pos<cellCount;pos++){
        const n=pos-firstOffset+1;
        if(n<1||n>lastDay){cells.push('<div class="calendar-cell is-outside" aria-hidden="true"></div>');continue}
        const date=filters.month+'-'+String(n).padStart(2,'0');
        const items=byDay.get(date)||[];
        const dayRegions=calendarRegions.filter(region=>items.some(item=>item.region===region));
        const classes='calendar-day'+(date===filters.date?' is-selected':'')+(date===today?' is-today':'')+(!items.length?' is-empty':'');
        cells.push('<div class="calendar-cell"><button type="button" class="'+classes+'" data-calendar-day="'+date+'" aria-pressed="'+(date===filters.date)+'"'
          +(date===today?' aria-current="date"':'')+' aria-label="'+escape(date+'、掲載'+items.length+'開催枠')+'"><span class="calendar-day-number">'+n+'</span>'
          +(items.length?'<span class="calendar-day-count">'+items.length+'開催枠</span><span class="calendar-day-regions">'+escape(dayRegions.join(' · '))+'</span>':'')
          +'</button></div>');
      }
      const selected=byDay.get(filters.date)||[];
      const seriesAxis=tournamentAxes.find(axis=>axis.key==='series');
      const modeAxis=tournamentAxes.find(axis=>axis.key==='mode');
      const filterMarkup=[
        calendarSelectMarkup('開催地域','region',[{id:'all',label:'全地域'},...calendarRegions.map(id=>({id,label:id}))],filters.region),
        calendarSelectMarkup('大会シリーズ','series',[{id:'all',label:'全シリーズ'},...(seriesAxis?.options||[])],filters.series),
        calendarSelectMarkup('ゲーム形式','mode',[{id:'all',label:'全形式'},...(modeAxis?.options||[])],filters.mode),
        calendarSelectMarkup('ラウンド区分','stage',[{id:'all',label:'全区分'},...tournamentViewStageOptions()],filters.stage)
      ].join('');
      const calendarMonths=[...new Set([
        ...siteData.calendarHistory.months.map(x=>x.month),
        ...rawAll().map(e=>String(e.date||'').slice(0,7)),
        ...siteData.schedule.sessions.map(e=>String(e.dateJst||'').slice(0,7))
      ])].filter(x=>/^\d{4}-(?:0[1-9]|1[0-2])$/.test(x)).sort().reverse();
      const monthOptions=calendarMonths.map(value=>{
        const count=siteData.calendarHistory.months.find(x=>x.month===value)?.count;
        const label=value.slice(0,4)+'年'+value.slice(5)+'月'+(count?'（開催履歴'+format(count)+'枠）':'');
        return '<option value="'+value+'"'+(value===filters.month?' selected':'')+'>'+escape(label)+'</option>';
      }).join('');
      const eventsMarkup=selected.map(item=>{
        const players=[...new Set(item.records.flatMap(names).filter(Boolean))];
        const links=players.slice(0,5).map(name=>'<a href="'+escape(profileHref(name))+'" data-open-profile="'+escape(name)+'">'+escape(name)+'</a>').join('');
        return '<article class="calendar-event"><div class="calendar-event-top"><span class="calendar-event-tag is-region">'+escape(item.region)+'</span>'
          +'<span class="calendar-event-tag">'+escape(item.kind)+'</span>'
          +'<span class="calendar-event-tag">'+escape(item.round)+'</span></div>'
          +calendarArtMarkup(calendarArtId(item),true)
          +'<h3><a href="'+escape(tournamentHref(item.id,item))+'" data-open-tournament="'+escape(item.id)+'" data-tournament-date="'+escape(item.date)+'" data-tournament-region="'+escape(item.region)+'" data-tournament-round="'+escape(item.round)+'" data-tournament-kind="'+escape(item.kind)+'" data-tournament-window="'+escape(item.window||'')+'">'+escape(item.name)+'</a></h3>'
          +'<p>掲載済み：'+format(item.records.length)+'戦績 / '+format(players.length)+'選手 · 地域・日付・ラウンド単位の集計</p>'
          +(item.id==='ch7s1-solo-series-finals'&&item.round==='Day 1–2 Finals / 賞金決勝'?'<p>Day 2終了日 · 2日間の総合結果（全12試合・賞金は1回のみ集計）</p>':'')
          +(links?'<div class="calendar-event-players">'+links+(players.length>5?'<span class="calendar-event-tag">ほか'+format(players.length-5)+'名</span>':'')+'</div>':'')
          +'</article>';
      }).join('');
      $('#calendar-content').innerHTML='<header class="calendar-intro"><p class="calendar-kicker">ASIA OVERSEAS / TOURNAMENT CALENDAR</p><h1>大会<span>カレンダー</span></h1>'
        +'<p>ASIA ON TOURに掲載された大会開催日を、地域・大会形式・ラウンドごとに確認。日付を選ぶとその日の記録を確認できます。</p></header>'
        +'<section class="calendar-filter-panel" aria-label="大会カレンダーの絞り込み"><div class="calendar-filter-grid">'+filterMarkup+'</div>'
        +'<p class="calendar-note">※ 登録済みの海外遠征成績から自動生成。今後の未開催大会や未登録の大会日程は表示しません。時刻情報は扱わず、登録済みの開催日をそのまま表示します。</p></section>'
        +'<section class="calendar-month-panel" aria-label="月別の大会カレンダー"><div class="calendar-month-head"><div><h2>'+year+'年 '+month+'月</h2>'
        +'<small>結果掲載 '+format(sessions.length)+'開催枠 · '+format(sessions.reduce((sum,item)=>sum+item.records.length,0))+'戦績</small></div>'
        +'<div class="calendar-month-nav"><label class="calendar-month-jump">月を選ぶ <select data-calendar-filter="month" aria-label="開催月を選ぶ">'+monthOptions+'</select></label><button type="button" data-calendar-nav="-1" aria-label="前の月">← 前月</button><button type="button" data-calendar-today="true">最新月へ</button><button type="button" data-calendar-nav="1" aria-label="次の月">次月 →</button></div></div>'
        +'<div class="calendar-weekdays" aria-hidden="true">'+['月','火','水','木','金','土','日'].map(day=>'<span>'+day+'</span>').join('')+'</div>'
        +'<div class="calendar-grid">'+cells.join('')+'</div><p class="calendar-legend">各日付の「開催枠」は、同じ大会・地域・ラウンドに掲載された複数選手の戦績をまとめた数です。</p></section>'
        +'<section class="calendar-detail-panel" aria-label="選択した日の大会"><div class="calendar-detail-head"><h2>'+escape(filters.date.replace(/-/g,'/'))+' の掲載大会</h2>'
        +'<p>'+format(selected.length)+'開催枠 · '+format(selected.reduce((sum,item)=>sum+item.records.length,0))+'戦績</p></div>'
        +'<div class="calendar-event-list">'+(eventsMarkup||'<div class="calendar-empty"><strong>この日の掲載成績はありません</strong>別の日付を選択するか、地域・シリーズの絞り込みを変更してください</div>')+'</div></section>';
      renderUpcomingCalendar(filters,byDay);
    }
    function updateCalendarFilter(key,value){
      const next={...calendarBrowse};
      if(key==='month'){next.month=value;next.date=''}
      else if(key==='date'){next.date=value}
      else if(['region','series','mode','stage','scope'].includes(key)){next[key]=value;next.date=''}
      else return;
      calendarBrowse=sanitizeCalendarFilters(next);
      renderCalendar();
      const view={...captureView(),page:'calendar',calendar:{...calendarBrowse},scroll:window.scrollY||0};
      window.history.replaceState({aot:true,depth:routeDepth,view},'',calendarHash(calendarBrowse));
      routedHash=window.location.hash;
    }

    function tournamentRecordCard(e){return `<article class="tournament-result${isPrizeWin(e)?' is-prize-win':''}" data-tournament-record="${escape(e.id)}"><div class="tournament-result-heading"><h4 class="tournament-result-player">${profileNameLinks(e)}</h4><span class="tournament-result-stage">${escape(displayStage(e))} · ${escape(verificationLabel(e))}</span></div><dl class="tournament-result-metrics"><div><dt>順位</dt><dd data-tournament-metric="rank"${Number.isInteger(e.rank)?'':' class="unknown"'}>${escape(rankLabel(e))}</dd></div><div><dt>PTS</dt><dd data-tournament-metric="points">${format(e.points)}</dd></div><div><dt>KILLS</dt><dd data-tournament-metric="kills">${format(e.kills)}</dd></div><div><dt>VR</dt><dd data-tournament-metric="vrs">${format(e.vrs)}</dd></div><div class="tournament-result-prize"><dt>賞金 / USD</dt><dd data-tournament-metric="prize">${archivePrize(e)}</dd></div></dl>${archiveDetails(e)}</article>`}

    function tournamentViewSeason(t){
      if(t.chapter!=null&&t.season!=null)return seasonDisplayLabel(t.seasonId,`CH${t.chapter} · SEASON ${t.season}`);
      return t.seasonId||'シーズン未確認';
    }
    function tournamentViewStageOptions(){
      if(!tournamentStageOptionsCache.has(selectedSeason)){
        const stages=new Set();
        for(const row of displayRows()){
          // Most records already have their final display stage. Expensive
          // tournament classification is only needed for exceptional labels.
          const needsNormalization=row.kind==='参加確認'||row.kind==='決勝'
            ||/^(?:Session\s*1|単一開催枠)\s*\//iu.test(String(row.round||''));
          const kind=needsNormalization
            ?canonicalTournamentKind(row.kind,classifyTournamentRecord(row).id,row.round,row.source)
            :row.kind;
          if(kind)stages.add(kind);
        }
        tournamentStageOptionsCache.set(selectedSeason,[...stages].sort((a,b)=>a.localeCompare(b,'ja')).map(id=>({id,label:id})));
      }
      return tournamentStageOptionsCache.get(selectedSeason);
    }
    function tournamentViewSelect(axis,filters){
      const selected=filters[axis.key]||'all';
      return `<div class="tournament-filter-field"><label for="tournament-${escape(axis.key)}">${escape(axis.label)}</label><select id="tournament-${escape(axis.key)}" data-tournament-filter="${escape(axis.key)}"><option value="all"${selected==='all'?' selected':''}>すべての${escape(axis.label)}</option>${axis.options.map(o=>`<option value="${escape(o.id)}"${selected===o.id?' selected':''}>${escape(o.label)}</option>`).join('')}</select></div>`;
    }
    const TOURNAMENT_BATCH_SIZE=30;
    let tournamentListRows=[],tournamentListLimit=TOURNAMENT_BATCH_SIZE,tournamentListSignature=null;
    function renderTournamentSearch(filters={}){
      const axes=[...tournamentAxes,{key:'stage',label:'大会ラウンド区分',options:tournamentViewStageOptions()}];
      const detailKeys=['date','player',...axes.filter(axis=>axis.key!=='series').map(axis=>axis.key)];
      const advancedCount=detailKeys.filter(key=>filters[key]&&filters[key]!=='all').length;
      const advancedOpen=advancedCount>0||$('#tournament-advanced-filters')?.open===true;
      const seriesAxis=axes.find(axis=>axis.key==='series');
      $('#tournament-content').innerHTML=`<header class="tournament-intro"><p class="tournament-kicker">TOURNAMENTS / ASIA OVERSEAS</p><h1>大会を<span>探す</span></h1><p>大会の形式から、ASIA勢の海外戦績を探す。</p></header><section class="tournament-search-panel" aria-label="大会の検索と絞り込み"><label class="tournament-search-input" for="tournament-query"><span>大会名・日付・地域・選手名をまとめて検索</span><input id="tournament-query" type="search" value="${escape(filters.q||'')}" placeholder="大会名・選手名・日付などを入力" aria-label="大会名・日付・地域・選手名で検索"></label><div class="tournament-filter-grid tournament-primary-filters"><div class="tournament-filter-field"><label for="tournament-region">地域</label><select id="tournament-region" data-tournament-filter="region"><option value="all">すべての地域</option>${regions.map(r=>`<option value="${escape(r)}"${filters.region===r?' selected':''}>${escape(r)}</option>`).join('')}</select></div>${seriesAxis?tournamentViewSelect(seriesAxis,filters):''}</div><details class="tournament-advanced-filters" id="tournament-advanced-filters"${advancedOpen?' open':''}><summary>詳細条件（日付・選手・形式・機種・ラウンドなど） <span id="tournament-advanced-count">${advancedCount?`（${advancedCount}件適用中）`:''}</span></summary><div class="tournament-filter-grid"><div class="tournament-filter-field"><label for="tournament-date">開催日</label><input id="tournament-date" type="date" value="${escape(filters.date||'')}" data-tournament-filter="date" aria-describedby="tournament-date-help"><small id="tournament-date-help">${filters.date?'選択した開催日で絞り込み中':'日付を選択（未選択は全日程）'}</small></div><div class="tournament-filter-field"><label for="tournament-player">選手名</label><input id="tournament-player" type="search" value="${escape(filters.player||'')}" placeholder="選手名・別名義" data-tournament-filter="player"></div>${axes.filter(axis=>axis.key!=='series').map(axis=>tournamentViewSelect(axis,filters)).join('')}</div></details><p class="tournament-round-note">ゲーム形式と予選・決勝は別々に絞り込めます。形式や機種条件を確認できない大会は「未確認」と表示します。</p></section><div class="tournament-browse-heading"><h2>掲載大会</h2><span class="tournament-count" id="tournament-count" aria-live="polite"></span><a class="tournament-reset" href="#tournaments" data-tournament-reset>条件をリセット</a></div><div class="tournament-active-filters" id="tournament-active-filters" aria-label="適用中の条件"></div><details class="tournament-facets"><summary>タグから絞り込む・掲載戦績数を見る</summary><p class="tournament-facet-caption">ほかの条件に一致する戦績が多い順に表示します。</p>${tournamentAxes.map(axis=>`<section class="tournament-facet"><h3>${escape(axis.label)}</h3><div class="tournament-facet-options" id="tournament-facet-${escape(axis.key)}"></div></section>`).join('')}</details><div class="tournament-list" id="tournament-list"></div><div class="tournament-list-controls"><p id="tournament-list-status" role="status" aria-live="polite"></p><button class="btn sm ghost" type="button" id="tournament-more" hidden>さらに30大会を表示</button></div>`;
      renderTournamentList(filters);
    }
    function tournamentViewCard(t){
      const roster=new Set(t.records.flatMap(names));
      const visited=regions.filter(r=>t.records.some(e=>e.region===r));
      return `<article class="tournament-card" data-tournament-id="${escape(t.id)}"><div class="tournament-card-top"><span class="tournament-season">${escape(tournamentViewSeason(t))}</span><span class="tournament-card-arrow" aria-hidden="true">↗</span></div><h3><a href="${escape(tournamentHref(t.id))}" data-open-tournament="${escape(t.id)}">${escape(t.name)}</a></h3>${t.records.length?tournamentTags(t.records[0],true):''}<div class="tournament-card-regions" aria-label="開催地域">${visited.map(regionPill).join('')}</div><dl class="tournament-card-stats"><div><dt>掲載戦績</dt><dd>${format(t.recordCount??t.records.length)}<small>件</small></dd></div><div><dt>開催枠</dt><dd>${format(t.sessions.length)}<small>枠</small></dd></div><div><dt>掲載選手</dt><dd>${format(roster.size)}<small>名</small></dd></div></dl><p class="tournament-card-latest">最新の掲載日 ${escape(friendlyDate(t.latestDate||''))}<br>地域・日付・ラウンド別の戦績を見る →</p></article>`;
    }
    function renderTournamentList(filters={}){
      const shown=tournamentSummaries(filters);
      const signature=JSON.stringify([selectedSeason,filters]);
      if(signature!==tournamentListSignature){tournamentListLimit=TOURNAMENT_BATCH_SIZE;tournamentListSignature=signature}
      tournamentListRows=shown;
      const recordCount=shown.reduce((sum,t)=>sum+(t.recordCount??t.records.length),0);
      $('#tournament-count').textContent=`${format(shown.length)}大会 · ${format(recordCount)}戦績`;
      const active=[];
      for(const axis of tournamentAxes){
        const value=filters[axis.key];
        if(value&&value!=='all')active.push(`${axis.label}：${tournamentLabel(axis.key,value)}`);
        const counts=tournamentFilterCounts(axis.key,filters);
        $(`#tournament-facet-${axis.key}`).innerHTML=counts.filter(option=>option.count>0).sort((a,b)=>b.count-a.count).map(option=>`<a class="tournament-facet-chip" href="${escape(tournamentSearchHref(axis.key,option.id))}" data-tournament-tag="${escape(axis.key+':'+option.id)}" data-tournament-context="search" aria-current="${value===option.id?'true':'false'}"><span>${escape(option.label)}</span><b>${format(option.count)}</b></a>`).join('');
      }
      if(filters.stage&&filters.stage!=='all')active.push(`大会ラウンド区分：${filters.stage}`);
      if(filters.date)active.push(`開催日：${filters.date}`);
      if(filters.region&&filters.region!=='all')active.push(`地域：${filters.region}`);
      if(filters.player)active.push(`選手：${filters.player}`);
      if(filters.q)active.push(`検索：${filters.q}`);
      $('#tournament-active-filters').innerHTML=active.map(value=>`<span class="tournament-active-filter">${escape(value)}</span>`).join('');
      const advancedCount=['date','player',...tournamentAxes.filter(a=>a.key!=='series').map(a=>a.key),'stage'].filter(key=>filters[key]&&filters[key]!=='all').length;
      $('#tournament-advanced-count').textContent=advancedCount?'（'+advancedCount+'件適用中）':'';
      $('#tournament-list').innerHTML=shown.length?shown.slice(0,tournamentListLimit).map(tournamentViewCard).join(''):'<div class="empty"><div class="emoji">⌕</div><b>条件に合う大会がありません</b><p>大会名やタグの条件を変えるか、条件をリセットしてください。</p></div>';
      updateTournamentListControls();
    }
    function updateTournamentListControls(){
      const total=tournamentListRows.length,shown=Math.min(total,tournamentListLimit);
      $('#tournament-list-status').textContent=`全${format(total)}大会中 ${format(shown)}大会を表示`;
      const more=$('#tournament-more');more.hidden=shown>=total;
      if(!more.hidden)more.textContent=`さらに${format(Math.min(TOURNAMENT_BATCH_SIZE,total-shown))}大会を表示`;
    }
    function showMoreTournaments(){
      const from=Math.min(tournamentListLimit,tournamentListRows.length);
      if(from>=tournamentListRows.length)return;
      tournamentListLimit=Math.min(from+TOURNAMENT_BATCH_SIZE,tournamentListRows.length);
      $('#tournament-list').insertAdjacentHTML('beforeend',tournamentListRows.slice(from,tournamentListLimit).map(tournamentViewCard).join(''));
      updateTournamentListControls();
    }
    function tournamentViewEvidence(info){
      const items=Array.isArray(info.evidence)?info.evidence:[];
      if(!items.length)return '<details class="tournament-evidence"><summary>分類の確認根拠</summary><ul><li>分類を確定できない項目は「未確認」と表示しています。大会ごとの出典は各戦績の詳細から確認できます。</li></ul></details>';
      return `<details class="tournament-evidence"><summary>分類の確認根拠 · ${items.length}件</summary><ul>${items.map(item=>{const url=safeUrl(item.url);return `<li>${escape(item.text||'大会情報')}${url?`<br><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">出典を開く ↗</a>`:''}</li>`}).join('')}</ul></details>`;
    }
    function tournamentViewSession(session){
      const source=session.records.map(e=>safeUrl(e.source)).find(Boolean);
      return `<section class="tournament-session" data-tournament-session="${escape(session.id)}"><header class="tournament-session-heading"><div><h3>${regionPill(session.region)}<time datetime="${escape(session.date)}">${escape(friendlyDate(session.date))}</time><span>${escape(session.kind||'区分未確認')}</span></h3><p>${escape(session.round||'ラウンド未確認')}</p>${session.uncertain?'<p class="tournament-session-uncertain">ラウンドID未確認：同日・同地域・同じラウンド表記の記録をまとめて表示</p>':''}${source?`<a class="tournament-session-source" href="${escape(source)}" target="_blank" rel="noopener noreferrer">開催枠の出典 ↗</a>`:''}</div><span class="tournament-session-count">${format(session.records.length)}戦績</span></header><div class="tournament-session-records">${session.records.map(tournamentRecordCard).join('')}</div></section>`;
    }

    // A published qualifier record is not proof of advancement.
    // Only explicit round labels establish a confirmed qualifier in these summaries.
    const tournamentFinalKinds=new Set(['賞金決勝','Practice決勝','Performance決勝','決勝']);
    const tournamentIsConfirmedQualifier=e=>!e.participationOnly&&e.verified===true&&e.kind==='予選'&&!!AotPR.qualificationEvidence(e,classifyTournamentRecord(e));
    const tournamentPhase=e=>e.kind==='予選'||(e.kind==='参加確認'
      &&isQualifyingParticipation(e.kind,classifyTournamentRecord(e).id,e.round,e.source))
      ?'qualifier':tournamentFinalKinds.has(e.kind)?'final':'other';
    let tournamentProgressMode='all',tournamentProgressId=null;
    function tournamentProgressSummary(records){
      const qualifiers=records.filter(e=>tournamentPhase(e)==='qualifier');
      const finals=records.filter(e=>tournamentPhase(e)==='final');
      const prizes=records.filter(isPrizeWin);
      const advancers=qualifiers.filter(tournamentIsConfirmedQualifier);
      const people=rows=>new Set(rows.flatMap(names)).size;
      return {qualifiers,finals,prizes,advancers,people};
    }
    function tournamentProgressFilter(e){
      if(tournamentProgressMode==='qualifier')return tournamentPhase(e)==='qualifier';
      if(tournamentProgressMode==='final')return tournamentPhase(e)==='final';
      if(tournamentProgressMode==='prize')return isPrizeWin(e);
      return true;
    }
    // Same exact published name, region, date and explicit Event/Week/Session token.
    // This indicates linked listed rounds, not independent confirmation of a qualification threshold.
    function tournamentProgressToken(e){
      const round=String(e.round||'');
      const src=tournamentSource(e),text=[round,String(src.roundId||'')];
      for(const part of text){
        const m=part.match(/(?:^|[^A-Za-z])(?:Event|Week|Session)[ _#-]*(\d+)/iu);
        if(m)return m[0].trim().replace(/^[^A-Za-z]+/,'').replace(/[ _#-]+/g,'').toLowerCase();
      }
      return null;
    }
    function tournamentProgressMatches(records){
      const grouped=new Map();
      for(const row of records){
        if(row.participationOnly||row.verified!==true||!['qualifier','final'].includes(tournamentPhase(row)))continue;
        const token=tournamentProgressToken(row);
        if(!token||!row.region||!row.date)continue;
        for(const name of new Set(names(row))){
          const id=JSON.stringify([name,row.region,row.date,token]);
          if(!grouped.has(id))grouped.set(id,{name,region:row.region,date:row.date,token,qualifiers:[],finals:[]});
          grouped.get(id)[tournamentPhase(row)==='qualifier'?'qualifiers':'finals'].push(row);
        }
      }
      return [...grouped.values()].filter(x=>x.qualifiers.length&&x.finals.length)
        .sort((a,b)=>b.date.localeCompare(a.date)||a.region.localeCompare(b.region)||a.name.localeCompare(b.name,'ja'));
    }
    function tournamentProgressHighlights(info,summary){
      const orderRank=(a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||String(b.date||'').localeCompare(String(a.date||''));
      const quals=summary.advancers.slice().sort(orderRank).slice(0,4);
      const finals=summary.finals.filter(e=>e.verified===true&&Number.isInteger(e.rank)&&e.rank>0)
        .sort(orderRank).slice(0,4);
      const prizes=summary.prizes.slice().sort((a,b)=>individualPrize(b)-individualPrize(a)||String(b.date||'').localeCompare(String(a.date||''))).slice(0,4);
      function item(e,kind){
        const suffix=kind==='prize'?archivePrize(e):escape(rankLabel(e));
        return '<li data-tournament-highlight="'+escape(kind)+'" data-highlight-record="'+escape(e.id)+'">'
          +'<div class="tournament-highlight-name">'+profileNameLinks(e)+'</div>'
          +'<div class="tournament-highlight-facts">'+escape(friendlyDate(e.date))+' · '+escape(e.region)+' · '
          +escape(kind==='prize'?e.kind:e.round||e.kind)+'</div>'
          +'<strong class="tournament-highlight-value">'+suffix+'</strong></li>';
      }
      const block=(key,title,subtitle,rows)=>
        '<section class="tournament-highlight-block" data-tournament-highlight-group="'+key+'"><h3>'+title+'</h3>'
        +'<p>'+subtitle+'</p><ol>'+ (rows.length?rows.map(e=>item(e,key)).join(''):'<li class="tournament-progress-empty">該当する確認済み戦績はまだありません</li>')+'</ol></section>';
      return '<div class="tournament-highlights">'
        +block('qualifier','予選突破を確認','表記・公式通過順位・出典で確認した予選戦績',quals)
        +block('final','決勝の好成績','確認済みの総合順位がある決勝から抜粋',finals)
        +block('prize','賞金獲得','出典確認済みの現金賞金記録のみ',prizes)
        +'</div>';
    }
    function tournamentProgress(info){
      const summary=tournamentProgressSummary(info.records),matches=tournamentProgressMatches(info.records);
      const options=[
        {key:'all',label:'全戦績',count:info.records.length,description:'予選・決勝・スキン大会を含む'},
        {key:'qualifier',label:'予選',count:summary.qualifiers.length,description:'突破確認 '+format(summary.advancers.length)+'件'},
        {key:'final',label:'決勝',count:summary.finals.length,description:'各種決勝の掲載記録'},
        {key:'prize',label:'賞金獲得',count:summary.prizes.length,description:'確認済み現金賞金のみ'}
      ];
      const cards=options.map(option=>
        '<button type="button" class="tournament-phase-card" data-tournament-phase="'+option.key+'" aria-pressed="'+(tournamentProgressMode===option.key)+'" aria-controls="tournament-record-sessions">'
        +'<span>'+escape(option.label)+'</span><strong>'+format(option.count)+'<small>件</small></strong>'
        +'<small>'+escape(option.description)+'</small></button>').join('');
      const matchRows=matches.map(x=>{
        const qual=x.qualifiers.slice().sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))[0];
        const final=x.finals.slice().sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity))[0];
        return '<li data-tournament-linked="'+escape(x.name)+'"><a href="'+escape(profileHref(x.name))+'" data-open-profile="'+escape(x.name)+'">'+escape(x.name)+'</a>'
          +'<span>'+escape(x.region)+' · '+escape(friendlyDate(x.date))+' · '+escape(x.token)+'</span>'
          +'<span>予選 '+escape(rankLabel(qual))+' → 決勝 '+escape(rankLabel(final))+'</span></li>';
      }).join('');
      return '<section class="tournament-progress" aria-labelledby="tournament-progress-title">'
        +'<header><p class="tournament-kicker">EVENT PROGRESSION / VERIFIED RECORDS</p>'
        +'<h2 id="tournament-progress-title">予選 → 決勝 → 賞金獲得</h2>'
        +'<p>大会内の掲載結果を段階別に確認。予選の掲載は突破を意味せず、決勝の掲載も賞金獲得を意味しません。</p></header>'
        +'<div class="tournament-phase-grid" role="group" aria-label="大会の表示段階">'+cards+'</div>'
        +'<p class="tournament-progress-totals">掲載対象：予選 '+format(summary.qualifiers.length)+'件（突破明記 '+format(summary.advancers.length)+'件） / 決勝 '+format(summary.finals.length)+'件 / 賞金獲得 '+format(summary.prizes.length)+'件 · '+format(summary.people(summary.prizes))+'名</p>'
        +tournamentProgressHighlights(info,summary)
        +'<details class="tournament-linked-progress"><summary>同じ開催枠で予選・決勝の両方が掲載されている選手（'+format(matches.length)+'件）</summary>'
        +'<p>掲載名の完全一致、開催地域・日付、明示されたEvent/Week/Session番号でのみ照合。異なる日付や識別不明の記録を推測で接続しません。通過ラインや未収録の戦績を保証するものではありません。</p>'
        +(matches.length?'<ul>'+matchRows+'</ul>':'<p>この条件で紐付けられる予選・決勝の掲載記録はありません。</p>')+'</details>'
        +'</section>';
    }


    function tournamentDateNavigator(fullInfo,selectedDate,scope){
      if(!fullInfo)return '';
      const buckets=new Map();
      for(const row of fullInfo.records){
        if(!validCalendarDate(row.date))continue;
        if(!buckets.has(row.date))buckets.set(row.date,{count:0,regions:new Set()});
        const b=buckets.get(row.date);b.count++;
        if(regions.includes(row.region))b.regions.add(row.region);
      }
      const dates=[...buckets.keys()].sort();
      const descending=dates.slice().reverse();
      const choices=['<option value="all"'+(!selectedDate?' selected':'')+'>全開催日（'+format(fullInfo.records.length)+'戦績）</option>']
        .concat(descending.map(date=>{
          const b=buckets.get(date),regionsLabel=regions.filter(region=>b.regions.has(region)).join('/');
          return '<option value="'+escape(date)+'"'+(date===selectedDate?' selected':'')+'>'
            +escape(date.replace(/-/g,'/'))+' · '+format(b.count)+'件'+(regionsLabel?' · '+escape(regionsLabel):'')+'</option>';
        }));
      if(selectedDate&&!buckets.has(selectedDate)){
        choices.push('<option value="'+escape(selectedDate)+'" selected>'+escape(selectedDate.replace(/-/g,'/'))+' · 掲載なし</option>');
      }
      const idx=dates.indexOf(selectedDate);
      let nav;
      if(!selectedDate){
        const latest=dates.at(-1);
        nav='<button type="button" data-tournament-date-nav="'+escape(latest||'')+'"'
          +(!latest?' disabled':'')+'>最新の開催日を見る →</button>';
      }else{
        const older=idx>0?dates[idx-1]:null,newer=idx>=0&&idx<dates.length-1?dates[idx+1]:null;
        nav='<button type="button" data-tournament-date-nav="'+escape(older||'')+'"'
          +(!older?' disabled':'')+'>← 前の開催日</button>'
          +'<button type="button" data-tournament-date-nav="'+escape(newer||'')+'"'
          +(!newer?' disabled':'')+'>次の開催日 →</button>';
      }
      const active=selectedDate
        ?'<p class="tournament-date-current">表示中：<strong>'+escape(selectedDate.replace(/-/g,'/'))+'</strong>'
          +(scope?' · カレンダーから選んだ地域・ラウンドに限定':' · この日の全地域・全ラウンド')
          +'</p>'
        :'<p class="tournament-date-current">すべての日付・地域・ラウンドを表示中</p>';
      return '<section class="tournament-date-navigator" aria-labelledby="tournament-date-title">'
        +'<div class="tournament-date-header"><div><span class="tournament-date-eyebrow">FIND BY DATE</span>'
        +'<h2 id="tournament-date-title">開催日から探す</h2></div>'
        +'<span class="tournament-date-total">登録済み '+format(dates.length)+'開催日</span></div>'
        +'<div class="tournament-date-toolbar"><div class="tournament-date-field">'
        +'<label for="tournament-date-filter">掲載結果の開催日</label>'
        +'<select id="tournament-date-filter" data-tournament-date-filter="true">'+choices.join('')+'</select></div>'
        +'<div class="tournament-date-nav" role="group" aria-label="前後の開催日">'+nav+'</div></div>'
        +active+'<p class="tournament-date-note">選択した日付に登録されている結果だけを表示します。'
        +'日付だけで探す場合は地域・予選／決勝をまとめて表示し、下のボタンでさらに絞り込めます。</p>'
        +'</section>';
    }

    function renderTournament(id,session=null,dateFilter=''){
      const scope=tournamentSessionScope(session,id);
      const selectedDate=scope?.date||(validCalendarDate(dateFilter)?dateFilter:'');
      const scopeIdentity=id+'|'+tournamentSessionKey(scope)+'|'+selectedDate;
      const subset=scope?displayRows().filter(row=>tournamentRecordInScope(row,scope))
        :selectedDate?displayRows().filter(row=>row.date===selectedDate):undefined;
      const info=tournamentInfo(id,subset),fullInfo=tournamentInfo(id);
      if(tournamentProgressId!==scopeIdentity){tournamentProgressId=scopeIdentity;tournamentProgressMode='all';}
      if(!info){$('#tournament-detail-content').innerHTML='<div class="tournament-detail-toolbar"><button type="button" class="btn sm ghost" data-tournament-back>← 戻る</button><a href="#tournaments" data-page="tournaments">大会を探す</a></div><div class="empty"><b>大会が見つかりません</b><p>URLを確認するか、大会検索から探してください。</p></div>';return}
      if(scope&&!info.recordCount){
        $('#tournament-detail-content').innerHTML='<div class="tournament-detail-toolbar"><button type="button" class="btn sm ghost" data-tournament-back>← 戻る</button>'
          +'<a class="tournament-show-all" data-open-tournament="'+escape(id)+'" href="'+escape(tournamentHref(id))+'">大会全体の戦績を見る →</a></div>'
          +'<div class="empty"><b>この開催枠の掲載結果はまだありません</b>'
          +'<p>'+escape(scope.date)+' · '+escape(scope.region)+' · '+escape(scope.round)+' · '+escape(scope.kind)+'</p>'
          +'<p>ほかの日付や地域の結果を代わりに表示せず、大会全体の戦績から確認できます。</p></div>';
        return;
      }
      const scopeHeading=scope?
        '<div class="tournament-selected-scope" data-tournament-scope="'+escape(tournamentSessionKey(scope))+'">'
        +'<strong>カレンダーで選択した開催枠</strong><span>'+escape(scope.date.replace(/-/g,'/'))+' · '+escape(scope.region)+' · '+escape(scope.round)+' · '+escape(scope.kind)+'</span></div>':'';
      const scopeLink=scope?'<a class="tournament-show-all" href="'+escape(tournamentHref(info.id))+'" data-open-tournament="'+escape(info.id)+'">大会全体の戦績を見る →</a>':'';
      const dateNavigator=tournamentDateNavigator(fullInfo,selectedDate,scope);
      const roster=new Set(info.records.flatMap(names));
      const visited=regions.filter(r=>info.records.some(e=>e.region===r));
      const visibleSessions=info.sessions.map(session=>({...session,records:session.records.filter(tournamentProgressFilter)})).filter(session=>session.records.length>0);
      const visibleCount=visibleSessions.reduce((sum,session)=>sum+session.records.length,0);
      $('#tournament-detail-content').innerHTML=`<div class="tournament-detail-toolbar"><button type="button" class="btn sm ghost" data-tournament-back>← 戻る</button><a href="${escape(tournamentHref(info.id,scope,selectedDate))}" title="このURLをコピーして共有できます">大会のURL ↗</a>${scopeLink}</div>${scopeHeading}<header class="tournament-detail-hero"><p class="tournament-kicker">TOURNAMENT / ASIA RESULTS</p><div class="tournament-detail-meta"><span class="tournament-season">${escape(tournamentViewSeason(info))}</span>${visited.map(regionPill).join('')}</div><h1 id="tournament-title" tabindex="-1">${escape(info.name)}</h1>${info.records.length?tournamentTags(info.records[0]):''}<dl class="tournament-detail-summary"><div><dt>掲載戦績</dt><dd>${format(info.recordCount??info.records.length)}<small>件</small></dd></div><div><dt>地域・日付・ラウンド</dt><dd>${format(info.sessions.length)}<small>枠</small></dd></div><div><dt>掲載選手</dt><dd>${format(roster.size)}<small>名</small></dd></div></dl>${tournamentViewEvidence(info)}</header>${dateNavigator}${tournamentProgress(info)}<div class="tournament-sessions-heading"><h2>開催枠ごとの戦績</h2><p aria-live="polite">全${format(info.recordCount)}件中 ${format(visibleCount)}件を表示 · 新しい順 · 地域・日付・ラウンド別 · 金色は賞金獲得</p></div><div class="tournament-sessions" id="tournament-record-sessions">${visibleSessions.length?visibleSessions.map(tournamentViewSession).join(''):'<div class="empty"><b>この表示条件に該当する戦績はありません</b><p>「全戦績」を選ぶと、スキン大会などの記録も確認できます。</p></div>'}</div>`;
    }
    function renderTournamentDetail(id){renderTournament(id)}

    const confirmedAliases=displayAliases;
    // Identity membership always uses exact published roster names. Aliases are
    // display-only evidence and never merge records or resolve another identity.
    const profileHref=name=>'#player='+encodeURIComponent(name);
    let registryCache=null;
    function playerRegistry(){
      if(registryCache)return registryCache;
      const known=new Set(candidates.map(p=>p.name));
      const extras=manifest.names.filter(name=>!known.has(name)).map(name=>({name,initials:[...name].slice(0,2).join(''),desc:'登録済みの海外戦績がある選手'}));
      registryCache=[...candidates,...extras];
      return registryCache;
    }
    function profileNameLinks(e){
      return names(e).map(name=>`<a class="player-name-link" href="${escape(profileHref(name))}" data-open-profile="${escape(name)}">${escape(name)}</a>`).join(' / ');
    }
    function profileInfo(name){
      const player=playerRegistry().find(p=>p.name===name);
      if(!player)return null;
      const events=(seasonPlayerIndex().byName.get(name)||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
      const best=predicate=>events.filter(e=>predicate(e)&&Number.isInteger(e.rank)&&e.rank>0).sort((a,b)=>a.rank-b.rank||b.date.localeCompare(a.date))[0]||null;
      const links=[];
      const seen=new Set();
      for(const e of lifetimePlayerIndex().byName.get(name)||[]){
        const owned=[...(names(e).length===1&&safeUrl(e.profileUrl)?[{name,url:e.profileUrl}]:[]),...(Array.isArray(e.profiles)?e.profiles.filter(p=>p.name===name||names(e).length===1):[])];
        for(const p of owned){const url=safeUrl(p.url);if(url&&!seen.has(profileLinkKey(url))){seen.add(profileLinkKey(url));links.push({name:p.name,url});}}
      }
      return {...player,aliases:confirmedAliases[name]||[],events,total:playerPrizeTotal(name),lifetimeTotal:playerPrizeTotal(name,rawAll()),prizeEvents:events.filter(e=>individualPrize(e)>0).length,bestQualifying:best(e=>e.kind==='予選'),bestFinal:best(e=>String(e.kind||'').includes('決勝')),regionStats:regions.map(region=>{const rows=events.filter(e=>e.region===region);return {region,count:rows.length,prize:rows.reduce((sum,e)=>sum+individualPrize(e),0)}}),links};
    }


    // Comparisons are read-only and scoped to a common season, region,
    // format and series. Shares use exact registered player identities.
    let compareState=null;
    function compareAvailableNames(){
      return [...new Set(playerRegistry().map(player=>player.name))].sort((a,b)=>a.localeCompare(b,'ja'));
    }
    function compareSeriesOptions(){
      return [...new Set(tournamentAxes.find(axis=>axis.key==='series')?.options?.map(option=>option.id)||[])];
    }
    function compareDefaults(){
      const namesInPR=prReport('all').ranked.map(row=>row.name);
      const names=compareAvailableNames();
      return {players:[...new Set([...namesInPR,...names])].slice(0,2),region:'all',mode:'all',series:'all'};
    }
    function compareSanitize(value){
      const params=AsiaCompare.sanitize(value||{},compareSeriesOptions(),[]);
      return {players:AsiaCompare.cleanPlayers(value?.players,compareAvailableNames()),
        region:params.region,mode:params.mode,series:params.series};
    }
    function compareHash(value){
      const f=compareSanitize(value),params=new URLSearchParams();
      for(const name of f.players)params.append('player',name);
      if(!f.players.length)params.set('empty','1');
      for(const key of ['region','mode','series'])if(f[key]!=='all')params.set(key,f[key]);
      return '#compare?'+params.toString();
    }
    function compareFormat(value,metric){
      if(value==null)return '未確認';
      if(metric==='pr')return Number(value).toLocaleString('ja-JP',{minimumFractionDigits:1,maximumFractionDigits:1});
      if(metric==='cash')return '$'+Number(value).toLocaleString('ja-JP',{maximumFractionDigits:2});
      return format(value);
    }
    function renderComparison(){
      const host=$('#compare-content');if(!host)return;
      const state=compareSanitize(compareState||compareDefaults());
      compareState=state;
      const available=compareAvailableNames();
      const rows=AsiaCompare.build(rawAll(),state.players,{
        season:selectedSeason,region:state.region,mode:state.mode,series:state.series
      },{
        available,seasonOf:row=>recordSeason(row).id,
        classify:classifyTournamentRecord,names,individualPrize,
        confirmedPrizeFinalRank,prCalculate:(published,opts)=>{
          const extras=(participationPRRows||[]).filter(row=>
            (selectedSeason==='all'||row.seasonId===selectedSeason)&&
            (state.region==='all'||row.region===state.region)&&
            (state.mode==='all'||classifyTournamentRecord(row).mode===state.mode)&&
            (state.series==='all'||classifyTournamentRecord(row).series===state.series));
          return AotPR.calculate(mergeForPR(published,extras).records,opts);
        },
        series:compareSeriesOptions(),seasons:seasonOptions().map(option=>option.id)
      });
      const seasonChoices=seasonOptions().map(option=>'<option value="'+escape(option.id)+'"'
        +(selectedSeason===option.id?' selected':'')+'>'+escape(option.label)+'</option>').join('');
      const regionChoices=[{id:'all',label:'全地域'},...regions.map(id=>({id,label:id}))];
      const modeChoices=[{id:'all',label:'全形式'},...(tournamentAxes.find(axis=>axis.key==='mode')?.options||[]).filter(x=>x.id!=='unknown')];
      const seriesChoices=[{id:'all',label:'全シリーズ'},...(tournamentAxes.find(axis=>axis.key==='series')?.options||[]).filter(x=>x.id!=='unknown')];
      const filter=(id,label,options,selected)=>'<label class="compare-filter"><span>'+label+'</span>'
        +'<select id="compare-filter-'+id+'" data-compare-filter="'+id+'">'
        +options.map(item=>'<option value="'+escape(item.id)+'"'+(selected===item.id?' selected':'')+'>'+escape(item.label)+'</option>').join('')
        +'</select></label>';
      const inputChoices=available.map(name=>'<option value="'+escape(name)+'"></option>').join('');
      const selectedCards=rows.players.map((row,i)=>'<article class="compare-selected-player" data-compare-player="'+escape(row.name)+'" data-compare-slot="'+i+'">'
        +'<div class="compare-player-number">0'+(i+1)+'</div><div class="compare-player-details"><h3>'+escape(row.name)+'</h3>'
        +'<p>確認済みの掲載戦績 '+format(row.records)+'件</p>'
        +'<a href="'+escape(profileHref(row.name))+'" data-open-profile="'+escape(row.name)+'">プロフィールを見る →</a></div>'
        +'<button type="button" class="compare-remove" data-compare-remove="'+escape(row.name)+'" aria-label="'+escape(row.name)+'を比較から外す">×</button>'
        +'</article>').join('');
      const remaining=3-state.players.length;
      const add='<form id="compare-add-form" class="compare-add-form" aria-label="比較する選手を追加">'
        +'<label for="compare-player-input">選手名を検索して追加（'+format(state.players.length)+'/3人）</label>'
        +'<div class="compare-add-row"><input id="compare-player-input" type="search" list="compare-player-options" '
        +'placeholder="選手名を入力・候補から選択" autocomplete="off"'+(remaining?'':' disabled')+'>'
        +'<datalist id="compare-player-options">'+inputChoices+'</datalist>'
        +'<button type="submit"'+(remaining?'':' disabled')+'>＋ 追加</button></div>'
        +'<p id="compare-add-error" class="compare-add-error" role="status" aria-live="polite"></p>'
        +'</form>';
      const sampleShare=(n,total)=>total?format(Math.round(n/total*1000)/10)+'%':'—';
      const qualityCards=rows.players.map(p=>{
        const q=p.quality;
        return '<article class="compare-quality-player" data-compare-quality="'+escape(p.name)+'"><h3>'+escape(currentLabel(p.name))+'</h3>'
          +'<p>比較条件に合う掲載済み戦績 <b>'+format(q.records)+'件</b></p>'
          +'<dl><div><dt>試合数入力</dt><dd>'+format(q.matchSamples)+' / '+format(q.records)+'（'+sampleShare(q.matchSamples,q.records)+'）</dd></div>'
          +'<div><dt>キル数入力</dt><dd>'+format(q.killSamples)+' / '+format(q.records)+'（'+sampleShare(q.killSamples,q.records)+'）</dd></div>'
          +'<div><dt>VR入力</dt><dd>'+format(q.vrSamples)+' / '+format(q.records)+'（'+sampleShare(q.vrSamples,q.records)+'）</dd></div>'
          +'<div><dt>賞金区分の金額・配分確認</dt><dd>'+format(q.cashResolved)+' / '+format(q.cashCandidates)+'件</dd></div></dl></article>';
      }).join('');
      const qualitySection='<details class="compare-quality" id="compare-data-quality"><summary>比較データの母数・入力の充実度を確認</summary>'
        +'<p>以下は現在の比較条件に合う確認済み掲載戦績の記録状況です。未掲載の大会は含まれず、入力率は大会全体の網羅率ではありません。'
        +'AOT PRは本人照合済みの追加参加アーカイブも重複除外して使用するため、この掲載戦績の母数と一致しない場合があります。</p>'
        +'<div class="compare-quality-grid">'+qualityCards+'</div></details>';
      const filters='<div class="compare-filter-grid">'
        +'<label class="compare-filter"><span>比較期間</span><select id="compare-filter-season">'
        +seasonChoices+'</select></label>'
        +filter('region','海外地域',regionChoices,state.region)
        +filter('mode','ゲーム形式',modeChoices,state.mode)
        +filter('series','大会シリーズ',seriesChoices,state.series)
        +'</div>';
      let overview='';
      if(rows.players.length<2){
        overview='<div class="compare-empty" data-compare-empty="true"><strong>比較する選手をあと'+format(2-rows.players.length)+'人追加してね</strong>'
          +'<p>2〜3人を選ぶと、AOT PR・個人賞金・VR・決勝実績・遠征先を横並びで比較できるよ</p></div>';
      }else{
        const palette=['#81dcec','#bb9bff','#ffc77e'];
        const cards=rows.players.map((p,i)=>'<article class="compare-summary-card" data-compare-summary="'+escape(p.name)+'" style="--compare-accent:'+palette[i]+'">'
          +'<span>PLAYER '+(i+1)+'</span><h3>'+escape(currentLabel(p.name))+'</h3>'
          +'<p>比較対象のAOT PR</p><strong data-compare-summary-pr="'+escape(p.name)+'">'+escape(compareFormat(p.values.pr,'pr'))+'</strong><small>pt</small>'
          +'<p class="compare-summary-cash">個人獲得賞金 <b>'+escape(compareFormat(p.values.cash,'cash'))+'</b></p></article>').join('');
        const rowMetrics=AsiaCompare.METRICS.map(metric=>{
          const vals=rows.players.map(row=>row.values[metric.id]);
          const valid=vals.filter(v=>typeof v==='number'&&Number.isFinite(v));
          const max=Math.max(0,...valid);
          const hasWinner=max>0;
          const cells=rows.players.map((player,index)=>{
            const value=vals[index],numeric=typeof value==='number'&&Number.isFinite(value);
            const pct=numeric&&max>0?Math.max(0,Math.min(100,value/max*100)):0;
            const isTop=hasWinner&&numeric&&Math.abs(value-max)<1e-9;
            return '<td data-compare-value="'+escape(metric.id)+'" data-compare-player="'+escape(player.name)+'">'
              +'<div class="compare-value'+(isTop?' is-highest':'')+'">'
              +'<strong>'+escape(compareFormat(value,metric.id))+'</strong>'
              +(isTop?'<span class="compare-leader">最多</span>':'')+'</div>'
              +'<div class="compare-bar" aria-hidden="true"><span style="width:'+pct.toFixed(1)+'%;background:'+palette[index]+'"></span></div></td>';
          }).join('');
          return '<tr data-compare-metric="'+escape(metric.id)+'"><th scope="row"><strong>'+escape(metric.label)+'</strong><small>'+escape(metric.unit)+'</small></th>'
            +cells+'</tr>';
        }).join('');
        const table='<div class="compare-table-scroll" tabindex="0" aria-label="2〜3人の戦績比較表。左右にスクロールできます">'
          +'<table class="compare-table"><thead><tr><th scope="col">比較項目</th>'
          +rows.players.map((p,i)=>'<th scope="col" style="--compare-accent:'+palette[i]+'">'+escape(currentLabel(p.name))+'</th>').join('')
          +'</tr></thead><tbody>'+rowMetrics+'</tbody></table></div>';
        const regional=regions.map(region=>{
          const details=rows.players.map((p,i)=>{
            const stats=p.byRegion[region];
            return '<td data-compare-region="'+region+'" data-compare-player="'+escape(p.name)+'">'
              +'<strong>'+escape(compareFormat(stats.cash,'cash'))+'</strong>'
              +'<small>掲載 '+format(stats.results)+'件</small></td>';
          }).join('');
          return '<tr><th scope="row">'+region+'</th>'+details+'</tr>';
        }).join('');
        const breakdown='<section class="compare-regions" aria-labelledby="compare-regions-title">'
          +'<h2 id="compare-regions-title">地域別の遠征実績</h2><p>各地域の確認済み個人賞金と掲載戦績数</p>'
          +'<div class="compare-table-scroll" tabindex="0" aria-label="地域ごとの選手比較表"><table class="compare-region-table">'
          +'<thead><tr><th scope="col">地域</th>'+rows.players.map(p=>'<th scope="col">'+escape(currentLabel(p.name))+'</th>').join('')+'</tr></thead>'
          +'<tbody>'+regional+'</tbody></table></div></section>';
        overview='<div class="compare-summary-grid">'+cards+'</div><section aria-labelledby="compare-metrics-title">'
          +'<h2 id="compare-metrics-title" class="compare-metrics-title">戦績を横並びで比較</h2>'
          +table+'</section>'+breakdown;
      }
      host.innerHTML='<header class="compare-hero"><div><p class="compare-kicker">PLAYER COMPARISON / OVERSEAS RESULTS</p>'
        +'<h1 id="compare-title" tabindex="-1">選手<span>比較</span></h1>'
        +'<p>海外遠征の強みを同じ条件で比べよう · 最大3選手</p></div>'
        +'<span class="compare-hero-symbol" aria-hidden="true">⚔️</span></header>'
        +'<section class="compare-picker-panel" aria-label="比較選手を選ぶ"><div class="compare-panel-heading">'
        +'<h2>比較したい選手を選択</h2><a id="compare-share" href="'+escape(compareHash(state))+'">この比較のURL ↗</a></div>'
        +'<div class="compare-player-grid">'+selectedCards+'</div>'+add+'</section>'
        +'<section class="compare-filter-panel" aria-label="比較条件"><h2>比較条件をそろえる</h2>'+filters+'</section>'
        +qualitySection+'<div id="compare-report" data-compare-selected="'+rows.players.length+'">'+overview+'</div>'
        +'<p class="compare-footnote">※ 比較はサイト掲載済みで出典確認された戦績だけを対象にしています。'
        +'個人賞金は確認済みの本人分のみで、チーム総額を個人へ割り当てません。VRは掲載されたソロまたはチームの記録で、'
        +'VR未確認の結果は合計に含めません。AOT PRは選んだ条件の戦績に現行の独自計算式を再適用した参考値で、'
        +'公式順位や選手間の勝率・大会参加回数を保証するものではありません。'
        +'決勝TOP3は順位を確認できる賞金決勝のみで、掲載されていない大会結果は補完しません。</p>';
      renderComparisonStyle(state);
    }
    function updateComparison(next,replace=false){
      const normalized=compareSanitize(next);
      if(currentView.page!=='compare')return;
      const previous=compareState||compareDefaults();
      const unchanged=compareHash(previous)===compareHash(normalized);
      if(unchanged)return;
      visitView({page:'compare',name:null,id:null,comparison:normalized},replace);
      $('#compare-player-input')?.focus?.({preventScroll:true});
    }
    function addComparisonPlayer(input){
      const text=String(input||'').trim(),available=compareAvailableNames();
      const error=$('#compare-add-error');
      const exact=available.find(name=>name===text);
      const aliases=available.filter(name=>(confirmedAliases[name]||[]).includes(text));
      const matches=exact?[exact]:aliases;
      if(!text||matches.length!==1){
        if(error)error.textContent=!text?'選手名を入力してね':matches.length>1?'同じ別名義の選手が複数います。登録名を選んでね':'候補一覧から登録されている選手名を選んでね';
        return;
      }
      const name=matches[0],selected=compareState?.players||[];
      if(selected.includes(name)){if(error)error.textContent='その選手はすでに比較に入っているよ';return;}
      if(selected.length>=3){if(error)error.textContent='比較は最大3人までだよ。1人外してから追加してね';return;}
      updateComparison({...compareState,players:[...selected,name]});
    }
    function compareFromProfile(name){
      if(!compareAvailableNames().includes(name))return;
      const present=compareState?.players||[];
      const players=present.includes(name)?present:present.length>=3?[...present.slice(0,2),name]:[...present,name];
      visitView({page:'compare',name:null,id:null,comparison:compareSanitize({
        players:compareState?players:[name],
        region:compareState?.region||'all',mode:compareState?.mode||'all',series:compareState?.series||'all'
      })});
    }

    let currentView={page:'home',name:null,id:null};
    let routeDepth=0;
    let routedHash='';
    let routingReady=false;
    function captureView(){
      return {...currentView,comparison:compareState?{...compareState,players:[...compareState.players]}:null,season:selectedSeason,scroll:window.scrollY||0,results:{search:$('#search-results').value,region:$('#region-filter').value,stage:$('#stage-filter').value,sort:$('#sort-results').value,prize:$('#prize-only').checked,player:selectedPlayer,page:archivePage},players:{search:$('#search-players').value,sort:$('#player-sort').value,favorites:$('#favorites-only').checked},tournaments:{...tournamentBrowseFilters},calendar:{...calendarBrowse},journey:{...journeyState},ranking:{filters:{...rankingFilters},limit:rankingLimit}};
    }
    function restoreBrowseState(view){
      if(view.journey)journeyState={...view.journey};
      if(view.ranking){rankingFilters=sanitizeRankingFilters(view.ranking.filters);rankingLimit=Number.isInteger(view.ranking.limit)&&view.ranking.limit>=30?view.ranking.limit:30;}
      if(view.results){const r=view.results;$('#search-results').value=r.search;$('#region-filter').value=r.region;$('#stage-filter').value=r.stage;$('#sort-results').value=r.sort;$('#prize-only').checked=r.prize;selectedPlayer=r.player;archivePage=Number.isInteger(r.page)&&r.page>0?r.page:1;}
      if(view.players){$('#search-players').value=view.players.search;$('#player-sort').value=view.players.sort;$('#favorites-only').checked=!!view.players.favorites;}
      if(view.tournaments)tournamentBrowseFilters=sanitizeTournamentFilters(view.tournaments);
      if(view.calendar)calendarBrowse=sanitizeCalendarFilters(view.calendar);
      if(view.comparison)compareState=compareSanitize(view.comparison);
    }
    function routeFromHash(){
      const hash=window.location.hash;
      if(hash.startsWith('#player=')){try{return {page:'profile',name:decodeURIComponent(hash.slice(8))}}catch{return {page:'profile',name:null,invalid:true}}}
      if(hash.startsWith('#tournament=')){
        try{
          const suffix=hash.slice(12),q=suffix.indexOf('?'),id=decodeURIComponent(q<0?suffix:suffix.slice(0,q));
          if(q<0)return {page:'tournament',id,session:null};
          const params=new URLSearchParams(suffix.slice(q+1));
          if(params.size===1&&params.has('date')&&validCalendarDate(params.get('date')))
            return {page:'tournament',id,session:null,dateFilter:params.get('date')};
          const session=(params.size===4||params.size===5&&params.has('window'))?tournamentSessionScope(Object.fromEntries(params),id):null;
          return session?{page:'tournament',id,session,dateFilter:''}:{page:'tournament',id,session:null,invalid:true};
        }catch{return {page:'tournament',id:null,invalid:true}}
      }
      if(hash==='#compare'||hash.startsWith('#compare?')){
        const params=new URLSearchParams(hash.split('?').slice(1).join('?'));
        const comparison=compareSanitize({
          players:params.getAll('player'),region:params.get('region'),
          mode:params.get('mode'),series:params.get('series')
        });
        if(!params.has('player')&&!params.has('empty'))comparison.players=compareDefaults().players;
        return {page:'compare',comparison};
      }
      if(hash==='#calendar'||hash.startsWith('#calendar?')){const params=new URLSearchParams(hash.split('?').slice(1).join('?'));return {page:'calendar',calendar:sanitizeCalendarFilters(Object.fromEntries(params))}}
      if(hash==='#tournaments'||hash.startsWith('#tournaments?')){const params=new URLSearchParams(hash.split('?').slice(1).join('?'));return {page:'tournaments',filters:sanitizeTournamentFilters(Object.fromEntries(params))}}
      if(hash==='#players'||hash.startsWith('#players?')){const params=new URLSearchParams(hash.split('?').slice(1).join('?'));return {page:'players',ranking:{filters:sanitizeRankingFilters(Object.fromEntries(params)),limit:30}}}
      const page=hash.slice(1);
      return {page:['home','search','results','players','updates','about','live'].includes(page)?page:'home',name:null};
    }
    function routeHash(view){
      if(view.page==='profile')return view.invalid?window.location.hash:profileHref(view.name||'');
      if(view.page==='tournament')return view.invalid?window.location.hash:tournamentHref(view.id||'',view.session,view.dateFilter||'');
      if(view.page==='calendar')return calendarHash(view.calendar||calendarBrowse);
      if(view.page==='compare')return compareHash(view.comparison||compareState||compareDefaults());
      if(view.page==='tournaments')return tournamentSearchHash(view.filters);
      if(view.page==='players')return rankingSearchHash(view.ranking?.filters||rankingFilters);
      return '#'+view.page;
    }
    let pendingViewToken=null;
    let navigationToken=0;
    async function showView(view,restore=false){
      const token=++navigationToken;
      pendingViewToken=token;
      const nextSeason=seasonFromUrl();
      try{
        await ensureSeason(nextSeason);
        // Only deep historical views need all seasons; primary search stays lightweight.
        if(['profile','compare','updates','calendar'].includes(view.page))await ensureAllResults();
        if(view.page==='players'&&!seasonRankingsCache.has(nextSeason)){
          const file=manifest.scopes[nextSeason]?.rankingFile;
          if(file)try{seasonRankingsCache.set(nextSeason,await loadJSON(file))}
            catch(error){console.warn('Ranking read model not available:',error)}
        }
        if(token!==navigationToken)return;
      }catch(error){
        if(token!==navigationToken)return;
        pendingViewToken=null;
        console.error('View data load failed:',error);
        const errorBox=document.createElement('div');
        errorBox.setAttribute('role','alert');
        errorBox.className='season-load-error';
        errorBox.textContent='戦績の読み込みに失敗しました。通信環境を確認して再読み込みしてください。';
        document.body.prepend(errorBox);
        return;
      }
      pendingViewToken=null;
      if(nextSeason!==selectedSeason){selectedSeason=nextSeason;archivePage=1;refresh()}
      restoreBrowseState(view);
      currentView={page:view.page,name:view.name||null,id:view.id||null,session:tournamentSessionScope(view.session),dateFilter:validCalendarDate(view.dateFilter)?view.dateFilter:'',invalid:!!view.invalid};
      if(view.page==='tournaments'){tournamentBrowseFilters=sanitizeTournamentFilters(view.filters||tournamentBrowseFilters);currentView.filters={...tournamentBrowseFilters};renderTournamentSearch(currentView.filters)}
      if(view.page==='calendar'){calendarBrowse=sanitizeCalendarFilters(view.calendar||calendarBrowse);currentView.calendar={...calendarBrowse};renderCalendar()}
      if(view.page==='compare'){compareState=compareSanitize(view.comparison||compareState||compareDefaults());currentView.comparison={...compareState,players:[...compareState.players]};renderComparison()}
      if(view.page==='tournament')renderTournament(view.invalid?null:view.id,view.session,view.dateFilter);
      if(view.page==='profile'&&!renderProfile(view.name))$('#profile-content').innerHTML='<div class="profile-toolbar"><button type="button" class="btn sm ghost" id="profile-back" data-profile-back>← 戻る</button></div><div class="empty"><h1 id="profile-title" tabindex="-1">選手が見つかりません</h1><p>掲載済みの選手を名鑑から選んでください。</p><a class="text-link" href="#players" data-page="players">プレイヤー名鑑へ →</a></div>';
      document.querySelectorAll('.section').forEach(e=>e.classList.toggle('active',e.id==='page-'+view.page));
      document.querySelectorAll('.nav button').forEach(e=>{const active=e.dataset.page===(view.page==='profile'?'players':view.page==='tournament'?'tournaments':view.page);e.classList.toggle('active',active);e.setAttribute('aria-current',active?'page':'false')});
      if(view.page==='live')window.AOTLiveTracker?.enter(siteData.schedule,siteData.calendarHistory.months,loadJSON,siteData.players.candidates);
      else window.AOTLiveTracker?.leave();
      if(view.page==='results')renderResults();
       if(view.page==='search')window.AOTQuickFind?.renderSearch();
      if(view.page==='updates')renderUpdates();
      if(view.page==='home'){renderHome();renderEarnings();renderHomeUpdatePreviews()}
      if(view.page==='players'){renderPlayers();renderRanking();renderAotPR()}
      document.title=view.page==='profile'&&profileInfo(view.name)?view.name+' · ASIA ON TOUR':view.page==='tournament'&&tournamentInfo(view.id)?tournamentInfo(view.id).name+' · ASIA ON TOUR':view.page==='live'?'LIVE TRACKER · ASIA ON TOUR':view.page==='calendar'?'大会カレンダー · ASIA ON TOUR':view.page==='compare'?'選手比較 · ASIA ON TOUR':view.page==='tournaments'?'大会を探す · ASIA ON TOUR':view.page==='updates'?'更新履歴 · ASIA ON TOUR':view.page==='search'?'まとめて検索 · ASIA ON TOUR':'ASIA ON TOUR — Fortnite海外遠征トラッカー';
      routedHash=window.location.hash;
      window.scrollTo({top:restore?(view.scroll||0):0,behavior:'instant'});
      if(!restore){if(view.page==='profile')$('#profile-title')?.focus?.({preventScroll:true});if(view.page==='tournament')$('#tournament-title')?.focus?.({preventScroll:true});}
    }
    function visitView(view,replace=false){
      if(routingReady)window.history.replaceState({aot:true,depth:routeDepth,view:captureView()},'',window.location.href);
      const same=currentView.page===view.page&&currentView.name===(view.name||null)&&currentView.id===(view.id||null)&&(view.page!=='tournaments'||tournamentSearchHash(currentView.filters)===tournamentSearchHash(view.filters))&&(view.page!=='tournament'||(tournamentSessionKey(currentView.session)===tournamentSessionKey(view.session)&&currentView.dateFilter===(view.dateFilter||'')))&&(view.page!=='compare'||compareHash(currentView.comparison||compareDefaults())===compareHash(view.comparison||compareDefaults()));
      const next={...captureView(),invalid:false,...view,scroll:0};
      if(!replace&&!same)routeDepth++;
      const state={aot:true,depth:routeDepth,view:next};
      if(replace||same)window.history.replaceState(state,'',routeHash(view));else window.history.pushState(state,'',routeHash(view));
      showView(next);
    }
    function navigate(page){visitView({page,name:null,id:null,...(page==='tournaments'?{filters:{...tournamentBrowseFilters}}:{}),...(page==='calendar'?{calendar:{...calendarBrowse}}:{}),...(page==='compare'?{comparison:compareState||compareDefaults()}:{}),...(page==='players'?{ranking:{filters:{...rankingFilters},limit:rankingLimit}}:{})})}
    function openProfile(name){visitView({page:'profile',name,id:null})}
    function openTournament(id,session=null){visitView({page:'tournament',id,name:null,session:tournamentSessionScope(session),dateFilter:''})}
    function showTournamentDate(date){
      if(currentView.page!=='tournament')return;
      const selected=date==='all'?'':validCalendarDate(date)?date:'';
      if(!currentView.session&&selected===currentView.dateFilter)return;
      visitView({page:'tournament',id:currentView.id,name:null,session:null,dateFilter:selected});
      const picker=$('#tournament-date-filter');
      picker?.focus?.({preventScroll:true});
      picker?.scrollIntoView?.({behavior:'instant',block:'center'});
    }
    function profileBack(){if(routeDepth>0)window.history.back();else visitView({page:'players',name:null,id:null},true)}
    function tournamentBack(){if(routeDepth>0)window.history.back();else visitView({page:currentView.page==='tournaments'?'home':'tournaments',name:null,id:null,filters:tournamentDefaultFilters()},true)}
    function tournamentTagNavigate(axis,value,context){
      if(!tournamentAxes.some(a=>a.key===axis&&a.options.some(o=>o.id===value)))return;
      const filters=context==='search'?{...currentView.filters}:tournamentDefaultFilters();filters[axis]=context==='search'&&filters[axis]===value?'all':value;
      visitView({page:'tournaments',name:null,id:null,filters:sanitizeTournamentFilters(filters)});
    }
    function updateTournamentFilters(key,value){
      const filters=sanitizeTournamentFilters({...currentView.filters,[key]:value});
      tournamentBrowseFilters=filters;currentView.filters={...filters};
      window.history.replaceState({aot:true,depth:routeDepth,view:captureView()},'',tournamentSearchHash(filters));routedHash=window.location.hash;
      if(key==='q'||key==='player')renderTournamentList(filters);else renderTournamentSearch(filters);
    }
    function initializeRouting(){
      const view=routeFromHash();
      routeDepth=0;
      window.history.replaceState({aot:true,depth:0,view},'',window.location.href);
      routingReady=true;
      showView(view);
      window.addEventListener('popstate',event=>{const state=event.state;if(state?.aot){routeDepth=state.depth;showView(state.view,true)}else{routeDepth=0;showView(routeFromHash())}});
      window.addEventListener('hashchange',()=>{if(window.location.hash===routedHash)return;routeDepth=0;const next=routeFromHash();window.history.replaceState({aot:true,depth:0,view:next},'',window.location.href);showView(next)});
    }

    // JOURNEY MODEL START
    // Membership is supplied by profileInfo's exact published roster names.
    // Dates have no start times: milestones and closing balances use day batches.
    function journeyDate(e){
      const value=e?.date;
      return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:null;
    }
    function buildJourney(events,history=events){
      const sort=(a,b)=>(journeyDate(a)||'9999').localeCompare(journeyDate(b)||'9999')||String(a.id||'').localeCompare(String(b.id||''));
      const ordered=events.filter(e=>e&&typeof e==='object').slice().sort(sort);
      const past=history.filter(e=>e&&typeof e==='object').slice().sort(sort);
      const reasons=new Map();
      const cash=e=>{const cents=Math.round(individualPrize(e)*100);return Number.isFinite(cents)?Math.max(0,cents):0};
      // A cosmetic event is not proof that a reward was earned. Only an explicit
      // obtained-skin label counts; placement/VR and reward rules are not inferred.
      const skinReward=confirmedSkinReward;
      const cashDatesKnown=past.every(e=>cash(e)===0||journeyDate(e));
      const skinDatesKnown=past.every(e=>!skinReward(e)||journeyDate(e));
      const firstCash=cashDatesKnown?journeyDate(past.find(e=>cash(e)>0)):null;
      const firstSkin=skinDatesKnown?journeyDate(past.find(skinReward)):null;
      let lifetimeCents=0;
      for(let i=0;i<past.length;){
        const date=journeyDate(past[i]);let end=i+1;
        while(end<past.length&&journeyDate(past[end])===date)end++;
        const batch=past.slice(i,end),previousCents=lifetimeCents;
        if(date)lifetimeCents+=batch.reduce((sum,e)=>sum+cash(e),0);
        const milestones=[];
        if(date&&cashDatesKnown){
          // $1k, $5k, $10k, $50k, $100k, ...; integer cents avoid rounding drift.
          for(let unit=100000;Number.isSafeInteger(unit)&&unit<=lifetimeCents;unit*=10){
            for(const multiple of [1,5]){
              const target=unit*multiple;
              if(Number.isSafeInteger(target)&&previousCents<target&&lifetimeCents>=target)milestones.push(`掲載記録の累計個人賞金 $${format(target/100)}到達`);
            }
          }
        }
        for(const e of batch){
          const labels=[];
          if(date){
            if(date===firstCash&&cash(e)>0)labels.push('サイト掲載初の賞金獲得日');
            if(cash(e)>0)labels.push(...milestones);
            if(date===firstSkin&&skinReward(e))labels.push('サイト掲載初のスキン報酬獲得日');
          }
          const finalRank=confirmedPrizeFinalRank(e);
          if(finalRank!==null&&finalRank<=3)labels.push(finalRank===1?'賞金決勝で総合優勝':'賞金決勝で総合TOP3');
          reasons.set(e.id,labels);
        }
        i=end;
      }
      let cents=0;
      const result=[];
      for(let i=0;i<ordered.length;){
        const date=journeyDate(ordered[i]);let end=i+1;
        while(end<ordered.length&&journeyDate(ordered[end])===date)end++;
        const batch=ordered.slice(i,end);cents+=batch.reduce((sum,e)=>sum+cash(e),0);
        for(const record of batch)result.push({record,reasons:reasons.get(record.id)||[],cash:cash(record)/100,cumulative:cents/100});
        i=end;
      }
      return result;
    }
    // JOURNEY MODEL END
    let journeyState={name:null,mode:'highlights',limit:30};
    function journeyMetric(n,rank=false){return typeof n==='number'&&Number.isFinite(n)?(rank?'#':'')+format(n):'未確認'}
    function journeyChart(rows){
      const days=new Map();let datedCents=0,undatedCents=0;
      for(const row of rows){
        const date=journeyDate(row.record);
        if(!date){undatedCents+=Math.round(row.cash*100);continue}
        datedCents+=Math.round(row.cash*100);days.set(date,datedCents/100);
      }
      const points=[...days].map(([date,total])=>({date,total})),total=(datedCents+undatedCents)/100;
      const max=Math.max(1,...points.map(p=>p.total));
      const start=points.length?Date.parse(points[0].date):0,end=points.length?Date.parse(points.at(-1).date):0;
      const x=p=>48+(end===start?0:(Date.parse(p.date)-start)/(end-start)*596);
      const y=p=>142-p.total/max*110;
      const line=points.map((p,i)=>`${i?'H '+x(p)+' V':'M '+x(p)} ${y(p)}`).join(' ');
      return `<section class="journey-chart" id="journey-chart" aria-labelledby="journey-chart-heading"><div class="journey-chart-heading"><div><h3 id="journey-chart-heading">掲載記録の累計個人賞金</h3><p>${escape(seasonScope())} · USD · 各日終了時点</p></div><strong data-journey-total>$${format(total)}</strong></div>${points.length?`<svg viewBox="0 0 680 190" role="img" aria-labelledby="journey-chart-svg-title journey-chart-svg-desc"><title id="journey-chart-svg-title">${escape(seasonScope())}の累計個人賞金推移</title><desc id="journey-chart-svg-desc">${escape(friendlyDate(points[0].date))}から${escape(friendlyDate(points.at(-1).date))}まで。日付が確認できる記録の累計は${format(datedCents/100)} USD。日別の数値は下の一覧から確認できます。</desc><path class="journey-chart-grid" d="M48 32H644 M48 87H644 M48 142H644"/><text x="48" y="21">$${format(max===1&&datedCents===0?0:max)}</text><path class="journey-chart-line" d="${line}"/>${points.length===1?`<circle cx="${x(points[0])}" cy="${y(points[0])}" r="4"/>`:''}<text x="48" y="175">${escape(friendlyDate(points[0].date))}</text><text x="644" y="175" text-anchor="end">${escape(friendlyDate(points.at(-1).date))}</text></svg><details class="journey-chart-data"><summary>日付ごとの累計を見る（${points.length}日）</summary><div><table><caption>選択期間の掲載記録から集計した日次累計（USD）</caption><thead><tr><th scope="col">日付</th><th scope="col">累計個人賞金</th></tr></thead><tbody>${points.map(p=>`<tr><th scope="row">${escape(friendlyDate(p.date))}</th><td>$${format(p.total)}</td></tr>`).join('')}</tbody></table></div></details>`:'<p class="journey-empty">日付が確認できる掲載記録はありません。</p>'}<p class="journey-chart-note">確認済みの個人分のみ。予選VR・スキン・未確認賞金は加算しません。表示モードを切り替えてもグラフの対象は変わりません。${undatedCents?` 日付未確認の$${format(undatedCents/100)}はグラフに含めていません。`:''}</p></section>`;
    }
    function journeyRecord(row,name){
      const e=row.record,date=journeyDate(e),t=classifyTournamentRecord(e),source=safeUrl(e.source);
      const partners=names(e).filter(n=>n!==name),skin=['コスメ大会','スキン大会'].includes(e.kind);
      const prize=row.cash>0?`$${format(row.cash)}`:e.prize===0?'$0':'未確認';
      const prizeNote=row.cash>0?'確認済み個人分':skin?'スキン報酬・現金加算なし':e.kind==='予選'?'予選・現金加算なし':e.prize===0?'現金賞金なし':'個人現金賞金は未確認';
      return `<li class="journey-entry${row.cash>0?' is-prize-win':''}${skin?' is-cosmetic':''}" data-region="${escape(e.region)}" data-journey-record="${escape(e.id)}"><div class="journey-date">${date?`<time datetime="${escape(date)}">${escape(friendlyDate(date))}</time>`:'日付未確認'}${regionPill(regions.includes(e.region)?e.region:'未確認')}${seasonStamp(e)}</div><article class="journey-card"><div class="journey-record-top"><span class="journey-stage">${escape(displayStage(e)||'区分未確認')}</span>${skin?'<span class="journey-cosmetic">スキン大会 · 現金とは別</span>':''}<span class="journey-verification">${escape(verificationLabel(e))}</span></div><h3><a href="${escape(tournamentHref(t.id))}" data-open-tournament="${escape(t.id)}">${escape(e.event||'大会名未確認')} <span aria-hidden="true">↗</span></a></h3><p class="journey-round">${escape(touchDisplayRound(e)||'ラウンド未確認')}</p>${tournamentTags(e,true)}${row.reasons.length?`<ul class="journey-milestones" aria-label="掲載記録のハイライト">${row.reasons.map(reason=>`<li>${escape(reason)}</li>`).join('')}</ul>`:''}<dl class="journey-metrics"><div><dt>順位</dt><dd data-journey-metric="rank">${journeyMetric(e.rank,true)}</dd></div><div><dt>PTS</dt><dd data-journey-metric="points">${journeyMetric(e.points)}</dd></div><div><dt>KILLS</dt><dd data-journey-metric="kills">${journeyMetric(e.kills)}</dd></div><div><dt>VR</dt><dd data-journey-metric="vrs">${journeyMetric(e.vrs)}</dd></div><div class="journey-cash"><dt>個人賞金 / USD</dt><dd data-journey-metric="prize">${prize}</dd><small>${prizeNote}${partners.length&&typeof e.prize==='number'?` · チーム合計 $${format(e.prize)}${e.verified?'':'（未確認）'}`:''}</small></div></dl>${partners.length?`<p class="journey-partners">相方：${partners.map(n=>`<a href="${escape(profileHref(n))}" data-open-profile="${escape(n)}">${escape(n)}</a>`).join(' / ')}</p>`:''}<div class="journey-record-links">${source?`<a href="${escape(source)}" target="_blank" rel="noopener noreferrer">大会の出典を見る ↗</a>`:'出典URL未確認'}<a href="${escape(tournamentHref(t.id))}" data-open-tournament="${escape(t.id)}">大会別の戦績 →</a></div></article></li>`;
    }
    function journeyRows(info){return buildJourney(info.events,rawAll().filter(e=>names(e).includes(info.name)))}
    function journeySection(info){
      if(journeyState.name!==info.name)journeyState={name:info.name,mode:'highlights',limit:30};
      const rows=journeyRows(info);
      return `<section class="profile-journey" id="profile-journey" aria-labelledby="journey-title"><header class="journey-heading"><div><p class="profile-kicker">OVERSEAS JOURNEY</p><h2 id="journey-title" tabindex="-1">海外遠征<span>年表</span></h2><p>${escape(seasonScope())} · 古い順（過去 → 現在）</p></div><a href="#profile-history-title" data-journey-history class="journey-history-jump">全成績を見る ↓</a></header><p class="journey-disclaimer">この年表は主な実績または賞金獲得記録を表示します。全成績は下の「海外大会履歴」で確認できます。初賞金・初スキン報酬・賞金の節目は、全期間のサイト掲載記録上の出来事です。実際の初獲得や生涯記録を意味しません。同日の前後関係は未確認です。</p>${journeyChart(rows)}<div class="journey-controls" role="group" aria-label="年表の表示モード">${[['highlights','主な実績'],['prize','賞金獲得']].map(([mode,label])=>`<button type="button" id="journey-mode-${mode}" data-journey-mode="${mode}" aria-pressed="${journeyState.mode===mode}" aria-controls="journey-list">${label}</button>`).join('')}</div><p class="journey-comparison-note" id="journey-mode-note"></p><p id="journey-count" class="journey-count" aria-live="polite"></p><ol id="journey-list" class="journey-list" tabindex="-1"></ol><button id="journey-more" class="btn ghost journey-more" type="button" data-journey-more hidden>さらに30件表示</button></section>`;
    }
    function renderJourney(info=profileInfo(currentView.name)){
      if(!info||!$('#journey-list'))return;
      const rows=journeyRows(info).filter(row=>journeyState.mode==='prize'?row.cash>0:row.reasons.length>0),shown=rows.slice(0,journeyState.limit);
      const prizeMode=journeyState.mode==='prize';
      $('#journey-mode-note').textContent=prizeMode?`確認済みの個人賞金を獲得した全${format(rows.length)}戦績を古い順に表示します。未確認賞金・スキン報酬は含めません。日付未確認の記録は末尾に表示します。`:'初賞金・賞金決勝の総合TOP3・累計個人賞金の節目（$1,000・$5,000・$10,000など）・初スキン報酬を掲載します。節目は同日分をまとめ、日付不明の獲得がある場合は初獲得日や到達日を断定しません。VR・予選通過・Practice入賞だけでは掲載しません。';
      $('#journey-list').innerHTML=shown.length?shown.map(row=>journeyRecord(row,info.name)).join(''):'<li class="journey-empty">この期間に該当する'+(prizeMode?'確認済み賞金獲得記録':'主な実績')+'はありません。下の海外大会履歴では全成績を確認できます。</li>';
      $('#journey-count').textContent=`${format(rows.length)}件中 ${format(shown.length)}件を表示 · 古い順 · ${seasonScope()}`;
      $('#journey-more').hidden=shown.length>=rows.length;
      ['highlights','prize'].forEach(mode=>$('#journey-mode-'+mode)?.setAttribute('aria-pressed',String(mode===journeyState.mode)));
    }


    // A player's summary is derived from explicitly published records only.
    // Team eliminations and VRs are team totals, not individual attribution.
    function profileSnapshotSection(info){
      const verified=info.events.filter(record=>record.verified===true);
      const kills=verified.filter(record=>Number.isInteger(record.kills)&&record.kills>=0);
      const vrRows=verified.filter(record=>Number.isInteger(record.vrs)&&record.vrs>=0);
      const totalKills=kills.reduce((sum,record)=>sum+record.kills,0);
      const totalVR=vrRows.reduce((sum,record)=>sum+record.vrs,0);
      const finals=verified.filter(record=>['賞金決勝','Practice決勝','Performance決勝','決勝'].includes(record.kind)&&Number.isInteger(record.rank)&&record.rank>0);
      const skins=verified.filter(confirmedSkinReward);
      const teamKillRecords=kills.filter(record=>names(record).length>1).length;
      const teamVRRecords=vrRows.filter(record=>names(record).length>1).length;
      const score=(label,value,description,key)=>
        '<article class="profile-snapshot-stat" data-profile-snapshot="'+key+'"><h3>'+escape(label)+'</h3>'
        +'<strong>'+escape(value)+'</strong><p>'+escape(description)+'</p></article>';
      const metrics=[
        score('確認済み KILLS',kills.length?format(totalKills):'—',
          '数値確認 '+format(kills.length)+' / '+format(info.events.length)+'戦績'+(teamKillRecords?' · チーム戦のキルを含む':''),'kills'),
        score('確認済み VR',vrRows.length?format(totalVR):'—',
          '数値確認 '+format(vrRows.length)+' / '+format(info.events.length)+'戦績'+(teamVRRecords?' · チーム戦のVRを含む':''),'vrs'),
        score('順位確認済み決勝',format(finals.length),
          '賞金・Practice・Performance等の決勝を含む','finals'),
        score('スキン報酬獲得',format(skins.length),
          '確認済みの獲得表記がある記録のみ','skins')
      ];
      const modes=[
        {id:'battle-royale',name:'通常BR'},
        {id:'zero-build',name:'ゼロビルド'},
        {id:'reload',name:'リロード'},
        {id:'reload-zero-build',name:'リロード ZB'},
        {id:'arenas-boxfights',name:'Arenas Boxfights'},
        {id:'unknown',name:'形式未確認'}
      ];
      const counts=new Map(modes.map(mode=>[mode.id,0]));
      for(const record of info.events){
        const classified=classifyTournamentRecord(record);
        const mode=counts.has(classified.mode)?classified.mode:'unknown';
        counts.set(mode,counts.get(mode)+1);
      }
      const modeRows=modes.filter(mode=>counts.get(mode.id)>0);
      const modeMax=Math.max(0,...modeRows.map(mode=>counts.get(mode.id)));
      const modeHTML=modeRows.length?modeRows.map(mode=>{
        const count=counts.get(mode.id),percent=modeMax?count/modeMax*100:0;
        return '<li class="profile-mode-row" data-profile-mode="'+escape(mode.id)+'"><span>'+escape(mode.name)+'</span>'
          +'<span class="profile-mode-track" aria-hidden="true"><span style="width:'+percent+'%"></span></span>'
          +'<strong>'+format(count)+'件</strong></li>';
      }).join(''):'<li class="profile-snapshot-empty">この期間の掲載戦績はまだありません</li>';
      const teammates=new Map();
      for(const record of info.events){
        const members=names(record);
        if(members.length<2||!members.includes(info.name))continue;
        for(const other of new Set(members.filter(member=>member!==info.name))){
          teammates.set(other,(teammates.get(other)||0)+1);
        }
      }
      const partners=[...teammates].map(([name,count])=>({name,count}))
        .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ja'));
      const partnerHTML=partners.length?partners.slice(0,3).map(partner=>
        '<li class="profile-partner-row"><a href="'+escape(profileHref(partner.name))+'" data-open-profile="'+escape(partner.name)+'">'+escape(partner.name)+'</a>'
        +'<span>'+format(partner.count)+'件</span></li>'
      ).join(''):'<li class="profile-snapshot-empty">この期間に掲載されたチーム戦の相方はいません</li>';
      return '<section class="profile-snapshot" aria-labelledby="profile-snapshot-title">'
        +'<div class="profile-snapshot-heading"><h2 id="profile-snapshot-title">海外遠征<span>スタッツ</span></h2>'
        +'<p>'+escape(seasonScope())+' · 掲載済み戦績から集計</p></div>'
        +'<div class="profile-snapshot-stats">'+metrics.join('')+'</div>'
        +'<div class="profile-snapshot-details"><div class="profile-snapshot-panel" data-profile-modes>'
        +'<h3>大会形式別の掲載戦績</h3><ul class="profile-mode-list">'+modeHTML+'</ul>'
        +'<p class="profile-snapshot-note">大会開催形式が確認できない戦績は「形式未確認」に分類。順位や賞金の優劣ではなく、掲載された戦績の件数です。</p></div>'
        +'<div class="profile-snapshot-panel" data-profile-partners><h3>チーム戦で組んだ相方 <small>上位3名</small></h3>'
        +'<ul class="profile-partner-list">'+partnerHTML+'</ul>'
        +'<p class="profile-snapshot-note">同じチームとして掲載された戦績の件数で、固定デュオや所属を意味しません。別名義からの推測統合は行いません。</p></div></div>'
        +'<p class="profile-snapshot-note">※ 確認済みKILLS・VRはチーム戦の数値を含むため、個人が単独で記録した合計とは限りません。未確認値は0として加算していません。</p></section>';
    }

    function profileBestCard(label,record,field){
      return `<article class="profile-stat"><h2>${escape(label)}</h2><div class="profile-stat-value${record?'':' is-empty'}" data-profile="${field}">${record?escape(rankLabel(record)):'未登録'}</div><p class="profile-stat-context">${record?`<span class="profile-best-context">${escape(record.event)}</span>${escape(record.region)} · ${escape(friendlyDate(record.date))}<br>${escape(record.kind||'未分類')}`:'順位が確認できる戦績は未登録'}</p></article>`;
    }
    function profileRegionChart(info,metric){
      const count=metric==='count';
      const maximum=Math.max(0,...info.regionStats.map(r=>r[metric]));
      const rows=info.regionStats.map(r=>{
        const value=r[metric];
        const width=maximum?Math.max(0,Math.min(100,value/maximum*100)):0;
        return `<li class="profile-chart-row${value?'':' is-zero'}" data-region="${escape(r.region)}" data-profile-region="${escape(r.region)}"><span class="profile-chart-region">${escape(r.region)}</span><span class="profile-chart-track" aria-hidden="true"><span class="profile-chart-bar" style="width:${width}%"></span></span><span class="profile-chart-number" data-region-stat="${metric}">${count?`${format(value)}件`:`$${format(value)}`}</span></li>`;
      }).join('');
      return `<section class="profile-chart" aria-label="${count?'地域別の掲載戦績数':'地域別の確認済み個人賞金'}"><div class="profile-chart-heading"><h3>${count?'掲載戦績数':'確認済み個人賞金'}</h3><p>${escape(seasonLabel())} · ${count?'件数':'USD'} / 最大 ${count?`${format(maximum)}件`:`$${format(maximum)}`}</p></div><ul class="profile-chart-list">${rows}</ul><p class="profile-chart-hint">${count?'掲載されている海外大会の結果を地域別に集計。':'個人分が確認できた現金賞金のみを地域別に集計。'}</p></section>`;
    }
    function profileHistoryPrize(e){
      const amount=individualPrize(e);
      const duo=names(e).length>1;
      let value=amount?`$${format(amount)}`:e.prize===0?'$0':'—';
      let description=amount?'確認済み個人賞金':e.prize===0?'賞金なし':typeof e.prize==='number'&&e.prize>0?(isPrizeWin(e)?'個人内訳未確認':'賞金未確認'):'賞金未設定';
      if(duo&&typeof e.prize==='number')description+=` / チーム合計 $${format(e.prize)}${e.verified===true?'':'（未確認）'}`;
      return `<strong data-profile-event="prize">${value}</strong><small>${escape(description)}</small>`;
    }
    function profileHistoryRow(e,name){
      const source=safeUrl(e.source);
      const partners=names(e).filter(n=>n!==name);
      const partnerLinks=partners.map(n=>`<a href="${escape(profileHref(n))}" data-open-profile="${escape(n)}">${escape(n)}</a>`).join(' / ');
      return `<article class="profile-history-row${individualPrize(e)>0?' is-prize-win':''}" data-result-id="${escape(e.id)}"><div class="profile-history-meta"><time datetime="${escape(e.date)}">${escape(friendlyDate(e.date))}</time>${seasonStamp(e)}${regionPill(e.region)}<span class="profile-history-stage">${escape(displayStage(e))}</span></div><h3 class="profile-history-event">${escape(e.event)}</h3><p class="profile-history-round">${escape(touchDisplayRound(e)||'大会ラウンド未登録')}</p>${tournamentTags(e)}${partners.length?`<p class="profile-history-partners">相方：${partnerLinks}</p>`:''}<dl class="profile-history-metrics"><div><dt>順位</dt><dd data-profile-event="rank"${Number.isInteger(e.rank)?'':' class="profile-metric-unknown"'}>${escape(rankLabel(e))}</dd></div><div><dt>PTS</dt><dd data-profile-event="points">${format(e.points)}</dd></div><div><dt>KILLS</dt><dd data-profile-event="kills">${format(e.kills)}</dd></div><div><dt>VR</dt><dd data-profile-event="vrs">${format(e.vrs)}</dd></div><div class="profile-history-prize"><dt>個人賞金 / USD</dt><dd>${profileHistoryPrize(e)}</dd></div></dl><p class="profile-history-source">${source?`<a href="${escape(source)}" target="_blank" rel="noopener noreferrer">大会の出典を見る ↗</a>`:'出典URL未登録'}</p>${archiveDetails(e)}</article>`;
    }
    const achievementsByPlayer=new Map();
    function achievementsForPlayer(name){
      if(!achievementsByPlayer.has(name))achievementsByPlayer.set(name,AsiaAchievements.calculate(lifetimePlayerIndex().byName.get(name)||[],name,{catalog:tournamentCatalog}));
      return achievementsByPlayer.get(name);
    }
    // Badges are lifetime achievements: changing the season never revokes earned titles.
    // Use the same immutable archive and exact player roster names as the profile.
    function profileAchievementsSection(info){
      const data=achievementsForPlayer(info.name),evolution=data.evolution;
      const featured=evolution.featured;
      const tier=featured?.current?.tier||'locked';
      const tracks=evolution.tracks.map(track=>{
        const stage=track.current;
        const stageTone=stage?.tier||'locked';
        const steps=track.milestones.map((milestone,index)=>
          '<li class="'+(index<track.level?'is-earned':index===track.level?'is-next':'')+'">'
          +'<span class="evo-step-dot" aria-hidden="true"></span>'
          +'<span>'+escape(milestone.tierLabel)+' · '+format(milestone.goal)+' '+escape(track.unit)+'</span>'
          +'<strong>'+escape(milestone.title)+'</strong></li>'
        ).join('');
        const next=track.next
          ?'<span class="evo-next-text">次の'+escape(track.next.tierLabel)+'まで <strong>あと '+format(track.remaining)+' '+escape(track.unit)+'</strong></span>'
          :'<span class="evo-next-text is-max">最高ランク達成！ 👑</span>';
        return '<article class="evo-card" data-evolution-track="'+escape(track.id)+'" data-evolution-tier="'+escape(stageTone)+'" data-evolution-level="'+track.level+'">'
          +'<div class="evo-card-head"><div class="evo-medal" aria-hidden="true"><span class="evo-medal-symbol">'+escape(track.icon)+'</span>'
          +(track.level?'<span class="evo-medal-stars">'+('✦'.repeat(Math.min(5,track.level)))+'</span>':'')
          +'</div><div class="evo-card-identity"><p class="evo-family">'+escape(track.label)+'</p>'
          +'<span class="evo-tier">'+escape(stage?.tierLabel||'未獲得')+'</span>'
          +'<h3>'+escape(stage?.title||'挑戦中')+'</h3></div></div>'
          +'<p class="evo-description">'+escape(track.description)+'</p>'
          +'<div class="evo-current"><strong>'+format(track.value)+'</strong><span>'+escape(track.unit)+'</span>'
          +'<small>LEVEL '+track.level+' / '+track.milestones.length+'</small></div>'
          +'<div class="evo-rank-steps" aria-label="到達ランク">'
          +track.milestones.map((milestone,index)=>'<span class="'+(index<track.level?'is-earned':'')+'" title="'+escape(milestone.tierLabel)+'"></span>').join('')
          +'</div><div class="evo-next">'+next+'</div>'
          +'<div class="evo-bar" role="progressbar" aria-label="'+escape(track.label)+'の次ランクへの進捗" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+track.percent+'"><span style="width:'+track.percent+'%"></span></div>'
          +'<details class="evo-level-details"><summary>ランクの達成条件を見る</summary><ol>'+steps+'</ol></details></article>';
      }).join('');
      const specials=data.special,secret=data.secret;
      const specialGrowthMarkup=badge=>{
        if(!badge.growth)return '';
        const progress=badge.growth;
        const tierName=(badge.region||badge.id==='solo-kill-mastery')&&progress.level?AsiaAchievements.EVOLUTION_TIERS[progress.level-1]?.display:'';
        return '<div class="special-evolution" data-special-growth="'+escape(badge.id)+'" data-special-growth-level="'+progress.level+'">'
          +'<div class="special-evo-status"><span>'+escape(tierName||'達成段階')+'</span>'
          +'<strong>'+format(badge.progress)+' / '+format(badge.goal)+' '+escape(badge.unit)+'</strong></div>'
          +'<div class="special-evo-meter" role="progressbar" aria-label="'+escape(badge.title)+'の次ランクへの進捗" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+progress.percent+'">'
          +'<span style="width:'+progress.percent+'%"></span></div>'
          +'<p class="special-evo-next">'+(progress.next?'次の「'+escape(progress.next.title)+'」まで <strong>あと '+format(progress.remaining)+' '+escape(badge.unit)+'</strong>':'最高ランク達成！ 👑')+'</p>'
          +'<div class="special-evo-stages" aria-label="ランク達成条件">'
          +progress.stages.map((stage,i)=>'<span class="'+(i<progress.level?'is-earned':'')+'" title="'+escape(stage.title+'：'+format(stage.goal)+badge.unit)+'">'+escape(stage.title)+'</span>').join('')+'</div>'
          +'</div>';
      };
      const earnedSpecial=specials.unlocked.map(badge=>{
        const support=badge.evidence.map(row=>
          '<li data-special-evidence-id="'+escape(row.id)+'"><span>'+escape(row.date)+' · '+escape(row.region)+'</span> '+escape(row.event)
          +' <small>('+escape(row.kind)+')</small>'+(row.teamFormat?'<small class="special-format-proof"> · '+escape(AsiaAchievements.TEAM_FORMAT_LABELS[row.teamFormat]||row.teamFormat)+'</small>':'')+(row.killThreshold?'<small class="special-kill-proof"> · '+escape(({solo:'ソロ',duo:'デュオ',trio:'トリオ'})[row.killFormat]||'形式未確認')+' '+format(row.kills)+'K / 基準'+format(row.killThreshold)+'K</small>':'')
          +(badge.id==='solo-kill-mastery'?'<small class="special-kill-proof"> · ソロ '+format(row.kills)+'K</small>':'')
          +(badge.id==='final-kill-tyrant'?'<small class="special-kill-proof"> · ソロ決勝 '+format(row.kills)+'K</small>':'')
          +(badge.id==='cash-windfall'?'<small class="special-cash-proof"> · 個人賞金 $'+format(row.personalCash)+'</small>':'')+'</li>'
        ).join('');
        return '<article class="special-achievement" data-special-id="'+escape(badge.id)+'" data-special-rarity="'+escape(badge.rarity)+'" data-special-growth-level="'+(badge.growth?.level||0)+'" data-special-evolution-tier="'+escape((badge.region||badge.id==='solo-kill-mastery')&&badge.growth?.level?AsiaAchievements.EVOLUTION_TIERS[badge.growth.level-1].id:'none')+'" data-special-unlocked="true">'
          +'<div class="special-achievement-top"><span class="special-achievement-icon" aria-hidden="true">'+escape(badge.icon)+'</span>'
          +'<div class="special-achievement-ident"><span class="special-achievement-rarity">'+escape(badge.rarityLabel)+'</span>'
          +'<h4>'+escape(badge.title)+'</h4></div></div><p>'+escape(badge.description)+'</p>'
          +specialGrowthMarkup(badge)
          +'<details class="special-achievement-proof"><summary>達成した記録を見る</summary><ul>'+support+'</ul>'
          +'<small>'+(badge.id==='solo-kill-mastery'?'確認済みソロKILLSの全期間累計（根拠はキル上位3件を表示）':'掲載済み戦績から抽出')+' · '+format(badge.progress)+' / '+format(badge.goal)+' '+escape(badge.unit)+'</small></details></article>';
      }).join('');
      const missingSpecial=specials.locked.map(badge=>
        '<li class="special-locked-item" data-special-id="'+escape(badge.id)+'" data-special-rarity="'+escape(badge.rarity)+'" data-special-growth-level="'+(badge.growth?.level||0)+'" data-special-unlocked="false">'
        +'<span class="special-locked-icon" aria-hidden="true">'+escape(badge.icon)+'</span><div>'
        +'<strong>'+escape(badge.title)+'</strong><span class="special-locked-rarity">'+escape(badge.rarityLabel)+'</span>'
        +'<p>'+escape(badge.description)+'</p><small>'+format(Math.min(badge.progress,badge.goal))+' / '+format(badge.goal)+' '+escape(badge.unit)+'</small>'
        +(badge.growth?specialGrowthMarkup(badge):'')
        +'</div></li>'
      ).join('');
      const secretUnlocked=secret.unlocked.map(badge=>{
        const proof=badge.evidence.map(row=>'<li data-secret-evidence-id="'+escape(row.id)+'">'
          +'<span>'+escape(row.date)+' · '+escape(row.region)+'</span> '+escape(row.event)
          +'<small>('+escape(row.kind)+')</small>'
          +(row.kills!==undefined?'<small> · '+format(row.kills)+'K</small>':'')
          +(row.vrs!==undefined?'<small> · '+format(row.vrs)+'VR</small>':'')
          +(row.personalCash!==undefined?'<small> · 個人賞金 $'+format(row.personalCash)+'</small>':'')
          +'</li>').join('');
        return '<article class="secret-card secret-card-earned" data-secret-id="'+escape(badge.id)+'" data-secret-unlocked="true" data-secret-rarity="'+escape(badge.rarity)+'">'
          +'<div class="secret-card-top"><span class="secret-card-icon" aria-hidden="true">'+escape(badge.icon)+'</span>'
          +'<div><span class="secret-card-eyebrow">'+escape(badge.rarity==='legendary'?'LEGENDARY SECRET':'EPIC SECRET')+'</span>'
          +'<h4>'+escape(badge.title)+'</h4></div></div>'
          +'<p>'+escape(badge.description)+'</p>'
          +(badge.difficulty?'<span class="secret-difficulty">難易度 '+escape(badge.difficulty)+'</span>':'')
          +'<details class="secret-proof"><summary>解放した大会記録を見る</summary><ul>'+proof+'</ul></details>'
          +'</article>';
      }).join('');
      // Undiscovered names, IDs, conditions and progress are not rendered.
      // Two sealed awards have no locked placeholder at all.
      const secretLocked=secret.visibleLocked.map(badge=>
        '<li class="secret-card secret-card-locked" data-secret-locked="true">'
        +'<span class="secret-card-icon" aria-hidden="true">❔</span>'
        +'<div><span class="secret-card-eyebrow">SECRET ACHIEVEMENT</span>'
        +'<h4>？？？？？？</h4><p>ヒント：「'+escape(badge.hint)+'」</p>'
        +'<small>達成条件は非公開</small></div></li>'
      ).join('');
      const secretSection='<section class="secret-achievements" id="profile-secret-achievements" aria-labelledby="secret-achievements-title">'
        +'<div class="secret-header"><div><span class="achievement-eyebrow">SECRET ACHIEVEMENTS</span>'
        +'<h3 id="secret-achievements-title">秘密の<span>称号</span> 🔒</h3>'
        +'<p>手掛かりから謎を解き明かせ · 獲得すると称号と出典が公開</p></div>'
        +'<div class="secret-summary"><strong data-secret-count>'+format(secret.earned)+'</strong><span>発見済み</span></div></div>'
        +(secretUnlocked?'<div class="secret-earned-grid" aria-label="解放した隠し称号">'+secretUnlocked+'</div>':'')
        +(secretLocked?'<details class="secret-locked-details"><summary>未発見の手掛かりを見る</summary>'
          +'<ul class="secret-locked-grid">'+secretLocked+'</ul></details>':'')
        +'<p class="secret-note">※ 未解放の称号は名前・条件・レア度を公開しません。一部の完全シークレットは解放前には手掛かりも表示されません。日付・大会形式・個人賞金は確認済みの掲載データから判定します。</p>'
        +'</section>';
      return '<section class="achievement-section" id="profile-achievements" aria-labelledby="achievement-title">'
        +'<div class="achievement-heading"><div><span class="achievement-eyebrow">ASIA ON TOUR / EVOLVING BADGES</span>'
        +'<h2 id="achievement-title">進化する<span>実績バッジ</span></h2></div>'
        +'<p>全期間の確認済み戦績から自動進化 · '+format(evolution.tracks.length)+'系統</p></div>'
        +'<div class="achievement-featured" data-evolution-featured="'+escape(featured?.id||'none')+'" data-evolution-tier="'+escape(tier)+'">'
        +'<div class="achievement-featured-icon evo-medal" aria-hidden="true"><span class="evo-medal-symbol">'+escape(featured?.icon||'🔒')+'</span></div>'
        +'<div class="achievement-featured-copy"><span class="achievement-featured-label">MAIN TITLE · 最高到達ランクから選出</span>'
        +'<strong data-achievement-title>'+escape(featured?.current?.title||'挑戦中')+'</strong>'
        +'<small>'+escape(featured?featured.label+' · '+featured.current.tierLabel:'戦績が確認されるとバッジを獲得できるよ')+'</small></div></div>'
        +'<div class="achievement-progress"><span>獲得したランク</span><div class="achievement-progress-track" aria-hidden="true">'
        +'<span style="width:'+(evolution.totalStages?Math.round(evolution.earnedStages/evolution.totalStages*100):0)+'%"></span></div>'
        +'<strong data-achievement-count>'+format(evolution.earnedStages)+' / '+format(evolution.totalStages)+'</strong></div>'
        +'<div class="achievement-collection-body">'
        +'<div class="evo-grid" aria-label="進化バッジ一覧">'+tracks+'</div>'
        +'<section class="evo-special" id="profile-special-achievements" aria-labelledby="special-achievements-title">'
        +'<div class="special-header"><div><span class="achievement-eyebrow">SPECIAL ACHIEVEMENTS</span>'
        +'<h3 id="special-achievements-title">特別称号<span>コレクション</span></h3>'
        +'<p>珍記録・大会結果・海外挑戦の組み合わせで獲得</p></div>'
        +'<div class="special-summary"><strong data-special-count>'+format(specials.earned)+' / '+format(specials.total)+'</strong><span>獲得済み</span></div></div>'
        +'<div class="special-rarity-guide" aria-label="特別称号のレアリティ区分（凡例）"><strong class="special-rarity-label">レアリティ区分：</strong><span data-rarity="rare">RARE</span><span data-rarity="epic">EPIC</span><span data-rarity="legendary">LEGENDARY</span></div>'
        +'<div class="special-unlocked-grid" aria-label="獲得した特別称号">'
        +(earnedSpecial||'<p class="special-none">まだ獲得した特別称号はないよ · 新しい記録が掲載されると自動で判定されます</p>')
        +'</div>'
        +(missingSpecial?'<details class="special-locked-details"><summary>未獲得の特別称号 '+format(specials.locked.length)+'種類と達成条件を見る</summary>'
        +'<ul class="special-locked-list">'+missingSpecial+'</ul></details>':'')
        +'</section>'
        +secretSection
        +'<p class="achievement-policy-brief">ASIA ON TOUR独自の非公式実績 · 全期間の確認済み戦績のみで判定</p><details class="achievement-rules"><summary>称号の判定ルール・集計基準を見る</summary><p class="achievement-note">※ ASIA ON TOUR独自の非公式実績です。掲載された確認済み戦績のみで判定し、未確認や推測した別名義は加算しません。賞金は確認済みの個人現金受取額のみ。0・1キル称号はKILLSの数値が明記された場合だけです。KILLSとVRはチーム戦ではチーム合計、複数試合の大会戦績ではセッション合計であり、個人または1試合単位の達成とは限りません。スキンは獲得が明記された記録のみ。レア度はサイト独自の分類です。地域別スペシャリストと二刀流・三刀流・四刀流は全期間の掲載数／確認済み賞金獲得形式から自動進化します。ソロ累計キルの称号は、ソロ形式・本人のKILLSが確認できた戦績のみを対象とし、予選・決勝の掲載セッション合計を積み上げ、同一記録IDは重複計上しません。デュオ・トリオ・スクワッドのキル数は含めません。大会編成が不明な成績は形式数に含めません。追加の決勝・賞金・地域移動・Reload・Zero Build・FNCS称号も確認済みの掲載戦績から判定します。日付型称号は記録された開催日単位で集計し、同一大会の予選・決勝を別大会として二重に数えません。30日以内の賞金連鎖は両端の日付差30日以内、七日間の旅人は両端の日付差6日以内が条件です。シーズンを変えても全期間の実績が維持されます。</p></details></div></section>';
    }


    // Growth charts are all-time even when another season is selected, just
    // like the evolving titles. All values use the site's present calculation
    // rules and source-verified archive rather than estimated historic stats.

    // Playstyle is separate from AOT PR, achievements and financial records.
    // Use official published records plus the existing deduplicated Epic-ID participation bridge.
    const styleState={season:'all',team:'all',mode:'all',series:'all',region:'all'};
    let styleCompareTeam='solo',styleRowsCache=null;
    const styleAnalysisCache=new Map();
    const overallProfileCache=new WeakMap();
    function overallProfile(name){
      const rows=rawAll();
      if(!fullResults||!AsiaPlayerStyle.allTimeProfiles)return null;
      if(!overallProfileCache.has(rows))overallProfileCache.set(rows,AsiaPlayerStyle.allTimeProfiles(rows,{
        classify:classifyTournamentRecord,seasonOf:r=>recordSeason(r).id,individualPrize
      }));
      return overallProfileCache.get(rows).get(name)||null;
    }
    function styleInputRecords(){
      if(!styleRowsCache)styleRowsCache=mergeForPR(rawAll(),participationPRRows,'all').records;
      return styleRowsCache;
    }
    function styleReport(name,filters){
      const key=JSON.stringify([name,filters]);
      if(!styleAnalysisCache.has(key))styleAnalysisCache.set(key,AsiaPlayerStyle.analyze(styleInputRecords(),name,filters,{
        classify:classifyTournamentRecord,seasonOf:row=>recordSeason(row).id
      }));
      return styleAnalysisCache.get(key);
    }
    function styleChoices(key){
      return (tournamentAxes.find(axis=>axis.key===key)?.options||[])
        .filter(option=>option.id!=='unknown'&&option.id!=='all').map(option=>({id:option.id,label:option.label}));
    }
    function renderProfileStyle(name){
      const anchor=$('#profile-growth');
      if(!anchor||!window.AsiaPlayerStyle||!window.AsiaPlayerStyleView)return;
      const report=styleReport(name,styleState);
      const html=AsiaPlayerStyleView.profile(report,{
        overall:overallProfile(name),
        modes:styleChoices('mode'),series:styleChoices('series'),
        seasons:seasonOptions().filter(item=>item.id!=='unknown'&&item.id!=='all')
          .map(item=>({id:item.id,label:item.label}))
      });
      const old=$('#profile-style');
      const wasOpen=old?.querySelector('#profile-style-fold')?.open===true;
      if(old)old.outerHTML=html;
      else anchor.insertAdjacentHTML('afterend',html);
      // Filtering replaces the panel, but must not accidentally close it.
      if(wasOpen)$('#profile-style-fold').open=true;
    }
    function renderComparisonStyle(state=compareState){
      const host=$('#compare-report');
      if(!host||!window.AsiaPlayerStyle||!window.AsiaPlayerStyleView)return;
      const stateFilters=state||compareDefaults();
      const filters={season:selectedSeason,team:styleCompareTeam,mode:stateFilters.mode,
        series:stateFilters.series,region:stateFilters.region};
      const reports=stateFilters.players.map(name=>styleReport(name,filters));
      const html=AsiaPlayerStyleView.comparison(reports,{team:styleCompareTeam});
      const old=$('#compare-style');
      const wasOpen=old?.querySelector('#compare-style-fold')?.open===true;
      // Use a predictable id so subsequent filter changes replace only this panel.
      if(old)old.outerHTML=html.replace('class="compare-style"','class="compare-style" id="compare-style"');
      else host.insertAdjacentHTML('afterend',html.replace('class="compare-style"','class="compare-style" id="compare-style"'));
      if(wasOpen)$('#compare-style-fold').open=true;
    }

    const growthState={range:'all',grouping:'month',metric:'pr',mode:'cumulative',selectedKey:null};
    const growthCache=new Map();
    function growthReport(name,grouping=growthState.grouping){
      const key=name+'|'+grouping;
      if(!growthCache.has(key)){
        growthCache.set(key,AsiaGrowth.periods(mergeForPR(rawAll(),participationPRRows,'all').records,grouping,{
          player:name,season:recordSeason,cash:individualPrize,prizeFinalRank:confirmedPrizeFinalRank,
          prScore:rows=>AotPR.calculate(rows,{
            names,classify:classifyTournamentRecord,individualPrize
          }).byName.get(name)?.score||0
        }));
      }
      return growthCache.get(key);
    }
    const growthValue=(value,metric)=>metric==='pr'?prNumber(value):
      metric==='cash'?'$'+Number(value||0).toLocaleString('ja-JP',{maximumFractionDigits:2}):format(value);
    function profileGrowthSection(info){
      return '<section class="profile-growth" id="profile-growth" aria-labelledby="profile-growth-title">'
        +'<div class="growth-heading"><div><span class="growth-eyebrow">ASIA ON TOUR / PLAYER PROGRESSION</span>'
        +'<h2 id="profile-growth-title">海外遠征の<span>成長グラフ</span></h2>'
        +'<p>全期間の掲載済み戦績を月別・シーズン別に分析</p></div>'
        +'<span class="growth-live-mark" aria-hidden="true">📈</span></div>'
        +'<div id="growth-chart-content" aria-live="polite"></div></section>';
    }
    function renderProfileGrowth(name){
      const root=$('#growth-chart-content');
      if(!root)return;
      const previousChart=root.querySelector('.growth-chart-scroll'),previousPicker=root.querySelector('.growth-period-picker');
      const tableWasOpen=root.querySelector('.growth-data-details')?.open===true;
      const previousFocus=document.activeElement;
      const focusAttribute=['data-growth-range','data-growth-grouping','data-growth-mode','data-growth-metric','data-growth-point'].find(attr=>previousFocus?.hasAttribute?.(attr)&&root.contains?.(previousFocus));
      const focusValue=focusAttribute?previousFocus.getAttribute(focusAttribute):null;
      const report=growthReport(name),metric=AsiaGrowth.METRICS.find(x=>x.id===growthState.metric)||AsiaGrowth.METRICS[0];
      const series=AsiaGrowth.series(report,metric.id,growthState.mode);
      // Slice after computing lifetime cumulative values. Only the viewport changes.
      const range=series.length>6?growthState.range:'all';
      const points=range==='early'?series.slice(0,6):range==='recent'?series.slice(-6):series;
      const rangeControls=series.length<=6?'':'<div class="growth-control-group" role="group" aria-label="表示範囲">'+
        [['all','全期間'],['early','最初の6期間'],['recent','直近6期間']].map(([key,label])=>
          `<button type="button" data-growth-range="${key}" aria-pressed="${range===key}">${label}</button>`).join('')+'</div>';
      const controls='<div class="growth-controls">'
        +'<div class="growth-control-group" role="group" aria-label="集計単位">'
        +[['month','月別'],['season','シーズン別']].map(([id,label])=>'<button type="button" data-growth-grouping="'+id+'" aria-pressed="'+(growthState.grouping===id)+'">'+label+'</button>').join('')+'</div>'
        +'<div class="growth-control-group" role="group" aria-label="表示方法">'
        +[['cumulative','累計'],['period','期間別']].map(([id,label])=>'<button type="button" data-growth-mode="'+id+'" aria-pressed="'+(growthState.mode===id)+'">'+label+'</button>').join('')+'</div>'
        +'<div class="growth-control-group growth-metrics" role="group" aria-label="表示する成長指標">'
        +AsiaGrowth.METRICS.map(def=>'<button type="button" data-growth-metric="'+escape(def.id)+'" aria-pressed="'+(metric.id===def.id)+'">'+escape(def.label)+'</button>').join('')+'</div></div>';
      if(!points.length){
        root.innerHTML=controls+'<p class="growth-empty">この選手には、日付・シーズンを確認できる掲載戦績がまだありません。確認済み戦績が追加されると自動的にグラフへ反映されます。</p>';
        return;
      }
      const current=points.find(p=>p.key===growthState.selectedKey)||points.at(-1);
      const scale=AsiaGrowth.axisScale(points.map(point=>point.value),metric.id);
      const axisWidth=76,height=284,top=22,bottom=43,base=height-bottom;
      const width=Math.max(320,(root.clientWidth||640)-axisWidth-2,Math.min(9000,points.length*90+60));
      const left=44,right=44;
      const x=i=>points.length>1?left+(width-left-right)*i/(points.length-1):width/2;
      const y=value=>top+(base-top)*(1-value/scale.max);
      const coords=points.map((p,i)=>[Number(x(i).toFixed(2)),Number(y(p.value).toFixed(2))]);
      const poly=coords.map(([px,py],i)=>(i?'L':'M')+px+' '+py).join(' ');
      const area='M'+coords[0][0]+' '+base+' '+poly.replace(/^M/,'L')+' L'+coords.at(-1)[0]+' '+base+' Z';
      const activeIndex=points.indexOf(current);
      const axisTicks=scale.ticks.map(value=>'<line x1="0" y1="'+y(value)+'" x2="'+width+'" y2="'+y(value)+'" class="growth-gridline"/>').join('');
      const axisText=scale.ticks.map(value=>{
        const label=Number(value).toLocaleString('ja-JP',{maximumFractionDigits:metric.decimals});
        return '<text x="'+(axisWidth-9)+'" y="'+(y(value)+4)+'" text-anchor="end" class="growth-axis-value">'+escape(label)+'</text>';
      }).join('');
      const axisSvg='<svg class="growth-y-axis" width="'+axisWidth+'" height="'+height+'" viewBox="0 0 '+axisWidth+' '+height+'" role="img" aria-label="'+escape(metric.label+'（'+metric.unit+'）の縦軸：0〜'+scale.max)+'">'+axisText+'</svg>';
      const axisLabels=AsiaGrowth.axisLabelIndices(points.length).map(i=>{
        const anchor=points.length===1?'middle':i===0?'start':i===points.length-1?'end':'middle';
        return '<text x="'+x(i)+'" y="'+(height-15)+'" text-anchor="'+anchor+'" class="growth-axis-label">'+escape(points[i].label.split('（')[0])+'</text>';
      }).join('');
      const dots=coords.map(([px,py],i)=>'<circle cx="'+px+'" cy="'+py+'" r="'+(points[i].key===current.key?6:3.5)+'" class="'+(points[i].key===current.key?'growth-dot is-selected':'growth-dot')+'"/>').join('');
      const activeX=x(activeIndex),activeY=y(current.value);
      // Non-overlapping pointer targets; period buttons provide the same keyboard operation.
      const hitTargets=points.map((p,i)=>{
        const from=i===0?0:(x(i-1)+x(i))/2,to=i===points.length-1?width:(x(i)+x(i+1))/2;
        return '<rect x="'+from+'" y="'+top+'" width="'+(to-from)+'" height="'+(base-top)+'" class="growth-hit" data-growth-point="'+escape(p.key)+'" aria-hidden="true"/>';
      }).join('');
      const svg='<svg class="growth-svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-labelledby="growth-svg-title growth-svg-desc">'
        +'<title id="growth-svg-title">'+escape(name)+' · '+escape(metric.label)+'の'+(growthState.mode==='cumulative'?'累計':'期間別')+'推移</title>'
        +'<desc id="growth-svg-desc">出典確認済みの掲載戦績を'+(growthState.grouping==='month'?'月別':'シーズン別')+'に集計した折れ線グラフ。下の期間ボタンから数値を確認できます。</desc>'
        +'<defs><linearGradient id="growth-area-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#83c7f3" stop-opacity=".34"/><stop offset="1" stop-color="#83c7f3" stop-opacity=".02"/></linearGradient></defs>'
        +axisTicks+axisLabels+'<path d="'+area+'" fill="url(#growth-area-fill)"/>'
        +(points.length>1?'<path d="'+poly+'" class="growth-trend-line"/>':'')
        +'<line x1="'+activeX+'" y1="'+top+'" x2="'+activeX+'" y2="'+base+'" class="growth-guide"/>'
        +dots+'<circle cx="'+activeX+'" cy="'+activeY+'" r="10" class="growth-dot-halo"/>'+hitTargets+'</svg>';
      const values=points.map(point=>'<button type="button" class="growth-period-button" data-growth-point="'+escape(point.key)+'" aria-pressed="'+(point.key===current.key)+'">'
        +'<span>'+escape(point.label)+(point.key===current.key?' <span class="growth-selected-mark" aria-hidden="true">✓</span>':'')+'</span><strong>'+escape(growthValue(point.value,metric.id))+'</strong></button>').join('');
      const peak=points.reduce((best,p)=>(p.period[metric.id]>best.period[metric.id]?p:best),points[0]);
      const last=points.at(-1);
      const detail='<div class="growth-detail" aria-live="polite"><div><small>選択期間</small><strong>'+escape(current.label)+'</strong>'
        +'<span>掲載 '+format(current.records)+'件'+(!current.records?'（記録なし）':'')+'</span></div>'
        +'<div><small>'+(growthState.mode==='cumulative'?'その時点までの累計':'この期間の記録')+'</small><strong>'+escape(growthValue(current.value,metric.id))+'</strong>'
        +'<span>'+escape(metric.label)+'</span></div>'
        +'<div><small>表示範囲の最高記録</small><strong>'+escape(growthValue(peak.period[metric.id],metric.id))+'</strong>'
        +'<span>'+escape(peak.label)+'</span></div></div>';
      const table='<details class="growth-data-details"'+(tableWasOpen?' open':'')+'><summary><span>すべての期間の数値を表で見る</span><span class="growth-disclosure" aria-hidden="true"></span></summary>'
        +'<div class="growth-table-wrap"><table><thead><tr><th>期間</th><th>掲載数</th><th>'+escape(metric.label)+'（'+(growthState.mode==='cumulative'?'累計':'期間別')+'）</th></tr></thead><tbody>'
        +series.map(point=>'<tr><th>'+escape(point.label)+'</th><td>'+format(point.records)+'件</td><td>'+escape(growthValue(point.value,metric.id))+'</td></tr>').join('')
        +'</tbody></table></div></details>';
      root.innerHTML=controls+detail+rangeControls
        +'<div class="growth-chart-unit">'+escape(metric.label)+' <span>（'+escape(metric.unit)+'）</span></div>'
        +'<p class="growth-scroll-help">↔ グラフと期間ボタンは横にスクロールできます。縦軸は表示範囲に合わせて調整します。</p>'
        +'<div class="growth-chart-frame">'+axisSvg+'<div class="growth-chart-scroll" tabindex="0" aria-label="期間推移のグラフ。横スクロールできます">'+svg+'</div></div>'
        +'<div class="growth-period-picker" role="group" aria-label="数値を確認する期間">'+values+'</div>'
        +table
        +'<p class="growth-footnote">※ グラフは選択中のシーズンに関係なく全期間の確認済み掲載戦績から計算します。未掲載の月は「掲載0件」であり大会への不参加を意味しません。AOT PRは現行の計算式を過去の掲載記録へ適用した参考推移であり、当時の公式PRや順位ではありません。賞金は確認済みの個人現金額のみ。決勝出場は順位が確認済みの決勝（Practice等を含む）、決勝TOP3は確認済みの賞金決勝のみ。シーズン未確認の戦績はシーズン別グラフには含めません。</p>';
      // Reveal only within horizontal containers: never scroll the page vertically.
      const chart=root.querySelector('.growth-chart-scroll'),picker=root.querySelector('.growth-period-picker');
      if(chart){
        chart.scrollLeft=previousChart?.scrollLeft||0;
        if(activeX+48>chart.scrollLeft+chart.clientWidth)chart.scrollLeft=activeX+48-chart.clientWidth;
        else if(activeX-48<chart.scrollLeft)chart.scrollLeft=Math.max(0,activeX-48);
      }
      if(picker){
        picker.scrollLeft=previousPicker?.scrollLeft||0;
        const selected=picker.querySelector('[aria-pressed="true"]');
        if(selected){
          const outer=picker.getBoundingClientRect(),inner=selected.getBoundingClientRect();
          if(inner.right>outer.right-4)picker.scrollLeft+=inner.right-outer.right+4;
          else if(inner.left<outer.left+4)picker.scrollLeft-=outer.left-inner.left+4;
        }
      }
      if(focusAttribute){
        const replacement=Array.from(root.querySelectorAll('button['+focusAttribute+']')).find(el=>el.getAttribute(focusAttribute)===focusValue);
        replacement?.focus({preventScroll:true});
      }
    }

    function renderProfile(name){
      const info=profileInfo(name);
      if(!info){
        $('#profile-content').innerHTML='<div class="profile-toolbar"><button class="btn sm ghost" id="profile-back" data-profile-back type="button">← 戻る</button></div><div class="profile-empty"><h2>選手プロフィールが見つかりません</h2><p>掲載されている選手名からプロフィールを開いてください。</p></div>';
        return false;
      }
      const shareUrl=new URL(profileHref(info.name),window.location.href).href;
      const aliases=info.aliases.length?info.aliases.map(alias=>`<span class="profile-alias">${escape(alias)}</span>`).join(''):'確認済み別名義は未登録';
      const visited=info.regionStats.filter(r=>r.count>0).map(r=>regionPill(r.region)).join('');
      const links=info.links.filter(link=>safeUrl(link.url));
      const external=links.length?`<details class="profile-external"><summary>確認済み外部プロフィール · ${format(links.length)}件</summary><ul class="profile-external-links">${links.map(link=>`<li><a href="${escape(safeUrl(link.url))}" target="_blank" rel="noopener noreferrer">${escape(link.name)} ↗</a><span>${escape(link.url)}</span></li>`).join('')}</ul></details>`:'';
      $('#profile-content').innerHTML=`<div class="profile-toolbar"><button class="btn sm ghost" id="profile-back" data-profile-back type="button">← 戻る</button><button type="button" class="profile-compare-action" data-compare-profile="${escape(info.name)}">⚔️ 他の選手と比較</button><button type="button" class="profile-compare-action" data-style-jump>🎯 プレイスタイルへ</button><a href="#journey-title" data-journey-jump>海外遠征年表へ ↓</a><a id="profile-share" href="${escape(shareUrl)}" title="このURLをコピーして共有できます">プロフィールのURL ↗</a></div><header class="profile-hero"><div><p class="profile-kicker">PLAYER PROFILE / ASIA OVERSEAS</p><div class="profile-identity"><div class="profile-avatar" aria-hidden="true">${escape(info.initials)}</div><div class="profile-identity-copy"><h1 class="profile-name" id="profile-title" tabindex="-1" data-profile="name">${escape(currentLabel(info.name))}</h1>${nameTimeline(info.name)}<p class="profile-alias-heading">確認済みの別名義</p><div class="profile-aliases" data-profile="aliases">${aliases}</div></div></div>${info.desc?`<p class="profile-description">${candidates.some(c=>c.name===info.name)?'<span class="season-biography-note">過去の紹介（CH7 S4当時）</span>':''}${escape(info.desc)}</p>`:''}${external}</div><div class="profile-prize-total"><p class="profile-total-label">${escape(seasonPrizeLabel())}</p><div class="profile-total-value"><span data-profile="total">$${format(info.total)}</span><small>USD</small></div><p class="profile-total-hint">${escape(seasonScope())}の個人賞金累計<br>デュオは確認済みの個人分のみ集計<span class="profile-lifetime" ${selectedSeason==='all'?'hidden':''}>全期間の確認済み個人賞金 <b data-profile="lifetime-total">$${format(info.lifetimeTotal)}</b></span></p></div></header><div class="profile-stats"><article class="profile-stat"><h2>賞金獲得記録</h2><div class="profile-stat-value"><span data-profile="prize-events">${format(info.prizeEvents)}</span><small>件</small></div><p class="profile-stat-context">個人賞金の獲得を確認した記録</p></article><article class="profile-stat"><h2>掲載されている海外戦績</h2><div class="profile-stat-value"><span data-profile="events">${format(info.events.length)}</span><small>件</small></div><p class="profile-stat-context">予選・決勝を含む全掲載記録</p></article>${profileBestCard('予選の最高順位',info.bestQualifying,'best-qualifying')}${profileBestCard('決勝の最高順位',info.bestFinal,'best-final')}</div>${profileAchievementsSection(info)}${profileGrowthSection(info)}${profileSnapshotSection(info)}${journeySection(info)}<section aria-labelledby="profile-region-title"><div class="profile-region-heading"><div><h2 id="profile-region-title">地域別の<span>実績</span></h2><p>${visited?'戦績掲載地域':'海外大会の戦績はまだ掲載されていません'}</p></div><div class="profile-regions-visited" aria-label="海外挑戦地域">${visited}</div></div><div class="profile-region-charts">${profileRegionChart(info,'count')}${profileRegionChart(info,'prize')}</div></section><section aria-labelledby="profile-history-title"><div class="profile-history-heading"><div><h2 id="profile-history-title">海外大会<span>履歴</span></h2><p>${escape(seasonScope())} · 新しい順 · 賞金獲得記録は金色で表示</p></div><span class="profile-history-count">${format(info.events.length)}件</span></div><div class="profile-history">${info.events.length?info.events.map(e=>profileHistoryRow(e,info.name)).join(''):'<div class="profile-empty"><h3>海外大会の戦績はまだ未登録です</h3><p>選手名鑑には掲載されていますが、確認済みの海外大会記録はまだ掲載されていません。</p></div>'}</div></section>`;
      renderJourney(info);
      renderProfileAotPR(info.name);
      renderProfileGrowth(info.name);
      renderProfileStyle(info.name);
      window.AOTParticipation?.renderProfile(info.name);
      window.AsiaTeamChemistry?.mount($('#profile-content [data-profile-partners]'),{
        name:info.name,records:info.events,periodLabel:seasonScope(),classify:classifyTournamentRecord,
        sourceOf:tournamentSource,personalPrize:individualPrize,href:profileHref,
        isKnown:name=>candidateNames.has(name)||lifetimePlayerIndex().byName.has(name)
      });
      window.AsiaProfileLayout?.mount(info.name,seasonScope());
      window.AOTQuickFind?.decorateProfile(info.name);
      return true;
    }

    function renderEarner(p,index,compact=false){return `<a class="earner" href="${escape(profileHref(p.name))}" data-open-profile="${escape(p.name)}"><span class="position">#${p.rank??index+1}</span><span class="earner-name">${escape(currentLabel(p.name))}</span><strong class="amount">$${format(p.total)}</strong>${compact?'':`<span class="earner-events">賞金獲得 ${p.events}件 ↗</span>`}</a>`}
    let rankingFilters={...AsiaRankings.DEFAULT_FILTERS},rankingLimit=30;
    const rankingPlatformLabels={all:'総合', 'cross-platform':'クロスプラットフォーム',console:'コンソール',mobile:'モバイル',unknown:'機種未確認'};
    const rankingFilteredCache=new WeakMap();
    function filteredRanking(rows,filters){
      let cache=rankingFilteredCache.get(rows);
      if(!cache){cache=new Map();rankingFilteredCache.set(rows,cache)}
      const key=JSON.stringify(filters);
      if(cache.has(key))return cache.get(key);
      const report=AsiaRankings.buildRankings(rows,filters,{names,individualPrize,classifyTournamentRecord,confirmedPrizeFinalRank,confirmedSkinReward,series:rankingSeries().map(option=>option.id)});
      if(cache.size>=8)cache.delete(cache.keys().next().value);
      cache.set(key,report);return report;
    }
    function rankingSeries(){return tournamentAxes.find(axis=>axis.key==='series')?.options||[]}
    function sanitizeRankingFilters(filters={}){return AsiaRankings.sanitizeFilters(filters,{series:rankingSeries().map(option=>option.id)})}
    function rankingSearchHash(filters=rankingFilters){
      const values=sanitizeRankingFilters(filters),params=new URLSearchParams();
      for(const key of Object.keys(AsiaRankings.DEFAULT_FILTERS))if(values[key]!==AsiaRankings.DEFAULT_FILTERS[key])params.set(key,values[key]);
      return '#players'+(params.size?'?'+params.toString():'');
    }
    function rankingFinalLabel(kind){return kind==='決勝'?'その他の決勝（賞金区分未確認）':kind==='all'?'すべての掲載済み決勝':kind}
    function rankingDefinition(metric){
      return {
        prize:'確認済みの個人現金賞金だけを合計します。デュオは確認済みの個人配分を使い、予選・スキン報酬・未確認賞金は含めません。',
        prizeCount:'確認済みの個人現金賞金を獲得した掲載記録の件数です。デュオは各選手に1件、予選・スキン報酬・未確認賞金は対象外です。',
        finals:'確認済みで順位・ポイントなどの実戦績が掲載された決勝記録の件数です。予選通過や出場報告だけの記録は含めません。賞金・Practice・Performance・その他の決勝を区別して表示します。未収録の出場は含みません。',
        wins:'確認済みの賞金決勝で総合順位が1位の掲載記録です。試合単位のVR、予選・Practice・Performance・スキン大会の1位は含めません。',
        podiums:'確認済みの賞金決勝で総合順位が1〜3位の掲載記録です。順位未確認、予選・Practice・Performance・スキン大会の順位は含めません。',
        vrs:'確認済みの掲載戦績にあるVRの合計です。予選・決勝・スキン大会を含みます。デュオ等のVRはチームとしての獲得を各選手に付与しており、個人の単独勝利回数とは異なります。未確認のVRは合計せず、確認済み0VRと区別します。',
        regions:'選択期間・大会形式・シリーズに掲載記録がある開催地域の種類数です。同じ地域は何件あっても1地域として数えます。全地域を選択したときだけ利用できます。',
        skins:'確認済みのスキン報酬獲得が明記された掲載記録だけを数えます。参加や順位だけでは獲得を推測せず、現金賞金にも加算しません。'
      }[metric];
    }
    function rankingRow(player,metric){
      const amount=metric.id==='prize'?'$'+format(player.value):format(player.value)+' '+metric.unit;
      const facts=[];
      if(metric.id==='vrs'){
        facts.push(`確認済み ${format(player.knownRecords)}件`, `未確認 ${format(player.unknownRecords)}件（合計対象外）`);
        if(player.teamRecords)facts.push(`チーム戦 ${format(player.teamRecords)}件を含む`);
      }
      if(metric.id==='finals')facts.push(...AsiaRankings.FINAL_KINDS.filter(kind=>player.finalKinds[kind]>0).map(kind=>`${kind==='決勝'?'その他の決勝':kind} ${format(player.finalKinds[kind])}件`));
      if(metric.id==='regions')facts.push(player.regions.join(' / '));
      facts.push('掲載 '+format(player.sampleRecords)+'件・確認済み '+format(player.verifiedSamples)+'件');
      facts.push('試合数入力 '+format(player.matchSamples)+'/'+format(player.sampleRecords)+'件');
      return `<div role="listitem"><a class="earner" href="${escape(profileHref(player.name))}" data-open-profile="${escape(player.name)}" data-ranking-player="${escape(player.name)}" data-ranking-value="${escape(player.value)}" data-ranking-rank="${escape(player.rank)}" data-ranking-top="${player.rank<=3}"><span class="position" aria-label="${escape(player.rank)}位">#${format(player.rank)}</span><span class="earner-name">${escape(currentLabel(player.name))}</span><strong class="amount">${escape(amount)}</strong><span class="earner-events">${['prize','prizeCount'].includes(metric.id)?`賞金獲得 ${format(player.prizeEvents)}件`:`掲載 ${format(player.knownRecords)}件`} ↗</span>${facts.length?`<small class="ranking-row-note">${escape(facts.join(' · '))}</small>`:''}</a></div>`;
    }
    function renderRanking(){
      rankingFilters=sanitizeRankingFilters(rankingFilters);
      const report=Object.entries(AsiaRankings.DEFAULT_FILTERS).every(([key,value])=>rankingFilters[key]===value)
        &&seasonRankingsCache.has(selectedSeason)?seasonRankingsCache.get(selectedSeason):
        filteredRanking(all(),rankingFilters);
      const metric=AsiaRankings.METRICS.find(item=>item.id===rankingFilters.metric),shown=report.rows.slice(0,rankingLimit),unknown=report.unranked.slice(0,rankingLimit);
      const platformLabel=rankingPlatformLabels[rankingFilters.platform];
      $('#ranking-title').textContent=(rankingFilters.platform==='all'?'':platformLabel+'部門 · ')+metric.label+'ランキング';
      for(const button of document.querySelectorAll('[data-ranking-platform]'))button.setAttribute('aria-pressed',String(button.dataset.rankingPlatform===rankingFilters.platform));
      $('#ranking-season-description').textContent='掲載記録を条件別に集計 · 同値は同順位（1位・1位・3位）';
      $('#ranking-metric-title').textContent=metric.label;
      $('#ranking-metric').value=metric.id;$('#ranking-mode').value=rankingFilters.mode;
      $('#ranking-series').innerHTML='<option value="all">全シリーズ</option>'+rankingSeries().map(option=>`<option value="${escape(option.id)}"${option.id===rankingFilters.series?' selected':''}>${escape(option.label)}</option>`).join('');
      $('#ranking-series').value=rankingFilters.series;
      $('#ranking-final-kind').value=rankingFilters.finalKind;$('#ranking-final-field').hidden=metric.id!=='finals';
      $('#ranking-metric-regions').disabled=rankingFilters.region!=='all';$('#ranking-metric-regions').hidden=rankingFilters.region!=='all';
      for(const region of ['all',...regions])$('#ranking-region-'+region).setAttribute('aria-pressed',String(region===rankingFilters.region));
      const regionLabel=rankingFilters.region==='all'?'全地域（ALL）':rankingFilters.region;
      const modeLabel=rankingFilters.mode==='all'?'全形式':rankingFilters.mode==='battle-royale'?'通常バトルロイヤル':tournamentLabel('mode',rankingFilters.mode);
      const seriesLabel=rankingFilters.series==='all'?'全シリーズ':tournamentLabel('series',rankingFilters.series);
      $('#ranking-scope').textContent=`集計対象：${seasonScope()} · ${platformLabel} · ${regionLabel} · ${modeLabel} · ${seriesLabel}${metric.id==='finals'?' · '+rankingFinalLabel(rankingFilters.finalKind):''}`;
      $('#ranking-definition').textContent=rankingDefinition(metric.id);
      const q=report.quality;
      const fraction=(known,total)=>total?format(Math.round(known/total*1000)/10)+'%':'—';
      const qHost=$('#ranking-data-quality-body');
      if(qHost)qHost.innerHTML=
        '<div class="ranking-quality-grid">'
        +[['掲載戦績',format(q.records)+'件','選択期間・機種部門・地域・形式・シリーズと決勝区分に合致'],
          ['確認済みの掲載戦績',format(q.verified)+'件 / '+fraction(q.verified,q.records),'未確認・一部判明は加点条件とは別に区別'],
          ['順位の数値あり',format(q.ranked)+'件 / '+fraction(q.ranked,q.records),'確認済み・実数順位のみ'],
          ['試合数の記録あり',format(q.matches)+'件 / '+fraction(q.matches,q.records),'試合数が不明な記録は0試合と扱わない'],
          ['キル数の記録あり',format(q.kills)+'件 / '+fraction(q.kills,q.records),'チーム戦のキルはチーム記録'],
          ['VR数の記録あり',format(q.vrs)+'件 / '+fraction(q.vrs,q.records),'確認済み0VRと未確認を区別'],
          ['賞金入力・配分を判定可能',format(q.cashResolved)+' / '+format(q.cashCandidates)+'件','賞金対象となり得る区分内。支払い完了の証明ではない']
        ].map(([label,value,note])=>'<div class="ranking-quality-item"><small>'+escape(label)+'</small><strong>'+escape(value)+'</strong><span>'+escape(note)+'</span></div>').join('')
        +'</div><p class="ranking-quality-caveat">ここでの割合は、選択条件に一致する<strong>掲載済み戦績の入力充実度</strong>です。未発見・未掲載の大会を含む全大会の網羅率、選手の実力、賞金の支払い完了率ではありません。賞金額は公式規則・掲載結果に基づき確認した個人分のみを集計します。</p>';
      $('#player-earnings-sum').textContent='$'+format(report.totalPrize);
      $('#ranking-count').textContent=`順位対象${format(report.rows.length)}名中 ${format(shown.length)}名を表示 · 集計対象の掲載戦績 ${format(report.recordCount)}件${report.unranked.length?' · VR未確認のみ '+format(report.unranked.length)+'名は順位なし':''}`;
      $('#player-earnings-leaders').innerHTML=shown.length?shown.map(player=>rankingRow(player,metric)).join(''):report.unranked.length?'<div class="empty" role="listitem"><b>VRを確認できる掲載記録はありません</b><p>未確認の選手は下の一覧に、順位なしで表示しています。</p></div>':'<div class="empty" role="listitem"><b>この条件に一致する掲載実績はありません</b><p>機種部門・地域・大会形式・集計期間を変更して確認できます。</p></div>';
      $('#ranking-unknown').hidden=!report.unranked.length;
      $('#ranking-unknown').innerHTML=report.unranked.length?`<summary>VR未確認のみの選手 ${format(report.unranked.length)}名（順位なし）</summary><p>確認できるVR値がないため、0VRとは表示していません。</p><ul>${unknown.map(player=>`<li><a href="${escape(profileHref(player.name))}" data-open-profile="${escape(player.name)}" data-ranking-unknown-player="${escape(player.name)}">${escape(currentLabel(player.name))}</a> · VR未確認 ${format(player.unknownRecords)}件</li>`).join('')}</ul>${unknown.length<report.unranked.length?'<p>さらに表示ボタンで続きを表示できます。</p>':''}`:'';
      $('#ranking-more').hidden=shown.length>=report.rows.length&&unknown.length>=report.unranked.length;
      $('#ranking-integrity').hidden=!report.duplicateCount;
      $('#ranking-integrity').textContent=report.duplicateCount?`選択シーズン全体で重複する ${format(report.duplicateCount)}件を集計対象から除外しました。${report.conflictingDuplicateCount?'内容が一致しない重複IDの記録は、対応確認までいずれも加算していません。':''}`:'';
    }
    function updateRankingFilter(key,value){
      rankingFilters=sanitizeRankingFilters({...rankingFilters,[key]:value});rankingLimit=30;
      renderRanking();
      window.history.replaceState({aot:true,depth:routeDepth,view:captureView()},'',rankingSearchHash());routedHash=window.location.hash;
    }
    // AOT PR v1.4: scoring is isolated in aot-pr.js and never mutates JSON.
    let aotPrRegion='all';
    let aotEfficiencyMetric='averagePR',aotEfficiencyMinimum=5;
    const prNumber=n=>Number(n||0).toLocaleString('ja-JP',{minimumFractionDigits:1,maximumFractionDigits:1});
    // The loaded data is read-only; reuse reports while browsing this season.
    let aotPrReportSeason=null;
    const aotPrReports=new Map();
    let participationPRRows=window.AOTParticipation?null:[];
    const confirmedPRPlayers=new Set(candidates.map(p=>p.name));
    let displayRowsCache=new WeakMap();
    // Immutable published/archive arrays share the same merged PR input across
    // search, profiles and the home/PR views. Custom comparison subsets bypass it.
    let mergedPRCache=new WeakMap();
    function displayRows(){
      const published=all();
      if(displayRowsCache.has(published))return displayRowsCache.get(published);
      const merged=mergeForPR(published).records;
      const extra=merged.slice(published.length).map(row=>{
        const eligible=row.prEligiblePlayers||names(row);
        const team=names(row);
        return {...row,players:eligible,player:eligible.join(' / '),
          playerRaw:row.playerRaw||team.join(' / '),
          ...(eligible.length<team.length?{teamPlayers:team}:{}),
          kind:'参加確認',prize:null,
          note:[row.note||'順位表と本人Epic IDで出場を確認。',row.status==='通過圏外'?'通過圏外':'通過・報酬は未確認',eligible.length<team.length?'既掲載の相方は重複表示・集計対象外。チーム全員：'+team.join(' / '):''].filter(Boolean).join(' ')};
      });
      const result=extra.length?published.concat(extra):published;
      displayRowsCache.set(published,result);return result;
    }
    const displayStage=e=>qualifierParticipationDisplay(e)?.label||(e.participationOnly?(e.status==='通過圏外'?'参加確認（通過圏外）':'参加確認'):touchDisplayKind(e)||'未分類');
    function mergeForPR(published,participation=participationPRRows,filterSeason=selectedSeason){
      if(!participation?.length||typeof window.AotParticipationPR?.merge!=='function')return {records:published,creditedRows:0,creditedPlayers:0};
      const cacheable=participation===participationPRRows;
      let seasons=cacheable?mergedPRCache.get(published):null;
      if(seasons?.has(filterSeason))return seasons.get(filterSeason);
      const source=filterSeason==='all'?participation:participation.filter(row=>row.seasonId===filterSeason);
      const merged=window.AotParticipationPR.merge(published,source,{
        classify:classifyTournamentRecord,sessionKey:AotPR.sessionKey,knownPlayers:confirmedPRPlayers
      });
      if(cacheable){
        if(!seasons){seasons=new Map();mergedPRCache.set(published,seasons)}
        seasons.set(filterSeason,merged);
      }
      return merged;
    }
    function prReport(region='all'){
      if(aotPrReportSeason!==selectedSeason){aotPrReports.clear();aotPrReportSeason=selectedSeason;}
      if(!aotPrReports.has(region))aotPrReports.set(region,AotPR.calculate(mergeForPR(all()).records,{region,names,classify:classifyTournamentRecord,individualPrize}));
      return aotPrReports.get(region);
    }
    function renderAotPR(){
      const target=$('#aot-pr-leaders');
      if(!target)return;
      const report=prReport(aotPrRegion);
      document.querySelectorAll('[data-aot-pr-region]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.aotPrRegion===aotPrRegion)));
      $('#aot-pr-status').textContent=`${seasonScope()} · ${aotPrRegion==='all'?'全地域':aotPrRegion} · PR集計対象 ${format(report.playerCount)}名 / ${format(report.recordCount)}戦績（出場アーカイブ ${format(report.archivedParticipationIncluded||0)}件 / 承認掲載の参加確認 ${format(report.publishedParticipationIncluded||0)}件） · 上位50名を表示`;
      target.innerHTML=report.ranked.length?report.ranked.slice(0,50).map(player=>`<li class="aot-pr-item" data-top="${player.rank<=3}"><span class="aot-pr-rank">#${format(player.rank)}</span><div><a class="aot-pr-name" href="${escape(profileHref(player.name))}" data-open-profile="${escape(player.name)}">${escape(currentLabel(player.name))}</a><span class="aot-pr-facts">参加 ${format(player.appearances)}枠 (${prNumber(player.attendance)}pt) · 順位 ${prNumber(player.placement)} · キル ${prNumber(player.eliminations)} · 出場記録から ${prNumber(player.participationScore||0)}（内数） · 予選突破 ${prNumber(player.qualificationBonus)} · 賞金ボーナス ${prNumber(player.bonus)}</span></div><span class="aot-pr-score">${prNumber(player.score)}<small>AOT PR</small></span></li>`).join(''):'<li class="aot-pr-item">この条件で加点できる確認済み戦績はありません</li>';
      renderEfficiency(report);
    }
    function efficiencyPercent(value){return Number.isFinite(value)?prNumber(value*100)+'%':'未集計'}
    function renderEfficiency(report){
      const panel=$('#aot-efficiency'),target=$('#aot-efficiency-leaders');
      if(!panel||!target)return;
      if(!panel.dataset.efficiencyBound){
        panel.dataset.efficiencyBound='true';
        panel.addEventListener('toggle',()=>{if(panel.open)renderEfficiency(prReport(aotPrRegion));else target.innerHTML='';});
      }
      document.querySelectorAll('[data-efficiency-metric]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.efficiencyMetric===aotEfficiencyMetric)));
      document.querySelectorAll('[data-efficiency-min]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.efficiencyMin)===aotEfficiencyMinimum)));
      if(!panel.open){target.innerHTML='';return;}
      const rate=aotEfficiencyMetric==='finalRate';
      const ranked=AotPR.rankEfficiency(report,aotEfficiencyMetric,aotEfficiencyMinimum);
      $('#aot-efficiency-status').textContent=`${seasonScope()} · ${aotPrRegion==='all'?'全地域':aotPrRegion} · ${format(ranked.length)}名 · 最低${aotEfficiencyMinimum}${rate?'結果判明枠':'遠征枠'} · 上位50名`;
      target.innerHTML=ranked.length?ranked.slice(0,50).map(p=>{
        const e=p.efficiency,q=e.qualification;
        const facts=rate?`突破 ${format(q.successes)} / 結果判明 ${format(q.known)}枠 · 敗退 ${format(q.failures)} · 不明 ${format(q.unknown)}`:
          `遠征 ${format(e.trips)}枠 · 累積PR ${prNumber(p.score)}pt · 決勝進出率 ${efficiencyPercent(q.rate)}（判明 ${format(q.known)}枠）`;
        return `<li class="aot-pr-item" data-top="${p.rank<=3}"><span class="aot-pr-rank">#${format(p.rank)}</span><div><a class="aot-pr-name" href="${escape(profileHref(p.name))}" data-open-profile="${escape(p.name)}">${escape(currentLabel(p.name))}</a><span class="aot-pr-facts">${escape(facts)}</span></div><span class="aot-pr-score">${rate?efficiencyPercent(p.value):prNumber(p.value)}<small>${rate?'決勝進出率':'pt / 遠征'}</small></span></li>`;
      }).join(''):'<li class="aot-pr-item">この条件の最低サンプル数を満たす選手はいません</li>';
    }
    function profileEfficiency(player){
      const e=player.efficiency,q=e.qualification;
      return `<div class="aot-efficiency-profile"><h3>AOT効率指数（参考）</h3><dl><div><dt>1遠征平均PR</dt><dd>${prNumber(e.averagePR)} pt</dd></div><div><dt>決勝進出率</dt><dd>${efficiencyPercent(q.rate)}</dd></div></dl><p class="aot-pr-method">遠征 ${format(e.trips)}枠 · 対象予選 ${format(q.attempts)}枠 · 突破 ${format(q.successes)} / 結果判明 ${format(q.known)}枠 · 敗退 ${format(q.failures)} · 不明 ${format(q.unknown)}。累積PRに追加しません。掲載・結果判明分のみの参考値。${e.trips<5||q.known<5?' サンプルが少ない指標は参考扱いです。':''}</p></div>`;
    }
    function renderProfileAotPR(name){
      const anchor=$('#profile-content [data-profile-panel="season"] .profile-snapshot')||$('#profile-content .profile-stats');
      if(!anchor)return;
      const report=prReport(),player=report.byName.get(name);
      if(!player){anchor.insertAdjacentHTML('afterend',`<section class="aot-pr-profile" aria-label="AOT PRの個人内訳"><h2>AOT PR · 未集計</h2><p class="aot-pr-method">${escape(seasonScope())}には、加点できる確認済み戦績がありません。大会分類などが未確認の記録は加点を保留しています。</p></section>`);return;}
      const rows=player.rows.map(row=>`<li><strong>+${prNumber(row.total)}pt</strong> ${escape(row.date)} · ${escape(row.region)} · ${escape(row.event)}<span>${escape(row.participationOnly?(row.participationStatus==='通過圏外'?'通過圏外（基本PRのみ）':'出場確認（基本PRのみ）'):row.kind)} · 参加 ${prNumber(row.attendance)} / 順位 ${prNumber(row.placement)} / キル ${prNumber(row.eliminations)}${row.bonus>0?` · 賞金ボーナス ${prNumber(row.bonus)}（${row.bonusMode==='vr'?`${row.bonusUnits}VR`:'賞金獲得1回'}）`:''}${row.qualificationBonus>0?` · 予選突破ボーナス ${prNumber(row.qualificationBonus)}（${row.qualificationEvidence==='official-cutoff'?'公式通過枠':row.qualificationEvidence==='verified-note'?'確認済み決勝進出記録':row.qualificationEvidence==='verified-screenshot'?'提供スクショ＋公式通過枠':row.qualificationEvidence==='verified-final'?'出典確認済み決勝進出':'予選突破明記'}）`:''}${row.rank===null?' · 順位未確認':''}${row.kills===null?' · キル未確認':''}${!row.modeKnown?' · 形式未確認・キル加点保留':''}${row.teamKnown===false?' · チーム形式未確認・キル加点保留':''}</span><span>適用倍率：大会 ×${row.eventMultiplier} / ラウンド ×${row.stageMultiplier}（順位・キルのみ） / 地域 ×${row.regionMultiplier}</span>${safeUrl(row.source)?`<a href="${escape(safeUrl(row.source))}" target="_blank" rel="noopener noreferrer">出典 ↗</a>`:''}</li>`).join('');
      anchor.insertAdjacentHTML('afterend',`<section class="aot-pr-profile" aria-label="AOT PRの個人内訳"><h2>AOT PR v${escape(AotPR.VERSION)} · ${prNumber(player.score)} pt（総合 #${format(player.rank)}）</h2><dl class="aot-pr-overview"><div><dt>参加ポイント</dt><dd>${prNumber(player.attendance)}</dd></div><div><dt>順位ポイント</dt><dd>${prNumber(player.placement)}</dd></div><div><dt>キルポイント</dt><dd>${prNumber(player.eliminations)}</dd></div><div><dt>出場記録からのPR（内数）</dt><dd>${prNumber(player.participationScore||0)}</dd></div><div><dt>予選突破ボーナス</dt><dd>${prNumber(player.qualificationBonus)}</dd></div><div><dt>賞金ボーナス</dt><dd>${prNumber(player.bonus)}</dd></div><div class="aot-pr-appearances"><dt>参加した開催枠</dt><dd>${format(player.appearances)}</dd></div></dl>${profileEfficiency(player)}<details class="aot-pr-breakdown"><summary>大会別のポイント内訳（${format(player.rows.length)}件）</summary><ol>${rows}</ol></details><details class="aot-pr-profile-rules"><summary>AOT PRの計算ルール</summary><p class="aot-pr-method">${escape(seasonScope())}の掲載済み・出典確認済み戦績から計算しています。参加点・順位点・キル点・予選突破・賞金ボーナスの5項目の合計が総PRです。出場記録からのPRはその内数で、再加算しません。参加点には大会・地域倍率、順位・キルには大会・ラウンド・地域倍率、突破・賞金ボーナスには地域倍率だけを適用します。公式の実力順位ではありません。確認済みの予選突破明記・公式の地域別通過枠・確認済み決勝進出記録に基づき、同じ選手・大会・開催枠につき1回だけ10pt×地域倍率を付与します。予選の掲載がなくても、当該大会の確定した決勝戦績が証拠となる場合があります。通過を確認できない場合は保留し、賞金ボーナスは別に計算します。本人IDが照合できる出場アーカイブは、重複のない開催枠で参加・順位・キルの基本PRのみ加点します。通過・賞金・称号ボーナスは付きません。大会の未掲載や情報未確認により、実際の活動を網羅するものではありません。</p></details></section>`);
    }
    function renderEarnings(){
      const summary=manifest.scopes[selectedSeason];const ranked=summary?.earners||prizeTotals();let position=0;
      const leaders=ranked.map((player,index)=>{if(!index||player.total!==ranked[index-1].total)position=index+1;return {...player,rank:position}});
      $('#home-earnings-sum').textContent='$'+format(summary?.prizeTotal??ranked.reduce((sum,player)=>sum+player.total,0));
      $('#home-earnings-leaders').innerHTML=leaders.length?leaders.slice(0,5).map((player,index)=>renderEarner(player,index,true)).join(''):'<div class="empty">賞金獲得の確定記録はまだないよ</div>';
      // Ranking is rendered only on demand when the rankings screen is opened.
    }

    const hasClaimedPrize=e=>typeof e.prize==='number'&&e.prize>0&&!e.verified;
    const stageLabel=e=>isPrizeWin(e)?'🏆 賞金獲得':hasClaimedPrize(e)?'賞金未確認':e.kind==='賞金決勝'?(e.prize===0?'決勝・賞金なし':'決勝・賞金未確認'):(displayStage(e)||'未分類');
    const winBadge=(e,compact=false)=>`<span class="win-badge${compact?' compact':''}${!isPrizeWin(e)?' pending':''}">${isPrizeWin(e)?'🏆 賞金獲得':'△ 賞金未確認'} <b>$${format(e.prize)}</b>${e.prizePerPlayer?' <small>（各$'+format(e.prizePerPlayer)+'）</small>':''}</span>`;
    const prizeCell=e=>isPrizeWin(e)?`<span class="prize-value">$${format(e.prize)}${e.prizePerPlayer?`<small>チーム合計 / 各$${format(e.prizePerPlayer)}</small>`:''}</span>`:hasClaimedPrize(e)?`<span class="win-badge pending">未検証 $${format(e.prize)}</span>`:e.prize===0?'<span class="prize-zero">$0 · 賞金なし</span>':'<span class="prize-zero">—</span>';

    const safeUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}};
    const friendlyDate=s=>s?String(s).replace(/-/g,'.'):'—';
    function regionPill(r){return `<span class="pill" data-region="${escape(r)}">🌐 ${escape(r)}</span>`}
    function resultCard(e){const v=verificationLabel(e);const src=safeUrl(e.source);const rankDigits=Number.isInteger(e.rank)?String(e.rank).length:0;const rankSizeClass=rankDigits>=5?' rank-five-digit':rankDigits>=4?' rank-four-digit':'';return `<article class="result-card${isPrizeWin(e)?' is-prize-win':''}"><div class="rank ${e.rank===1?'gold':e.rank<=3?'silver':''}${rankSizeClass}">${Number.isInteger(e.rank)?'<span class="hash">#</span>':''}${Number.isInteger(e.rank)?format(e.rank):'<span style="font-size:19px">'+(e.reported?'確認中':'通過')+'</span>'}</div><div class="result-content"><div class="result-title">${profileNameLinks(e)} <span style="color:#9fa7bf;font-weight:600;font-size:11px">/ ${escape(e.event)}</span></div>${isPrizeWin(e)||hasClaimedPrize(e)?`<div class="prize-ribbon">${winBadge(e,true)}</div>`:''}<div class="result-sub">${seasonStamp(e)} ${friendlyDate(e.date)} · ASIA → ${escape(e.region)} · ${escape(touchDisplayRound(e)||'大会結果')}</div><div class="result-meta">${regionPill(e.region)}<span class="pill">${escape(stageLabel(e))}</span><span class="pill ${e.partial?'orange':e.verified?'green':'orange'}">${e.reported?'△':e.partial?'△':e.verified?'✓':'✎'} ${v}</span><span class="pill">${format(e.kills)} KILLS</span><span class="pill">${format(e.vrs)} VR</span></div></div><div class="right-data"><div class="score">${format(e.points)} <small>PTS</small></div>${src?`<a class="external-link" href="${escape(src)}" target="_blank" rel="noopener noreferrer">出典を見る ↗</a>`:'<span class="fine">出典未登録</span>'}</div></article>`}


    // A registration date is recorded only when a GitHub addition is verified.
    let registrationLimit=20;
    const registrationCache=new WeakMap();
    function registeredRows(){
      const seasonRows=all();
      if(registrationCache.has(seasonRows))return registrationCache.get(seasonRows);
      const byId=new Map(seasonRows.map(record=>[record.id,record]));
      const inSeason=new Set(seasonRows.map(record=>record.id));
      const seen=new Set(),registered=[];
      for(const entry of updateEntries){
        if(entry.type!=='records'||!Array.isArray(entry.recordIds))continue;
        for(const id of entry.recordIds){
          if(seen.has(id))continue;
          seen.add(id);
          const record=byId.get(id);
          if(record&&inSeason.has(id))registered.push({record,registeredAt:entry.date});
        }
      }
      registrationCache.set(seasonRows,registered);
      return registered;
    }
    function registrationItem(item){
      return '<div class="registration-item" data-registration-id="'+escape(item.record.id)+'">'
        +'<p class="registration-meta"><span>NEW · 登録日 <time datetime="'+escape(item.registeredAt)+'">'+escape(friendlyDate(item.registeredAt))+'</time></span>'
        +'<span class="competition-date">大会開催日 <time datetime="'+escape(item.record.date)+'">'+escape(friendlyDate(item.record.date))+'</time></span></p>'
        +resultCard(item.record)+'</div>';
    }
    function updateRecordLinks(entry,byId){
      if(entry.type==='participation'){
        const teams=Array.isArray(entry.participantTeams)?entry.participantTeams:[];
        const month=/^\d{4}-\d{2}$/.test(entry.participationMonth||'')?entry.participationMonth:'';
        if(!month||!teams.length)return '';
        const links=teams.map(team=>{
          const first=team.split(' / ')[0];
          return '<li><a href="'+escape(profileHref(first))+'" data-open-profile="'+escape(first)+'">'+escape(team)+'</a> · 出場記録（通過圏外・報酬未確認は別判定）</li>';
        }).join('');
        return '<p>今回追加した'+format(teams.length)+'組の出場確認</p>'
          +'<p><a href="#results" data-unified-month="'+escape(month)+'">該当月の遠征結果を開く ↗</a></p>'
          +'<ul class="update-record-links">'+links+'</ul>';
      }
      const ids=Array.isArray(entry.recordIds)?entry.recordIds:[];
      if(!ids.length)return '';
      const records=ids.map(id=>byId.get(id)).filter(Boolean);
      return '<p>今回追加した'+format(records.length)+'件の戦績</p><ul class="update-record-links">'
        +records.map(record=>'<li><a href="'+escape(profileHref(names(record)[0]))+'" data-open-profile="'+escape(names(record)[0])+'">'
          +escape(record.player)+'</a> · '+escape(record.region)+' · '+escape(record.kind)+' · '+escape(rankLabel(record))+'</li>').join('')
        +'</ul>';
    }
    function updateEntryItem(entry,byId){
      const category=entry.type==='records'?'新着戦績':entry.type==='participation'?'出場確認':'サイト改善';
      return '<article class="update-entry" data-update-id="'+escape(entry.id)+'"><div>'
        +'<span class="update-entry-label">'+escape(category)+'</span><time datetime="'+escape(entry.date)+'">'+escape(friendlyDate(entry.date))+'</time></div>'
        +'<h3 class="update-entry-title">'+escape(entry.title)+'</h3>'
        +'<details><summary>変更内容と根拠</summary><p class="update-entry-description">'+escape(entry.description)+'</p>'
        +updateRecordLinks(entry,byId)+'</details></article>';
    }
    // The home page only needs four registrations and three update titles.
    // Build the potentially large detailed update feed when its page is opened.
    function renderHomeUpdatePreviews(records=registeredRows()){
      const empty='<div class="empty">登録日を確認できる新着戦績はまだありません。大会の開催日から推測して表示することはありません。</div>';
      $('#home-new-registrations').innerHTML=records.length?records.slice(0,4).map(registrationItem).join(''):empty;
      $('#home-update-preview').innerHTML=updateEntries.slice(0,3).map(entry=>'<div class="update-preview-line"><time datetime="'+escape(entry.date)+'">'+escape(friendlyDate(entry.date))+'</time><p>'+escape(entry.title)+'</p></div>').join('');
    }
    function renderUpdates(){
      const records=registeredRows(),byId=new Map(rawAll().map(record=>[record.id,record]));
      const empty='<div class="empty">登録日を確認できる新着戦績はまだありません。大会の開催日から推測して表示することはありません。</div>';
      renderHomeUpdatePreviews(records);
      $('#new-entries-list').innerHTML=records.length?records.slice(0,registrationLimit).map(registrationItem).join(''):empty;
      $('#registration-more').hidden=registrationLimit>=records.length;
      $('#new-registration-count').textContent='登録日を確認できた '+format(records.length)+'戦績 · '+seasonScope()+' · '+format(Math.min(registrationLimit,records.length))+'件表示';
      $('#updates-feed').innerHTML=updateEntries.length?updateEntries.map(entry=>updateEntryItem(entry,byId)).join(''):'<div class="empty">まだ更新履歴はありません</div>';
    }


    // Current-season highlights are derived from existing, verified records.
    function renderHomeShowcase(){
      const prize=prizeTotals()[0]||null;
      const pr=participationPRRows && prReport().ranked.find(player=>player.score>0)||null;
      const vr=filteredRanking(all(),sanitizeRankingFilters({metric:'vrs'})).rows.find(player=>player.value>0&&player.knownRecords>0)||null;
      const picks=[
        prize&&{id:'prize',label:'CONFIRMED EARNINGS LEADER',title:'確認済み個人賞金',name:prize.name,value:'$'+format(prize.total),note:'賞金獲得 '+format(prize.events)+'件 · デュオは個人分のみ'},
        !participationPRRows&&window.AOTParticipation?{id:'pending'}:pr&&{id:'pr',label:'AOT POWER RANKING',title:'独自PR・総合トップ',name:pr.name,value:prNumber(pr.score)+' pt',note:'総合 #'+format(pr.rank)+' · '+format(pr.appearances)+'開催枠 · 非公式'},
        vr&&{id:'vrs',label:'VERIFIED VICTORY ROYALES',title:'確認済み海外VR',name:vr.name,value:format(vr.value)+' VR',note:'数値確認 '+format(vr.knownRecords)+'戦績 · チーム戦を含む'}
      ].filter(Boolean);
      $('#home-showcase-players').innerHTML=picks.length?picks.map((p,i)=>p.id==='pending'
        ?'<div class="home-pick" role="status" id="home-pr-pending">'+(window.AOTParticipation.prFailed?'参加記録の取得に失敗しました。PRの確認には再読み込みが必要です。':'AOT PR · 参加記録を照合中…')+'</div>':
        '<a class="home-pick'+(!i?' is-lead':'')+'" data-home-feature="'+escape(p.id)+'" href="'+escape(profileHref(p.name))+'" data-open-profile="'+escape(p.name)+'">'
        +'<span class="home-pick-index">'+escape(p.label)+'</span><span class="home-pick-label">'+escape(p.title)+'</span>'
        +'<strong class="home-pick-name">'+escape(currentLabel(p.name))+'</strong><span class="home-pick-value">'+escape(p.value)+'</span>'
        +'<span class="home-pick-context">'+escape(p.note)+'</span><span class="home-pick-action">プロフィールを見る ↗</span></a>'
      ).join(''):'<div class="empty">この期間に注目選手として表示できる確認済み実績はまだありません。</div>';
    }
    function renderHomeRecords(){
      const rows=all(),used=new Set();
      const recent=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(a.id||'').localeCompare(String(b.id||''));
      const payout=rows.filter(r=>individualPrize(r)>0).sort((a,b)=>individualPrize(b)-individualPrize(a)||recent(a,b))[0];
      const highlights=[];
      if(payout){highlights.push({id:'payout',heading:'BIGGEST VERIFIED PAYOUT',label:'掲載内の最高個人賞金',value:'$'+format(individualPrize(payout)),row:payout});used.add(payout.id);}
      const podium=rows.filter(r=>{const rank=confirmedPrizeFinalRank(r);return rank!==null&&rank<=3;})
        .sort(recent).find(r=>!used.has(r.id));
      if(podium){highlights.push({id:'podium',heading:'PRIZE FINAL · TOP 3',label:'賞金決勝の総合TOP3',value:'#'+format(confirmedPrizeFinalRank(podium)),row:podium});used.add(podium.id);}
      const skin=rows.filter(confirmedSkinReward).sort(recent).find(r=>!used.has(r.id));
      if(skin)highlights.push({id:'skin',heading:'VERIFIED SKIN REWARD',label:'確認済みスキン報酬獲得',value:'SKIN',row:skin});
      $('#home-showcase-records').innerHTML=highlights.length?highlights.map(h=>{
        const e=h.row,t=classifyTournamentRecord(e),source=safeUrl(e.source);
        return '<article class="home-record" data-home-record="'+escape(h.id)+'" data-result-id="'+escape(e.id)+'">'
          +'<span class="home-record-label">'+escape(h.heading)+'</span><strong class="home-record-value">'+escape(h.value)+'</strong>'
          +'<p class="home-pick-label">'+escape(h.label)+'</p><h3><a href="'+escape(tournamentHref(t.id))+'" data-open-tournament="'+escape(t.id)+'">'+escape(e.event)+' ↗</a></h3>'
          +'<p class="home-record-detail">'+escape(friendlyDate(e.date))+' · '+escape(e.region)+' · '+escape(e.kind)+' · '+escape(rankLabel(e))+'</p>'
          +'<div class="home-record-people">'+[...new Set(names(e))].map(n=>'<a href="'+escape(profileHref(n))+'" data-open-profile="'+escape(n)+'">'+escape(n)+'</a>').join(' / ')+'</div>'
          +(source?'<a class="home-record-source" href="'+escape(source)+'" target="_blank" rel="noopener noreferrer">出典で確認 ↗</a>':'<span class="home-record-detail">出典URL未登録</span>')+'</article>';
      }).join(''):'<div class="empty">この期間に掲載できる確認済みの賞金・総合TOP3・スキン報酬記録はまだありません。</div>';
    }
    function renderHome(){const a=all(),summary=manifest.scopes[selectedSeason];$('#stat-results').textContent=summary?.count??a.length;$('#stat-players').textContent=summary?.players??new Set(a.flatMap(names)).size;$('#stat-regions').textContent=summary?.regions??new Set(a.map(e=>e.region)).size;$('#stat-top10').textContent=summary?.top10??a.filter(e=>e.rank<=10).length;const latest=a.slice().sort((x,y)=>y.date.localeCompare(x.date)).slice(0,3);$('#latest-results').innerHTML=latest.length?latest.map(resultCard).join(''):'<div class="empty">まだ戦績が登録されていないよ</div>';$('#region-breakdown').innerHTML=regions.map(r=>{const n=summary?.regionCounts?.[r]??a.filter(e=>e.region===r).length;const percent=(summary?.count??a.length)?(n/(summary?.count??a.length)*100):0;return `<div class="region-entry"><div class="reg-left"><div class="flag" data-region="${escape(r)}">${escape(r)}</div><div class="reg-details"><strong>${{ME:'中東',EU:'ヨーロッパ',NAC:'北米中部',NAE:'北米東部',NAW:'北米西部',OCE:'オセアニア',BR:'ブラジル'}[r]}</strong><small>${n?'登録あり':'未登録'}</small><div class="reg-bar"><span style="width:${percent}%"></span></div></div></div><span class="reg-count">${n}</span></div>`}).join('');renderHomeShowcase();renderHomeRecords()}
    function renderPlayerCard(p){const events=seasonPlayerIndex().byName.get(p.name)||[];const sum=playerPrizeTotal(p.name);const evolution=manifest.previews?.[p.name]||(fullResults?achievementsForPlayer(p.name).evolution:{earnedStages:0,totalStages:0});const featured=evolution.featured;return `<a class="player" href="${escape(profileHref(p.name))}" data-open-profile="${escape(p.name)}"><div class="player-top"><div class="avatar">${escape(p.initials)}</div><div><div class="player-name">${escape(currentLabel(p.name))}</div><div class="player-region">🌏 遠征関連選手 · ${events.length?'戦績掲載中':'海外結果を調査中'}</div></div></div><div class="player-blurb"><span class="season-biography-note">${candidateNames.has(p.name)?'過去の紹介（CH7 S4当時）':'掲載選手'}</span><span class="player-bio-preview">${escape(p.desc)}</span></div><div class="player-achievement-preview" data-player-achievement="${escape(featured?.id||'none')}" data-evolution-tier="${escape(featured?.current?.tier||'locked')}"><span aria-hidden="true">${escape(featured?.icon||'🏅')}</span> ${escape(featured?.current?.title||'実績に挑戦中')} <small>· ${format(evolution.earnedStages)}/${format(evolution.totalStages)}</small></div><div class="player-earnings${sum?'':' zero'}"><span>🏆 ${escape(seasonLabel())}の確認済み賞金<br><small>掲載済み・確認済みの個人累計</small></span><strong>${events.length?'$'+format(sum):'未登録'}</strong></div><div class="player-bottom"><span>掲載された海外戦績 <strong>${events.length}</strong> 件</span><span class="player-card-action">プロフィールを見る →</span></div></a>`}
    let visible=[]; let selectedPlayer=null;
    const ARCHIVE_PAGE_SIZE=50;
    let archivePage=1;
    function archivePrize(e){
      const duo=names(e).length>1;
      const share=typeof e.prizePerPlayer==='number'&&Number.isFinite(e.prizePerPlayer)&&e.prizePerPlayer>0&&e.prizePerPlayer*names(e).length<=e.prize+0.001?e.prizePerPlayer:null;
      const scope=duo?'チーム合計':'個人賞金';
      const breakdown=duo?(share?`各選手 $${format(share)}`:'個人内訳未確認'):'';
      if(isPrizeWin(e)||hasClaimedPrize(e))return `<span class="${isPrizeWin(e)?'prize-value':'prize-pending'}"><small>${scope}${hasClaimedPrize(e)?'・未確認':''}</small>$${format(e.prize)}${duo?`<small>${breakdown}</small>`:''}</span>`;
      return `<span class="prize-zero">${e.prize===0?'$0':'—'}</span><small>${e.prize===0?'賞金なし':e.participationOnly?'報酬未確認':'未設定'}</small>`;
    }
    // A display-name change can leave multiple Tracker paths for one Epic account.
    function profileLinkKey(url){
      const parsed=new URL(url);
      const id=parsed.searchParams.get('id');
      return parsed.hostname==='fortnitetracker.com'&&/^\/profile\//.test(parsed.pathname)&&/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)
        ?id.toLowerCase():url;
    }
    function archiveDetails(e){
      const src=safeUrl(e.source);
      const profiles=[...new Map([...(Array.isArray(e.profiles)?e.profiles:[]),{name:e.player,url:e.profileUrl}]
        .filter(p=>safeUrl(p.url)).map(p=>[profileLinkKey(safeUrl(p.url)),p])).values()];
      return `<details class="result-details"><summary><span class="sr-only">${escape(e.player)}・${escape(friendlyDate(e.date))}・${escape(e.event)}の</span><span class="open-label">詳細を見る</span><span class="close-label">詳細を閉じる</span></summary><dl class="result-detail-grid">
        <div><dt>ポイント / PTS</dt><dd data-detail="points">${format(e.points)}</dd></div>
        <div><dt>大会区分</dt><dd>${escape(displayStage(e))}</dd></div>
        <div><dt>確認状況</dt><dd>${escape(verificationLabel(e))}</dd></div>
        <div><dt>シーズン</dt><dd>${seasonStamp(e)}</dd><dt>大会ラウンド</dt><dd data-detail="round">${escape(touchDisplayRound(e)||'未登録')}</dd></div>
        <div><dt>大会での表示名</dt><dd data-detail="playerRaw">${escape(e.playerRaw||e.player)}</dd></div>
        <div><dt>賞金内訳 / USD</dt><dd data-detail="prize">${archivePrize(e)}</dd></div>
        <div class="detail-wide" data-detail="tracker-summary">${typeof AotTrackerSummary!=='undefined'?AotTrackerSummary.render(e):''}</div>
        <div class="detail-wide"><dt>出典URL</dt><dd data-detail="source">${src?`<a href="${escape(src)}" target="_blank" rel="noopener noreferrer">${escape(e.source)} ↗</a>`:'未登録'}</dd></div>
        <div class="detail-wide detail-links"><dt>選手プロフィール</dt><dd data-detail="profiles">${profiles.length?profiles.map(p=>`<a class="result-profile" href="${escape(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer">${escape(p.name)} ↗<span>${escape(p.url)}</span></a>`).join(''):'未登録'}</dd></div>
        <div class="detail-wide"><dt>補足・確認根拠</dt><dd data-detail="note">${escape(e.note||'補足なし')}</dd></div>
      </dl></details>`;
    }
    const recordAliases=e=>names(e).flatMap(name=>confirmedAliases[name]||[]);
    function matchReason(e,query){
      const hit=value=>String(value||'').toLowerCase().includes(query);
      if(hit(e.player)||names(e).some(hit))return '選手名一致';
      const alias=recordAliases(e).find(hit);
      if(alias)return '別名一致 · '+escape(alias);
      if(hit(e.playerRaw))return '大会表示名一致';
      if(hit(e.event))return '大会名一致';
      if(hit(e.note))return 'メモ一致';
      return '地域・日付・順位・区分一致';
    }
    function archiveRow(e,query){
      return `<article class="archive-row${isPrizeWin(e)?' is-prize-win':''}" data-result-id="${escape(e.id)}" aria-labelledby="result-player-${escape(e.id)}"><div class="archive-overview">
        <div class="archive-date"><span class="field-label">日付</span><time data-field="date" datetime="${escape(e.date)}">${escape(friendlyDate(e.date))}</time>${seasonStamp(e)}</div>
        <h3 class="archive-player"><span id="result-player-${escape(e.id)}" data-field="player">${profileNameLinks(e)}</span>${query?`<small class="match-reason">${matchReason(e,query)}</small>`:''}</h3>
        <div class="archive-region"><span class="field-label">地域</span><span class="region-tag" data-field="region" data-region="${escape(e.region)}">${escape(e.region)}</span></div>
        <div class="archive-event"><span class="field-label">大会名</span><p data-field="event">${escape(e.event)}</p><small>${escape(displayStage(e))}</small></div>
        <div class="archive-stat"><span class="field-label">順位</span><strong data-field="rank"${Number.isInteger(e.rank)?'':' class="unknown"'}>${rankLabel(e)}</strong></div>
        <div class="archive-stat"><span class="field-label">KILLS</span><strong data-field="kills">${format(e.kills)}</strong></div>
        <div class="archive-stat"><span class="field-label">VR</span><strong data-field="vrs">${format(e.vrs)}</strong></div>
        <div class="archive-stat archive-prize"><span class="field-label">賞金 / USD</span><div data-field="prize">${archivePrize(e)}</div></div>
      </div>${tournamentTags(e)}${archiveDetails(e)}</article>`;
    }
    function renderArchivePagination(){
      const total=visible.length;
      const pages=Math.max(1,Math.ceil(total/ARCHIVE_PAGE_SIZE));
      archivePage=Math.min(Math.max(1,archivePage),pages);
      const from=total?(archivePage-1)*ARCHIVE_PAGE_SIZE+1:0;
      const to=Math.min(archivePage*ARCHIVE_PAGE_SIZE,total);
      const button=(page,label,disabled=false,active=false,aria='')=>'<button type="button" class="archive-pagination-btn'+(active?' is-current':'')+'" data-archive-page="'+page+'"'+(disabled?' disabled':'')+(active?' aria-current="page"':'')+(aria?' aria-label="'+aria+'"':'')+'>'+label+'</button>';
      const candidates=[1,pages,archivePage-2,archivePage-1,archivePage,archivePage+1,archivePage+2]
        .filter(page=>page>=1&&page<=pages).sort((a,b)=>a-b);
      const pageNumbers=[...new Set(candidates)];
      let previous=0;
      const numbered=pageNumbers.map(page=>{
        const gap=page-previous>1?'<span class="archive-pagination-gap" aria-hidden="true">…</span>':'';
        previous=page;
        return gap+button(page,format(page),false,page===archivePage,format(page)+'ページへ');
      }).join('');
      const controls=pages>1?'<div class="archive-pagination-controls">'
        +button(1,'« 最初',archivePage===1,false,'最初のページへ')
        +button(archivePage-1,'‹ 前へ',archivePage===1,false,'前のページへ')
        +numbered
        +button(archivePage+1,'次へ ›',archivePage===pages,false,'次のページへ')
        +button(pages,'最後 »',archivePage===pages,false,'最後のページへ')
        +'</div>':'';
      const status='全'+format(total)+'件中 '+format(from)+'〜'+format(to)+'件を表示 · '+format(archivePage)+' / '+format(pages)+'ページ';
      for(const id of ['result-pagination-top','result-pagination-bottom']){
        const target=$('#'+id);
        if(target)target.innerHTML='<nav class="archive-pagination" aria-label="遠征結果のページ切り替え"><p class="archive-pagination-status"'+(id==='result-pagination-top'?' role="status" aria-live="polite"':'')+'>'+status+'</p>'+controls+'</nav>';
      }
    }
    // Pre-normalize each immutable row for repeated interactive archive searches.
    // A separator keeps distinct fields from matching across their boundaries.
    const archiveSearchCache=new WeakMap();
    function archiveSearchText(e){
      if(archiveSearchCache.has(e))return archiveSearchCache.get(e);
      const text=[e.player,...names(e),...recordAliases(e),e.playerRaw,e.event,e.region,e.round,touchDisplayRound(e),displayStage(e),e.note,e.date,e.rank==null?'':String(e.rank)]
        .map(x=>String(x||'').toLowerCase()).join('\u001f');
      archiveSearchCache.set(e,text);
      return text;
    }
    // A page change should only render 50 different cards. It must not scan,
    // classify or sort thousands of unmodified results again.
    let archiveFilterCache=null;
    function renderResults(){
      const s=($('#search-results').value||'').trim().toLowerCase();
      const r=$('#region-filter').value;
      const prize=$('#prize-only').checked;
      const stage=$('#stage-filter').value;
      const order=$('#sort-results').value;
      const signature=JSON.stringify([selectedSeason,selectedPlayer,s,r,prize,stage,order]);
      if(!archiveFilterCache||archiveFilterCache.signature!==signature){
        visible=displayRows().filter(e=>(!selectedPlayer||names(e).includes(selectedPlayer))&&(r==='all'||e.region===r)&&(stage==='all'||touchDisplayKind(e)===stage)&&(!prize||isPrizeWin(e))&&(!s||archiveSearchText(e).includes(s)));
        const registrationDates=order==='registered'
          ?new Map(registeredRows().map(item=>[item.record.id,item.registeredAt]))
          :null;
        visible.sort((a,b)=>{
          if(order==='oldest')return a.date.localeCompare(b.date);
          if(order==='vrs')return (b.vrs??-1)-(a.vrs??-1)||b.date.localeCompare(a.date);
          if(order==='rank')return (a.rank??Infinity)-(b.rank??Infinity)||b.date.localeCompare(a.date);
          if(order==='kills')return (b.kills??-1)-(a.kills??-1);
          if(order==='prize')return (Number(b.prize)||0)-(Number(a.prize)||0)||b.date.localeCompare(a.date);
          if(order==='points')return (Number(b.points)||0)-(Number(a.points)||0)||b.date.localeCompare(a.date);
          if(order==='registered')return (registrationDates.get(b.id)||'').localeCompare(registrationDates.get(a.id)||'')||b.date.localeCompare(a.date);
          return b.date.localeCompare(a.date);
        });
        archiveFilterCache={signature,rows:visible,extra:visible.filter(row=>row.participationOnly).length};
      }else{
        visible=archiveFilterCache.rows;
      }
      const extra=archiveFilterCache.extra;
      $('#result-count').textContent=format(visible.length)+'件';
      $('#result-breakdown').textContent='掲載 '+format(visible.length-extra)+' ＋ 出場アーカイブ '+format(extra);
      renderArchivePagination();
      if(!visible.length){
        $('#result-table').innerHTML='<div class="empty"><div class="emoji">🔎</div><b>条件に一致する戦績がありません</b><p>検索条件や絞り込みを変更してください。</p><button type="button" class="btn" id="archive-reset">条件をリセット</button></div>';
        return;
      }
      const shown=visible.slice((archivePage-1)*ARCHIVE_PAGE_SIZE,archivePage*ARCHIVE_PAGE_SIZE);
      $('#result-table').innerHTML='<div class="archive-head" aria-hidden="true"><span>日付</span><span>選手名</span><span>地域</span><span>大会名</span><span>順位</span><span>KILLS</span><span>VR</span><span>賞金 / USD</span></div><div class="archive-list">'+shown.map(e=>archiveRow(e,s)).join('')+'</div>';
    }
    // Avoid constructing every lifetime achievement preview and DOM card at once.
    // Search/sort still covers the complete player registry, not only visible cards.
    const PLAYER_BATCH_SIZE=60;
    let playerVisibleCount=PLAYER_BATCH_SIZE,playerListCache=null;
    function updatePlayerListControls(total){
      const visibleCount=Math.min(playerVisibleCount,total);
      const scope=$('#favorites-only').checked?'お気に入り・検索条件に一致する選手（全期間の登録選手から抽出）':selectedSeason==='all'?'追跡対象を含む登録選手':selectedSeason===currentSeasonId?'当季の掲載選手・追跡対象':'選択期間に掲載戦績がある選手';
      $('#player-list-status').textContent=scope+' · 全'+format(total)+'名中 '+format(visibleCount)+'名を表示';
      const more=$('#player-more');
      more.hidden=visibleCount>=total;
      if(!more.hidden)more.textContent='さらに'+format(Math.min(PLAYER_BATCH_SIZE,total-visibleCount))+'名表示';
    }
    function renderPlayers(){
      const s=($('#search-players').value||'').trim().toLowerCase();
      const sort=$('#player-sort').value;
      const favoriteOnly=$('#favorites-only').checked;
       const signature=JSON.stringify([selectedSeason,s,sort,favoriteOnly,window.AOTQuickFind?.version()||0]);
      if(!playerListCache||playerListCache.signature!==signature){
        const shown=(favoriteOnly?playerRegistry():selectedSeasonPlayers()).filter(p=>(!favoriteOnly||window.AOTQuickFind?.isFavorite(p.name))&&[p.name,...(confirmedAliases[p.name]||[])].some(n=>n.toLowerCase().includes(s)));
        const byName=seasonPlayerIndex().byName;
        shown.sort((a,b)=>sort==='favorite'?(Number(!!window.AOTQuickFind?.isFavorite(b.name))-Number(!!window.AOTQuickFind?.isFavorite(a.name))||a.name.localeCompare(b.name,'ja')):sort==='name'?a.name.localeCompare(b.name,'ja')
          :sort==='events'?(byName.get(b.name)?.length||0)-(byName.get(a.name)?.length||0)||a.name.localeCompare(b.name,'ja')
          :playerPrizeTotal(b.name)-playerPrizeTotal(a.name)||a.name.localeCompare(b.name,'ja'));
        playerListCache={signature,rows:shown};
        playerVisibleCount=PLAYER_BATCH_SIZE;
      }
      const shown=playerListCache.rows;
      $('#all-players').innerHTML=shown.length?shown.slice(0,playerVisibleCount).map(renderPlayerCard).join(''):'<div class="empty">一致する選手はありません</div>';
       window.AOTQuickFind?.decoratePlayers();
      updatePlayerListControls(shown.length);
    }
    function showMorePlayers(){
      if(!playerListCache||currentView.page!=='players')return;
      const rows=playerListCache.rows,from=Math.min(playerVisibleCount,rows.length);
      if(from>=rows.length)return;
      playerVisibleCount=Math.min(from+PLAYER_BATCH_SIZE,rows.length);
      $('#all-players').insertAdjacentHTML('beforeend',rows.slice(from,playerVisibleCount).map(renderPlayerCard).join(''));
       window.AOTQuickFind?.decoratePlayers();
      updatePlayerListControls(rows.length);
    }

    // Archive and player cards are expensive and belong to hidden pages at startup.
    // showView() already renders each on demand, including deep links and season changes.
    // Only the visible route needs its expensive summaries. The shared season
    // control is updated immediately; showView renders the selected page.
    function refresh(){renderSeasonControl()}
    function csvText(rows){const cols=['date','player','players','region','event','round','rank','points','kills','vrs','prize','prizePerPlayer','kind','source','verified','note','chapter','season','seasonId'];const cell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';return '\ufeff'+cols.join(',')+'\r\n'+rows.map(e=>cols.map(k=>cell(k==='players'?names(e).join(' / '):['chapter','season','seasonId'].includes(k)?recordSeason(e)[k]:e[k])).join(',')).join('\r\n')}
    function download(name,content,type){const b=new Blob([content],{type});const url=URL.createObjectURL(b);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
    document.addEventListener('click',async e=>{
      if(e.target.closest('#archive-reset')){
        selectedPlayer=null;
        $('#search-results').value='';$('#region-filter').value='all';$('#stage-filter').value='all';
        $('#prize-only').checked=false;$('#sort-results').value='date';
        refreshArchiveFilters();$('#search-results').focus();return;
      }
      const monthLink=e.target.closest('[data-unified-month]');
      if(monthLink){
        e.preventDefault();
        const month=monthLink.dataset.unifiedMonth;
        if(!/^\d{4}-\d{2}$/.test(month))return;
        await changeSeason('all');
        selectedPlayer=null;archivePage=1;
        $('#search-results').value=month;$('#region-filter').value='all';$('#stage-filter').value='all';$('#prize-only').checked=false;
        navigate('results');return;
      }
      const remove=e.target.closest('[data-compare-remove]');
      if(remove&&currentView.page==='compare'){
        updateComparison({...compareState,players:compareState.players.filter(name=>name!==remove.dataset.compareRemove)});
        return;
      }
      const profileCompare=e.target.closest('[data-compare-profile]');
      if(profileCompare){compareFromProfile(profileCompare.dataset.compareProfile);return;}
      const archiveButton=e.target.closest('[data-archive-page]');
      if(archiveButton&&currentView.page==='results'&&!archiveButton.disabled){
        const next=Number(archiveButton.dataset.archivePage);
        const max=Math.max(1,Math.ceil(visible.length/ARCHIVE_PAGE_SIZE));
        if(Number.isInteger(next)&&next>=1&&next<=max){
          archivePage=next;
          renderResults();
          $('#page-results .panel-header')?.scrollIntoView({behavior:'auto',block:'start'});
        }
        return;
      }
      const calendarDay=e.target.closest('[data-calendar-day]');
      if(calendarDay&&currentView.page==='calendar'){updateCalendarFilter('date',calendarDay.dataset.calendarDay);return}
      const calendarNav=e.target.closest('[data-calendar-nav]');
      if(calendarNav&&currentView.page==='calendar'){updateCalendarFilter('month',calendarShiftMonth(calendarBrowse.month,Number(calendarNav.dataset.calendarNav)));return}
      if(e.target.closest('[data-calendar-today]')&&currentView.page==='calendar'){updateCalendarFilter('month',calendarDefaultMonth());return}
      const prRegion=e.target.closest('[data-aot-pr-region]');
      if(prRegion&&currentView.page==='players'){aotPrRegion=prRegion.dataset.aotPrRegion;renderAotPR();return}
      const efficiencyMetric=e.target.closest('[data-efficiency-metric]');
      if(efficiencyMetric&&currentView.page==='players'){
        aotEfficiencyMetric=efficiencyMetric.dataset.efficiencyMetric==='finalRate'?'finalRate':'averagePR';
        renderEfficiency(prReport(aotPrRegion));return;
      }
      const efficiencyMin=e.target.closest('[data-efficiency-min]');
      if(efficiencyMin&&currentView.page==='players'){
        const n=Number(efficiencyMin.dataset.efficiencyMin);
        if([1,5,10].includes(n)){aotEfficiencyMinimum=n;renderEfficiency(prReport(aotPrRegion));}
        return;
      }
      const rankingPlatform=e.target.closest('[data-ranking-platform]');
      if(rankingPlatform&&currentView.page==='players'){updateRankingFilter('platform',rankingPlatform.dataset.rankingPlatform);return}
      const rankingRegion=e.target.closest('[data-ranking-region]');
      if(rankingRegion&&currentView.page==='players'){updateRankingFilter('region',rankingRegion.dataset.rankingRegion);return}
      if(e.target.closest('[data-ranking-more]')&&currentView.page==='players'){rankingLimit+=30;renderRanking();return}
      if(e.target.closest('[data-registrations-more]')&&currentView.page==='updates'){registrationLimit+=20;renderUpdates();return}
      // One-click transition from full-history evidence to the best documented
      // apples-to-apples slice; never accept an arbitrary filter from markup.
      const stylePreset=e.target.closest('[data-style-scope-pick]');
      if(stylePreset&&currentView.page==='profile'){
        e.preventDefault();
        const preset={
          season:stylePreset.dataset.styleScopeSeason,
          team:stylePreset.dataset.styleScopeTeam,
          mode:stylePreset.dataset.styleScopeMode,
          series:stylePreset.dataset.styleScopeSeries
        };
        if(seasonOptions().some(x=>x.id===preset.season)&&
          AsiaPlayerStyle.TEAMS.includes(preset.team)&&
          styleChoices('mode').some(x=>x.id===preset.mode)&&
          styleChoices('series').some(x=>x.id===preset.series)){
          Object.assign(styleState,preset,{region:'all'});
          renderProfileStyle(currentView.name);
        }
        return;
      }
      const styleSeasonButton=e.target.closest('[data-style-season-pick]');
      if(styleSeasonButton&&currentView.page==='profile'){
        e.preventDefault();const season=styleSeasonButton.dataset.styleSeasonPick;
        if(seasonOptions().some(option=>option.id===season)){
          styleState.season=season;renderProfileStyle(currentView.name);
        }
        return;
      }
      if(e.target.closest('[data-style-jump]')&&currentView.page==='profile'){
        e.preventDefault();
        const fold=$('#profile-style-fold');
        if(fold)fold.open=true;
        $('#profile-style')?.scrollIntoView({behavior:'smooth',block:'start'});
        return;
      }
      if(e.target.closest('[data-style-growth-jump]')&&currentView.page==='profile'){e.preventDefault();$('#profile-growth')?.scrollIntoView({behavior:'smooth',block:'start'});return}
      if(e.target.closest('[data-journey-jump]')){e.preventDefault();$('#journey-title')?.focus?.({preventScroll:true});$('#profile-journey')?.scrollIntoView?.({behavior:'instant',block:'start'});return}
      if(currentView.page==='profile'){
        const control=e.target.closest('[data-growth-range],[data-growth-grouping],[data-growth-mode],[data-growth-metric],[data-growth-point]');
        if(control){
          if(['all','early','recent'].includes(control.dataset.growthRange)){
            growthState.range=control.dataset.growthRange;growthState.selectedKey=null;
          }else if(control.hasAttribute('data-growth-grouping')&&['month','season'].includes(control.dataset.growthGrouping)){
            growthState.grouping=control.dataset.growthGrouping;growthState.selectedKey=null;
          }else if(control.hasAttribute('data-growth-mode')&&['cumulative','period'].includes(control.dataset.growthMode)){
            growthState.mode=control.dataset.growthMode;
          }else if(control.hasAttribute('data-growth-metric')&&AsiaGrowth.METRICS.some(x=>x.id===control.dataset.growthMetric)){
            growthState.metric=control.dataset.growthMetric;
          }else if(control.hasAttribute('data-growth-point')){
            growthState.selectedKey=control.dataset.growthPoint;
          }
          renderProfileGrowth(currentView.name);
          return;
        }
      }
      const journeyMode=e.target.closest('[data-journey-mode]');
      if(journeyMode&&currentView.page==='profile'){
        if(['highlights','prize'].includes(journeyMode.dataset.journeyMode)){journeyState.mode=journeyMode.dataset.journeyMode;journeyState.limit=30;renderJourney()}
        return;
      }
      if(e.target.closest('[data-journey-more]')&&currentView.page==='profile'){journeyState.limit+=30;renderJourney();return}
      if(e.target.closest('[data-journey-history]')){e.preventDefault();$('#profile-history-title')?.scrollIntoView?.({behavior:'smooth',block:'start'});return}

      const dateNav=e.target.closest('[data-tournament-date-nav]');
      if(dateNav&&currentView.page==='tournament'){
        if(!dateNav.disabled&&dateNav.dataset.tournamentDateNav)showTournamentDate(dateNav.dataset.tournamentDateNav);
        return;
      }
      const tournamentPhaseButton=e.target.closest('[data-tournament-phase]');
      if(tournamentPhaseButton&&currentView.page==='tournament'){
        const mode=tournamentPhaseButton.dataset.tournamentPhase;
        if(['all','qualifier','final','prize'].includes(mode)){
          tournamentProgressMode=mode;
          renderTournament(currentView.id,currentView.session,currentView.dateFilter);
        }
        return;
      }
      if(e.target.closest('[data-tournament-back]')){tournamentBack();return}
      if(e.target.closest('[data-profile-back]')){profileBack();return}
      if(e.target.closest('#tournament-more')&&currentView.page==='tournaments'){showMoreTournaments();return}
      const tournament=e.target.closest('[data-open-tournament]');
      const tag=e.target.closest('[data-tournament-tag]');
      const reset=e.target.closest('[data-tournament-reset]');
      if(tournament||tag||reset){
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return;e.preventDefault();
        if(tournament){
          const session=tournament.hasAttribute('data-tournament-date')?{
            date:tournament.dataset.tournamentDate,
            region:tournament.dataset.tournamentRegion,
            round:tournament.dataset.tournamentRound,
            kind:tournament.dataset.tournamentKind,window:tournament.dataset.tournamentWindow
          }:null;
          openTournament(tournament.dataset.openTournament,session);
        }
        else if(tag){const [axis,value]=tag.dataset.tournamentTag.split(':');tournamentTagNavigate(axis,value,tag.dataset.tournamentContext)}
        else visitView({page:'tournaments',name:null,id:null,filters:tournamentDefaultFilters()});
        return;
      }
      const profile=e.target.closest('[data-open-profile]');
      if(profile){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return;e.preventDefault();openProfile(profile.dataset.openProfile);return}
      const sectionJump=e.target.closest('[data-player-section-jump]');
      if(sectionJump){const id=sectionJump.dataset.playerSectionJump;if(currentView.page==='players'&&['aot-pr-title','ranking-title','player-directory-title'].includes(id)){const target=document.getElementById(id);if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:'auto'});}}return}
      const nav=e.target.closest('[data-page]');
      if(nav){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return;e.preventDefault();navigate(nav.dataset.page);return}
      const p=e.target.closest('[data-player]');if(p){selectedPlayer=p.dataset.player;archivePage=1;$('#search-results').value=p.dataset.player;$('#region-filter').value='all';$('#stage-filter').value='all';$('#prize-only').checked=false;navigate('results')}
    });
    // Native iOS select controls reliably send 'change' when the picker is confirmed.
// Listen for both event types so every browser refreshes the sorted archive.
    const refreshArchiveFilters=()=>{archivePage=1;renderResults()};
    ['#region-filter','#stage-filter','#sort-results','#prize-only'].forEach(s=>{
      const control=$(s);
      control.addEventListener('input',refreshArchiveFilters);
      control.addEventListener('change',refreshArchiveFilters);
    });
    $('#search-results').addEventListener('input',()=>{selectedPlayer=null;refreshArchiveFilters()});$('#search-players').addEventListener('input',renderPlayers);$('#player-sort').addEventListener('change',renderPlayers);$('#favorites-only').addEventListener('change',renderPlayers);$('#player-more').addEventListener('click',showMorePlayers);$('#export-csv').addEventListener('click',()=>download('asia-on-tour-results.csv',csvText(visible),'text/csv;charset=utf-8'));
    document.addEventListener('submit',e=>{
      if(e.target.id!=='compare-add-form')return;
      e.preventDefault();
      addComparisonPlayer($('#compare-player-input')?.value);
    });
    document.addEventListener('input',e=>{if(e.target.id==='tournament-query')updateTournamentFilters('q',e.target.value);else if(e.target.id==='tournament-player')updateTournamentFilters('player',e.target.value)});
    document.addEventListener('change',e=>{if(e.target.dataset.styleFilter&&currentView.page==='profile'){const key=e.target.dataset.styleFilter;if(Object.hasOwn(styleState,key)){styleState[key]=e.target.value;renderProfileStyle(currentView.name)}return}
      if(e.target.id==='compare-style-team'&&currentView.page==='compare'){if(AsiaPlayerStyle.TEAMS.includes(e.target.value)){styleCompareTeam=e.target.value;renderComparisonStyle(compareState)}return}
      if(e.target.id==='season-select'){changeSeason(e.target.value);return}if(e.target.id==='tournament-date-filter'&&currentView.page==='tournament'){showTournamentDate(e.target.value);return}
      if(e.target.id==='compare-filter-season'&&currentView.page==='compare'){changeSeason(e.target.value);return}
      if(e.target.dataset.compareFilter&&currentView.page==='compare'){
        const key=e.target.dataset.compareFilter;
        if(['region','mode','series'].includes(key))updateComparison({...compareState,[key]:e.target.value},true);
        return;
      }if(e.target.dataset.calendarFilter&&currentView.page==='calendar'){updateCalendarFilter(e.target.dataset.calendarFilter,e.target.value);return}const rankingKey={'ranking-metric':'metric','ranking-mode':'mode','ranking-series':'series','ranking-final-kind':'finalKind'}[e.target.id];if(rankingKey&&currentView.page==='players'){updateRankingFilter(rankingKey,e.target.value);return}if(e.target.dataset.tournamentFilter)updateTournamentFilters(e.target.dataset.tournamentFilter,e.target.value)});
    window.AOTQuickFind?.bind({rows:()=>displayRows(),players:()=>playerRegistry(),aliases:()=>confirmedAliases,seasonLabel:()=>seasonScope(),tournament:classifyTournamentRecord,profileHref:profileHref,tournamentHref:id=>tournamentHref(id),onFavoritesChanged:()=>{playerListCache=null;if(currentView.page==='players')renderPlayers()}});
    // Browser-only rendering stays outside the pure model's testable prefix.
    const latestLoggedUpdate=updateEntries.map(e=>e.date).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
    const footerUpdate=$('#footer-update-date');
    if(footerUpdate)footerUpdate.textContent=latestLoggedUpdate?latestLoggedUpdate.replaceAll('-','.'):'未確認';
     selectedSeason=seasonFromUrl();
     refresh();
     window.AOTLiveTracker?.bind();
    const moreNav=$('#nav-more');
    document.addEventListener('click',event=>{
      moreNav.setAttribute('aria-expanded',String(!!event.target.closest('#nav-more')&&moreNav.getAttribute('aria-expanded')!=='true'));
    },true);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&moreNav.getAttribute('aria-expanded')==='true'){
        moreNav.setAttribute('aria-expanded','false');moreNav.focus();
      }
    });
     initializeRouting();
    window.AOTParticipation?.subscribePR?.(rows=>{
      if(!Array.isArray(rows))return;
      participationPRRows=rows;
      displayRowsCache=new WeakMap();mergedPRCache=new WeakMap();archiveFilterCache=null;
      tournamentStageOptionsCache.clear();
      const status=$('#unified-participation-status');
      if(status)status.textContent='本人ID確認済みの参加記録も同じ一覧に表示しています。賞金・称号・正式戦績の集計は従来どおりです。';
      styleRowsCache=null;styleAnalysisCache.clear();
      aotPrReports.clear();
      growthCache.clear();
      // During initial/deep-link navigation the previous route may still be
      // home. Cache the new archive immediately; the requested view will use
      // it when loading completes, without rendering the obsolete route.
      if(pendingViewToken!==null)return;
      if(currentView.page==='results')renderResults();
      if(currentView.page==='tournaments')renderTournamentSearch(currentView.filters||tournamentBrowseFilters);
      if(currentView.page==='tournament')renderTournament(currentView.id,currentView.session,currentView.dateFilter);
      if(currentView.page==='calendar')renderCalendar();
      if(currentView.page==='search')window.AOTQuickFind?.renderSearch();
      if(currentView.page==='home')renderHomeShowcase();
      if(currentView.page==='players')renderAotPR();
      if(currentView.page==='profile'&&currentView.name){
        $('#profile-content .aot-pr-profile')?.remove();
        renderProfileAotPR(currentView.name);
        renderProfileGrowth(currentView.name);
        renderProfileStyle(currentView.name);
      }
      if(currentView.page==='compare')renderComparison();
    });
  })().catch(err=>{
  console.error('ASIA ON TOUR could not initialize:',err);
  const notice=document.createElement('div');
  notice.setAttribute('role','alert');
  notice.style.cssText='background:#492129;color:#fff0e6;padding:16px 22px;font:14px sans-serif;position:relative;z-index:9999';
  notice.textContent='サイトデータを読み込めませんでした。GitHub Pagesで全ファイルを同じ場所に配置し、再読み込みしてください。';
  document.body.prepend(notice);
});
