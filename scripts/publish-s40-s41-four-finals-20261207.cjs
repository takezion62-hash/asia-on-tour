'use strict';
// Locked 36 S40/S41 final rows, from mature contiguous saved provider pages.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY="verified-s40-s41-four-finals-20261207",AT='2026-12-07T09:09:22Z';
const SPECS=[
  {
    "event": "S40_SoloVictoryCup",
    "w": "S40_SoloVictoryCup_Round2_Day2_ME",
    "region": "ME",
    "date": "2026-03-30",
    "round": "Day 2 · Round 2",
    "season": "S40",
    "tour": "ch7s2-solo-victory",
    "cap": 800,
    "n": 17,
    "key": "epicgames_S40_SoloVictoryCup_ME/S40_SoloVictoryCup_Round2_Day2_ME",
    "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-2-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?window=S40_SoloVictoryCup_Round2_Day2_ME"
  },
  {
    "event": "S40_SoloVictoryCup",
    "w": "S40_SoloVictoryCup_Round2_Day1_ME",
    "region": "ME",
    "date": "2026-03-21",
    "round": "Day 1 · Round 2",
    "season": "S40",
    "tour": "ch7s2-solo-victory",
    "cap": 800,
    "n": 1,
    "key": "epicgames_S40_SoloVictoryCup_ME/S40_SoloVictoryCup_Round2_Day1_ME",
    "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day1_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-2-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?window=S40_SoloVictoryCup_Round2_Day1_ME"
  },
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
    "region": "OCE",
    "date": "2026-06-14",
    "round": "Event 1 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "n": 12,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_OCE/S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event1Round2_OCE"
  },
  {
    "event": "S41_ConsoleVCC_SolosZB",
    "w": "S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "region": "OCE",
    "date": "2026-06-21",
    "round": "Event 2 · Round 2",
    "season": "S41",
    "tour": "ch7s3-console-zb-solo-victory",
    "cap": 1000,
    "n": 6,
    "key": "epicgames_S41_ConsoleVCC_SolosZB_OCE/S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event2Round2_OCE"
  }
];
const PROOF=[
  {
    "account": "6c5bb22b170046799babe3ce44c5e5ca",
    "row": {
      "id": "auto-s40-cfdcec3da256",
      "date": "2026-03-30",
      "region": "ME",
      "player": "VOLARE まろた",
      "playerRaw": "VOLARE まろた",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 422,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "850c756b65d94a2aa0bd82472d8d64a2",
    "row": {
      "id": "auto-s40-abf3daa40ee3",
      "date": "2026-03-30",
      "region": "ME",
      "player": "くさちゃん",
      "playerRaw": "GENIUS Kusachxn煌",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 429,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c9a567bae90f4bd580ce12e9f3e5fa29",
    "row": {
      "id": "auto-s40-21428303f4ef",
      "date": "2026-03-30",
      "region": "ME",
      "player": "渡良瀬佳乃",
      "playerRaw": "花しぐれ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 430,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3160100c5e5e48fc951d9b8a0055dd99",
    "row": {
      "id": "auto-s40-c8376c6bb285",
      "date": "2026-03-30",
      "region": "ME",
      "player": "s.anko1010",
      "playerRaw": "s.anko1010",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 431,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9f6ae11302434c8899251bac599c71ea",
    "row": {
      "id": "auto-s40-e7960ce5dd11",
      "date": "2026-03-30",
      "region": "ME",
      "player": "らずのっと",
      "playerRaw": "gre y2k.",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 436,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "0615240ed3fe4ba0bb54149bb75e6fc3",
    "row": {
      "id": "auto-s40-4a30a7280a73",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ぽっちゃまǃǃ",
      "playerRaw": "ぽっちゃまǃǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 443,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2fda3f8f2c2749f5b57daee2c7c8b3f0",
    "row": {
      "id": "auto-s40-aa624d39ff82",
      "date": "2026-03-30",
      "region": "ME",
      "player": "R1ze",
      "playerRaw": "Helix R1ze 777",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 448,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "a63f6c3b03304aecb65862c0a45f03a4",
    "row": {
      "id": "auto-s40-95529d8f543c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "かめてぃん",
      "playerRaw": "かめてぃん.魔女",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 453,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3443a7ca155e4779b9f1ae2222956b0f",
    "row": {
      "id": "auto-s40-f1254509b5ce",
      "date": "2026-03-30",
      "region": "ME",
      "player": "AUR sһхrkÿ",
      "playerRaw": "LҮNX 三輪車とダニエル",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 455,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "7db10a6358da4a218f221304ebc50b32",
    "row": {
      "id": "auto-s40-6433aed0de3e",
      "date": "2026-03-30",
      "region": "ME",
      "player": "たら",
      "playerRaw": "VOLARE たら",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 456,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "47aad0ac94f8462081b4e74bca5a4499",
    "row": {
      "id": "auto-s40-902299815060",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Acris 瀬川陽菜乃",
      "playerRaw": "Acris 瀬川陽菜乃",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 458,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "df703bc8205247559e57224173dde6eb",
    "row": {
      "id": "auto-s40-87f2dc5d453c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ばぶっち",
      "playerRaw": "HELIX ばぶっちしゃーく",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 465,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "a6578a7fcd9947268771b4ee64d53789",
    "row": {
      "id": "auto-s40-c717671da8a9",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Shiroka",
      "playerRaw": "IGM shirokä 17",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 467,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "1ec763a9ecbf4b1385d3702e7a64b22c",
    "row": {
      "id": "auto-s40-af99470c87eb",
      "date": "2026-03-30",
      "region": "ME",
      "player": "でーもんくらげǃ",
      "playerRaw": "でーもんくらげǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 477,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "bdd5891ec0834c71a94b9689eff8cf24",
    "row": {
      "id": "auto-s40-3ffa121c8975",
      "date": "2026-03-30",
      "region": "ME",
      "player": "KoS asunny7",
      "playerRaw": "KoS asunny7",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 478,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b243b7f221f84b449da98e68c7e65b32",
    "row": {
      "id": "auto-s40-5ac4543a3e3c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "sana",
      "playerRaw": "REL さなぽむ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 486,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e83f59e23e244540945321bf4bd8cf06",
    "row": {
      "id": "auto-s40-913e5a50cb64",
      "date": "2026-03-30",
      "region": "ME",
      "player": "えるなのくろちゃあんりぽよー",
      "playerRaw": "おきたたけちしゅうとぽよー",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 497,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ae3cafe60c10413cb91fdf4f869443c8",
    "row": {
      "id": "auto-s40-00da11339905",
      "date": "2026-03-21",
      "region": "ME",
      "player": "らむ",
      "playerRaw": "UC.R1zexxy傑",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 644,
      "points": 0,
      "kills": 0,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day1_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2afccdfc1f6a402aa5d3a5024332d8ef",
    "row": {
      "id": "auto-s41-fda30e22d3c5",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "めいる",
      "playerRaw": "ＭGApusheensyaaz",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 42,
      "points": 0,
      "kills": 12,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "8fa07487ebba468fa9f4b20e506b840c",
    "row": {
      "id": "auto-s41-b91303484be3",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "tzd Misosqnda",
      "playerRaw": "Twitch misofn01",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 47,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "006cbf8032c548f6b9430ad5bb596daa",
    "row": {
      "id": "auto-s41-46941e3f45bc",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "朝比奈まふゆӝ",
      "playerRaw": "ily 不可思議のカルテ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 71,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "5a45941a9dd94c79af035a10adc48384",
    "row": {
      "id": "auto-s41-670e4659666e",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "MushyGoose6356",
      "playerRaw": "MushyGoose6356",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 83,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3a394d524d1a463ebe69db36c130a883",
    "row": {
      "id": "auto-s41-14928b3e0637",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "DX Nicolas67",
      "playerRaw": "けんしんのかち",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 108,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "53d48aa991974fae9b5197efb73290f8",
    "row": {
      "id": "auto-s41-dfed841b521f",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "もんぶ",
      "playerRaw": "tzd monbufn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 234,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "801068c3cddd4d658d568722a9d253e4",
    "row": {
      "id": "auto-s41-c9f6dc6d0830",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "なずな",
      "playerRaw": "TsV なずねぎ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 238,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "10a89ca8d9c140368cc3f4eac47bcc40",
    "row": {
      "id": "auto-s41-1c8ae6386370",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "かぷせるてぃーてぃーTTていてい",
      "playerRaw": "Pollo 17 ǃ ǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 250,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "63826005a9c24444b113589813cde1d8",
    "row": {
      "id": "auto-s41-71bb12264cb7",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "Hakkun",
      "playerRaw": "TGR はっくん",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 300,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "765aceaeb41b44f79d8bdd28fa6f6367",
    "row": {
      "id": "auto-s41-d5459fa362df",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "ろみぃ",
      "playerRaw": "INNMU Reo",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 341,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "f910b0aef0f64c50942913ef6ca628eb",
    "row": {
      "id": "auto-s41-f2c3e5c6bcb8",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "しいら",
      "playerRaw": "NE C-RA ｼｲﾗｧｧｧ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 381,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "7e1ee3434f90465f8d1709b76e5820dd",
    "row": {
      "id": "auto-s41-7cc3158074c3",
      "date": "2026-06-14",
      "region": "OCE",
      "player": "TakoBeL",
      "playerRaw": "LYNX TakoBeL",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 1 · Round 2 / 賞金決勝",
      "rank": 447,
      "points": 0,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event1Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "3a394d524d1a463ebe69db36c130a883",
    "row": {
      "id": "auto-s41-3ec4681be2da",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "DX Nicolas67",
      "playerRaw": "けんしんのかち",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 28,
      "points": 0,
      "kills": 23,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ddb6640a21b842bc80fff0218dcb7005",
    "row": {
      "id": "auto-s41-463e1ec74ab3",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "vurаdd0",
      "playerRaw": "Chateau vuraddo",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 32,
      "points": 0,
      "kills": 10,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "1ec763a9ecbf4b1385d3702e7a64b22c",
    "row": {
      "id": "auto-s41-203347a39543",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "でーもんくらげǃ",
      "playerRaw": "でーもんくらげǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 68,
      "points": 0,
      "kills": 6,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "801068c3cddd4d658d568722a9d253e4",
    "row": {
      "id": "auto-s41-00ecf88dd374",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "なずな",
      "playerRaw": "TsV なずねぎ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 75,
      "points": 0,
      "kills": 9,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "17b382b1e9be42a1b8d5b961c04fa963",
    "row": {
      "id": "auto-s41-9e05bedd3b9b",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "MAT4DOR.",
      "playerRaw": "MAT4DOR.",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 118,
      "points": 0,
      "kills": 4,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S41",
      "chapter": 7,
      "season": 3,
      "tournamentId": "ch7s3-console-zb-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "dd786061211a46fbb8494687e32189b9",
    "row": {
      "id": "auto-s41-6779ede25522",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "みるやちぇ",
      "playerRaw": "orz MilkÿGotyǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 167,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  }
];
const must=(ok,msg)=>{if(!ok)throw Error('S40_S41_FOUR_FINALS '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
const group=p=>SPECS.find(g=>g.source===p.row.source);
function proofValid(p){
 const s=p.row,g=group(p);
 return !!g&&/^[0-9a-f]{32}$/.test(p.account)&&s.id==='auto-'+g.season.toLowerCase()+'-'+hash([g.event+'/'+g.w,[p.account]]).slice(0,12)&&
 s.date===g.date&&s.region===g.region&&s.seasonId===g.season&&s.chapter===7&&s.season===(g.season==='S40'?2:3)&&s.tournamentId===g.tour&&
 s.kind==='賞金決勝'&&s.round===g.round+' / 賞金決勝'&&s.verified===true&&s.prize===null&&s.reviewOnly!==true&&
 Number.isSafeInteger(s.rank)&&s.rank>=1&&s.rank<=g.cap&&[s.points,s.kills,s.vrs,s.matches].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 s.matches>=1&&s.matches<=3&&s.vrs===0&&s.points===0;
}
function project(p){
 const {reviewReason,reviewOnly,...r}=p.row,g=group(p);
 return {...r,prize:0,note:'保存済みの成熟した連続順位表・本人Epic IDを照合。公式決勝1VR=$100、0VRのため規則上の賞金$0。規則: '+g.rule+' Tracker: '+g.tracker};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:group(p).rule,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature contiguous saved ranking; official Round 2 $100 per VR; zero VR and points. No claim of full leaderboard.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===group(p).rule&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===36&&new Set(PROOF.map(p=>p.row.id)).size===36&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===0,'locked proof');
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
  if(!cp||!['partial','full','cutoff-complete'].includes(leaderboardCoverage(s,win,cp).kind)||
     leaderboardCoverage(s,win,cp).kind==='cutoff-complete'||!candidateObserved(s,cp,{unique:true})||
     !identityProof(s,win,accounts,'solo')||accounts.filter(a=>a.player===s.player&&a.confirmed===true&&a.epicAccountId===p.account).length!==1){
   held.push({id:s.id,reason:'original mature rank or exact Epic ID unavailable'});continue;
  }
  validateOriginal(s,cp,slot,catalog,db.players);
  const other=Object.entries(db.scans.history.windows).some(([key,c])=>key!==KEY&&c.proposals?.some(x=>x.id===s.id));
  const conflictingAuto=Object.entries(db.scans.auto.windows||{}).some(([key,c])=>c.proposals?.some(x=>x.id===s.id&&(key!==KEY||!sameScannedCandidate(x,s))));
  if(other||conflictingAuto||db.reviews.auto.proposals.some(x=>x.id===s.id)||db.results.some(x=>collision(x,s,db.players.confirmedAliases||{}))){
   held.push({id:s.id,reason:'possible duplicate/collision'});continue;
  }
  const r=project(p),e=approval(p,r);must(validRow(r,e),'invalid projection');
  db.results.push(r);db.ledger.entries.push(e);reviewed.entries.push({id:s.id,decision:'published',recordId:s.id,policy:POLICY,source:s.source,rule:RULE,reviewedAt:AT});
  added.push(r);remove.add(s.id);
 }
 const delta=added.reduce((n,r)=>n+r.prize*100,0);
 must(added.length+present.length+held.length===36&&db.results.length===before+added.length&&delta===0&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'S40/S41 ME・OCE 4開催枠の決勝戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S40_S41_FOUR_FINALS '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
