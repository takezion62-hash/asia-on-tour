'use strict';
const fs = require('node:fs');
const path = require('node:path');
const P = require('../player-lookup.js');
const { readResults } = require('./source-results-store.cjs');
const { getPlayer } = require('./clutch-player.cjs');
const read = file => JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'));

// Old checkpoints hold candidate-team snapshots, not the full standings.
// Only matching complete windows with the player's actual Epic ID are evidence.
function matchingWindows(scan, accountId, decisions, keys) {
  const hits = [];
  for (const [key, window] of Object.entries(scan.windows)) {
    if (!keys.has(key) || window.complete !== true) continue;
    for (const row of window.proposals || []) {
      if (decisions.get(row.id) === 'voided-not-published') continue;
      if (!Array.isArray(row.teamAccountIds)) continue;
      const ids = row.teamAccountIds.map(P.id);
      if (!ids.includes(accountId) || ids.includes(null) || new Set(ids).size !== ids.length) continue;
      const slot = P.recordSlot(row);
      if (slot?.key !== key) continue;
      hits.push({ accountId, ...P.observation({ ...row, ...slot }) });
    }
  }
  return hits;
}

function localData(value) {
  const published = readResults().rows;
  const roster = P.registry(read('players.json'), published);
  const who = roster.resolve(value);
  const months = P.archiveMonths(read('participation-index.json'), who, roster);
  const attendance = months.flatMap(m => P.archiveRows(read('participation/' + m.month + '.json'), m));
  const pending = [...read('auto-sync-review.json').proposals, ...read('history-sync-review.json').proposals];
  return { who, roster, published, pending, attendance, catalog: read('tournaments.json').catalog,
    reviewed: read('history-sync-reviewed.json').entries };
}

async function lookup(value, { mode = 'local', key, request } = {}) {
  if (!['local', 'clutch'].includes(mode)) throw Error('調査モードを確認してください。');
  if (typeof value !== 'string' || !value.trim() || value.length > 2048 || /[\r\n]/.test(value))
    throw Error('1人分の選手名、Epic ID または Tracker URL を指定してください。');
  const context = localData(value);
  const { accountId } = context.who;
  const local = P.compare(context);
  const remote = mode === 'clutch' ? await getPlayer(accountId, { key, request }) :
    { sessions: [], skipped: 0, asia: 0, remaining: null };
  const keys = new Set([...local.rows, ...remote.sessions].map(row => row.key));
  const decisions = new Map(context.reviewed.map(d => [d.id, d.decision]));
  const unique = new Map();
  for (const file of ['auto-sync-scan.json', 'history-sync-scan.json']) {
    for (const item of matchingWindows(read(file), accountId, decisions, keys)) unique.set(JSON.stringify(item), item);
  }
  const packet = P.packet({ format: P.format, accountId, mode, checkedAt: new Date().toISOString(),
    skipped: remote.skipped, sessions: remote.sessions, saved: [...unique.values()] });
  const result = P.compare({ ...context, ...packet });
  return {
    ...packet, ...result, excludedAsia: remote.asia, remainingDay: remote.remaining,
    sources: mode === 'clutch' ? ['ASIA ON TOUR', 'Osirion (saved)', 'Clutch https://clutchfn.com/'] :
      ['ASIA ON TOUR', 'Osirion (saved)']
  };
}

function summary(report) {
  const { rows, counts, who, mode, skipped } = report;
  const lines = ['## 海外戦績の照合結果', '',
    'Epic ID  ' + '\x60' + who.accountId + '\x60' + '  ·  ' + report.checkedAt, '',
    who.registered ? '登録名とIDを照合済み。' : '未登録または本人未確認。名前で既存の戦績を紐づけていません。',
    'ASIA ON TOUR の登録内容・ランキング・賞金に変更はありません。', '',
    '| 区分 | 件数 |', '| --- | ---: |',
    ...Object.entries(P.labels).map(([k, label]) => '| ' + label + ' | ' + counts[k] + ' |'),
    '', '保存済みの Osirion 順位表でIDが一致した開催枠は ' + rows.filter(r => r.osirion).length + ' 件です。'];
  if (mode === 'clutch') {
    lines.push('', '出典 [Clutch](https://clutchfn.com/)  ·  海外の取得行 ' + report.sessions.length +
      ' 件、ASIA 除外 ' + report.excludedAsia + ' 件、形式未対応 ' + skipped + ' 件。',
    '解析済みの大会が対象です。未取得は欠場を意味しません。個人の統計順位は採用していません。');
    if (report.remainingDay != null) lines.push('', '本日の残りリクエスト数 ' + report.remainingDay);
    if (skipped) lines.push('', '**一部の開催枠が未照合です。**');
  } else lines.push('', '保存済みデータのみ。外部への問い合わせはありません。');
  const priority = new Set(['candidate', 'conflict', 'unmapped', 'pending']);
  const sample = [...rows.filter(r => priority.has(r.status)), ...rows.filter(r => !priority.has(r.status))].slice(0, 12);
  if (sample.length) {
    lines.push('', '### 確認を優先する開催枠と直近の記録（最大12件）', '',
      '| 区分 | 地域 | 開催枠 | 順位 |', '| --- | --- | --- | ---: |');
    for (const row of sample) {
      const rank = Number.isSafeInteger(row.rank) ? row.rank : '—';
      lines.push('| ' + P.labels[row.status] + ' | ' + row.region + ' | \x60' +
        (row.windowId || '開催枠IDなし') + '\x60 | ' + rank + ' |');
    }
  }
  lines.push('', '全件はレポートの JSON をデータ検証センターの「選手IDから海外戦績を探す」で読み込んでください。', '');
  return lines.join('\n');
}

async function main() {
  const [arg, flag, ...extra] = process.argv.slice(2);
  if (extra.length || (flag && flag !== '--clutch')) throw Error('指定できるオプションは --clutch のみです。');
  const target = arg ?? process.env.AOT_LOOKUP_TARGET;
  const mode = flag ? 'clutch' : arg ? 'local' : (process.env.AOT_LOOKUP_MODE ?? 'local');
  const report = await lookup(target, { mode, key: process.env.CLUTCH_API_KEY });
  const json = JSON.stringify(report) + '\n';
  if (Buffer.byteLength(json) > P.maxBytes) throw Error('照合レポートが容量上限を超えました。');
  if (process.env.GITHUB_ACTIONS === 'true') {
    const out = path.join(process.env.RUNNER_TEMP, 'player-lookup.json');
    fs.writeFileSync(out, json, { flag: 'wx', mode: 0o600 });
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary(report));
  } else process.stdout.write(json);
}
if (require.main === module) main().catch(e => {
  console.error('選手照合を停止しました。' + (e instanceof SyntaxError ? 'JSON の読み込みに失敗しました。' : e.message));
  process.exitCode = 1;
});
module.exports = { localData, lookup, summary, matchingWindows };
