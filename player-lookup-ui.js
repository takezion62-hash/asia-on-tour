(() => {
  'use strict';
  const P = window.AotPlayerLookup;
  const $ = id => document.getElementById('pl-' + id);
  const panel = document.getElementById('player-lookup');
  const base = new URL('.', document.currentScript?.src || document.baseURI);
  const examples = [...panel.querySelectorAll('button[data-player]')];
  const pageSize = 10;
  let snapshot, result, version = 0, page = 0, status = '';
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function message(text, error = false) {
    $('message').textContent = text;
    $('message').dataset.error = String(error);
  }
  function enable(ready) {
    for (const node of [$('search'), $('file'), ...examples]) node.disabled = !ready;
  }
  function clear() {
    version++;
    result = null;
    $('results').hidden = true;
    $('rows').replaceChildren();
    $('account').textContent = '';
    $('file').value = '';
    enable(!!snapshot);
  }
  function reset() {
    snapshot = null;
    clear();
    $('options').replaceChildren();
    message('検証データの読み込み中です。');
  }
  function failed() {
    reset();
    message('照合に必要なデータを取得できません。「最新データで再検証」をお試しください。', true);
  }
  async function read(file) {
    try {
      const response = await fetch(new URL(file, base), { cache: 'no-cache', redirect: 'error' });
      if (response.ok) return await response.json();
    } catch { /* show one recoverable error, never render a partial result */ }
    throw Error('データを取得できません。「最新データで再検証」をお試しください。');
  }
  function metadata(state) {
    if (!state.meta) {
      state.meta = Promise.all([read('players.json'), read('tournaments.json'), read('participation-index.json')])
        .then(([players, tournaments, index]) => {
          if (!Array.isArray(players?.candidates) || !Array.isArray(tournaments?.catalog))
            throw Error('選手・大会情報が不完全です。');
          const roster = P.registry(players, state.published);
          if (state === snapshot) $('options').replaceChildren(...roster.names.map(name => new Option(name, name)));
          return { roster, catalog: tournaments.catalog, index };
        }).catch(error => { state.meta = null; throw error; });
    }
    return state.meta;
  }
  function warm() {
    if (snapshot && panel.open) metadata(snapshot).catch(() => { /* retry on search */ });
  }
  function setSnapshot({ published, recent, history, reviewed }) {
    if (![published, recent, history].every(Array.isArray)) return failed();
    snapshot = { published, reviewed, pending: [...recent, ...history], cache: new Map() };
    enable(true);
    message('通常の検索はASIA ON TOUR内の記録を照合します。');
    warm();
  }
  function archive(state, month) {
    if (!state.cache.has(month.month)) {
      state.cache.set(month.month, read('participation/' + month.month + '.json')
        .then(data => P.archiveRows(data, month))
        .catch(error => { state.cache.delete(month.month); throw error; }));
    }
    return state.cache.get(month.month);
  }

  const statText = data => [
    [data.points, 'pt'], [data.matches, '試合'], [data.kills, 'キル'], [data.vrs, 'VR']
  ].filter(([n]) => Number.isSafeInteger(n)).map(([n, suffix]) => n.toLocaleString('ja-JP') + suffix);
  function record(item) {
    const card = el('article', null, 'pl-row');
    const head = el('div', null, 'pl-row-head');
    const tag = el('span', P.labels[item.status], 'pl-tag');
    tag.dataset.status = item.status;
    head.append(tag, el('b', item.region), el('span', item.seasonId), el('span', item.date || '日付未確認'));
    if (item.source) {
      const link = el('a', item.recordId ? '出典 ↗' : '公式で確認 ↗');
      link.href = item.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      head.append(link);
    }
    const title = el('div');
    title.append(el('h3', item.event), el('small', item.round || item.windowId || '開催枠未確認'));
    const main = el('div', null, 'pl-main');
    const rank = el('div', item.rank == null ? '—' : item.rank.toLocaleString('ja-JP'), 'pl-rank');
    rank.append(el('small', item.rank == null ? ' 未確認' : ' 位'));
    main.append(title, rank);
    const stats = el('div', null, 'pl-stats');
    for (const value of statText(item)) stats.append(el('span', value));
    if (item.personalPrize != null) stats.append(el('b', '個人 $' + item.personalPrize.toLocaleString('en-US')));
    if (!item.recordId) stats.append(el('span', '参考情報・未承認'));
    card.append(head, main, stats);
    if (item.team.length > 1) card.append(el('p', item.team.join(' ・ ')));
    if (item.combined) card.append(el('p', '掲載値は2日間の合計です。単日分は別に表示します。'));
    for (const warning of [...item.issues, item.review].filter(Boolean)) card.append(el('p', warning, 'pl-warning'));
    const details = el('details');
    details.append(el('summary', '根拠とID　' + item.sources.join(' / ')));
    if (item.status === 'conflict') details.open = true;
    if (item.recordId) details.append(el('code', 'AOT　' + item.recordIds.join(' / ')));
    if (item.eventId) details.append(el('code', item.eventId), el('code', item.windowId));
    for (const [label, evidence] of [['Clutch', item.clutch], ['Osirion（保存分）', item.osirion]]) {
      if (!evidence) continue;
      const values = [evidence.date, evidence.rank ? evidence.rank + '位' : '', ...statText(evidence)].filter(Boolean);
      details.append(el('p', label + '　' + (values.join(' ・ ') || '出場枠のみ')));
    }
    card.append(details);
    return card;
  }
  function render() {
    if (!result) return;
    const query = $('text').value.trim().toLowerCase();
    const rows = result.rows.filter(r =>
      (!status || r.status === status) &&
      (!$('region').value || r.region === $('region').value) &&
      (!$('season').value || r.seasonId === $('season').value) &&
      (!query || [r.event, r.round, r.windowId, r.eventId, ...r.team, ...r.recordIds].join(' ').toLowerCase().includes(query)));
    const first = page * pageSize;
    const pages = Math.ceil(rows.length / pageSize);
    $('heading').textContent = rows.length ? (first + 1) + '〜' + Math.min(rows.length, first + pageSize) +
      ' 件目 / ' + rows.length + ' 件　' + (P.labels[status] || 'すべて') + ' ・ 新しい順' :
      result.rows.length ? '条件に一致する記録はありません。' : '照合できる海外戦績はありません。';
    $('rows').replaceChildren(...rows.slice(first, first + pageSize).map(record));
    $('pager').hidden = pages <= 1;
    $('page').textContent = (page + 1) + ' / ' + pages;
    $('back').disabled = page === 0;
    $('next').disabled = page + 1 >= pages;
    for (const button of $('counts').children) button.setAttribute('aria-pressed', String(status === button.dataset.status));
  }
  function resetFilters() {
    page = 0;
    status = '';
    for (const id of ['region', 'season', 'text']) $(id).value = '';
    render();
  }
  function present(data, packet) {
    result = data;
    const { who, rows, counts } = data;
    $('player').textContent = who.name || '未登録・本人未確認';
    $('account').textContent = who.accountId;
    $('copy').textContent = 'IDをコピー';
    $('counts').replaceChildren();
    for (const key of ['', 'published', 'attendance', 'pending', 'candidate', 'conflict', 'unmapped']) {
      const button = el('button', P.labels[key] || '全記録');
      button.type = 'button';
      button.dataset.status = key;
      button.append(el('strong', key ? counts[key] : rows.length));
      button.addEventListener('click', () => { status = key; page = 0; render(); });
      $('counts').append(button);
    }
    const seasons = [...new Set(rows.map(r => r.seasonId).filter(Boolean))].sort((a,b) => Number(b.slice(1)) - Number(a.slice(1)));
    $('region').replaceChildren(new Option('全地域', ''), ...P.regions.filter(k => rows.some(r => r.region === k)).map(k => new Option(k, k)));
    $('season').replaceChildren(new Option('全シーズン', ''), ...seasons.map(s => new Option(s, s)));
    const origin = ['ASIA ON TOUR の掲載・出場・確認待ちを照合。'];
    if (packet) {
      origin.push('レポート作成日時 ' + new Date(packet.checkedAt).toLocaleString('ja-JP', {timeZone:'Asia/Tokyo'}) + '（日本時間）。',
        'Osirion 保存分と同じID・開催枠が ' + rows.filter(r => r.osirion).length + ' 件。');
      if (packet.mode === 'clutch') origin.push('出典 Clutch（解析済み大会のみ）。海外の取得行 ' + packet.sessions.length + ' 件。');
      if (packet.skipped) origin.push('形式未対応の ' + packet.skipped + ' 件は照合できませんでした。');
    } else origin.push('外部の出場履歴は未取得です。');
    $('origin').textContent = origin.join(' ');
    $('origin').classList.toggle('pl-warning', !!packet?.skipped);
    resetFilters();
    $('results').hidden = false;
    message(!who.registered ? 'このIDに対応する登録選手を確認できません。名前だけでは紐づけません。' :
      packet ? '選択したレポートの情報を現在の記録と再照合しました。' : '登録選手と本人IDを照合しました。', !who.registered);
  }
  async function search(file) {
    const state = snapshot, value = $('target').value.trim();
    if (!state) return;
    clear();
    const token = version;
    enable(false);
    message('選手と大会の記録を照合しています…');
    try {
      let packet;
      if (file) {
        if (file.size > P.maxBytes) throw Error('レポートの容量上限は8MBです。');
        let input;
        try { input = JSON.parse(await file.text()); } catch { throw Error('展開したJSONファイルを指定してください。'); }
        packet = P.packet(input);
      }
      const { roster, catalog, index } = await metadata(state);
      if (version !== token) return;
      const who = roster.resolve(value || packet?.accountId);
      if (packet && packet.accountId !== who.accountId) throw Error('指定中の選手とレポートのIDが違います。選手をクリアしてから読み込んでください。');
      const months = P.archiveMonths(index, who, roster);
      const attendance = (await Promise.all(months.map(m => archive(state, m)))).flat();
      if (version !== token) return;
      const data = P.compare({ who, roster, catalog, attendance, published: state.published,
        pending: state.pending, reviewed: state.reviewed, sessions: packet?.sessions, saved: packet?.saved });
      if (!value) $('target').value = who.accountId;
      present(data, packet);
    } catch (e) {
      if (version === token) message(e instanceof TypeError ? 'データ形式を確認できないため、照合を停止しました。' : e.message, true);
    } finally {
      if (version === token) enable(true);
    }
  }
  $('form').addEventListener('submit', e => { e.preventDefault(); search(); });
  $('file').addEventListener('change', e => { if (e.target.files.length) search(e.target.files[0]); });
  $('target').addEventListener('input', () => {
    clear();
    if (snapshot) message('「照合する」で登録済みの記録を検索します。');
  });
  for (const button of examples) button.addEventListener('click', () => {
    $('target').value = button.dataset.player;
    search();
  });
  $('clear').addEventListener('click', () => {
    clear();
    $('target').value = '';
    $('target').focus();
    if (snapshot) message('選手またはレポートを指定してください。');
  });
  $('copy').addEventListener('click', async () => {
    const id = result?.who.accountId;
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      if (result?.who.accountId === id) $('copy').textContent = 'コピーしました';
    } catch { if (result?.who.accountId === id) message('IDを長押しまたは選択してコピーしてください。', true); }
  });
  for (const id of ['region','season','text']) $(id).addEventListener(id === 'text' ? 'input' : 'change', () => {
    page = 0; render();
  });
  $('reset').addEventListener('click', resetFilters);
  for (const [id, delta] of [['back', -1], ['next', 1]]) $(id).addEventListener('click', () => {
    page += delta; render(); $('heading').scrollIntoView({block:'start'});
  });
  panel.addEventListener('toggle', warm);
  function openFromLink() {
    if (location.hash === '#player-lookup') panel.open = true;
  }
  window.addEventListener('hashchange', openFromLink);
  openFromLink();
  window.AotPlayerLookupUI = { reset, failed, setSnapshot };
})();
