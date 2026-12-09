/* ASIA ON TOUR — progressive evidence-based overseas playstyle analytics, v2.
 * Performance statistics, not inferred tactical roles or player skill rankings.
 * All calculations are read-only and ignore unpublished suggestions.
 */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AsiaPlayerStyle=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const REGIONS=Object.freeze(['ME','EU','NAC','NAE', 'NAW','OCE','BR']);
  const TEAMS=Object.freeze(['solo','duo','trio','squad']);
  const STYLES=Object.freeze({attack:'高火力型',victory:'勝ち切り型',balanced:'バランス型',unrated:'分析データ不足'});
  const FILTER_DEFAULTS=Object.freeze({season:'all',team:'all',mode:'all',series:'all',region:'all'});
  const good=n=>Number.isSafeInteger(n)&&n>=0;
  const roster=row=>Array.isArray(row?.players)&&row.players.length?row.players:[row?.player];
  const stable=row=>JSON.stringify(Object.keys(row||{}).sort().map(k=>[k,row[k]]));
  function dedupe(records){
    const ids=new Map(),out=[],conflicts=[];
    for(const row of Array.isArray(records)?records:[]){
      if(!row||typeof row.id!=='string'||!row.id||row.verified!==true||row.reported||row.partial||row.reviewOnly===true)continue;
      if(!ids.has(row.id))ids.set(row.id,[]);
      ids.get(row.id).push(row);
    }
    for(const [id,rows] of ids){
      if(rows.every(row=>stable(row)===stable(rows[0])))out.push(rows[0]);
      else conflicts.push(id);
    }
    return {rows:out,conflicts};
  }
  function windowKey(row){
    try{
      const url=new URL(row.source);
      const source=url.searchParams.get('round')||url.searchParams.get('window');
      if(source)return source;
    }catch{}
    const round=String(row.round||'');
    const stage=round.match(/(?:Event|Day|Week|Session)\s*\d+/i);
    const roundNo=round.match(/Round\s*[12]/i);
    return [stage?.[0]||'',roundNo?.[0]||'',round.split('/').at(-1)?.trim()||''].join(':');
  }
  function select(records,filters={},helpers={}){
    const opts={...FILTER_DEFAULTS,...filters};
    const unique=dedupe(records);
    const selected=[];
    for(const row of unique.rows){
      if(!REGIONS.includes(row.region))continue;
      const category=typeof helpers.classify==='function'?helpers.classify(row):null;
      if(!category||!TEAMS.includes(category.team)||!category.mode||category.mode==='unknown'||category.series==='unknown')continue;
      if(opts.team!=='all'&&category.team!==opts.team)continue;
      if(opts.mode!=='all'&&category.mode!==opts.mode)continue;
      if(opts.series!=='all'&&category.series!==opts.series)continue;
      const season=typeof helpers.seasonOf==='function'?helpers.seasonOf(row):row.seasonId;
      if(opts.season!=='all'&&season!==opts.season)continue;
      if(opts.region!=='all'&&row.region!==opts.region)continue;
      selected.push({...row,_aotStyleCategory:category});
    }
    return {rows:selected,conflicts:unique.conflicts};
  }
  // Same player's one tournament/date/region/stage must not be credited twice
  // when an extra participation record or repeated API candidate overlaps.
  // Ambiguous duplicate sessions are excluded completely, never averaged.
  function forPlayer(selected,name){
    const own=selected.filter(row=>roster(row).includes(name)&&
      (!row.prEligiblePlayers||row.prEligiblePlayers.includes(name)));
    const slots=new Map();
    for(const r of own){
      const slot=JSON.stringify([r.date,r.region,r._aotStyleCategory.id||r.tournamentId,
        windowKey(r),name]);
      if(!slots.has(slot))slots.set(slot,[]);
      slots.get(slot).push(r);
    }
    const rows=[],overlapping=[];
    for(const pair of slots.values()){
      if(pair.length===1)rows.push(pair[0]);
      else overlapping.push(...pair.map(x=>x.id));
    }
    return {rows,overlapping};
  }
  function summarize(rows){
    const all=Array.isArray(rows)?rows:[];
    const validMatches=all.filter(r=>good(r.matches)&&r.matches>0);
    const kills=validMatches.filter(r=>good(r.kills));
    const wins=validMatches.filter(r=>good(r.vrs)&&r.vrs<=r.matches);
    const killMatches=kills.reduce((a,r)=>a+r.matches,0);
    const vrMatches=wins.reduce((a,r)=>a+r.matches,0);
    const finalRows=all.filter(r=>['賞金決勝','決勝','Practice決勝','Performance決勝'].includes(r.kind)&&good(r.rank)&&r.rank>0);
    const podiumRows=finalRows.filter(r=>r.kind==='賞金決勝'&&r.rank<=3);
    const bySeries=new Set(all.map(r=>r._aotStyleCategory?.series).filter(Boolean));
    return {
      records:all.length,knownMatchRecords:validMatches.length,
      unknownMatchRecords:all.length-validMatches.length,
      matchTotal:validMatches.reduce((a,r)=>a+r.matches,0),
      kills: kills.reduce((a,r)=>a+r.kills,0),
      killMatches,killRecords:kills.length,kpm:killMatches?kills.reduce((a,r)=>a+r.kills,0)/killMatches:null,
      vrs:wins.reduce((a,r)=>a+r.vrs,0),
      vrMatches,vrRecords:wins.length,vrRate:vrMatches?wins.reduce((a,r)=>a+r.vrs,0)/vrMatches:null,
      finalRecords:finalRows.length,prizeFinalTop3:podiumRows.length,
      regionCount:new Set(all.map(r=>r.region)).size,
      series:[...bySeries].sort(),
      ids:all.map(r=>r.id)
    };
  }
  function slotsCount(rows){
    return new Set(rows.map(r=>JSON.stringify([
      r.date,r.region,r._aotStyleCategory?.id||r.tournamentId,windowKey(r)
    ]))).size;
  }
  function adequacy(rows,metric='both'){
    const a=summarize(rows),slotCount=slotsCount(rows);
    const num=metric==='kills'?a.killMatches:metric==='vrs'?a.vrMatches:Math.min(a.killMatches,a.vrMatches);
    return {level:slotCount>=5&&num>=30?'qualified':slotCount>=3&&num>=10?'provisional':'insufficient',
      windows:slotCount,matches:num};
  }
  function regionStats(selected,name){
    const own=forPlayer(selected,name);
    return REGIONS.map(region=>{
      const rows=own.rows.filter(r=>r.region===region),metrics=summarize(rows);
      return {region,...metrics,windows:slotsCount(rows),
        level:adequacy(rows).level,rows};
    });
  }
  // Regional sub-specialties are descriptive efficiency comparisons, not skill
  // or tactical-role claims. Require separate observed denominators and 2 peers.
  // One recorded VR is not a guarantee that the region is objectively easier.
  function regionalLeaders(regions,filters={}){
    const comparable=filters.team!=='all'&&filters.mode!=='all'&&filters.series!=='all'&&
      filters.season!=='all';
    if(!comparable)return {
      attack:null,victory:null,attackReason:'シーズン・人数・形式・大会シリーズを統一してね',
      victoryReason:'シーズン・人数・形式・大会シリーズを統一してね',attackCandidates:0,victoryCandidates:0
    };
    function decide(metric,denominator){
      const candidates=regions.filter(r=>r.windows>=3&&r[denominator]>=15&&Number.isFinite(r[metric]));
      const name=metric==='kpm'?'キル効率':'VR率';
      if(candidates.length<2)return {region:null,reason:name+'の比較対象は2地域以上・各3枠15試合以上が必要',candidates:candidates.length};
      const ranked=candidates.slice().sort((a,b)=>b[metric]-a[metric]||REGIONS.indexOf(a.region)-REGIONS.indexOf(b.region));
      const top=ranked[0][metric],runner=ranked[1][metric];
      if(top<=0)return {region:null,reason:name+'が全候補地域で0のため優位は未判定',candidates:candidates.length};
      if((top-runner)/top<.10)return {region:null,reason:name+'の上位2地域の差が10%未満',candidates:candidates.length};
      return {region:ranked[0].region,reason:'掲載済みの実測'+name+'で差が10%以上',candidates:candidates.length,
        value:top,runnerUp:ranked[1].region};
    }
    const attack=decide('kpm','killMatches'),victory=decide('vrRate','vrMatches');
    return {attack:attack.region,victory:victory.region,
      attackReason:attack.reason,victoryReason:victory.reason,
      attackCandidates:attack.candidates,victoryCandidates:victory.candidates};
  }

  // Stage 1 starts from a single verified competition record. Stages 2/3
  // only describe stronger evidence; they never turn team K/VR into individual
  // kill or win contributions, and never guess a tactical IGL/fragging role.
  function progressiveInsights(rows,stats,adequate,filters={}){
    const total=stats?.records||0,windows=adequate?.windows||0;
    const stage=!total?'none':adequate.level==='qualified'?'detailed':
      adequate.level==='provisional'?'provisional':'basic';
    const meta={
      none:{label:'対象データなし',detail:'現在の絞り込みに該当する確認済み戦績がありません'},
      basic:{label:'基本分析',detail:'確認できた大会記録の事実のみを表示。比較による強弱は未判定'},
      provisional:{label:'暫定分析',detail:'3開催枠・10試合以上の実測。効率値は参考として表示'},
      detailed:{label:'詳細分析',detail:'5開催枠・30試合以上の実測。比較評価は別途同条件の対象選手が必要'}
    }[stage];
    const tags=[];
    const add=(key,label,detail)=>tags.push({key,label,detail});
    const regions=REGIONS.filter(x=>rows.some(r=>r.region===x));
    const awards=rows.filter(r=>Number.isFinite(r.prize)&&r.prize>0);
    const skin=rows.filter(r=>r.kind==='スキン大会');
    if(regions.length>1)add('multi-region','複数地域に参戦',regions.join(' / ')+'に掲載記録あり');
    if(stats.finalRecords>0)add('final','決勝経験あり','確認できた決勝 '+stats.finalRecords+'件');
    if(stats.vrs>0)add('victory','VR実績あり',stats.vrs+'VRを記録（チーム戦はチーム合計）');
    if(awards.length>0)add('cash','賞金獲得記録あり','賞金付き記録 '+awards.length+'件（チーム賞金と個人額は区別）');
    if(skin.length>0)add('cosmetic','スキン大会で実績あり','対象の掲載記録 '+skin.length+'件');
    if(windows>=5)add('experience','遠征大会への継続参加',windows+'開催枠の出場記録を確認');
    if(filters.team!=='all'&&stats.kpm!=null&&adequate.level!=='insufficient'){
      add('kill-rate','K/試合 '+stats.kpm.toFixed(2),
        '出典から確認できた'+stats.killMatches+'試合の効率（個人/チームは選択条件による）');
    }
    if(!tags.length&&total)add('attendance','大会参加記録あり',windows+'開催枠、'+total+'戦績を確認');
    const progress=stage==='none'?0:stage==='basic'?1:stage==='provisional'?2:3;
    return {stage,label:meta.label,detail:meta.detail,tags,windows,records:total,
      matches:adequate.matches,progress,maxProgress:3};
  }
  // With one or two documented outings, show what *was recorded* rather than
  // making players wait for a broad cross-player cohort. These are observations,
  // never a relative ranking, skill tier, or inferred tactical role.
  function observedTendency(rows,stats){
    const windows=slotsCount(rows),records=stats.records;
    if(!records)return {stage:'none',label:'対象戦績なし',reason:'確認済み戦績がありません',
      windows:0,records:0,matches:0,kpm:null,vrRate:null,regions:[],mixed:false};
    const categories=new Set(rows.map(r=>[r._aotStyleCategory?.team,
      r._aotStyleCategory?.mode,r._aotStyleCategory?.series].join('/')));
    const mixed=categories.size>1;
    const regions=REGIONS.filter(x=>rows.some(r=>r.region===x));
    const knownKill=stats.killRecords>0&&stats.killMatches>0;
    const knownVr=stats.vrRecords>0&&stats.vrMatches>0;
    const hasKill=knownKill&&stats.kills>0,hasVr=knownVr&&stats.vrs>0;
    let label;
    if(hasKill&&hasVr)label='キル・VRの両方を記録';
    else if(hasVr)label='VR実績を確認';
    else if(hasKill)label=knownVr?'キル実績あり（VRは0件）':'キル実績を確認';
    else if(knownKill&&knownVr)label='記録上は0キル・0VR';
    else label='大会参加を確認';
    const matches=Math.min(stats.killMatches||0,stats.vrMatches||0);
    const stage=windows>=5&&matches>=30?'established':windows>=3&&matches>=10?'growing':'early';
    const confidence=stage==='established'?'データ充実':stage==='growing'?'観測を蓄積中':'少数記録・参考';
    const unit=rows.every(r=>r._aotStyleCategory?.team==='solo')?'個人':
      rows.every(r=>r._aotStyleCategory?.team&&r._aotStyleCategory.team!=='solo')?'チーム':'形式混在';
    return {stage,label,confidence,records,windows,regions,regionCount:regions.length,
      matches:stats.matchTotal,killMatches:stats.killMatches,vrMatches:stats.vrMatches,
      kills:stats.kills,vrs:stats.vrs,
      kpm:mixed?null:stats.kpm,vrRate:mixed?null:stats.vrRate,mixed,unit,
      reason:windows+'開催枠・'+stats.matchTotal+'試合の記録。'
       +(mixed?'大会形式が混在するためK/試合・VR率は一括比較しない。':
       'K/試合・VR率は掲載された試合の実測値で、他選手より強いことを意味しない。')
       +(stats.unknownMatchRecords?' 試合数が不明な'+stats.unknownMatchRecords+'件は率から除外。':'')};
  }
  // Descriptive geography does not need a same-season peer cohort; a single
  // documented appearance can establish where a player appeared. Ties in cash
  // or VR counts are left undecided, not used to declare a "best region".
  function regionHighlights(regions){
    const records=regions.filter(r=>r.records>0);
    const active=records.slice().sort((a,b)=>b.windows-a.windows||b.records-a.records||
      REGIONS.indexOf(a.region)-REGIONS.indexOf(b.region))[0];
    const awardCounts=records.map(r=>({
      region:r.region,count:r.rows.filter(x=>Number.isFinite(x.prize)&&x.prize>0).length
    }));
    const winCounts=records.map(r=>({region:r.region,count:r.vrs||0}));
    const uniqueMax=list=>{
      const max=Math.max(0,...list.map(x=>x.count));
      const tied=list.filter(x=>x.count===max);
      return max>0&&tied.length===1?tied[0]:null;
    };
    const cash=uniqueMax(awardCounts),vr=uniqueMax(winCounts);
    return {
      active:active?{region:active.region,windows:active.windows,records:active.records}:null,
      cash:cash?{region:cash.region,records:cash.count}:null,
      victory:vr?{region:vr.region,vrs:vr.count}:null,
      // Do not expose total prize dollars as personal winnings for duo/trio.
      awardsByRegion:awardCounts,vrByRegion:winCounts
    };
  }
  function recommendedScope(rows,helpers){
    const groups=new Map();
    for(const row of rows){
      const c=row._aotStyleCategory,season=typeof helpers.seasonOf==='function'?
        helpers.seasonOf(row):row.seasonId;
      if(!c||!/^S\d+$/.test(String(season||''))||!TEAMS.includes(c.team)||
        !c.mode||c.mode==='unknown'||!c.series||c.series==='unknown')continue;
      const scope={season,team:c.team,mode:c.mode,series:c.series};
      const key=JSON.stringify(scope),prev=groups.get(key)||{scope,records:0,windows:new Set(),
        matches:0,latest:''};
      prev.records++;
      prev.windows.add(JSON.stringify([row.date,row.region,c.id||row.tournamentId,windowKey(row)]));
      prev.matches+=good(row.matches)?row.matches:0;
      if(String(row.date||'')>prev.latest)prev.latest=String(row.date);
      groups.set(key,prev);
    }
    const top=[...groups.values()].sort((a,b)=>b.windows.size-a.windows.size||
      b.matches-a.matches||b.records-a.records||b.latest.localeCompare(a.latest))[0];
    return top?{...top.scope,windows:top.windows.size,records:top.records,matches:top.matches}:null;
  }

  function quality(stats,overlapping=[],conflicts=[]){
    const total=stats.records;
    return {recordCount:total,killCoverage:total?stats.killRecords/total:null,
      vrCoverage:total?stats.vrRecords/total:null,
      missingMatches:stats.unknownMatchRecords,
      missingKillRecords:Math.max(0,total-stats.killRecords),
      missingVrRecords:Math.max(0,total-stats.vrRecords),
      overlappingIds:[...new Set(overlapping)],conflictingIds:[...new Set(conflicts)]};
  }
  function momentum(rows){
    const ordered=(Array.isArray(rows)?rows:[]).slice()
      .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));
    if(ordered.length<10)return {ready:false,reason:'同条件の10開催枠以上の実測が必要',recent:[],previous:[]};
    const recent=ordered.slice(0,5),previous=ordered.slice(5,10);
    const now=summarize(recent),was=summarize(previous);
    if(now.killMatches<15||now.vrMatches<15||was.killMatches<15||was.vrMatches<15)
      return {ready:false,reason:'直近5枠と前5枠それぞれに実測15試合以上が必要',recent:recent.map(x=>x.id),previous:previous.map(x=>x.id)};
    return {ready:true,reason:'直近5開催枠と、その前の5開催枠の実測値の差',
      recent:recent.map(x=>x.id),previous:previous.map(x=>x.id),
      current:now,prior:was,
      deltaKpm:now.kpm-was.kpm,deltaVrRate:now.vrRate-was.vrRate};
  }
  function evidence(rows,max=15){
    return (Array.isArray(rows)?rows:[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||
      String(b.id).localeCompare(String(a.id))).slice(0,max).map(r=>({
        id:r.id,date:r.date,region:r.region,event:r.event,round:r.round,
        matches:good(r.matches)&&r.matches>0?r.matches:null,
        kills:good(r.kills)?r.kills:null,
        vrs:good(r.vrs)?r.vrs:null,
        rank:good(r.rank)?r.rank:null,
        source:typeof r.source==='string'?r.source:''
    }));
  }
  function scoreRegional(a,maxKill,maxVr){
    if(a.kpm===null||a.vrRate===null)return null;
    const kill=maxKill>0?a.kpm/maxKill:1;
    const vr=maxVr>0?a.vrRate/maxVr:1;
    return Math.max(0,Math.min(100,100*(maxVr>0?(.70*kill+.30*vr):kill)));
  }
  function regionAffinity(regions,filters={}){
    // Never compare different official series or modes through unweighted raw scores:
    // when "all" is requested the UI must say only descriptive stats are available.
    if(filters.series==='all'||filters.mode==='all'||filters.team==='all'||filters.season==='all')
      return {region:null,reason:'シーズン・大会シリーズ・形式・チーム人数を揃えると判定できます',adaptation:null,qualified:0};
    const eligible=regions.filter(r=>r.level!=='insufficient'&&r.kpm!=null&&r.vrRate!=null);
    if(eligible.length<2)return {region:null,reason:'比較可能な地域が2つ以上必要（各3開催枠・15試合以上）',adaptation:null,qualified:eligible.length};
    const maxKill=Math.max(...eligible.map(r=>r.kpm)),maxVr=Math.max(...eligible.map(r=>r.vrRate));
    const ranked=eligible.map(r=>({region:r.region,score:scoreRegional(r,maxKill,maxVr),level:r.level}))
      .sort((a,b)=>b.score-a.score||REGIONS.indexOf(a.region)-REGIONS.indexOf(b.region));
    const close=ranked.length>1&&ranked[0].score-ranked[1].score<10;
    const consistent=ranked.filter(r=>r.score>=.75*ranked[0].score);
    return {region:close?null:ranked[0].region,
      reason:close?'上位地域の差が10点未満のため判定保留':'同条件の掲載戦績における暫定的な優勢地域',
      ranked,adaptation:{qualifiedRegions:eligible.length,consistentRegions:consistent.length,
        label:consistent.length>=2?'複数地域で比較的安定':'地域差が見られる'},
      qualified:eligible.length};
  }

  // Four independent evidence cards. This is not a cross-region/role power
  // ranking: comparisons only compare like-for-like official event scopes.
  function evidenceLevel(rows,metric='both'){
    const stats=summarize(rows),windows=slotsCount(rows);
    const measured=metric==='kills'?stats.killRecords:metric==='vrs'?stats.vrRecords:
      Math.min(stats.killRecords,stats.vrRecords);
    const matches=metric==='kills'?stats.killMatches:metric==='vrs'?stats.vrMatches:
      Math.min(stats.killMatches,stats.vrMatches);
    const coverage=rows.length?measured/rows.length:0;
    const level=windows>=5&&matches>=30&&coverage>=.8?'high':
      windows>=3&&matches>=15&&coverage>=.75?'medium':'low';
    const label={high:'高',medium:'中',low:'低'}[level];
    return {level,label,windows,matches,coverage,records:rows.length,
      note:windows+'開催枠 / '+matches+'試合 / 入力'+Math.round(coverage*100)+'%（'+label+'）'};
  }
  function fourAxisComparison(records,name,filters,helpers,rows,regions,affinity){
    const common=['season','mode','series'].every(key=>filters[key]!=='all');
    // A regional relative score is normalized among *this player's* viable
    // regional samples; it is not the player's strength score.
    const ranked=Array.isArray(affinity.ranked)?affinity.ranked:[];
    const chosenRegion=regions.find(r=>r.region===affinity.region);
    const grades=ranked.slice(0,2).map(r=>regions.find(x=>x.region===r.region))
      .filter(Boolean).map(x=>evidenceLevel(x.rows));
    const regionalGrade=affinity.region&&grades.length===2
      ?grades.find(x=>x.level==='low')||grades.find(x=>x.level==='medium')||grades[0]
      :evidenceLevel([]);
    const regional={
      leader:affinity.region||null,
      score:affinity.region?ranked[0]?.score??null:null,
      runnerUp:affinity.region?ranked[1]?.region||null:null,
      runnerScore:affinity.region?ranked[1]?.score??null:null,
      compared:ranked.length,
      confidence:{...regionalGrade,note:affinity.region&&grades.length===2?
        '上位2地域のうち少ない方：'+regionalGrade.note:regionalGrade.note},
      reason:affinity.reason
    };
    const formatRows=forPlayer(select(records,{
      ...filters,team:'all',region:filters.region
    },helpers).rows,name).rows;
    const teams=['solo','duo'].map(team=>{
      const own=formatRows.filter(r=>r._aotStyleCategory.team===team);
      return {team,stats:summarize(own),confidence:evidenceLevel(own,'vrs'),
        // Matches and K/試合 are displayed separately, never compared across
        // solo-individual vs duo-team kills.
        kpm:summarize(own).kpm};
    });
    const formatRegions=new Set(formatRows.map(r=>r.region));
    const comparableFormat=common&&(filters.region!=='all'||formatRegions.size<=1);
    const solid=teams.every(t=>t.confidence.level!=='low'&&t.stats.vrRate!==null);
    const solo=teams[0].stats.vrRate,duo=teams[1].stats.vrRate;
    const gap=solid&&comparableFormat?(solo-duo)*100:null;
    const leader=gap!==null&&Math.abs(gap)>=5?(gap>0?'solo':'duo'):null;
    const format={
      teams,leader,deltaVrPp:gap,
      comparable:comparableFormat&&solid,
      reason:!common?'同一シーズン・ゲーム形式・大会シリーズに絞ってね':
        !comparableFormat?'地域が混在しているため、地域も揃えてね':
        !solid?'ソロ・デュオ各3開催枠・15試合以上とVR入力75%以上が必要':
        leader?'同じ条件で観測したVR率の差。適性・個人貢献の証明ではありません':
        '両形式のVR率の差が5ポイント未満。適性の優劣は未判定'
    };
    const finalKinds=new Set(['賞金決勝','決勝','Practice決勝','Performance決勝']);
    const finalRows=rows.filter(row=>finalKinds.has(row.kind)&&good(row.rank)&&row.rank>0);
    const finals=summarize(finalRows),finalConf=evidenceLevel(finalRows,'vrs');
    const finalRegionMixed=filters.region==='all'&&new Set(rows.map(r=>r.region)).size>1;
    const scoped=common&&filters.team!=='all'&&!finalRegionMixed;
    const finalStrength={
      recorded:finalRows.length,top10:finalRows.filter(r=>r.rank<=10).length,
      top3:finalRows.filter(r=>r.rank<=3).length,
      matches:finals.vrMatches,vr:finals.vrs,
      top10Rate:finalRows.length?finalRows.filter(r=>r.rank<=10).length/finalRows.length:null,
      vrRate:scoped?finals.vrRate:null,
      confidence:finalConf,
      comparable:scoped&&finalConf.level!=='low',
      reason:finalRegionMixed?'複数地域が混在するため、地域も1つに絞ってね':!scoped?'シーズン・形式・シリーズ・チーム人数を揃えると決勝VR率を比較できるよ':
        !finalRows.length?'記録された決勝がありません':
        finalConf.level==='low'?'決勝3開催枠・15試合以上とVR入力75%以上で暫定評価':
        '決勝のみを集計。上位10位率は掲載された決勝の順位で、参加母数・難易度は未補正'
    };
    const dated=rows.filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||'')))
      .slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));
    const growthRegions=new Set(dated.map(r=>r.region));
    const growthScope=scoped&&(filters.region!=='all'||growthRegions.size<=1);
    let recent=[],previous=[],current=null,prior=null;
    let reason='同一シーズン・シリーズ・ゲーム形式・チーム人数・地域で揃えてね';
    let ready=false;
    if(growthScope){
      // Prefer five vs five windows, with a three-vs-three fallback for
      // expanding archives. Missing scores are never imputed to zero.
      for(const size of [5,3]){
        if(dated.length<size*2)continue;
        const a=dated.slice(0,size),b=dated.slice(size,size*2),am=summarize(a),bm=summarize(b);
        if([am.killMatches,am.vrMatches,bm.killMatches,bm.vrMatches].every(n=>n>=(size===5?15:10))&&
         [evidenceLevel(a).coverage,evidenceLevel(b).coverage].every(n=>n>=.75)){
          recent=a;previous=b;current=am;prior=bm;ready=true;
          reason='日付順の直近'+size+'枠と前'+size+'枠の同条件の実測差';
          break;
        }
      }
      if(!ready)reason='成長比較には最低6開催枠・前後各10試合・入力75%以上が必要';
    }
    const growth={
      ready,reason,
      recent:recent.map(r=>r.id),previous:previous.map(r=>r.id),
      recentDates:recent.length?[recent.at(-1).date,recent[0].date]:null,
      previousDates:previous.length?[previous.at(-1).date,previous[0].date]:null,
      current,prior,
      deltaKpm:ready?current.kpm-prior.kpm:null,
      deltaVrPp:ready?(current.vrRate-prior.vrRate)*100:null,
      confidence:ready?(()=>{
        const a=evidenceLevel(recent),b=evidenceLevel(previous);
        const weaker=a.level==='low'||b.level==='high'?a:b.level==='low'||a.level==='high'?b:a;
        return {...weaker,note:'前半 '+b.note+' / 後半 '+a.note};
      })():evidenceLevel(dated),
      windowsCompared:recent.length+previous.length
    };
    return {regional,format,finalStrength,growth,version:1,
      caveat:'対象は本人確認済みの掲載戦績のみ。未掲載大会は不参加・0キル・0VRを意味しません。複数形式のチームキルは比較しません。地域Ping・大会難易度・参加人数の差は補正していません。'};
  }
  function percentile(value,others){
    if(value==null||!Number.isFinite(value)||!others.length)return null;
    const less=others.filter(x=>x<value).length,equal=others.filter(x=>x===value).length;
    return Math.round(100*(less+equal/2)/others.length);
  }
  function cohort(players,opts,helpers){
    const selected=select(players,opts,helpers).rows;
    const allNames=new Set(selected.flatMap(roster));
    const summaries=[];
    for(const name of allNames){
      const own=forPlayer(selected,name).rows,quality=adequacy(own);
      if(quality.level!=='qualified')continue;
      const summary=summarize(own);
      if(summary.kpm!=null&&summary.vrRate!=null)summaries.push({name,...summary});
    }
    return summaries;
  }
  function classifyStyle(summary,rows,allRows,filters,helpers){
    const adequate=adequacy(rows);
    if(adequate.level!=='qualified')return {key:'unrated',label:STYLES.unrated,reason:'5開催枠・30試合以上の実測データが必要',confidence:adequate.level};
    if(filters.season==='all')return {key:'unrated',label:STYLES.unrated,reason:'相対比較では同じシーズンを指定してね',confidence:'incomparable'};
    if(filters.mode==='all'||filters.series==='all'||filters.team==='all')
      return {key:'unrated',label:STYLES.unrated,reason:'ゲーム形式・大会シリーズ・チーム人数を指定してください',confidence:'incomparable'};
    const peers=cohort(allRows,filters,helpers);
    if(peers.length<20)return {key:'unrated',label:STYLES.unrated,reason:'同条件で分析可能な比較対象が20名以上必要',confidence:'low',peers:peers.length};
    const attack=percentile(summary.kpm,peers.map(r=>r.kpm));
    const victory=percentile(summary.vrRate,peers.map(r=>r.vrRate));
    let key='balanced';
    if(attack-victory>=15&&attack>=60)key='attack';
    else if(victory-attack>=15&&victory>=60)key='victory';
    else if(attack<50||victory<50)return {key:'unrated',label:STYLES.unrated,reason:'比較対象内で攻撃・勝利の両面が高いとは言えず、タイプを保留',confidence:'incomparable',attack,victory,peers:peers.length};
    const breadth=filters.region==='all'?percentile(summary.regionCount,peers.map(r=>r.regionCount)):null;
    return {key,label:STYLES[key],attack,victory,breadth,peers:peers.length,
      reason:'同じシーズン・地域・チーム・ゲーム形式・大会シリーズの実測効率の相対位置'};
  }

  // Scouting v1: descriptive evidence only, never an inferred IGL/fragging role
  // or a subjective power rating. Unknown values stay unknown.
  function scouting(rows,stats,recent,filters,style){
    const windows=slotsCount(rows),sample=(matches,records)=>records>=5&&matches>=30?'評価可能':records>=3&&matches>=15?'暫定':'データ不足';
    const killRows=rows.filter(r=>good(r.matches)&&r.matches>0&&good(r.kills));
    const validMatches=killRows.reduce((sum,r)=>sum+r.matches,0);
    let killSpread=null;
    // Weighted standard deviation across *recorded event windows*, not individual match K/D.
    if(windows>=5&&killRows.length>=5&&validMatches>=30){
      const mean=killRows.reduce((sum,r)=>sum+r.kills,0)/validMatches;
      const variance=killRows.reduce((sum,r)=>sum+r.matches*Math.pow(r.kills/r.matches-mean,2),0)/validMatches;
      killSpread=Math.sqrt(Math.max(0,variance));
    }
    return {
      scope:'掲載済み・本人確認済み戦績に限る',
      team:filters.team,windows,regions:stats.regionCount,
      documentedFinals:stats.finalRecords,documentedPodiums:stats.prizeFinalTop3,
      attack:{value:stats.kpm,matches:stats.killMatches,records:stats.killRecords,level:sample(stats.killMatches,stats.killRecords)},
      victory:{value:stats.vrRate,matches:stats.vrMatches,records:stats.vrRecords,level:sample(stats.vrMatches,stats.vrRecords)},
      stability:{spread:killSpread,matches:validMatches,records:killRows.length,
        level:killSpread===null?'データ不足':'実測値'},
      momentum:{ready:recent.ready,reason:recent.reason,deltaKpm:recent.ready?recent.deltaKpm:null,
        deltaVrRate:recent.ready?recent.deltaVrRate:null},
      relative:style.key==='unrated'?null:{label:style.label,peers:style.peers},
      comparable:filters.season!=='all'&&filters.team!=='all'&&filters.mode!=='all'&&filters.series!=='all',
      limitations:'大会難易度・Ping・対面勝率・戦術ロールは未測定。キルとVRはチーム戦ではチーム合計。'
    };
  }
  function analyze(records,name,filters={},helpers={}){
    const f={...FILTER_DEFAULTS,...filters};
    const selection=select(records,{...f,region:'all'},helpers);
    const ownAll=forPlayer(selection.rows,name);
    const allRegionMetrics=regionStats(selection.rows,name);
    const chosen=forPlayer(f.region==='all'?selection.rows:selection.rows.filter(r=>r.region===f.region),name);
    const stats=summarize(chosen.rows);
    const affinity=regionAffinity(allRegionMetrics,f);
    const style=classifyStyle(stats,chosen.rows,records,f,helpers);
    const observed=observedTendency(chosen.rows,stats);
    const regionalSpecialties=regionalLeaders(allRegionMetrics,f);
    const monthly=new Map();
    for(const r of chosen.rows){
      const month=String(r.date||'').slice(0,7);
      if(!/^\d{4}-\d{2}$/.test(month))continue;
      if(!monthly.has(month))monthly.set(month,[]);
      monthly.get(month).push(r);
    }
    const trend=[...monthly].sort(([a],[b])=>a.localeCompare(b)).map(([month,rows])=>({month,...summarize(rows)}));
    const seasonCounts=new Map();
    for(const r of ownAll.rows){
      const season=typeof helpers.seasonOf==='function'?helpers.seasonOf(r):r.seasonId;
      if(!/^S\d+$/.test(String(season||'')))continue;
      const current=seasonCounts.get(season)||{season,matches:0,records:0};
      current.records++;
      if(good(r.matches)&&r.matches>0)current.matches+=r.matches;
      seasonCounts.set(season,current);
    }
    const recommendedSeason=[...seasonCounts.values()]
      .sort((a,b)=>b.matches-a.matches||Number(b.season.slice(1))-Number(a.season.slice(1)))[0]?.season||null;
    const overlapping=[...new Set([...ownAll.overlapping,...chosen.overlapping])];
    const recent=momentum(chosen.rows);
    const axes=fourAxisComparison(records,name,f,helpers,chosen.rows,allRegionMetrics,affinity);
    return {player:name,filters:f,stats,style,observedTendency:observed,regions:allRegionMetrics,affinity,axes,trend,
      insights:progressiveInsights(chosen.rows,stats,adequacy(chosen.rows),f),
      regionHighlights:regionHighlights(allRegionMetrics),
      recommendedScope:recommendedScope(ownAll.rows,helpers),
      specialties:regionalSpecialties,momentum:recent,scouting:scouting(chosen.rows,stats,recent,f,style),
      evidence:evidence(chosen.rows),recommendedSeason,
      available:ownAll.rows.length,overlapping,conflicts:selection.conflicts,
      quality:adequacy(chosen.rows),coverage:quality(stats,overlapping,selection.conflicts)};
  }
  // All-time profile: compare observed results within compatible groups before
  // combining them. This is a site-relative profile, not an official skill rating.
  // No assumption of field size, individual team kills, or unknown cash payouts.
  function allTimeProfiles(records,helpers={}){
    const rows=dedupe(records).rows.filter(r=>REGIONS.includes(r.region));
    const byPlayer=new Map(),meta=new Map(),slots=new Map();
    const known=x=>typeof x==='string'&&x.length>0&&x!=='unknown';
    const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
    const blend=parts=>{const p=parts.filter(([v])=>Number.isFinite(v));return p.length?p.reduce((s,[v,w])=>s+v*w,0)/p.reduce((s,[v,w])=>s+w,0):null};
    const shrink=(v,n)=>v==null?null:(v*n+50*8)/(n+8);
    const rounded=x=>x==null?null:Math.max(0,Math.min(100,Math.round(x)));
    const group=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value)};
    for(const r of rows){
      const c=helpers.classify?.(r)||{},season=helpers.seasonOf?.(r)||r.seasonId;
      const people=[...new Set(roster(r).filter(known))].filter(n=>!r.prEligiblePlayers||r.prEligiblePlayers.includes(n));
      const slot=JSON.stringify([season,r.date,r.region,r.tournamentId||c.id||r.event,windowKey(r)]);
      meta.set(r,{c,season,slot});
      for(const n of people)group(slots,JSON.stringify([n,slot]),{n,r});
    }
    for(const pair of slots.values())if(pair.length===1)group(byPlayer,pair[0].n,pair[0].r);
    const eligible=[...new Set([...byPlayer.values()].flat())],rankGroups=new Map(),killGroups=new Map(),vrGroups=new Map();
    const kpm=new Map(),vr=new Map(),rankScores=new Map(),killScores=new Map(),vrScores=new Map();
    for(const r of eligible){
      const {c,slot}=meta.get(r);
      // Actual rank compared only to other documented teams in this exact window.
      // This is NOT a top-X-percent-of-all-entrants estimate.
      if(good(r.rank)&&r.rank>0)group(rankGroups,slot,{r,v:-r.rank});
      if(!TEAMS.includes(c.team)||!known(c.mode)||!known(c.series)||!known(r.kind)||!good(r.matches)||!r.matches)continue;
      // Compare team kills only to other teams of the same size, mode, series and stage.
      // Pool across seasons and regions; never divide team kills into invented personal kills.
      const key=JSON.stringify([c.team,c.mode,c.series,r.kind]);
      if(good(r.kills)){kpm.set(r,r.kills/r.matches);group(killGroups,key,{r,v:kpm.get(r)})}
      if(good(r.vrs)&&r.vrs<=r.matches){vr.set(r,r.vrs/r.matches);group(vrGroups,key,{r,v:vr.get(r)})}
    }
    function scoreGroups(groups,out,minimum,distinctRank=false){
      for(const original of groups.values()){
        // Exact-window rank has one observation per documented placement.
        const list=distinctRank?original.filter((x,i,a)=>a.findIndex(y=>y.v===x.v)===i):original;
        if(list.length<minimum)continue;
        const ordered=list.map(x=>x.v).sort((a,b)=>a-b),scores=new Map();
        for(let i=0;i<ordered.length;){let j=i+1;while(j<ordered.length&&ordered[j]===ordered[i])j++;
          scores.set(ordered[i],100*(i+(j-i-1)/2)/(ordered.length-1));i=j}
        for(const x of original)out.set(x.r,scores.get(x.v));
      }
    }
    scoreGroups(rankGroups,rankScores,3,true);
    scoreGroups(killGroups,killScores,5);
    scoreGroups(vrGroups,vrScores,5);
    const stats=new Map(),cashKinds=new Set(['賞金決勝','決勝','Performance決勝','Practice決勝','賞金獲得']);
    for(const [name,own] of byPlayer){
      const ranks=own.filter(r=>rankScores.has(r)).map(r=>rankScores.get(r));
      const kills=own.filter(r=>killScores.has(r)).map(r=>killScores.get(r));
      const wins=own.filter(r=>vrScores.has(r)).map(r=>vrScores.get(r));
      let cash=0,cashKnown=0,matchCount=0,matchRecords=0;
      const seasons=new Set(),regions=new Set(),teams=new Set(),modes=new Set(),series=new Set();
      for(const r of own){
        const {c,season}=meta.get(r);
        if(known(season))seasons.add(season);regions.add(r.region);
        if(TEAMS.includes(c.team))teams.add(c.team);if(known(c.mode))modes.add(c.mode);if(known(c.series))series.add(c.series);
        if(good(r.matches)&&r.matches>0){matchCount+=r.matches;matchRecords++}
        const amount=helpers.individualPrize?.(r);
        if(Number.isFinite(amount)&&amount>0){cash+=amount;cashKnown++}
        else if(r.prize===0&&cashKinds.has(r.kind))cashKnown++;
      }
      const mean=avg(ranks),sorted=ranks.slice().sort((a,b)=>a-b);
      const low=ranks.length>=3?sorted[Math.floor((sorted.length-1)*.25)]:null;
      // The lower-quartile rank score rewards avoiding poor results rather than
      // rewarding a consistently low finish just because its variance is small.
      const stability=low==null?null:shrink(blend([[mean,.4],[low,.6]]),ranks.length);
      stats.set(name,{records:own.length,matches:matchCount,matchRecords,cash:cashKnown?cash:null,cashKnown,
        seasons:seasons.size,regions:regions.size,teams:teams.size,modes:modes.size,series:series.size,
        rankRecords:ranks.length,killRecords:kills.length,vrRecords:wins.length,
        rankScore:shrink(mean,ranks.length),killScore:shrink(avg(kills),kills.length),
        vrScore:shrink(avg(wins),wins.length),stability});
    }
    const distributions=new Map();
    for(const key of ['cash','records','matches','seasons','regions','teams','modes','series']){
      const values=[...stats.values()].filter(x=>key!=='matches'||x.matchRecords>0).map(x=>x[key]).filter(Number.isFinite).sort((a,b)=>a-b);
      const scores=new Map();
      for(let i=0;i<values.length;){let j=i+1;while(j<values.length&&values[j]===values[i])j++;
        scores.set(values[i],values.length===1?50:100*(i+(j-i-1)/2)/(values.length-1));i=j}
      distributions.set(key,scores);
    }
    const out=new Map();
    for(const [name,x] of stats){
      const p=key=>distributions.get(key).get(x[key])??null;
      const scores={
        achievement:rounded(blend([[p('cash'),.35],[x.rankScore,.35],[x.vrScore,.30]])),
        combat:rounded(x.killScore),
        stability:rounded(x.stability),
        experience:rounded(blend([[p('records'),.4],[x.matchRecords?p('matches'):null,.3],[p('seasons'),.15],[p('regions'),.15]])),
        adaptability:rounded(blend([[x.teams?p('teams'):null,.25],[x.modes?p('modes'):null,.25],[p('regions'),.25],[x.series?p('series'):null,.25]]))
      };
      const vals=Object.values(scores);
      out.set(name,{...x,scores,overall:vals.every(Number.isFinite)?rounded(avg(vals)):null,
        population:stats.size,confidence:x.records>=10&&Math.min(x.rankRecords,x.killRecords,x.vrRecords)>=5?'充実':x.records>=3?'参考':'少数記録'});
    }
    return out;
  }

  return Object.freeze({VERSION:3,allTimeProfiles,REGIONS,TEAMS,FILTER_DEFAULTS,STYLES,dedupe,windowKey,select,forPlayer,
    summarize,slotsCount,adequacy,evidenceLevel,fourAxisComparison,observedTendency,progressiveInsights,regionHighlights,recommendedScope,regionAffinity,regionalLeaders,quality,momentum,evidence,percentile,cohort,scouting,analyze});
});
