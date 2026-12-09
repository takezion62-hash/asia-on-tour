'use strict';
// Locked 22 S41 console ZB final rows; complete or mature contiguous observed pages only.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved,verifiedVrFinal}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY="verified-s41-console-zb-four-finals-20261209",AT='2026-12-09T07:20:09Z';
const SPECS=[
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event1Round2_ME",
    "region": "ME",
    "date": "2026-06-14",
    "round": "Event 1 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_ME/S41_ConsoleVCC_SolosZB_Event1Round2_ME",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
    "n": 7
  },
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event2Round2_ME",
    "region": "ME",
    "date": "2026-06-21",
    "round": "Event 2 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_ME/S41_ConsoleVCC_SolosZB_Event2Round2_ME",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
    "n": 4
  },
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
    "region": "OCE",
    "date": "2026-07-19",
    "round": "Event 3 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_OCE/S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
    "n": 9
  },
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event3Round2_ME",
    "region": "ME",
    "date": "2026-07-19",
    "round": "Event 3 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_ME/S41_ConsoleVCC_SolosZB_Event3Round2_ME",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event3Round2_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_ME?window=S41_ConsoleVCC_SolosZB_Event3Round2_ME",
    "n": 2
  }
];
const PROOF=[
  {
    "account": "ba97155e47424ecf940557e0a6fe9aa1",
    "row": {
      "id": "auto-s41-cc1e18af3b9a",
      "date": "2026-06-14",
      "region": "ME",
      "player": "きみが死ぬまで恋をしたいɞ",
      "playerRaw": "ʚ灰の魔女ɞ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 235,
      "points": 0,
      "kills": 4,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "d910bdaa6bbc40b28dd8e5530bd10075",
    "row": {
      "id": "auto-s41-0df843efa69e",
      "date": "2026-06-21",
      "region": "ME",
      "player": "ぬぬぬぬぬぬぬぬwww覚醒WWW",
      "playerRaw": "Mask Taishy4545",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 21,
      "points": 100,
      "kills": 4,
      "vrs": 1,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3a394d524d1a463ebe69db36c130a883",
    "row": {
      "id": "auto-s41-f2df43692053",
      "date": "2026-06-21",
      "region": "ME",
      "player": "DX Nicolas67",
      "playerRaw": "けんしんのかち",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 46,
      "points": 0,
      "kills": 13,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c93c100d9b6d43ebbb2cf1a2abfa8d18",
    "row": {
      "id": "auto-s41-2ad498a7e08a",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "れんれんレンレンRENREN恋恋",
      "playerRaw": "Twitter hjbpmn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 22,
      "points": 100,
      "kills": 6,
      "vrs": 1,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2afccdfc1f6a402aa5d3a5024332d8ef",
    "row": {
      "id": "auto-s41-122ad4150d57",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "めいる",
      "playerRaw": "ＭGApusheensyaaz",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 28,
      "points": 0,
      "kills": 17,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "801068c3cddd4d658d568722a9d253e4",
    "row": {
      "id": "auto-s41-7e3e5684c803",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "なずな",
      "playerRaw": "TsV なずねぎ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 40,
      "points": 0,
      "kills": 8,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b433079d533340748a8de3f88acd073e",
    "row": {
      "id": "auto-s41-eded6a593637",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "alivenoah",
      "playerRaw": "alivenoah",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 48,
      "points": 0,
      "kills": 11,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "fba14a7d6fc342ba9599c6afa9f2c568",
    "row": {
      "id": "auto-s41-1d7e3d860e04",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "すかい",
      "playerRaw": "AtlanticSkyx",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 90,
      "points": 0,
      "kills": 8,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "d9ff98edcdcb461eb8180a7b2ce594c4",
    "row": {
      "id": "auto-s41-622ab4373e6e",
      "date": "2026-06-14",
      "region": "ME",
      "player": "irodori",
      "playerRaw": "FA irodori",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 668,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "218840209c9943399c816cba567693bf",
    "row": {
      "id": "auto-s41-7f5b2f071a10",
      "date": "2026-06-14",
      "region": "ME",
      "player": "まぐろのほっぺ",
      "playerRaw": "まぐろのほっぺ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 681,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "4487b2ecf78346158e15fce40bf550b8",
    "row": {
      "id": "auto-s41-b6e0fbb5d45b",
      "date": "2026-06-14",
      "region": "ME",
      "player": "GаLaPa",
      "playerRaw": "GаLaPa",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 733,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "6e8019afc2594664b5e17273c365d316",
    "row": {
      "id": "auto-s41-f9ae66eb0cdd",
      "date": "2026-06-14",
      "region": "ME",
      "player": "とまと",
      "playerRaw": "helixntkdgc",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 784,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e3d0bd7d4b8c4e60ac46564918e3e3a1",
    "row": {
      "id": "auto-s41-a211fa481029",
      "date": "2026-06-14",
      "region": "ME",
      "player": "ちゃる",
      "playerRaw": "charufn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 838,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "0d77cc7e6bda47d48183890d973ec508",
    "row": {
      "id": "auto-s41-02a42c2f93bd",
      "date": "2026-06-14",
      "region": "ME",
      "player": "bigsky",
      "playerRaw": "tzd Ackermanǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 897,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event1Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3555d4b513ba4633914fbf7c995c43cf",
    "row": {
      "id": "auto-s41-4969d8c73b64",
      "date": "2026-06-21",
      "region": "ME",
      "player": "あぶやちぇ",
      "playerRaw": "あぶそるやけん",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 147,
      "points": 0,
      "kills": 6,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "6e8019afc2594664b5e17273c365d316",
    "row": {
      "id": "auto-s41-2e6dec461519",
      "date": "2026-06-21",
      "region": "ME",
      "player": "とまと",
      "playerRaw": "helixntkdgc",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 195,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event2Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "1ec763a9ecbf4b1385d3702e7a64b22c",
    "row": {
      "id": "auto-s41-8ee028767248",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "でーもんくらげǃ",
      "playerRaw": "でーもんくらげǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 105,
      "points": 0,
      "kills": 7,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "8fa07487ebba468fa9f4b20e506b840c",
    "row": {
      "id": "auto-s41-458a379411ce",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "tzd Misosqnda",
      "playerRaw": "iggy4926352jb14",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 114,
      "points": 0,
      "kills": 7,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "047f53cb64354354abe8dc8e75fbfb75",
    "row": {
      "id": "auto-s41-6a24ea9f7e4e",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "AUR t3eny 19ǃ",
      "playerRaw": "AUR t3eny 19ǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 171,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3a394d524d1a463ebe69db36c130a883",
    "row": {
      "id": "auto-s41-95d4e7f57854",
      "date": "2026-07-19",
      "region": "OCE",
      "player": "DX Nicolas67",
      "playerRaw": "けんしんのかち",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 176,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event3Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e3d0bd7d4b8c4e60ac46564918e3e3a1",
    "row": {
      "id": "auto-s41-f06e56b84874",
      "date": "2026-07-19",
      "region": "ME",
      "player": "ちゃる",
      "playerRaw": "charufn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 22,
      "points": 100,
      "kills": 4,
      "vrs": 1,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event3Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2b08f9919df14bbd90ae95db167db8cf",
    "row": {
      "id": "auto-s41-26fb2bab5d8c",
      "date": "2026-07-19",
      "region": "ME",
      "player": "りむた",
      "playerRaw": "A_α Rimuta",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 3 · Round 2 / 賞金決勝",
      "rank": 172,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=ME&round=S41_ConsoleVCC_SolosZB_Event3Round2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  }
];
const must=(ok,msg)=>{if(!ok)throw Error('S41_CONSOLE_ZB_FOUR_FINALS '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
const group=p=>SPECS.find(g=>g.source===p.row.source);
function proofValid(p){
 const s=p.row,g=group(p);
 return !!g&&/^[0-9a-f]{32}$/.test(p.account)&&s.id==='auto-'+g.season.toLowerCase()+'-'+hash([g.event+'/'+g.w,[p.account]]).slice(0,12)&&
 s.date===g.date&&s.region===g.region&&s.seasonId===g.season&&s.chapter===7&&s.season===(g.season==='S40'?2:3)&&s.tournamentId===g.tour&&
 s.kind==='賞金決勝'&&s.round===g.round+' / 賞金決勝'&&s.verified===true&&s.prize===null&&s.reviewOnly!==true&&
 Number.isSafeInteger(s.rank)&&s.rank>=1&&s.rank<=g.cap&&[s.points,s.kills,s.vrs,s.matches].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 s.matches>=1&&s.matches<=3&&s.vrs<=s.matches&&s.points===100*s.vrs;
}
function project(p){
 const {reviewReason,reviewOnly,...r}=p.row,g=group(p);
 return {...r,prize:r.vrs*100,note:'保存済みの成熟した連続順位表（全件または掲載行まで）・本人Epic IDを照合。公式決勝1VR=$100、'+r.vrs+'VR、規則上の賞金USD '+r.vrs*100+'（実際の支払いは未確認）。規則: '+g.rule+' Tracker: '+g.tracker};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:group(p).rule,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature contiguous saved ranking; official Round 2 $100 per VR; 100 points per VR. Actual payment not verified.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===group(p).rule&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===22&&new Set(PROOF.map(p=>p.row.id)).size===22&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===3,'locked proof');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const accounts=linkedAccounts({results:db.results,players:db.players}).accounts;
 const cash=rs=>rs.reduce((n,r)=>n+Math.round((r.prize||0)*100),0);
 const personal=rs=>rs.reduce((n,r)=>n+personalCents(r)*roster(r).length,0);
 const before=db.results.length,oldCash=cash(db.results),oldPersonal=personal(db.results);
 const added=[],present=[],held=[],remove=new Set();
 for(const p of PROOF){
  const s=p.row,g=group(p),KEY=g.key,RULE=g.rule,old=db.results.filter(r=>r.id===s.id);
  const catalog=db.tournaments.catalog.find(t=>t.id===g.tour);
  must(catalog?.team==='solo'&&catalog.seasonId===g.season&&catalog.sourceEventIds.includes(g.event),'catalog mismatch');
  const slots=read('calendar-history/'+g.date.slice(0,7)+'.json').sessions.filter(x=>x.id===KEY&&x.sourceWindowId===g.w&&x.eventId===g.event&&x.region===g.region&&x.tournamentId===g.tour&&x.seasonId===g.season&&x.dateJst===g.date&&x.stage==='決勝'&&x.round===g.round&&x.url===g.source);
  must(slots.length===1&&Date.parse(slots[0].endUtc)-Date.parse(slots[0].startUtc)===3600000,'calendar mismatch');
  const slot=slots[0],win={...slot,key:KEY,windowId:g.w,end:Date.parse(slot.endUtc),kind:'賞金決勝',round:s.round};
  must(old.length<=1,'duplicate result '+s.id);
  const pending=db.reviews.history.proposals.filter(x=>x.id===s.id);
  if(old.length){
   const entries=db.ledger.entries.filter(e=>e.recordId===s.id);
   if(entries.length!==1||!validRow(old[0],entries[0])){held.push({id:s.id,reason:'already published by another policy; do not overwrite'});continue}
   if(pending.length){must(pending.length===1&&sameScannedCandidate(pending[0],s),'stale pending changed');remove.add(s.id)}
   present.push(s.id);continue;
  }
  if(pending.length!==1||!sameScannedCandidate(pending[0],s)){held.push({id:s.id,reason:'pending evidence missing or changed'});continue}
  must(!db.ledger.entries.some(e=>e.recordId===s.id||e.id===s.id)&&!reviewed.entries.some(e=>e.id===s.id),'orphan approval '+s.id);
  const cp=db.scans.history.windows[KEY];
  if(!cp||!(leaderboardCoverage(s,win,cp).kind==='full'||verifiedVrFinal(s,win,cp,{id:g.tour,seasonId:g.season,eventIds:[g.event],matchCaps:{'賞金決勝':3},prizePerVictory:100,finalWinPoints:100},{requirePoints:true}))||!candidateObserved(s,cp,{unique:true})||
     !identityProof(s,win,accounts,'solo')||accounts.filter(a=>a.player===s.player&&a.confirmed===true&&a.epicAccountId===p.account).length!==1){
   held.push({id:s.id,reason:'original mature rank or exact Epic ID unavailable'});continue;
  }
  validateOriginal(s,cp,slot,catalog,db.players);
  const other=Object.entries(db.scans.history.windows).some(([key,c])=>key!==KEY&&c.proposals?.some(x=>x.id===s.id));
  const conflictingAuto=Object.entries(db.scans.auto.windows||{}).some(([key,c])=>c.proposals?.some(x=>x.id===s.id&&(key!==KEY||!sameScannedCandidate(x,s))));
  if(other||conflictingAuto||db.reviews.auto.proposals.some(x=>x.id===s.id)||db.results.some(x=>collision(x,s,db.players.confirmedAliases||{})||(x.date===s.date&&x.region===s.region&&x.tournamentId===s.tournamentId&&x.kind===s.kind&&x.rank===s.rank))){
   held.push({id:s.id,reason:'possible duplicate/collision'});continue;
  }
  const r=project(p),e=approval(p,r);must(validRow(r,e),'invalid projection');
  db.results.push(r);db.ledger.entries.push(e);reviewed.entries.push({id:s.id,decision:'published',recordId:s.id,policy:POLICY,source:s.source,rule:RULE,reviewedAt:AT});
  added.push(r);remove.add(s.id);
 }
 const delta=added.reduce((n,r)=>n+r.prize*100,0);
 must(added.length+present.length+held.length===22&&db.results.length===before+added.length&&delta>=0&&delta<=30000&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-09',title:'S41 Console ZB ME・OCE 4決勝の戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S41_CONSOLE_ZB_FOUR_FINALS '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
