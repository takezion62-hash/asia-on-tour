/* ASIA ON TOUR Power Ranking v1.13 — source-backed qualification auditing and safe participation scoring */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./aot-pr-rules.js') : root.AotPRRules);
  if (node) module.exports = api;
  else root.AotPR = api;
})(typeof globalThis === 'object' ? globalThis : this, function (rules) {
  'use strict';
  if (!rules || typeof rules.get !== 'function') throw Error('AOT PR evidence registry missing');

  const VERSION = '1.13.11';
  const REGIONS = Object.freeze({ EU: 1.4, BR: 1.3, NAC: 1.2, NAE: 1.2, ME: 1.1, OCE: 1.1, NAW: 1.0 });
  // URL recognition derives from the same region codes as PR scoring.
  // A supported region does not imply that a historical qualification rule exists.
  const REGION_ALTERNATION = Object.keys(REGIONS).join('|');
  const regionPattern = (prefix, flags = '', capture = false) =>
    new RegExp(prefix + (capture ? '(' : '(?:') + REGION_ALTERNATION + ')$', flags);
  const ROUND_REGION_PATTERNS = Object.freeze({
    fncsQualifier: regionPattern('_Event(\\d+)_', 'i'),
    iconQualifier: regionPattern('_Qualifier_', 'i'),
    roundOne: regionPattern('Round_?1_', 'i'),
    fncsFinal: regionPattern('^S42_FNCSDivisionalCup_Division1_Week(\\d+)Final_'),
    reloadFinal: regionPattern('^S41_ReloadSoloVictoryCup_Round2_Day\\d+_'),
    roundTwo: regionPattern('_Event\\d+_?Round2_'),
    trackerEvent: regionPattern('^/events/epicgames_(S\\d+_[a-zA-Z0-9_]+)_', '', true)
  });
  const STAGES = Object.freeze({ '予選': 0.35, '賞金決勝': 1, '決勝': 1, 'Practice決勝': 1,
    'Performance決勝': 1, 'スキン大会': 1, 'コスメ大会': 1, 'Test Cup': 1, '参加確認': 0.35 });
  const TEAM_SIZES = Object.freeze({ solo: 1, duo: 2, trio: 3, squad: 4 });
  const SKIN_KINDS = new Set(['スキン大会', 'コスメ大会']);
  const SKIN_SERIES = new Set(['skin-cup', 'override-series']); // legacy Override data also skin-rated
  const OTHER_COSMETIC_SERIES = new Set(['icon-cup']);
  const SCORED_SERIES = new Set(['fncs', 'performance-evaluation', 'victory-cup', 'cash-cup', 'unreal-cup', 'nvidia-cup', 'playstation-cup', 'test-cup', ...SKIN_SERIES, ...OTHER_COSMETIC_SERIES]);
  // A confirmed advancement is meaningful, but worth less than the smallest cash award (20pt/VR).
  const QUALIFICATION_BASE = 10;
  const QUALIFYING_SERIES = new Set(['fncs', 'performance-evaluation', 'victory-cup', 'cash-cup', 'unreal-cup', 'playstation-cup', 'skin-cup', 'override-series', 'icon-cup']);

  function eventMultiplier(record, tournament) {
    if (!tournament || !SCORED_SERIES.has(tournament.series)) return null;
    // Test Cups reward verified overseas participation, without competing with cash cups.
    if (tournament.series === 'test-cup') return record.kind === 'Test Cup' || record.kind === '参加確認' ? 0.25 : null;
    if (record.kind === 'Test Cup') return null; // never treat a test as a higher-paying series
    // NickEh30 is mixed reward: cosmetic qualifier, paid-VR final. Its series tags
    // are shared by the event but cannot imply the same reward or weight per round.
    if ((record.participationOnly===true || record.kind==='参加確認') && tournament.series==='icon-cup' &&
      ['nickeh30-icon-cup','playstation-clix-cup-battle-royale'].includes(tournament.subtype)) return 0.5;
    if (tournament.series === 'icon-cup' && ['nickeh30-icon-cup', 'playstation-clix-cup-battle-royale'].includes(tournament.subtype) &&
      Array.isArray(tournament.additionalSeries) && tournament.additionalSeries.includes('skin-cup')) {
      return record.kind === '予選' || SKIN_KINDS.has(record.kind) ? 0.50 :
        ['決勝', '賞金決勝'].includes(record.kind) ? 1.20 : null;
    }
    if (tournament.series === 'icon-cup' && Array.isArray(tournament.additionalSeries) &&
      tournament.additionalSeries.includes('skin-cup')) return 0.50;
    if (OTHER_COSMETIC_SERIES.has(tournament.series)) return 0.35;
    if (SKIN_KINDS.has(record.kind) || SKIN_SERIES.has(tournament.series)) return 0.50;
    if (tournament.series === 'performance-evaluation') return 1.2;
    if (tournament.series === 'fncs') {
      if (['fncs-division-1', 'fncs-division-1-practice'].includes(tournament.subtype)) return 1.4;
      return 1.6; // Major, Heats, LCQ and other verified FNCS tiers
    }
    if (tournament.series === 'victory-cup' || tournament.series === 'cash-cup' || tournament.series === 'unreal-cup' || tournament.series === 'nvidia-cup' || tournament.series === 'playstation-cup') return 1;
    return null; // classification unknown: do not guess the importance of the event
  }

  // Bonus is for a verified cash achievement, not a conversion from USD to points.
  // Only an eligible *personal* payout qualifies; unknown duo shares are withheld.
  const CASH_FINALS = new Set(['賞金決勝', '決勝', 'Practice決勝', 'Performance決勝']);
  function confirmedCash(record, people, individualPrize) {
    if (record.verified !== true || record.reported || record.partial || !CASH_FINALS.has(record.kind) ||
      typeof record.prize !== 'number' || !Number.isFinite(record.prize) || record.prize <= 0) return false;
    if (typeof individualPrize === 'function') {
      const amount = individualPrize(record);
      return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount <= record.prize;
    }
    if (people.length === 1) return true;
    return Number.isFinite(record.prizePerPlayer) && record.prizePerPlayer > 0 &&
      record.prizePerPlayer * people.length <= record.prize + 0.001;
  }

  // Official rules: these two BR Icon Cups give cosmetics in qualifiers,
  // but cash per VR in finals. Reuse the established Victory Cup 20pt/VR.
  // Payout tables validate already-recorded prize data; never create it.
  function mixedPaidRule(t){
    const r=rules.get(t?.id)?.mixed;
    return r&&t.seasonId===r.season&&t.series==='icon-cup'&&
      t.team==='solo'&&Array.isArray(t.sourceEventIds)&&t.sourceEventIds.includes(r.root)?r:null;
  }
  // The reviewed screenshot exceptions bind to the Tracker profile IDs
  // preserved in the published evidence, not the mutable display names.
  // These UUIDs are Tracker profile identifiers, not assumed Epic account IDs.
  // Require an unambiguous current roster-to-profile mapping and a complete
  // exact ID set. Never infer identity from spelling, aliases, or a URL slug.
  function trackerProfileId(source){
    if(typeof source!=='string')return null;
    try{
      const u=parsedSource(source);
      if(u.protocol!=='https:'||u.username||u.password||u.hash||
        !['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)||
        !/^\/profile\/all\/[^/]+\/events\/?$/.test(u.pathname))return null;
      const ids=u.searchParams.getAll('id');
      return ids.length===1&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0])?ids[0].toLowerCase():null;
    }catch{return null}
  }
  function matchesReviewedRoster(row,expectedIds){
    if(!row||row.verified!==true||row.reported===true||row.partial===true||
      row.reviewOnly===true||row.participationOnly===true)return false;
    const roster=Array.isArray(row.players)&&row.players.length?row.players:[row.player];
    if(roster.length!==expectedIds.length||new Set(roster).size!==roster.length||
      roster.some(name=>typeof name!=='string'||!name.trim())||row.player!==roster.join(' / '))return false;
    let ids=[];
    if(row.profiles!==undefined){
      if(!Array.isArray(row.profiles)||row.profiles.length!==roster.length||
        new Set(row.profiles.map(p=>p?.name)).size!==roster.length||
        row.profiles.some(p=>!roster.includes(p?.name)))return false;
      ids=row.profiles.map(p=>trackerProfileId(p.url));
    }
    if(row.profileUrl!==undefined){
      if(roster.length!==1)return false;
      const id=trackerProfileId(row.profileUrl);
      if(!id||(ids.length&&ids[0]!==id))return false;
      ids=[id];
    }
    return ids.length===expectedIds.length&&new Set(ids).size===ids.length&&
      ids.every(id=>id!==null&&expectedIds.includes(id));
  }
  // The catalog records an independently reviewed Clix final screenshot
  // for exactly this row, whose original Tracker URL lacks a round query.
  function verifiedClixScreenshot(row,t){
    return t?.id==='ch7s2-playstation-clix-cup-br'&&row.id==='s40-naw-playstation-clix-cup-final-20260503-meiru'&&
      row.seasonId==='S40'&&row.region==='NAW'&&row.date==='2026-05-03'&&
      matchesReviewedRoster(row,['2afccdfc-1f6a-402a-a5d3-a5024332d8ef'])&&
      row.kind==='賞金決勝'&&row.round==='Session 1 · Round 2 / 賞金決勝'&&
      row.rank===4&&row.points===100&&row.kills===9&&row.vrs===1&&row.prize===250&&
      row.source==='https://fortnitetracker.com/events/epicgames_S40_PlayStationCupClix_NAW';
  }
  function mixedOfficialRound(row,t,final){
    const rule=mixedPaidRule(t);
    if(!rule||!Object.hasOwn(rule.rates,row.region)||
      (row.seasonId!=null&&row.seasonId!==rule.season))return false;
    if(final&&verifiedClixScreenshot(row,t))return true;
    return sourceRound(row)===rule.root+'_'+(final?'Final':'Qualifier')+'_'+row.region&&
      verifiedQualificationSource(row,t,false);
  }
  function bonusPolicy(tournament,record) {
    if(mixedPaidRule(tournament)){
      return CASH_FINALS.has(record.kind)&&mixedOfficialRound(record,tournament,true)
        ?{mode:'vr',base:20,mixed:true}:null;
    }
    if (tournament.series === 'fncs') return {
      mode: 'event', base: ['fncs-division-1', 'fncs-division-1-practice'].includes(tournament.subtype) ? 60 : 80
    };
    if (tournament.series === 'performance-evaluation') return { mode: 'vr', base: 40 };
    if (tournament.series === 'victory-cup') return { mode: 'vr', base: 20 };
    if (['playstation-cup','unreal-cup','nvidia-cup'].includes(tournament.series)) return { mode: 'event', base: 30 }; // placement-based paid final
    if (tournament.series === 'cash-cup') {
      // Victory Cash Cups explicitly award by VR; ordinary Cash Cups are placement based.
      const isVictory = /victory/i.test(String(tournament.subtype || '')) ||
        /victory\s+cash\s+cup/i.test(String(tournament.name || ''));
      return isVictory ? { mode: 'vr', base: 20 } : { mode: 'event', base: 30 };
    }
    return null; // No invented cash bonuses for skin, test or Icon series.
  }

  // Cache parsing by the exact immutable URL string, not by a mutable record.
  // A bounded cache also reuses the same leaderboard across many players.
  // URL objects never escape the module and are only read by evidence checks.
  const sourceURLCache=new Map();
  function parsedSource(source){
    if(typeof source!=='string')return new URL(source);
    if(sourceURLCache.has(source)){
      const url=sourceURLCache.get(source);
      if(url===null)throw new TypeError('Invalid source URL');
      return url;
    }
    if(sourceURLCache.size>=8192)sourceURLCache.clear();
    try{const url=new URL(source);sourceURLCache.set(source,url);return url}
    catch(error){sourceURLCache.set(source,null);throw error}
  }
  const sourceRoundCache=new Map();
  function sourceRound(record) {
    const source=record.source;
    if(typeof source==='string'&&sourceRoundCache.has(source))return sourceRoundCache.get(source);
    let round=null;
    try {
      const url = parsedSource(source);
      if (['fortnitetracker.com', 'www.fortnitetracker.com', 'fortnite.com', 'www.fortnite.com'].includes(url.hostname.toLowerCase()))
        round=url.searchParams.get('window') || url.searchParams.get('round') || null;
    } catch {}
    if(typeof source==='string'){
      if(sourceRoundCache.size>=8192)sourceRoundCache.clear();
      sourceRoundCache.set(source,round);
    }
    return round;
  }

  // Only *published official, season- and series-specific* advancement limits.
  // No cutoff is invented for FNCS, Cash Cups, Performance Evaluation or unknown cups.
  function officialQualificationCutoff(record,tournament) {
    if (!record || !tournament || (record.seasonId!=null && tournament.seasonId!==record.seasonId) ||
      !Object.hasOwn(REGIONS,record.region)) return null;
    const policy=rules.get(tournament.id);
    if(!policy||!Object.hasOwn(policy.advance,record.region))return null;
    if(policy.mixed&&!mixedPaidRule(tournament))return null;
    if(!(policy.legacyCutoffSeasons||[policy.season]).includes(tournament.seasonId))return null;
    return policy.advance[record.region];
  }

  // The official cutoff is usable only when the recorded Round 1 leaderboard
  // URL identifies the exact catalog event and the same region. Page rank
  // alone, a fabricated round, or a contradictory URL are never enough.
  // Only explicitly registered source-event / window-root pairs may use
  // these formats. Region and season checks remain independent of PR weights.
  function verifiedPolicyWindow(record,tournament){
    const policy=rules.get(tournament?.id),w=policy?.windowProof;
    if(!w||policy.season!==tournament.seasonId||!Object.hasOwn(policy.advance,record.region)||
      !Array.isArray(tournament.sourceEventIds)||!tournament.sourceEventIds.includes(w.eventId))return null;
    const identity=officialWindowIdentity(record,tournament);
    if(!identity)return null;
    const [event,round]=JSON.parse(identity);
    if(event!==w.eventId||!round.startsWith(w.root+'_')||!round.endsWith('_'+record.region))return null;
    const suffix=round.slice(w.root.length+1,-record.region.length-1);
    if(w.format==='named'){
      if(suffix==='Qualifier')return {cycle:'official-single-cycle',round:1};
      if(suffix==='Final')return {cycle:'official-single-cycle',round:2};
      return null;
    }
    if(w.format==='day'){
      const m=suffix.match(/^Round_?([12])_Day([1-9]\d*)$/);
      return m?{cycle:'day-'+m[2],round:Number(m[1])}:null;
    }
    const m=suffix.match(/^Event([1-9]\d*)_?Round_?([12])$/);
    return m?{cycle:'event-'+m[1],round:Number(m[2])}:null;
  }
  function verifiedQualificationSource(record,tournament,requireRoundOne=true) {
    if(rules.get(tournament?.id)?.windowProof){
      const w=verifiedPolicyWindow(record,tournament);
      return !!w&&(!requireRoundOne||w.round===1);
    }
    const id=sourceRound(record);
    if (!id || !Array.isArray(tournament?.sourceEventIds)) return false;
    // Newly reviewed historical events require a complete official Event/round
    // identifier; neither a date nor a display label can establish this proof.
    if(rules.get(tournament.id)?.strictEventRound){
      const m=id.match(/^(.*)_Event\d+_?Round_?([12])_([A-Z]+)$/);
      if(!m||!tournament.sourceEventIds.includes(m[1])||m[3]!==record.region||
        (requireRoundOne&&m[2]!=='1')||!officialWindowIdentity(record,tournament))return false;
    }
    const fncsWindow=id.match(ROUND_REGION_PATTERNS.fncsQualifier);
    const fncsWeek=String(record.round||'').match(/Week\s*(\d+)/i);
    const mixed=mixedPaidRule(tournament);
    const qualifier=mixed
      ? id===mixed.root+'_Qualifier_'+record.region
      : tournament.id==='ch7s4-fncs-division-1-practice'
        ? !!fncsWindow && !!fncsWeek && fncsWindow[1]===fncsWeek[1] && /Round\s*1/u.test(record.round)
        : ROUND_REGION_PATTERNS.roundOne.test(id);
    if ((requireRoundOne && !qualifier) || !id.endsWith('_'+record.region)) return false;
    try {
      const u=parsedSource(record.source);
      const hosts=['fortnitetracker.com','www.fortnitetracker.com','fortnite.com','www.fortnite.com'];
      if (!hosts.includes(u.hostname.toLowerCase()) || !['http:','https:'].includes(u.protocol)) return false;
      // Epic leaderboard links can retain the viewer's region in ?region=;
      // the selected ?round=/ ?window= suffix determines the actual scoreboard region.
      const parts=u.pathname.split('/').filter(Boolean);
      let sourceEvent=parts.find(p=>/^S\d+_/i.test(p)) ||
        parts.find(p=>/^epicgames_S\d+_/i.test(p))?.replace(/^epicgames_/i,'') || null;
      if (sourceEvent?.endsWith('_'+record.region)) sourceEvent=sourceEvent.slice(0,-record.region.length-1);
      const officialRoundRoot=tournament.sourceEventIds.some(key=>id.startsWith(key+'_')) ||
        (tournament.id==='ch7s4-performance-evaluation-trios' &&
          id.startsWith('S42_PerformanceEvaluation_Event'));
      return tournament.sourceEventIds.includes(sourceEvent) &&
        id.startsWith(tournament.seasonId+'_') && (!requireRoundOne || officialRoundRoot);
    } catch { return false; }
  }

  // Two independently reviewed old OCE duos screenshots omit the Tracker
  // window parameter. They identify Round 1 and ranks 4/14; Epic's S42
  // Zero Build Reload Cash Cup rule advances the top 20 teams of each region.
  // Restrict this exception to exactly the confirmed archive IDs and source;
  // an arbitrary event URL without a round never establishes advancement.
  const VERIFIED_SCREENSHOT_ROWS=new Map([
    ['s42-oce-reload-zb-duos-qual-20261018-reo-romii',
      {profileIds:['25945a39-f156-4a22-aab8-ea7808feac98','765aceae-b41b-44f7-9d8b-dd28fa6f6367'],rank:4,points:559,kills:107,vrs:3}],
    ['s42-oce-reload-zb-duos-qual-20261018-uptemp-vuradd0',
      {profileIds:['4f7ce671-8b8a-421d-9566-7bce7ddcb3b5','ddb6640a-21b8-42bc-80ff-f0218dcb7005'],rank:14,points:539,kills:71,vrs:3}]
  ]);
  function verifiedScreenshotQualification(record,tournament) {
    const expected=VERIFIED_SCREENSHOT_ROWS.get(record.id);
    if (!expected) return false;
    const {profileIds,...standing}=expected;
    if (!matchesReviewedRoster(record,profileIds) || Object.entries(standing).some(([k,v])=>record[k]!==v) ||
      tournament?.id!=='ch7s4-reload-zero-build-duos-cash-cup' ||
      record.date!=='2026-10-18' || record.region!=='OCE' ||
      record.round!=='予選 / Event・Round番号未確認' ||
      !/ユーザー提供.*OCE.*予選のFortnite Tracker画像で/u.test(String(record.note||''))) return false;
    try{
      const u=parsedSource(record.source);
      return ['https:'].includes(u.protocol) &&
        ['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname.toLowerCase()) &&
        u.pathname==='/events/epicgames_S42_ReloadCashCup_DuosZB_OCE' &&
        !u.searchParams.get('window') && !u.searchParams.get('round');
    }catch{return false}
  }

  // Return an evidence code only for a *verified qualifier performance*.
  // Even a published final alone is not used to invent a missing qualifier row.
  function qualificationEvidence(record,tournament) {
    if (!record || record.verified!==true || record.kind!=='予選' ||
      record.participationOnly===true || record.reported===true ||
      record.reviewOnly===true || record.qualification==='outside-cutoff' ||
      record.status==='通過圏外' || !QUALIFYING_SERIES.has(tournament?.series)) return null;
    const cutoff=officialQualificationCutoff(record,tournament);
    // Contradictory ranks cannot win even when a label or note claims success.
    if (cutoff!==null && Number.isInteger(record.rank) && record.rank>cutoff) return null;
    if (/予選(?:突破|通過)/u.test(String(record.round||''))) return 'explicit';
    // A partial statistical record may still explicitly and reliably prove advancement.
    // But never infer an advance from cutoff/note when its round details are partial.
    if (record.partial===true) return null;
    const note=String(record.note||'');
    const positivelyConfirmed=/(?:予選(?:突破|通過)|決勝(?:[0-9,]+位)?へ進出|週末決勝へ|(?:^|[。；、\s])決勝進出(?:[。、\s]|を確認))/u.test(note);
    const contrary=/(?:予選(?:突破|通過).{0,14}(?:未確認|不明|できず|失敗|ならず)|決勝進出.{0,10}(?:未確認|不明|できず|ならず))/u.test(note);
    if (positivelyConfirmed && !contrary && verifiedQualificationSource(record,tournament,!!(rules.get(tournament.id)?.strictEventRound||rules.get(tournament.id)?.windowProof))) return 'verified-note';
    if (cutoff!==null && Number.isInteger(record.rank) && record.rank>0 &&
      verifiedScreenshotQualification(record,tournament)) return 'verified-screenshot';
    if (cutoff!==null && Number.isInteger(record.rank) && record.rank>0 &&
      verifiedQualificationSource(record,tournament)) return 'official-cutoff';
    return null;
  }

  // A genuine, source-verified Finals appearance proves advancement only
  // in events whose official rules require Round 1 qualification. No bonus
  // for finals without a round identifier or older, unverified rulebooks.
  function verifiedFinalEvidence(record,tournament) {
    if (!record || !tournament || !rules.get(tournament.id)?.finalProof ||
      record.verified!==true || record.participationOnly===true ||
      record.partial===true || record.reported===true || record.reviewOnly===true ||
      !CASH_FINALS.has(record.kind) || !Number.isInteger(record.rank) || record.rank<1 ||
      officialQualificationCutoff(record,tournament)===null) return null;
    if(rules.get(tournament.id)?.windowProof)return record.rank<=officialQualificationCutoff(record,tournament)&&verifiedPolicyWindow(record,tournament)?.round===2?'verified-final':null;
    if(mixedPaidRule(tournament))return mixedOfficialRound(record,tournament,true)?'verified-final':null;
    if(!verifiedQualificationSource(record,tournament,false))return null;
    const id=sourceRound(record),region=record.region;
    if (!id || !id.endsWith('_'+region)) return null;
    const exact=tournament.sourceEventIds?.some(base=>id.startsWith(base+'_'));
    if (rules.get(tournament.id)?.finalProof==='fncs-week') {
      const week=id.match(ROUND_REGION_PATTERNS.fncsFinal);
      const label=String(record.round||'').match(/Week\s*(\d+)/i);
      return week && label && week[1]===label[1] ? 'verified-final' : null;
    }
    if (rules.get(tournament.id)?.finalProof==='reload-day') {
      return exact && ROUND_REGION_PATTERNS.reloadFinal.test(id)
        ? 'verified-final' : null;
    }
    const officialRoundRoot=exact || (tournament.id==='ch7s4-performance-evaluation-trios' &&
      /^S42_PerformanceEvaluation_Event\d+Round2_/.test(id));
    return officialRoundRoot && ROUND_REGION_PATTERNS.roundTwo.test(id)
      ? 'verified-final' : null;
  }


  // Cross-date suppression requires an exact, catalog-backed leaderboard
  // window, not a display label or an assumed timezone conversion.
  function officialWindowIdentity(row,t) {
    if(!row||!t||!t.id||!t.seasonId||!Object.hasOwn(REGIONS,row.region)||
      (row.seasonId!=null&&row.seasonId!==t.seasonId)||
      !Array.isArray(t.sourceEventIds)||typeof row.date!=='string'||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||
      new Date(row.date).toISOString().slice(0,10)!==row.date)return null;
    try{
      const u=parsedSource(row.source);
      if(u.protocol!=='https:'||u.username||u.password)return null;
      const epic=['fortnite.com','www.fortnite.com'].includes(u.hostname)&&
        u.pathname.match(/^\/competitive\/events\/([^/]+)\/?$/);
      const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&
        u.pathname.match(ROUND_REGION_PATTERNS.trackerEvent);
      const event=epic?decodeURIComponent(epic[1]):tracker?tracker[1]:null;
      const round=epic?u.searchParams.get('round'):tracker?u.searchParams.get('window'):null;
      if(!t.sourceEventIds.includes(event)||!round||!round.startsWith(t.seasonId+'_')||
        !round.endsWith('_'+row.region)||(tracker&&tracker[2]!==row.region)||
        (epic&&u.searchParams.has('region')&&u.searchParams.get('region')!==row.region))return null;
      return stable([event,round]);
    }catch{return null}
  }
  // Cache only for one calculation/merge, including invalid identities.
  // Both row and classification identity matter; never reuse stale evidence
  // between independently supplied datasets or classifiers.
  function createWindowResolver(identify=officialWindowIdentity) {
    const cache=new WeakMap();
    return (row,t)=>{
      if(!row||typeof row!=='object'||!t||typeof t!=='object')return null;
      let categories=cache.get(row);
      if(!categories){categories=new WeakMap();cache.set(row,categories)}
      if(categories.has(t))return categories.get(t);
      const window=identify(row,t);
      const value=window===null?null:{prefix:JSON.stringify([t.id,row.region,window]),day:Date.parse(row.date)/86400000};
      categories.set(t,value);
      return value;
    };
  }
  // One lookup per row/category; adjacent dates are simple numeric probes.
  // Keep each actual date; do not merge a chain of dates transitively.
  function createWindowIndex(resolve=createWindowResolver()) {
    const entries=new Map();
    function key(info,name){return JSON.stringify([name,info.prefix])}
    return {
      add(row,t,name){
        const info=resolve(row,t);if(info===null)return;
        const k=key(info,name);
        let days=entries.get(k);if(!days){days=new Set();entries.set(k,days)}
        days.add(info.day);
      },
      has(row,t,name){
        const info=resolve(row,t);if(info===null)return false;
        const days=entries.get(key(info,name));
        return !!days&&(days.has(info.day)||days.has(info.day-1)||days.has(info.day+1));
      }
    };
  }

  const sessionKeyCache=new WeakMap();
  function sessionKey(record) {
    const round=record.round,source=record.source;
    const cacheable=typeof record==='object'&&record!==null&&
      (typeof round==='string'||round==null)&&(typeof source==='string'||source==null);
    const cached=cacheable?sessionKeyCache.get(record):null;
    if(cached&&cached.source===source&&cached.round===round)return cached.key;
    const identifiers = new Map();
    // Keep every explicit scheduling axis; rounds share attendance, sessions do not.
    // The trusted source takes precedence, while the recorded label can fill gaps.
    for (const round of [sourceRound(record), record.round]) {
      for (const match of String(round || '').matchAll(/(?:^|[^a-z])(Event|Session|Week|Day)[\s_.-]*(\d+)/gi)) {
        const word = match[1].toLowerCase();
        if (!identifiers.has(word)) identifiers.set(word, match[2]);
      }
    }
    const key=['event', 'session', 'week', 'day'].filter(word => identifiers.has(word))
      .map(word => word + '-' + identifiers.get(word)).join('|') || 'unspecified';
    if(cacheable)sessionKeyCache.set(record,{source,round,key});
    return key;
  }

  // FNCS's qualifier URL identifies Event3, whereas the finals URL says
  // Week3Final. Both refer to the same competition week. Preserve the
  // ordinary session key for all other events and attendance calculation.
  function qualificationSessionKey(record,tournament) {
    const w=verifiedPolicyWindow(record,tournament);
    if(w)return w.cycle;
    // Both official windows identify the same one-off event even when
    // the display label contains no Event/Session/Week/Day number.
    if(mixedOfficialRound(record,tournament,record.kind!=='予選'&&record.kind!=='参加確認'))
      return 'official-single-cycle';
    if(tournament?.id==='ch7s4-fncs-division-1-practice'){
      const label=String(record.round||'').match(/Week\s*(\d+)/i);
      if(label)return 'week-'+Number(label[1]);
      const code=sourceRound(record)?.match(/_Week(\d+)Final_/i);
      if(code)return 'week-'+Number(code[1]);
    }
    return sessionKey(record);
  }

  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
    return JSON.stringify(value);
  }
  function cleanPeople(record, names) {
    const supplied=names(record);
    const original=[...new Set((Array.isArray(supplied)?supplied:[]).filter(name=>typeof name==='string'&&name.trim()))];
    if(record?.participationOnly!==true)return original;
    // Members absent from the whitelist already have a published record for
    // the same session. No double-scoring a single player in a mixed duo.
    if(!Array.isArray(record.prEligiblePlayers))return [];
    const allowed=new Set(record.prEligiblePlayers);
    return original.filter(name=>allowed.has(name));
  }

  // Published, manually approved participation-only records are scored like
  // verified archive participation, but never count as cash or qualification.
  function verifiedPublishedAttendance(row,t) {
    if(!row||row.kind!=='参加確認'||row.participationOnly===true||
      row.verified!==true||row.reviewOnly===true||row.reported===true||row.partial===true||
      !(row.prize===null||row.prize===0)||!t||t.id!==row.tournamentId||
      t.name!==row.event||t.seasonId!==row.seasonId||
      !Object.hasOwn(REGIONS,row.region)||
      ![undefined,null,'unverified','outside-cutoff'].includes(row.qualification)||
      ![undefined,null,'出場確認','通過圏外'].includes(row.status)||
      typeof row.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||
      !Number.isFinite(Date.parse(row.date))||
      new Date(row.date).toISOString().slice(0,10)!==row.date||
      (row.rank!=null&&(!Number.isSafeInteger(row.rank)||row.rank<1))||
      (row.points!=null&&(!Number.isSafeInteger(row.points)||row.points<0))||
      (row.kills!=null&&(!Number.isSafeInteger(row.kills)||row.kills<0))||
      (row.vrs!=null&&(!Number.isSafeInteger(row.vrs)||row.vrs<0))||
      (row.matches!=null&&(!Number.isSafeInteger(row.matches)||row.matches<1))||
      (row.vrs!=null&&row.matches!=null&&row.vrs>row.matches))return false;
    const size=TEAM_SIZES[t.team];
    const people=Array.isArray(row.players)&&row.players.length?row.players:[row.player];
    if(!size||people.length!==size||new Set(people).size!==size||
      people.some(p=>typeof p!=='string'||!p.trim())||
      row.player!==people.join(' / '))return false;
    try{
      const u=parsedSource(row.source);
      if(u.protocol!=='https:'||u.username||u.password||u.hash||
        !Array.isArray(t.sourceEventIds))return false;
      const epic=u.hostname==='www.fortnite.com'&&u.pathname.match(/^\/competitive\/events\/([^/]+)\/$/);
      const tracker=['fortnitetracker.com','www.fortnitetracker.com'].includes(u.hostname)&&
        u.pathname.match(ROUND_REGION_PATTERNS.trackerEvent);
      const event=epic?decodeURIComponent(epic[1]):tracker?tracker[1]:null;
      const round=epic?u.searchParams.get('round'):tracker?u.searchParams.get('window'):null;
      return (epic&&u.searchParams.get('region')===row.region||
        tracker&&tracker[2]===row.region)&&
        t.sourceEventIds.includes(event)&&
        typeof round==='string'&&round.startsWith(row.seasonId+'_')&&
        round.endsWith('_'+row.region);
    }catch{return false}
  }

  // Stable ordering for evidence selection and point attribution. IDs are
  // unique after conflict rejection; anonymous ties use canonical content.
  function recordOrder(a,b) {
    return String(a.date||'').localeCompare(String(b.date||'')) ||
      String(a.id||'').localeCompare(String(b.id||'')) ||
      stable(a).localeCompare(stable(b));
  }
  function uniqueRecords(records, names, classify, individualPrize) {
    const byId = new Map(), anonymous = [], conflicts = new Set();
    for (const record of records) {
      if (!record || typeof record !== 'object') continue;
      if (typeof record.id !== 'string' || !record.id) { anonymous.push(record); continue; }
      if (!byId.has(record.id)) byId.set(record.id, [record]);
      else byId.get(record.id).push(record);
    }
    const chosen = [...anonymous]; let duplicateCount = 0, conflictingCount = 0;
    for (const group of byId.values()) {
      // A singleton cannot conflict with itself. Serialize only duplicate IDs.
      if (group.length>1&&group.some(item => stable(item) !== stable(group[0]))) {
        conflicts.add(group[0].id); conflictingCount++; duplicateCount += group.length;
      } else { chosen.push(group[0]); duplicateCount += group.length - 1; }
    }
    // Collapse a repeated imported result only when a verified source-round ID is available.
    const seen = new Map(), out = [];
    chosen.sort(recordOrder);
    // Identical standings with different imports should retain stronger
    // already-confirmed evidence, not whichever file was loaded first.
    const evidenceStrength = (row,t,people) =>
      (row.participationOnly===true?0:8) +
      (confirmedCash(row,people,individualPrize)?4:0) +
      (qualificationEvidence(row,t)?2:0) +
      (row.reported!==true&&row.partial!==true?1:0);
    for (const record of chosen) {
      const round = sourceRound(record), tournament = classify(record) || {};
      const people = cleanPeople(record, names);
      const key = record.verified === true && round && tournament.id && !tournament.id.startsWith('unconfirmed-') && people.length ? stable([
        tournament.id, record.date, record.region, round, sessionKey(record), people.slice().sort(), record.kind,
        record.rank, record.points, record.kills, record.vrs
      ]) : null;
      if (key && seen.has(key)) {
        duplicateCount++;
        const prior=seen.get(key);
        if(evidenceStrength(record,tournament,people)>
          evidenceStrength(out[prior],tournament,cleanPeople(out[prior],names)))out[prior]=record;
      } else { if (key) seen.set(key,out.length); out.push(record); }
    }
    return { records: out.sort(recordOrder), duplicateCount, conflictingCount };
  }

  // Only link dated qualifiers/finals in catalogs with verified round
  // correspondence. Never collapse other dated sessions by label alone.
  // Each group must have exactly one qualified date and one final date,
  // with the same credited roster, region and official event/week.
  function linkedAttendance(records,names,classify) {
    const groups=new Map(), linked=new Map();
    for(const row of records){
      if(row.verified!==true||row.partial===true||row.reported===true||
        row.participationOnly===true||row.reviewOnly===true||
        !Object.hasOwn(REGIONS,row.region)||typeof row.date!=='string'||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||
        new Date(row.date).toISOString().slice(0,10)!==row.date)continue;
      const t=classify(row)||{};
      const policy=rules.get(t.id);
      if(!policy?.finalProof||policy.season!==t.seasonId||
        (row.seasonId!=null&&row.seasonId!==t.seasonId)||eventMultiplier(row,t)===null)continue;
      const isQualifier=row.kind==='予選';
      const round=sourceRound(row);
      let cycle=null;
      if(policy.windowProof){
        const w=verifiedPolicyWindow(row,t);
        if(!w||w.round!==(isQualifier?1:2))continue;
        cycle=w.cycle;
      }else if(policy.finalProof==='fncs-week'){
        cycle=qualificationSessionKey(row,t);
        if(!/^week-\d+$/.test(cycle))continue;
      }else if(policy.finalProof==='mixed'){
        const mixed=mixedPaidRule(t);
        // Only exact official round IDs establish a dated pair. Screenshot-only
        // legacy evidence can still earn its existing bonuses, not a new link.
        if(!mixed||round!==mixed.root+'_'+(isQualifier?'Qualifier':'Final')+'_'+row.region)continue;
        cycle='official-single-cycle';
      }else if(policy.finalProof==='round-two'){
        // Match the complete official event/window prefix, not just an Event
        // number from a display label. Round1 and Round_1 are equivalent here.
        const m=round?.match(/^(.*_Event\d+)_?Round_?([12])_([A-Z]+)$/);
        if(!m||m[2]!== (isQualifier?'1':'2')||m[3]!==row.region)continue;
        cycle=m[1];
      }else continue; // e.g. legacy reload-day requires separate pairing evidence
      if(isQualifier){
        const cutoff=officialQualificationCutoff(row,t);
        if(cutoff===null||!Number.isInteger(row.rank)||row.rank<1||row.rank>cutoff||
          !qualificationEvidence(row,t)||!verifiedQualificationSource(row,t))continue;
      }else if(!verifiedFinalEvidence(row,t))continue;
      const people=cleanPeople(row,names).slice().sort();
      if(!people.length)continue;
      const key=stable([t.id,t.seasonId,row.region,cycle,people]);
      if(!groups.has(key))groups.set(key,{qual:new Map(),fin:new Map()});
      const dates=groups.get(key)[isQualifier?'qual':'fin'];
      if(!dates.has(row.date))dates.set(row.date,[]);
      dates.get(row.date).push(row);
    }
    for(const [key,g] of groups){
      if(g.qual.size!==1||g.fin.size!==1)continue;
      const [qDate,qRows]=g.qual.entries().next().value;
      const [fDate,fRows]=g.fin.entries().next().value;
      const span=Date.parse(fDate)-Date.parse(qDate);
      if(span<0||span>14*86400000)continue;
      // Multiple distinct standings for a round remain ambiguous.
      if(qRows.length!==1||fRows.length!==1)continue;
      for(const row of [...qRows,...fRows])linked.set(row,stable([key,qDate,fDate]));
    }
    return linked;
  }

  // Independent Stage 7 metrics. Reuse scored attendance keys, never award PR.
  // For the rate, limit the sample to documented qualifying attempts in
  // catalogs with verified progression to a final. Finals-only records are
  // deliberately not a denominator: missing qualifiers must not inflate a rate.
  const EFFICIENCY_VERSION = '1.1';
  function efficiencyEvidence(record,tournament) {
    if (!rules.get(tournament.id)?.finalProof ||
      (record.seasonId!=null&&record.seasonId!==tournament.seasonId)) return null;
    const final=!!verifiedFinalEvidence(record,tournament);
    const source=verifiedQualificationSource(record,tournament);
    const qualifier=record.kind==='予選'||(record.kind==='参加確認'&&source);
    if(!final&&!qualifier)return null;
    const cutoff=officialQualificationCutoff(record,tournament);
    // Historical partial coverage must not turn an unsupported region into a
    // documented qualifying attempt, even when a legacy label exists.
    if((rules.get(tournament.id)?.strictEventRound||rules.get(tournament.id)?.windowProof)&&(cutoff===null||(!final&&!source)))return null;
    const success=qualifier&&!!qualificationEvidence(record,tournament);
    const failure=qualifier&&record.partial!==true&&record.reported!==true&&source&&
      ((record.qualification==='outside-cutoff'||record.status==='通過圏外')||
       (cutoff!==null&&Number.isSafeInteger(record.rank)&&record.rank>cutoff));
    return {qualifier,final,success,failure,sourceConfirmed:source&&!!officialWindowIdentity(record,tournament),
      finalWindowConfirmed:final&&!!officialWindowIdentity(record,tournament),
      cycle:stable([tournament.id,record.region,qualificationSessionKey(record,tournament)]),
      identified:qualificationSessionKey(record,tournament)!=='unspecified',date:record.date};
  }
  function efficiencySummary(player, evidence) {
    const attempts=new Map(), finals=[];
    for(const e of evidence||[]){
      if(e.final)finals.push(e);
      if(!e.qualifier)continue;
      if(!attempts.has(e.key))attempts.set(e.key,[]);
      attempts.get(e.key).push(e);
    }
    // A documented qualifier and a verified final can be on different dates.
    // Match only an unambiguous official cycle within the existing 14-day
    // evidence window. A final alone is not a new qualifying attempt.
    const follows=(q,f)=>q.identified&&f.identified&&f.cycle===q.cycle&&
      Number.isFinite(Date.parse(q.date))&&Number.isFinite(Date.parse(f.date))&&
      Date.parse(f.date)>=Date.parse(q.date)&&Date.parse(f.date)-Date.parse(q.date)<=14*86400000;
    const finalsByKey=new Map();
    for(const f of finals){
      if(!finalsByKey.has(f.key))finalsByKey.set(f.key,[]);
      finalsByKey.get(f.key).push(f);
    }
    const attemptsByCycle=new Map();
    for(const [key,rows] of attempts){
      for(const q of rows){
        if(!q.sourceConfirmed||!q.identified)continue;
        if(!attemptsByCycle.has(q.cycle))attemptsByCycle.set(q.cycle,new Map());
        const cycle=attemptsByCycle.get(q.cycle);
        if(!cycle.has(key))cycle.set(key,[]);
        cycle.get(key).push(q);
      }
    }
    const links=new Map();
    for(const [finalKey,group] of finalsByKey){
      // If an exact attendance key already links the final, do not reuse
      // that same final to resolve another qualifying attempt.
      if(attempts.has(finalKey))continue;
      const candidates=new Set();
      for(const f of group){
        if(!f.finalWindowConfirmed)continue;
        for(const [key,rows] of attemptsByCycle.get(f.cycle)||[]){
          if(rows.some(q=>follows(q,f)))candidates.add(key);
        }
      }
      if(candidates.size!==1)continue;
      const key=candidates.values().next().value;
      if(!links.has(key))links.set(key,new Set());
      links.get(key).add(finalKey);
    }
    let successes=0,failures=0,unknown=0;
    for(const [key,rows] of attempts){
      const success=rows.some(e=>e.success)||finalsByKey.has(key)||links.get(key)?.size===1;
      const failure=rows.some(e=>e.failure);
      // Conflicting verified finals must not be classified as failed even
      // when the current attendance rules conservatively keep dates separate.
      const conflictingFinal=failure&&finals.some(f=>rows.some(q=>follows(q,f)));
      if((success&&failure)||conflictingFinal)unknown++;
      else if(success)successes++;
      else if(failure)failures++;
      else unknown++;
    }
    const known=successes+failures;
    return {trips:player.appearances,averagePR:player.appearances>0?player.score/player.appearances:null,
      qualification:{attempts:attempts.size,successes,failures,unknown,known,
        rate:known>0?successes/known:null}};
  }
  function rankEfficiency(report, metric='averagePR', minimum=5) {
    const rate=metric==='finalRate';
    const threshold=Number.isSafeInteger(minimum)&&minimum>0?minimum:5;
    const value=e=>rate?e.qualification.rate:e.averagePR;
    const sample=e=>rate?e.qualification.known:e.trips;
    const rows=(report?.ranked||[]).filter(p=>p.efficiency&&sample(p.efficiency)>=threshold&&
      Number.isFinite(value(p.efficiency))).map(p=>({name:p.name,score:p.score,efficiency:p.efficiency,
        value:value(p.efficiency),sample:sample(p.efficiency)}));
    rows.sort((a,b)=>b.value-a.value||b.sample-a.sample||a.name.localeCompare(b.name,'ja'));
    let rank=0;
    return rows.map((row,i)=>{if(!i||Math.abs(row.value-rows[i-1].value)>1e-8)rank=i+1;return {...row,rank};});
  }

  function calculate(records, options = {}) {
    if (typeof options.names !== 'function' || typeof options.classify !== 'function') {
      throw new TypeError('AotPR.calculate requires names(record) and classify(record) helpers');
    }
    const region = Object.hasOwn(REGIONS, options.region) ? options.region : 'all';
    const input = Array.isArray(records) ? records : [];
    // Review-only rows are not published evidence: exclude them before
    // deduplication and qualification/attendance selection, not only scoring.
    const eligibleInput = input.filter(record => record?.reviewOnly !== true).map(record=>{
      // Two older verified S39 Unreal standings use 賞金獲得, not 賞金決勝.
      // Treat that legacy label as a single-round final only for this exact
      // official event, without rewriting the underlying published record.
      if(record?.kind!=='賞金獲得'||record.verified!==true||record.reported||record.partial||
        record.participationOnly===true||!Number.isSafeInteger(record.rank)||record.rank<1||
        !Number.isFinite(record.prize)||record.prize<=0)return record;
      const t=options.classify(record);
      if(t?.id!=='ch7s1-one-million-unreal-cup'||t.series!=='unreal-cup'||t.seasonId!=='S39'||
        !officialWindowIdentity(record,t)||sourceRound(record)!=='S39_1MillionUnrealCup_'+record.region)return record;
      return {...record,kind:'賞金決勝'};
    });
    const unique = uniqueRecords(eligibleInput, options.names, options.classify, options.individualPrize);
    const linkedSlots=linkedAttendance(unique.records,options.names,options.classify);
    const players = new Map();
    const efficiencyByPlayer = new Map();
    const seenEntries = new Set();
    const awardedBonusUnits = new Map();
    // Explicit, source-backed advances are counted once per player and dated session,
    // independently of duplicate exports and record ordering.
    const qualifyingRows=new Map();
    const qualificationKey=(record,tournament,name)=>stable([name,tournament.id||record.event,record.region,
      record.date,qualificationSessionKey(record,tournament)]);
    for (const record of unique.records) {
      if (!record || !(record.kind in STAGES) || !Object.hasOwn(REGIONS,record.region) || !record.date ||
        (region!=='all' && region!==record.region)) continue;
      const tournament=options.classify(record)||{};
      if (eventMultiplier(record,tournament)===null) continue;
      const evidence=qualificationEvidence(record,tournament);
      if (!evidence) continue;
      for (const name of cleanPeople(record,options.names)) {
        const key=qualificationKey(record,tournament,name),earlier=qualifyingRows.get(key);
        const priority={explicit:4,'verified-note':3,'official-cutoff':2,'verified-screenshot':2};
        if (!earlier || priority[evidence]>priority[earlier.evidence] ||
          (evidence===earlier.evidence && String(record.id||'').localeCompare(String(earlier.record.id||''))<0))
          qualifyingRows.set(key,{record,evidence});
      }
    }
    // The same event often publishes the qualifier and finals on different
    // calendar dates (NickEh30: one week; FNCS Practice: next weekend). First
    // prefer actual qualifier evidence, then give final-only participants one
    // award. Do not create fictitious preliminary results or extra appearances.
    const acceptedQualifiers=new Map();
    for (const item of qualifyingRows.values()) {
      const r=item.record,t=options.classify(r)||{};
      for(const name of cleanPeople(r,options.names)){
        const k=stable([name,t.id,r.region,qualificationSessionKey(r,t)]);
        if(!acceptedQualifiers.has(k))acceptedQualifiers.set(k,[]);
        acceptedQualifiers.get(k).push(r.date);
      }
    }
    const finalAwarded=new Map();
    const unsafeQualifierSlots=new Set();
    for (const record of unique.records) {
      if (!record || record.kind!=='予選' || !record.date) continue;
      const t=options.classify(record)||{};
      if (!t.id) continue;
      if (record.qualification!=='outside-cutoff' && record.status!=='通過圏外') continue;
      for(const name of cleanPeople(record,options.names))
        unsafeQualifierSlots.add(stable([name,t.id,record.region,qualificationSessionKey(record,t)]));
    }
    for (const record of unique.records) {
      if (!record || !record.date || !Object.hasOwn(REGIONS,record.region) ||
        (region!=='all'&&record.region!==region)) continue;
      const t=options.classify(record)||{},proof=verifiedFinalEvidence(record,t);
      if (!proof) continue;
      const sess=qualificationSessionKey(record,t);
      if(sess==='unspecified')continue;
      for(const name of cleanPeople(record,options.names)) {
        const slot=stable([name,t.id,record.region,sess]);
        if(unsafeQualifierSlots.has(slot))continue;
        const isNear=(day)=>Number.isFinite(Date.parse(day)) &&
          Math.abs(Date.parse(record.date)-Date.parse(day))<=14*86400000;
        if((acceptedQualifiers.get(slot)||[]).some(isNear) ||
          (finalAwarded.get(slot)||[]).some(isNear))continue;
        const key=qualificationKey(record,t,name);
        qualifyingRows.set(key,{record,evidence:proof});
        if(!finalAwarded.has(slot))finalAwarded.set(slot,[]);
        finalAwarded.get(slot).push(record.date);
      }
    }
    let included=0,participationIncluded=0,archivedParticipationIncluded=0,publishedParticipationIncluded=0;
    let unknownModeKills=0,unknownTeamKills=0,missingRanks=0,missingKills=0,ignored=input.length-eligibleInput.length;
    const slot=(row,t,name)=>stable([name,t.id,row.date,row.region,sessionKey(row)]);
    const regularSlots=new Set(),attendanceWinner=new Map(),archiveWinner=new Map();
    const resolveWindow=createWindowResolver();
    const regularWindows=createWindowIndex(resolveWindow),attendanceWindows=createWindowIndex(resolveWindow),archiveWindows=createWindowIndex(resolveWindow);
    const attendanceCandidates=[],archiveCandidates=[];
    // Full published performance wins over attendance-only for that session.
    // Published attendance also wins over an archive copy. The bridge's
    // whitelist is necessary but not sufficient to prevent stale double credit.
    const validArchive=row=>row.participationOnly===true&&row.prize===null&&
      ['参加確認','予選'].includes(row.kind)&&['unverified','outside-cutoff'].includes(row.qualification);
    const validScoringRow=row=>row&&row.verified===true&&row.reviewOnly!==true&&
      (row.participationOnly!==true||validArchive(row))&&
      Object.hasOwn(STAGES,row.kind)&&Object.hasOwn(REGIONS,row.region)&&
      typeof row.date==='string'&&!!row.date&&
      (region==='all'||region===row.region);
    for(const row of unique.records){
      if(!validScoringRow(row))continue;
      const t=options.classify(row)||{};
      if(eventMultiplier(row,t)===null)continue;
      const attendance=verifiedPublishedAttendance(row,t);
      if(row.kind==='参加確認'&&row.participationOnly!==true&&!attendance)continue;
      for(const name of cleanPeople(row,options.names)){
        const key=slot(row,t,name);
        if(attendance)attendanceCandidates.push({row,t,name,key});
        else if(row.participationOnly!==true){
          regularSlots.add(key);
          if(!row.reported&&!row.partial)regularWindows.add(row,t,name);
        }else archiveCandidates.push({row,t,name,key});
      }
    }

    // Published performances win first, then approved attendance, then archive.
    // Preserve deterministic ID priority for approved attendance.
    attendanceCandidates.sort((a,b)=>String(a.row.id||'').localeCompare(String(b.row.id||''))||recordOrder(a.row,b.row));
    for(const {row,t,name,key} of attendanceCandidates){
      if(regularSlots.has(key)||regularWindows.has(row,t,name)||
        attendanceWinner.has(key)||attendanceWindows.has(row,t,name))continue;
      attendanceWinner.set(key,row);attendanceWindows.add(row,t,name);
    }
    for(const {row,t,name,key} of archiveCandidates){
      if(regularSlots.has(key)||regularWindows.has(row,t,name)||attendanceWinner.has(key)||
        attendanceWindows.has(row,t,name)||archiveWinner.has(key)||archiveWindows.has(row,t,name))continue;
      archiveWinner.set(key,row);archiveWindows.add(row,t,name);
    }

    // Within a dated slot award attendance once at its highest eligible
    // tournament multiplier (e.g. mixed-reward final 1.20 vs qualifier 0.50).
    // Keep qualification evidence selection chronological and independent.
    const scoringRows=unique.records.map(record=>({record,
      factor:eventMultiplier(record,options.classify(record)||{})??-1}))
      .sort((a,b)=>b.factor-a.factor||recordOrder(a.record,b.record));
    for(const {record} of scoringRows){
      if(!validScoringRow(record)){ignored++;continue}
      const tournament=options.classify(record)||{};
      const publishedAttendance=record.kind==='参加確認'&&record.participationOnly!==true;
      if(publishedAttendance&&!verifiedPublishedAttendance(record,tournament)){ignored++;continue}
      const eventFactor=eventMultiplier(record,tournament);
      if(eventFactor===null){ignored++;continue}
      let people=cleanPeople(record,options.names);
      if(publishedAttendance)people=people.filter(name=>{
        const key=slot(record,tournament,name);
        return !regularSlots.has(key)&&attendanceWinner.get(key)===record;
      });
      if(record.participationOnly===true)people=people.filter(name=>{
        const key=slot(record,tournament,name);
        return !regularSlots.has(key)&&!attendanceWinner.has(key)&&archiveWinner.get(key)===record;
      });
      if(!people.length||typeof record.date!=='string'||!record.date){ignored++;continue}
      const attendanceOnly=publishedAttendance||record.participationOnly===true;
      included++;
      if(attendanceOnly)participationIncluded++;
      if(record.participationOnly===true)archivedParticipationIncluded++;
      if(publishedAttendance)publishedParticipationIncluded++;
      const stageFactor = STAGES[record.kind], regionFactor = REGIONS[record.region];
      const hasRank = Number.isInteger(record.rank) && record.rank > 0;
      const hasKills = Number.isInteger(record.kills) && record.kills >= 0;
      const teamSize = Object.hasOwn(TEAM_SIZES,tournament.team) ? TEAM_SIZES[tournament.team] : null;
      const mode = tournament.mode;
      const progressEvidence=efficiencyEvidence(record,tournament);
      const killCoefficient = ['reload', 'reload-zero-build'].includes(mode) ? 0.7 :
        ['battle-royale', 'zero-build'].includes(mode) ? 1.5 : null;
      const rankBase = hasRank ? 100 / Math.sqrt(record.rank) * eventFactor * stageFactor : 0;
      const killsBase = hasKills && killCoefficient !== null && teamSize!==null ? Math.min(25, record.kills / teamSize * killCoefficient) * eventFactor * stageFactor : 0;
      if (!hasRank) missingRanks++;
      if (!hasKills) missingKills++;
      if (hasKills && killCoefficient === null) unknownModeKills++;
      if (hasKills && teamSize===null) unknownTeamKills++;

      for (const name of people) {
        // A participant gets one attendance award for a particular event/session/location/date,
        // while qualification and final round performances both count toward PR.
        const appearanceKey = stable([name, tournament.id || record.event, record.region, record.date, sessionKey(record)]);
        // Attendance may span official linked qualifier/final dates; retain
        // the original dated key for prize bonuses and every round's stats.
        const attendanceKey=linkedSlots.has(record)
          ?stable([name,'linked-attendance',linkedSlots.get(record)]):appearanceKey;
        if(progressEvidence){
          if(!efficiencyByPlayer.has(name))efficiencyByPlayer.set(name,[]);
          efficiencyByPlayer.get(name).push({...progressEvidence,key:attendanceKey});
        }
        const newAppearance = !seenEntries.has(attendanceKey);
        seenEntries.add(attendanceKey);
        const attendance = (newAppearance ? 10 * eventFactor : 0) * regionFactor;
        const placement = rankBase * regionFactor;
        const elimination = killsBase * regionFactor;
        // A single final standing may summarize multiple paid VRs. Repeated exports
        // for that session use the maximum *confirmed* paid VR count, never a sum.
        const policy = bonusPolicy(tournament,record);
        const cashConfirmed = policy && confirmedCash(record, people, options.individualPrize)&&
          (!policy.mixed||(Number.isSafeInteger(record.vrs)&&record.vrs>0&&
            record.prize===record.vrs*mixedPaidRule(tournament).rates[record.region]));
        const cashKey=policy?.mixed
          ?stable([name,tournament.id,record.region,'official-single-cycle']):appearanceKey;
        const candidateUnits = cashConfirmed && (policy.mode === 'event' || (Number.isInteger(record.vrs) && record.vrs > 0))
          ? (policy.mode === 'event' ? 1 : record.vrs) : 0;
        const alreadyAwarded = awardedBonusUnits.get(cashKey) || 0;
        const bonusUnits = Math.max(0, candidateUnits - alreadyAwarded);
        if (bonusUnits) awardedBonusUnits.set(cashKey, candidateUnits);
        const bonus = bonusUnits * (policy?.base || 0) * regionFactor;
        const chosenQualification=qualifyingRows.get(qualificationKey(record,tournament,name));
        const qualificationBonus=chosenQualification?.record===record ? QUALIFICATION_BASE*regionFactor : 0;
        const total = attendance + placement + elimination + bonus + qualificationBonus;
        const value = players.get(name) || { name, score: 0, attendance: 0, placement: 0, eliminations: 0, bonus: 0, qualificationBonus: 0, qualificationCount: 0,
          appearances: 0, roundRecords: 0, participationScore:0, participationRecords:0, rows: [], regions: new Set() };
        value.score += total; value.attendance += attendance; value.placement += placement;
        value.eliminations += elimination; value.bonus += bonus; value.qualificationBonus += qualificationBonus;
        if(attendanceOnly){value.participationScore+=total;value.participationRecords++;}
        value.qualificationCount += Number(qualificationBonus>0); value.appearances += Number(newAppearance);
        value.roundRecords++; value.regions.add(record.region);
        value.rows.push({ id: record.id || null, date: record.date, region: record.region, event: record.event,
          kind: record.kind, rank: hasRank ? record.rank : null, kills: hasKills ? record.kills : null,
          source: record.source || null, attendance, placement, eliminations: elimination, bonus, bonusUnits, bonusMode: policy?.mode || null,
          qualificationBonus, qualificationEvidence:qualificationBonus>0?chosenQualification.evidence:null,
          participationOnly:attendanceOnly,
          participationStatus:attendanceOnly?(record.status==='通過圏外'?'通過圏外':'出場確認'):null,total,
          regionMultiplier: regionFactor, eventMultiplier: eventFactor, stageMultiplier: stageFactor,
          modeKnown: killCoefficient !== null, teamKnown: teamSize!==null });
        players.set(name, value);
      }
    }
    const ordered = [...players.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ja'));
    let placement = 0;
    const ranked = ordered.map((player, index) => {
      if (!index || Math.abs(player.score - ordered[index - 1].score) > 1e-8) placement = index + 1;
      return { ...player, rank: placement, regions: [...player.regions],
        efficiency:efficiencySummary(player,efficiencyByPlayer.get(player.name)),
        rows: player.rows.slice().sort((a, b) => b.total - a.total || b.date.localeCompare(a.date)) };
    });
    return { version: VERSION, region, ranked, byName: new Map(ranked.map(player => [player.name, player])),
      recordCount: included, participationIncluded, archivedParticipationIncluded, publishedParticipationIncluded, playerCount: ranked.length, ignored, duplicateCount: unique.duplicateCount,
      conflictingDuplicateCount: unique.conflictingCount, missingRanks, missingKills, unknownModeKills, unknownTeamKills };
  }

  return Object.freeze({ VERSION, RULES_VERSION:rules.VERSION, EFFICIENCY_VERSION, REGIONS, STAGES, QUALIFICATION_BASE, eventMultiplier, rankEfficiency,
    officialQualificationCutoff, verifiedQualificationSource, verifiedScreenshotQualification,
    verifiedFinalEvidence, qualificationEvidence, verifiedPublishedAttendance, sessionKey, officialWindowIdentity, createWindowResolver, createWindowIndex, calculate });
});
