/* Shared by the verification desk and the owner-only report. No I/O, no publication. */
(function (root, build) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.AotPlayerLookup = build();
})(globalThis, function () {
  'use strict';
  const regions = ['ME', 'EU', 'NAC', 'NAE', 'NAW', 'OCE', 'BR'];
  const labels = {
    candidate: '未掲載候補', conflict: '要照合', unmapped: '大会未登録',
    pending: '確認待ち', attendance: '出場記録', published: '掲載済み'
  };
  const stats = ['rank', 'points', 'matches', 'kills', 'vrs'];
  const tracker = ['fortnitetracker.com', 'www.fortnitetracker.com'];
  const epic = ['fortnite.com', 'www.fortnite.com'];
  const clean = value => typeof value === 'string' ? value.trim() : '';
  const names = row => Array.isArray(row.players) && row.players.length ? row.players : [row.player];
  function id(value) {
    const token = clean(value);
    if (!/^(?:[a-f\d]{32}|[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})$/i.test(token)) return null;
    return token.replaceAll('-', '').toLowerCase();
  }
  function secureURL(value, hosts) {
    if (typeof value !== 'string' || value.length > 2048 || /[\\\x00-\x1f]/.test(value)) return null;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && hosts.includes(url.hostname) &&
          !url.username && !url.password && !url.port) return url;
    } catch { /* Not a URL. */ }
    return null;
  }
  function profileId(value) {
    const url = secureURL(value, tracker);
    if (!url || !/^\/(?:profile\/all|fortnite\/profile\/epic)\/[^/]+(?:\/|$)/.test(url.pathname)) return null;
    const params = url.searchParams.getAll('id');
    return params.length === 1 ? id(params[0]) : null;
  }
  function add(index, key, value) {
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(value);
  }
  const single = set => set?.size === 1 ? set.values().next().value : null;

  // A known account may have many proven aliases. A name mapping to multiple
  // accounts (or vice versa) cannot safely bring in rows that only carry names.
  function registry(players, published) {
    const aliases = new Map(), byId = new Map(), byName = new Map();
    const blocked = new Set(), unsafeNames = new Set();
    const registered = new Set(players.candidates.map(p => p.name));
    for (const name of registered) add(aliases, name, name);
    for (const [name, list] of Object.entries(players.confirmedAliases || {})) {
      if (registered.has(name) && Array.isArray(list)) {
        for (const alias of list) if (clean(alias)) add(aliases, alias, name);
      }
    }
    const canonical = name => single(aliases.get(name));
    function link(raw, account) {
      if (!account) return;
      const name = canonical(raw);
      if (!name) { blocked.add(account); return; }
      add(byId, account, name);
      add(byName, name, account);
    }
    for (const p of players.candidates) {
      if (p.epicAccountVerified !== true) continue;
      const direct = id(p.epicAccountId), fromURL = profileId(p.trackerProfileUrl);
      if ((p.epicAccountId && !direct) || (p.trackerProfileUrl && !fromURL) ||
          (direct && fromURL && direct !== fromURL)) {
        unsafeNames.add(p.name);
        for (const key of [direct, fromURL]) if (key) blocked.add(key);
      } else link(p.name, direct || fromURL);
    }
    for (const row of published) {
      if (row.verified !== true || row.reported || row.partial || row.reviewOnly) continue;
      const roster = names(row);
      if (roster.length === 1 && row.profileUrl) link(roster[0], profileId(row.profileUrl));
      for (const p of row.profiles || []) {
        if (roster.includes(p.name) || (canonical(p.name) && roster.some(n => canonical(n) === canonical(p.name)))) {
          link(p.name, profileId(p.url));
        } else if (profileId(p.url)) blocked.add(profileId(p.url));
      }
    }
    function resolve(value) {
      const text = clean(value);
      let accountId = id(text) || profileId(text);
      if (!accountId) {
        if (!text || text.length > 128 || text.includes('://') || !aliases.has(text)) {
          throw Error('登録名、32桁のEpic ID、または id= 付きのTrackerプロフィールURLを入力してください。');
        }
        const name = canonical(text);
        if (!name || byName.get(name)?.size > 1 || unsafeNames.has(name)) throw Error('名義とIDの対応が一意に決まりません。本人情報を確認してください。');
        accountId = single(byName.get(name));
        if (!accountId) throw Error('本人IDが未確認です。Epic IDまたは id= 付きのTracker URLを指定してください。');
      }
      const name = single(byId.get(accountId));
      if (blocked.has(accountId) || byId.get(accountId)?.size > 1 ||
          (name && (unsafeNames.has(name) || byName.get(name)?.size !== 1))) {
        throw Error('このIDと登録名の対応に矛盾があります。混同を防ぐため照合を保留しました。');
      }
      return { accountId, name, registered: !!name };
    }
    return { resolve, canonical, names: [...registered].sort((a, b) => a.localeCompare(b, 'ja')) };
  }

  function slot(eventId, windowId, expectedRegion) {
    // Event and window stems can differ, e.g. PerformanceEvaluationTrios vs
    // PerformanceEvaluation. Require both identities, season and region.
    if (![eventId, windowId].every(s => typeof s === 'string' && s.length <= 200 &&
        /^(?:epicgames_)?S[1-9]\d{0,3}_[A-Za-z0-9_-]+$/.test(s))) return null;
    // Some early seasons used e.g. S21_SoloCashCup_NAW_Event6_Round2.
    // In this specific Mobile Victory Cup, the first BR denotes Battle
    // Royale. Keep it in the identity; only the final code is a region.
    const prefix = eventId.replace(/^epicgames_/, '');
    const mobileBR = /^S41_MobileVictoryCup_BR(?:_[A-Z]+)?$/.test(prefix) &&
      /^S41_MobileVictoryCup_.+_BR_[A-Z]+$/.test(windowId);
    const windowRegion = mobileBR ? windowId.replace(/_BR_([A-Z]+)$/, '_$1') : windowId;
    const codes = windowRegion.split('_').filter(x => [...regions, 'ASIA'].includes(x));
    if (codes.length !== 1 || (expectedRegion != null && typeof expectedRegion !== 'string')) return null;
    const region = codes[0];
    if (expectedRegion != null && region !== expectedRegion) return null;
    const suffix = prefix.split('_').at(-1);
    const regional = [...regions, 'ASIA'].includes(suffix) && !(mobileBR && prefix === 'S41_MobileVictoryCup_BR');
    if ((regional && suffix !== region) || (eventId.startsWith('epicgames_') && !regional)) return null;
    const base = regional ? prefix.slice(0, -region.length - 1) : prefix;
    const seasonId = base.split('_')[0];
    const miniV = base === 'S42_MobileVictoryCup_ReloadminiV' && windowId.endsWith('_' + region + '_mg');
    if (!miniV && !windowId.endsWith('_' + region) && !windowId.startsWith(base + '_' + region + '_')) return null;
    if (!base.includes('_') || !windowId.startsWith(seasonId + '_') ||
        (!mobileBR && base.split('_').some(x => [...regions, 'ASIA'].includes(x)))) return null;
    const full = 'epicgames_' + base + '_' + region;
    return { eventId: full, windowId, region, seasonId, base, key: full + '/' + windowId };
  }
  function recordSlot(row) {
    const u = secureURL(row.source, [...epic, ...tracker]);
    if (!u) return null;
    const isEpic = epic.includes(u.hostname);
    const part = u.pathname.match(isEpic ? /^\/competitive\/events\/([^/]+)(?:\/leaderboard)?\/?$/ : /^\/events\/(epicgames_[^/]+)\/?$/);
    const codes = u.searchParams.getAll('region');
    if (!part || (isEpic && codes.length !== 1) || codes.length > 1 || (codes.length && codes[0] !== row.region)) return null;
    const windows = [...u.searchParams.getAll('round'), ...u.searchParams.getAll('window')];
    const result = windows.length === 1 && slot(part[1], windows[0], row.region);
    if (!result || (row.seasonId && row.seasonId !== result.seasonId)) return null;
    return result;
  }
  function sourceFor(s) {
    return 'https://www.fortnite.com/competitive/events/' + s.base + '/?region=' + s.region + '&round=' + s.windowId;
  }
  function validDate(day) {
    return typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) &&
      new Date(day).toISOString().slice(0, 10) === day;
  }
  function numbers(row) {
    const result = {};
    for (const key of stats) {
      const value = row[key];
      if (value != null && (!Number.isSafeInteger(value) || value < (['rank', 'matches'].includes(key) ? 1 : 0)))
        throw Error('成績の数値が不正です。');
      result[key] = value ?? null;
    }
    if (result.vrs != null && result.matches != null && result.vrs > result.matches) throw Error('VR数が試合数を超えています。');
    return result;
  }
  function differs(a, b) {
    return ['date', ...stats].some(k => a[k] != null && b[k] != null && a[k] !== b[k]);
  }

  // Intake is deliberately narrow. Never trust an imported status, display name,
  // source link, payment or approval flag, even when reading our own artifact.
  function observation(row) {
    const s = slot(row?.eventId, row?.windowId, row?.region);
    if (!s || (row.date != null && !validDate(row.date))) throw Error('大会ID・開催枠・地域・日付が一致しません。');
    return { ...s, date: row.date ?? null, ...numbers(row) };
  }
  function belongs(row, who, roster) {
    const ids = row.teamAccountIds;
    if (Array.isArray(ids) && ids.length) {
      const exact = ids.map(id);
      if (!exact.includes(who.accountId) || exact.includes(null) || new Set(exact).size !== ids.length) return false;
      return true;
    }
    if (!who.name) return false;
    return names(row).some(n => roster.canonical(n) === who.name);
  }
  function confirmedShare(row) {
    if (row.verified !== true || row.reported || row.partial || row.reviewOnly ||
        !Number.isFinite(row.prize) || row.prize <= 0 ||
        ['予選','スキン大会','コスメ大会','Test Cup','参加確認'].includes(row.kind)) return null;
    const roster = names(row);
    if (new Set(roster).size !== roster.length) return null;
    if (roster.length === 1) return row.prize;
    return Number.isFinite(row.prizePerPlayer) && row.prizePerPlayer > 0 &&
      Math.round(row.prizePerPlayer * 100) * roster.length <= Math.round(row.prize * 100) ? row.prizePerPlayer : null;
  }
  function compare({ who, roster, published, pending, attendance, catalog, reviewed, sessions = [], saved = [] }) {
    const rows = new Map(), weak = new Set(), resolved = new Set(), windowKeys = new Map();
    const catalogByEvent = new Map(), coveredDays = new Set(), voided = new Set();
    let reviewComplete = Array.isArray(reviewed);
    for (const r of reviewComplete ? reviewed : []) {
      if (r.decision !== 'voided-not-published') continue;
      const u = secureURL(r.source, [...epic, ...tracker]);
      const s = u && recordSlot({ source: r.source, region: r.region || u.searchParams.get('region') || undefined });
      if (s) voided.add(s.key);
      else reviewComplete = false;
    }
    for (const t of catalog) for (const base of t.sourceEventIds || []) add(catalogByEvent, base, t);
    const statsOf = row => Object.fromEntries(stats.map(k => [k, row[k] ?? null]));
    const issue = (row, why) => { row.status = 'conflict'; if (!row.issues.includes(why)) row.issues.push(why); };
    function seen(row, status) {
      if (!regions.includes(row.region) || !belongs(row, who, roster)) return;
      if (status !== 'pending' && row.id) resolved.add(row.id);
      else if (row.id && resolved.has(row.id)) return;
      const s = recordSlot(row);
      if (s) add(windowKeys, s.windowId, s.key);
      const combined = !!s && /\bDay 1[–-]2 Finals\b/i.test(row.round) && /_Day2_[A-Z]+$/.test(s.windowId);
      if (combined) coveredDays.add(s.key.replace('_Day2_', '_Day1_'));
      const key = s?.key || 'record/' + row.id;
      if (!s) weak.add([row.tournamentId, row.region].join('/'));
      const old = rows.get(key);
      if (old) {
        if (differs(old, row) || (old.recordId !== row.id && status === old.status))
          issue(old, '同じ開催枠に異なる記録があります');
        if (!old.recordIds.includes(row.id)) old.recordIds.push(row.id);
        return;
      }
      const item = {
        key, status, combined, recordId: row.id, recordIds: [row.id], date: row.date, region: row.region,
        seasonId: row.seasonId || s?.seasonId || '', event: row.event, round: row.round || '',
        eventId: s?.eventId || null, windowId: s?.windowId || null,
        team: names(row), source: secureURL(row.source, [...epic, ...tracker])?.href ?? null,
        ...statsOf(row), personalPrize: status === 'published' ? confirmedShare(row) : null,
        issues: [], sources: ['AOT'], kind: row.kind || row.status || '',
        review: status === 'pending' ? row.reviewReason || '掲載条件を確認中' : ''
      };
      if (!who.registered || !names(row).some(n => roster.canonical(n) === who.name))
        issue(item, '登録名とチーム内の本人IDの対応は要確認です');
      if (status === 'published' && (row.partial || row.reported || row.verified !== true || row.reviewOnly)) issue(item, '確定前の記録');
      if (!s) issue(item, /[?&](window|round)=/.test(row.source) ?
        '出典の地域または開催枠IDを照合できません' : '出典に照合できる開催枠IDがありません');
      rows.set(key, item);
    }
    for (const row of published) seen(row, 'published');
    for (const row of attendance) seen(row, 'attendance');
    for (const row of pending) seen(row, 'pending');

    // Some providers use different event/window stems. An exact pair on an
    // already verified result can establish the window, never participation.
    const requested = new Set(sessions.map(r => r.windowId));
    if (requested.size) for (const row of published) {
      if (row.verified !== true || row.reported || row.partial || row.reviewOnly) continue;
      const s = recordSlot(row);
      if (s && requested.has(s.windowId)) add(windowKeys, s.windowId, s.key);
    }
    function join(raw, provider) {
      const observed = observation(raw);
      if (observed.region === 'ASIA') return;
      const { key, base, region, seasonId, eventId, windowId, date } = observed;
      const t = single(catalogByEvent.get(base));
      let item = rows.get(key);
      // Checkpoints may be incomplete or superseded. They only corroborate
      // independently identified windows, never revive a retired proposal.
      if (!item && provider === 'Osirion') return;
      const provenPair = windowKeys.get(windowId)?.has(key);
      add(windowKeys, windowId, key);
      if (!item) {
        const known = t && t.seasonId === seasonId;
        item = {
          key, region, seasonId, eventId, windowId, date, status: known ? 'candidate' : 'unmapped',
          event: known ? t.name : base, round: '', recordId: null, recordIds: [],
          team: [], source: sourceFor(observed), ...statsOf(observed), personalPrize: null,
          issues: [], sources: [], kind: '', review: known ? '本人・順位表・大会規則の確認が必要です' : 'カタログとの対応が未確定です'
        };
        if (!who.registered) issue(item, 'このIDの登録選手を特定できません');
        if (!reviewComplete) issue(item, '過去の掲載見送り履歴を確認できません');
        if (voided.has(key)) issue(item, '無効として掲載を見送った開催枠です');
        if (coveredDays.has(key)) issue(item, '2日間の総合成績に含まれる可能性があります');
        if (known && weak.has(t.id + '/' + region)) issue(item, '開催枠が不明な既存記録と重複する可能性があります');
        if (!provenPair && !windowId.startsWith(base + '_')) issue(item, '大会IDと開催枠の組み合わせは要確認です');
        rows.set(key, item);
      }
      if (!item.combined && differs(item, observed)) issue(item, '出典間で日付または成績が一致しません');
      if (!item.sources.includes(provider)) item.sources.push(provider);
      // Preserve the first value, expose differing evidence side by side.
      const field = provider === 'Clutch' ? 'clutch' : 'osirion';
      const sample = { date, ...statsOf(observed) };
      if (item[field] && differs(item[field], sample)) issue(item, '同じ取得元に異なる成績があります');
      if (!item[field]) item[field] = sample;
      if (!item.recordId) for (const k of ['date', ...stats]) item[k] ??= sample[k];
    }
    for (const row of sessions) join(row, 'Clutch');
    for (const row of saved) join(row, 'Osirion');
    const list = [...rows.values()].sort((a, b) =>
      (b.date || '').localeCompare(a.date || '') || a.key.localeCompare(b.key));
    const counts = Object.fromEntries(Object.keys(labels).map(k => [k, 0]));
    for (const item of list) {
      if (windowKeys.get(item.windowId)?.size > 1) issue(item, '同じ開催枠に複数の大会IDがあります');
      counts[item.status]++;
      if (item.status !== 'published') item.personalPrize = null;
    }
    return { who, rows: list, counts };
  }
  function archiveMonths(index, who, roster) {
    const invalid = () => { throw Error('出場記録の索引を確認できません。再検証してください。'); };
    if (index?.version !== 1 || !Array.isArray(index.months) || !Array.isArray(index.players)) invalid();
    const byMonth = new Map();
    let total = 0;
    for (const { month, count } of index.months) {
      if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) || byMonth.has(month) ||
          !Number.isSafeInteger(count) || count < 0) invalid();
      total += count;
      byMonth.set(month, count);
    }
    if (total !== index.total) invalid();
    const selected = new Set();
    for (const p of index.players) {
      if (!who.name || roster.canonical(p.name) !== who.name) continue;
      if (!Array.isArray(p.months) || !p.months.length && p.count) invalid();
      for (const month of p.months) {
        if (!byMonth.has(month)) invalid();
        selected.add(month);
      }
    }
    return [...selected].map(month => ({ month, count: byMonth.get(month) }));
  }
  function archiveRows(data, expected) {
    if (data?.version !== 1 || data.month !== expected.month || !Array.isArray(data.entries) ||
        data.entries.length !== expected.count || data.entries.some(r => !validDate(r.date) ||
          !r.date.startsWith(data.month + '-') || !r.id)) throw Error('出場記録が索引と一致しません。再検証してください。');
    return data.entries;
  }
  const format = 'aot-player-lookup/v1';
  const maxBytes = 8 * 1024 * 1024;
  function packet(data) {
    const fail = () => { throw Error('読み込める形式の選手照合レポートではありません。'); };
    const accountId = id(data?.accountId);
    if (!accountId || data.format !== format || !['local','clutch'].includes(data.mode) ||
        typeof data.checkedAt !== 'string' || !Number.isFinite(Date.parse(data.checkedAt)) ||
        !Number.isSafeInteger(data.skipped) || data.skipped < 0) fail();
    function parse(list) {
      if (!Array.isArray(list) || list.length > 5000) fail();
      return list.map(r => {
        if (id(r?.accountId) !== accountId) fail();
        const item = observation(r);
        if (item.region === 'ASIA') fail();
        return { accountId, ...item };
      });
    }
    const sessions = parse(data.sessions), saved = parse(data.saved);
    if (data.mode === 'local' && (sessions.length || data.skipped)) fail();
    return { format, accountId, mode: data.mode, checkedAt: new Date(data.checkedAt).toISOString(),
      skipped: data.skipped, sessions, saved };
  }
  return Object.freeze({ id, profileId, registry, slot, recordSlot, observation, validDate,
    numbers, compare, regions, labels, stats, archiveMonths, archiveRows, format, maxBytes, packet });
});
