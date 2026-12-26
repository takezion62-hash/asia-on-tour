'use strict';
const P = require('../player-lookup.js');
const endpoint = 'https://clutchfn.com/data-api/v1/players/';
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const badId = () => { throw Error('Clutch の応答で本人IDを確認できません。照合を停止しました。'); };
const accounts = obj => [obj?.accountId, obj?.account_id, obj?.epicAccountId].filter(x => x != null);
function sameAccount(values, accountId) {
  if (!values.length || values.some(v => P.id(v) !== accountId)) badId();
}
function one(...values) {
  const unique = new Set(values.filter(x => x != null));
  if (unique.size > 1) throw Error('項目の不一致');
  return [...unique][0] ?? null;
}
function jst(row) {
  const start = one(row.beginTime, row.startTime, row.startsAt, row.startUtc, row.start_time);
  let date = row.dateJst ?? null;
  if (start != null) {
    if (typeof start !== 'string' || !P.validDate(start.slice(0, 10)) ||
        !/T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(start)) throw Error('開始日時の形式が不明です');
    date = one(date, new Date(Date.parse(start) + 9 * 3600000).toISOString().slice(0, 10));
  }
  return date;
}

// A parsed player's individual damage rank/kills and games parsed are NOT
// tournament placement/team eliminations/games played. Take only explicit
// leaderboard totals or team fields. A session alone is useful evidence.
function session(row, accountId) {
  const w = object(row.session) ? row.session : row;
  const totals = object(row.teamStanding) ? row.teamStanding : {};
  const region = one(w.region, row.region);
  if (region != null && typeof region !== 'string') throw Error('地域の形式が不明です');
  const item = P.observation({
    eventId: one(w.eventId, w.event_id, row.eventId, w.event?.eventId),
    windowId: one(w.windowId, w.eventWindowId, w.window_id, row.windowId, row.eventWindowId),
    region: region?.toUpperCase(), date: one(jst(w), jst(row)),
    rank: one(row.teamRank, totals.rank), points: one(row.teamPoints, totals.points),
    kills: one(row.teamKills, totals.kills, totals.eliminations),
    vrs: one(row.teamWins, totals.wins, totals.vrs), matches: one(row.teamGames, totals.games, totals.matches)
  });
  return { accountId, ...item };
}

function parsePlayer(body, accountId) {
  if (!P.id(accountId) || !object(body) || body.error) throw Error('Clutch の応答形式を確認できません。');
  accountId = P.id(accountId);
  const root = object(body.data) ? body.data : body;
  const player = object(root.player) ? root.player : root;
  sameAccount([...accounts(body), ...accounts(root), ...accounts(player)], accountId);
  const list = root.sessions ?? player.sessions;
  if (!Array.isArray(list) || list.length > 5000 || root.error || root.hasMore || root.nextCursor ||
      (Number.isInteger(root.totalSessions) && root.totalSessions > list.length))
    throw Error('Clutch の大会一覧が不完全または未対応の形式です。');
  let skipped = 0, asia = 0;
  const sessions = [];
  for (const row of list) {
    const ids = [...accounts(row), ...accounts(row?.player), ...accounts(row?.session)];
    if (ids.length) sameAccount(ids, accountId);
    try {
      if (!object(row)) throw Error('不明な大会形式');
      const item = session(row, accountId);
      if (item.region === 'ASIA') asia++;
      else sessions.push(item);
    } catch { skipped++; }
  }
  if (skipped && !sessions.length) throw Error('Clutch の開催枠を判別できません。取得失敗を0件として扱いません。');
  return { sessions, skipped, asia };
}

function httpError(response) {
  const after = response.headers.get('retry-after');
  const errors = {
    401: 'APIキーを確認してください。', 403: '利用プランやアクセス権を確認してください。',
    404: '選手が見つからないか、まだ解析されていません。出場なしとは判定できません。',
    429: '利用上限です。' + (/^\d{1,8}$/.test(after) ? after + '秒後以降に再実行してください。' : '時間をおいてください。'),
    503: '現在利用できません。時間をおいて再実行してください。'
  };
  return Error('Clutch HTTP ' + response.status + ' ' + (errors[response.status] || '選手情報を取得できません。'));
}
async function getPlayer(accountId, { key, request = fetch } = {}) {
  accountId = P.id(accountId);
  if (!accountId) badId();
  if (!key || typeof key !== 'string' || /\s/.test(key)) throw Error('CLUTCH_API_KEY が未設定または不正です。');
  const signal = AbortSignal.timeout(20000);
  let response;
  try {
    response = await request(endpoint + accountId, {
      method: 'GET', headers: { 'x-api-key': key, accept: 'application/json' }, signal, redirect: 'error'
    });
  } catch {
    throw Error(signal.aborted ? 'Clutch の応答がタイムアウトしました。' : 'Clutch に接続できません。');
  }
  if (response.status !== 200) throw httpError(response);
  if (!/^application\/(?:[\w.+-]+\+)?json(?:;|$)/i.test(response.headers.get('content-type') || ''))
    throw Error('Clutch からJSONが返りませんでした。');
  let data;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > P.maxBytes) throw Error();
      chunks.push(chunk);
    }
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { throw Error('Clutch の応答を安全に読み取れませんでした。'); }
  const remaining = response.headers.get('x-ratelimit-remaining-day');
  return { ...parsePlayer(data, accountId), remaining: /^\d{1,8}$/.test(remaining) ? Number(remaining) : null };
}
module.exports = { getPlayer, parsePlayer };
