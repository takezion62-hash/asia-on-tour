'use strict';
// Locked 47 S40/S41 final rows from two complete saved leaderboards.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY="verified-s40-s41-two-finals-20261208",AT='2026-12-08T09:09:13Z';
const SPECS=[
  {
    "event": "S40_SoloVictoryCup",
    "w": "S40_SoloVictoryCup_Round2_Day4_ME",
    "region": "ME",
    "date": "2026-04-13",
    "round": "Day 4 · Round 2",
    "season": "S40",
    "tour": "ch7s2-solo-victory",
    "cap": 800,
    "key": "epicgames_S40_SoloVictoryCup_ME/S40_SoloVictoryCup_Round2_Day4_ME",
    "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-2-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?window=S40_SoloVictoryCup_Round2_Day4_ME",
    "n": 28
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
    "key": "epicgames_S41_ConsoleVCC_SolosZB_OCE/S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "rule": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules",
    "tracker": "https://fortnitetracker.com/events/epicgames_S41_ConsoleVCC_SolosZB_OCE?window=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
    "n": 19
  }
];
const PROOF=[
  {
    "account": "177f0551e829457aad8fbe6e3d84fe3c",
    "row": {
      "id": "auto-s40-0a5254cb9565",
      "date": "2026-04-13",
      "region": "ME",
      "player": "まぁ",
      "playerRaw": "FA まぁǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 143,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "bc21e86cc3cf4761a52906a8e4fd910b",
    "row": {
      "id": "auto-s40-ded7f5f2d47c",
      "date": "2026-04-13",
      "region": "ME",
      "player": "3peace",
      "playerRaw": "NEXUS 3peace",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 145,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "51942f08b9c34f3ebb125dd3e13fafa6",
    "row": {
      "id": "auto-s40-6bb8b55870cb",
      "date": "2026-04-13",
      "region": "ME",
      "player": "meah",
      "playerRaw": "HaPpySumitOr1110",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 214,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c640a465776d4417bd9ebedee4c68928",
    "row": {
      "id": "auto-s40-2d28c1d92449",
      "date": "2026-04-13",
      "region": "ME",
      "player": "huggyfv",
      "playerRaw": "Huggyfn7",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 235,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9f6ae11302434c8899251bac599c71ea",
    "row": {
      "id": "auto-s40-6f49cbb99f29",
      "date": "2026-04-13",
      "region": "ME",
      "player": "らずのっと",
      "playerRaw": "gre RazNotÿǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 237,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2fda3f8f2c2749f5b57daee2c7c8b3f0",
    "row": {
      "id": "auto-s40-aa8c6fe11c51",
      "date": "2026-04-13",
      "region": "ME",
      "player": "R1ze",
      "playerRaw": "Helix R1ze 777",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 243,
      "points": 0,
      "kills": 3,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "469d92dcf57e46fcb229382e77bb6f4f",
    "row": {
      "id": "auto-s40-17be7137f3f8",
      "date": "2026-04-13",
      "region": "ME",
      "player": "さばべる",
      "playerRaw": "さばべるv2ǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 315,
      "points": 0,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "0d77cc7e6bda47d48183890d973ec508",
    "row": {
      "id": "auto-s40-3531cdba2d6f",
      "date": "2026-04-13",
      "region": "ME",
      "player": "bigsky",
      "playerRaw": "tzd Ackermanǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 323,
      "points": 0,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 3,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "0c6e62131e3e43539e4e15cbbcfd4ece",
    "row": {
      "id": "auto-s40-da71ccb341ee",
      "date": "2026-04-13",
      "region": "ME",
      "player": "ぴぺ",
      "playerRaw": "ryz scare neury",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 386,
      "points": 0,
      "kills": 1,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b8ee0fe8a5744c3ca37bb746388064ec",
    "row": {
      "id": "auto-s40-7ea3026b9257",
      "date": "2026-04-13",
      "region": "ME",
      "player": "ふぃる",
      "playerRaw": "Halika na諦めちゃだめだ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 412,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "1c4bf0aefa1845f683e7e38720896d1d",
    "row": {
      "id": "auto-s40-0203c0fded89",
      "date": "2026-04-13",
      "region": "ME",
      "player": "słr demönǃ",
      "playerRaw": "słr xavifnw 17ǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 419,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "eb14596a49174cbdb9aa3c16a3527b37",
    "row": {
      "id": "auto-s40-69f32ceac5a0",
      "date": "2026-04-13",
      "region": "ME",
      "player": "譲らないあいる",
      "playerRaw": "NŁT 譲らないあいる",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 424,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "88181029896a4a0481fda93d63d9a8d1",
    "row": {
      "id": "auto-s40-9101ebcceb6a",
      "date": "2026-04-13",
      "region": "ME",
      "player": "Fraymy",
      "playerRaw": "xRB AmiaNC.",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 435,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "5f7060dd68df4ee39da4156bef660968",
    "row": {
      "id": "auto-s40-bdffd3f0e698",
      "date": "2026-04-13",
      "region": "ME",
      "player": "飛べないトリッピー",
      "playerRaw": "Moet 飛べないとりっぴー",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e0216d55079443f4927cc551cb1600a5",
    "row": {
      "id": "auto-s40-9f8f3a3cb8c2",
      "date": "2026-04-13",
      "region": "ME",
      "player": "ВIG Malitryоna",
      "playerRaw": "ВIG Malitryоna",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9ce5a69d84fa473f91c9e79b9bac5303",
    "row": {
      "id": "auto-s40-210901657984",
      "date": "2026-04-13",
      "region": "ME",
      "player": "Mikan",
      "playerRaw": "onyx IGLǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 535,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "aaad73a72e544b2a8d5b8f8520da0cec",
    "row": {
      "id": "auto-s40-71289b6d665c",
      "date": "2026-04-13",
      "region": "ME",
      "player": "mmc sunesama 7ǃ",
      "playerRaw": "mmc sunesama 7ǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 560,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "619038af055c4f49a2418eb04439de8e",
    "row": {
      "id": "auto-s40-9723fd7db57e",
      "date": "2026-04-13",
      "region": "ME",
      "player": "ももち",
      "playerRaw": "Ascend JerenX",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 584,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "089efc6653494ead997a8ba493d45568",
    "row": {
      "id": "auto-s40-d35f16f93195",
      "date": "2026-04-13",
      "region": "ME",
      "player": "Ares.Mea",
      "playerRaw": "Ares.Mea",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 600,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b433079d533340748a8de3f88acd073e",
    "row": {
      "id": "auto-s40-30f2af1ee51b",
      "date": "2026-04-13",
      "region": "ME",
      "player": "alivenoah",
      "playerRaw": "alivenoah",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 602,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ff18843dd7f743ac8e7b09566628a6e7",
    "row": {
      "id": "auto-s40-9f24b7fdd5b8",
      "date": "2026-04-13",
      "region": "ME",
      "player": "強き者は多くを語らない",
      "playerRaw": "強き者は多くを語らない",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 604,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "8fa07487ebba468fa9f4b20e506b840c",
    "row": {
      "id": "auto-s40-b7867d4989bf",
      "date": "2026-04-13",
      "region": "ME",
      "player": "tzd Misosqnda",
      "playerRaw": "Twitch misofn01",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 629,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "37587422795d41a48c8f43ccd2fe38ec",
    "row": {
      "id": "auto-s40-15c6758cc8bd",
      "date": "2026-04-13",
      "region": "ME",
      "player": "フォシア",
      "playerRaw": "REBEL ksrygx",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 650,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "290d92997edd4ca5ae3201f2dc94fca7",
    "row": {
      "id": "auto-s40-5ba250044c1a",
      "date": "2026-04-13",
      "region": "ME",
      "player": "NBL ぐんさん PULISIC",
      "playerRaw": "NBL ぐんさん PULISIC",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 659,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "dd786061211a46fbb8494687e32189b9",
    "row": {
      "id": "auto-s40-b62252315b95",
      "date": "2026-04-13",
      "region": "ME",
      "player": "みるやちぇ",
      "playerRaw": "orz MilkÿGotyǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 668,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "5e05deb016cf4f12b5c75beca443de48",
    "row": {
      "id": "auto-s40-322cc443e063",
      "date": "2026-04-13",
      "region": "ME",
      "player": "angelwing",
      "playerRaw": "User-0035d6576d",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 675,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "972d5d8de9174e03817ce237b559bb10",
    "row": {
      "id": "auto-s40-ff455a8c22b9",
      "date": "2026-04-13",
      "region": "ME",
      "player": "えるやちぇ",
      "playerRaw": "えるやちぇとまろやちぇǃ",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 706,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "861430e2289b47a4a05f0b3f4eb9fc05",
    "row": {
      "id": "auto-s40-59166bb49851",
      "date": "2026-04-13",
      "region": "ME",
      "player": "NexF Pogba7年お疲れ様",
      "playerRaw": "NexF Pogba7年お疲れ様",
      "event": "Solo Victory Cup",
      "round": "Day 4 · Round 2 / 賞金決勝",
      "rank": 716,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day4_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "8fa07487ebba468fa9f4b20e506b840c",
    "row": {
      "id": "auto-s41-c7f2f3328f7c",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "tzd Misosqnda",
      "playerRaw": "Twitch misofn01",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 209,
      "points": 0,
      "kills": 3,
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
    "account": "f7fc35f942344bc2a3ca5140b7820cc5",
    "row": {
      "id": "auto-s41-9bdb070bc6ef",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "SH助けて勝つシューター",
      "playerRaw": "SH助けて勝つシューター",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 210,
      "points": 0,
      "kills": 3,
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
    "account": "047f53cb64354354abe8dc8e75fbfb75",
    "row": {
      "id": "auto-s41-f777ceff81e1",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "AUR t3eny 19ǃ",
      "playerRaw": "AUR t3eny 19ǃ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 266,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c93c100d9b6d43ebbb2cf1a2abfa8d18",
    "row": {
      "id": "auto-s41-ad7b4630749e",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "れんれんレンレンRENREN恋恋",
      "playerRaw": "Twitter hjbpmn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 278,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b8ee0fe8a5744c3ca37bb746388064ec",
    "row": {
      "id": "auto-s41-7a2069d4d25b",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "ふぃる",
      "playerRaw": "Halika na諦めちゃだめだ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 288,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "d910bdaa6bbc40b28dd8e5530bd10075",
    "row": {
      "id": "auto-s41-1f5c91deefbd",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "ぬぬぬぬぬぬぬぬwww覚醒WWW",
      "playerRaw": "Mask Taishy4545",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 296,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "921a20b95f704fe69e02fb9b74babf0a",
    "row": {
      "id": "auto-s41-aa6c4fa8acb6",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "まっちゃやけん",
      "playerRaw": "sphinx depod me",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 332,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "63826005a9c24444b113589813cde1d8",
    "row": {
      "id": "auto-s41-1cc30a1109ff",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "Hakkun",
      "playerRaw": "TGR はっくん",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 393,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "53d48aa991974fae9b5197efb73290f8",
    "row": {
      "id": "auto-s41-6a68a29fdc52",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "もんぶ",
      "playerRaw": "tzd monbufn",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 406,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ba97155e47424ecf940557e0a6fe9aa1",
    "row": {
      "id": "auto-s41-fe3f375cf5f4",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "きみが死ぬまで恋をしたいɞ",
      "playerRaw": "ʚ灰の魔女ɞ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 408,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "f910b0aef0f64c50942913ef6ca628eb",
    "row": {
      "id": "auto-s41-40c1e88eb1bf",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "しいら",
      "playerRaw": "NE C-RA ｼｲﾗｧｧｧ",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 443,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "765aceaeb41b44f79d8bdd28fa6f6367",
    "row": {
      "id": "auto-s41-f06db283c0ef",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "ろみぃ",
      "playerRaw": "INNMU Reo",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 459,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "389794a16b874df9b41234d9da42f2a3",
    "row": {
      "id": "auto-s41-07cd54cb4a4a",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "gurabon",
      "playerRaw": "yotta guɿäʙöɴ-ɷ-",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 541,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2bf3a50380fa49ffa6552c23c2e384cf",
    "row": {
      "id": "auto-s41-a0a920e7512e",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "MMC KAAN BABA",
      "playerRaw": "INNMU Tyu",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 694,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "94a5d597b2904965a38aca3f3b0061d3",
    "row": {
      "id": "auto-s41-205716b0498b",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "EXV mAximum24",
      "playerRaw": "EXV mAximum24",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 716,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "acbfdd9078de4c639f5bd4160f69cde7",
    "row": {
      "id": "auto-s41-58943a82b760",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "青ヘッドホンスーモくん",
      "playerRaw": "青ヘッドホンスーモくん",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 745,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "80605916b7964bedaee91a4d2fbd3181",
    "row": {
      "id": "auto-s41-8facb33c62be",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "Dartri",
      "playerRaw": "FPG Dartrinok",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 750,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9f0f28574e0a4882ae93960c79cee8b4",
    "row": {
      "id": "auto-s41-9242aa337015",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "たらこ唇",
      "playerRaw": "dydゼロビルド勢ではありません",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 765,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "41a0fd49261348eba6658a5963234d1a",
    "row": {
      "id": "auto-s41-7f90ef16de3c",
      "date": "2026-06-21",
      "region": "OCE",
      "player": "いずべすと",
      "playerRaw": "この心臓に花束を",
      "event": "Console Solo Victory Cup (ZB)",
      "round": "Event 2 · Round 2 / 賞金決勝",
      "rank": 773,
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
      "source": "https://www.fortnite.com/competitive/events/S41_ConsoleVCC_SolosZB/?region=OCE&round=S41_ConsoleVCC_SolosZB_Event2Round2_OCE",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  }
];
const must=(ok,msg)=>{if(!ok)throw Error('S40_S41_TWO_FINALS '+msg)};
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
 return {...r,prize:r.vrs*100,note:'保存済みの成熟した全順位表・本人Epic IDを照合。公式決勝1VR=$100、'+r.vrs+'VR、規則上の賞金USD '+r.vrs*100+'（実際の支払いは未確認）。規則: '+g.rule+' Tracker: '+g.tracker};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:group(p).rule,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature full saved ranking; official Round 2 $100 per VR; 100 points per VR. Actual payment not verified.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===group(p).rule&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===47&&new Set(PROOF.map(p=>p.row.id)).size===47&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===0,'locked proof');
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
  if(!cp||leaderboardCoverage(s,win,cp).kind!=='full'||!candidateObserved(s,cp,{unique:true})||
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
 must(added.length+present.length+held.length===47&&db.results.length===before+added.length&&delta<=0&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-08',title:'S40/S41 ME・NAW・OCE 2開催枠の決勝戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S40_S41_TWO_FINALS '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
