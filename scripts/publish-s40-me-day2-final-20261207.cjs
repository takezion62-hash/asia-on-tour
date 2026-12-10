'use strict';
// Locked 42 S40 ME final rows, from mature contiguous saved provider pages.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY='verified-s40-me-day2-final-20261207';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-2-official-rules';
const TRACKER='https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_ME?window=S40_SoloVictoryCup_Round2_Day2_ME';
const EVENT='S40_SoloVictoryCup',W='S40_SoloVictoryCup_Round2_Day2_ME',KEY='epicgames_'+EVENT+'_ME/'+W;
const TOUR='ch7s2-solo-victory',DATE='2026-03-30',AT='2026-12-07T07:40:24Z';
const SOURCE='https://www.fortnite.com/competitive/events/'+EVENT+'/?region=ME&round='+W;
const PROOF=[
  {
    "account": "177f0551e829457aad8fbe6e3d84fe3c",
    "row": {
      "id": "auto-s40-875fc31ba4dc",
      "date": "2026-03-30",
      "region": "ME",
      "player": "まぁ",
      "playerRaw": "FA まぁǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 13,
      "points": 100,
      "kills": 7,
      "vrs": 1,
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
    "account": "a1561ee631a84130a3284e64858b24fd",
    "row": {
      "id": "auto-s40-cb7f6e8d34a4",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ぱな",
      "playerRaw": "frc klixey yhyh",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 15,
      "points": 100,
      "kills": 5,
      "vrs": 1,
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
    "account": "5768dce9d8d84c5580e1fb0ed49401d0",
    "row": {
      "id": "auto-s40-9668ac58d51c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Acris 0x",
      "playerRaw": "Acris 0x",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 16,
      "points": 100,
      "kills": 3,
      "vrs": 1,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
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
    "account": "a73464a204564a62be193301cec3e8e9",
    "row": {
      "id": "auto-s40-a9a5690c7325",
      "date": "2026-03-30",
      "region": "ME",
      "player": "鳥馬麦黄粉",
      "playerRaw": "鳥馬麦黄粉",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 44,
      "points": 0,
      "kills": 6,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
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
    "account": "e4e0b85155ab4a3cace5505766c18ae3",
    "row": {
      "id": "auto-s40-a00da3fa1f26",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ZAKURo0O",
      "playerRaw": "ZAKURo0O",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 61,
      "points": 0,
      "kills": 8,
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
    "account": "556abff4657c4b25b743e70b2574f97a",
    "row": {
      "id": "auto-s40-1d5cf1b3ddf9",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Saku",
      "playerRaw": "A_α さくʕᵔᴥᵔʔ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 88,
      "points": 0,
      "kills": 2,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 1,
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
    "account": "2512ed089c99409fb69d2cc3de7c35c6",
    "row": {
      "id": "auto-s40-0154f828b205",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ちからV2",
      "playerRaw": "NEXUS ちからV2ǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 90,
      "points": 0,
      "kills": 6,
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
    "account": "d25771154c6443f1902090eccc1097e1",
    "row": {
      "id": "auto-s40-3603591b03aa",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Botえもん",
      "playerRaw": "Botえもん",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 95,
      "points": 0,
      "kills": 6,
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
    "account": "a1d57f4ac6fd4aa6bb582cc933677f9e",
    "row": {
      "id": "auto-s40-2c1084bf725a",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Zerokun",
      "playerRaw": "zerokunxx",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 105,
      "points": 0,
      "kills": 6,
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
    "account": "fba14a7d6fc342ba9599c6afa9f2c568",
    "row": {
      "id": "auto-s40-6872a409fd03",
      "date": "2026-03-30",
      "region": "ME",
      "player": "すかい",
      "playerRaw": "AtlanticSkyx",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 120,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ec15b32867e6418cb4db64f1490403bd",
    "row": {
      "id": "auto-s40-e712a51d5b82",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Rabbit",
      "playerRaw": "Yotta Rabbitǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 126,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "cfb4372cbc4745f58bdff7d6b18bc173",
    "row": {
      "id": "auto-s40-1a7afe7aa35f",
      "date": "2026-03-30",
      "region": "ME",
      "player": "rakirye",
      "playerRaw": "LYNX rak1rye",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 166,
      "points": 0,
      "kills": 4,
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
    "account": "968ebdb80fa44b948558a66766fb6141",
    "row": {
      "id": "auto-s40-03781c751888",
      "date": "2026-03-30",
      "region": "ME",
      "player": "るかぽりん",
      "playerRaw": "urzb るかぽりん",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 168,
      "points": 0,
      "kills": 4,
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
    "account": "ddb6640a21b842bc80fff0218dcb7005",
    "row": {
      "id": "auto-s40-5de0a4a7e760",
      "date": "2026-03-30",
      "region": "ME",
      "player": "vurаdd0",
      "playerRaw": "Chateau vuraddo",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 190,
      "points": 0,
      "kills": 4,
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
    "account": "6ea598e452f943528133e74b0155fd06",
    "row": {
      "id": "auto-s40-2bf1d6fb5647",
      "date": "2026-03-30",
      "region": "ME",
      "player": "さんげん",
      "playerRaw": "今さんげんええ感じやねん",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 192,
      "points": 0,
      "kills": 4,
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
    "account": "fd65e10f657e42f59fe15d3a9348004a",
    "row": {
      "id": "auto-s40-396f20945b6d",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Fuukun",
      "playerRaw": "QTD ふーくんǃǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 204,
      "points": 0,
      "kills": 4,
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
    "account": "a7ff889f775a4c67a79698743b62dc5e",
    "row": {
      "id": "auto-s40-01383bbc4750",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ゆの",
      "playerRaw": "NŁT りんねまんとゆの",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 211,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ec941277b49f411995fe8011b7a6e012",
    "row": {
      "id": "auto-s40-1049241dd08c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "どんぐり",
      "playerRaw": "BRN どんぐりsty",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 212,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "8ef7f1f04ba44de6989c230574666feb",
    "row": {
      "id": "auto-s40-1cc149c87a94",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Hagane",
      "playerRaw": "神里綾華KASHIRA",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 218,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "aa5a5f035ef24a8c90b003dcf9385b8e",
    "row": {
      "id": "auto-s40-3d84cca6632b",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Zagouの弟",
      "playerRaw": "NŁT zagouの弟",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 231,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "d5e9dc74c49e4825bd81a9d69056c683",
    "row": {
      "id": "auto-s40-e0be4b2e445e",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Rura",
      "playerRaw": "Alpha Rurayacheǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 236,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "42a5d553798240b6a66ecd921ea2cc4e",
    "row": {
      "id": "auto-s40-e15436e84aca",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Astell",
      "playerRaw": "NŁT Astell fvǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "bc21e86cc3cf4761a52906a8e4fd910b",
    "row": {
      "id": "auto-s40-d7831a8c47b6",
      "date": "2026-03-30",
      "region": "ME",
      "player": "3peace",
      "playerRaw": "NEXUS 3peace",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 246,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ba26aa11c9e04c6587ac531f8961aed6",
    "row": {
      "id": "auto-s40-efb341d1da39",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Nalu",
      "playerRaw": "KIT StL Nalu",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 252,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9ce5a69d84fa473f91c9e79b9bac5303",
    "row": {
      "id": "auto-s40-b28c3aff193f",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Mikan",
      "playerRaw": "onyx IGLǃ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 293,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "537674b44ea84db28ae7bc6984fe8bf9",
    "row": {
      "id": "auto-s40-139e6b401b60",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Celis やなぎさわつつ上等",
      "playerRaw": "Celis 冨坂ビックボーイ隊長",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 294,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e37f8295d59a49608625f45dd264bc25",
    "row": {
      "id": "auto-s40-5b3acdf4925c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Jack",
      "playerRaw": "パイレーツトークンﾠ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 295,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "9535194754024ef6a1184a727e301190",
    "row": {
      "id": "auto-s40-27e35b63f9af",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ろきぴっぴ",
      "playerRaw": "ろきぴっぴ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 297,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "b78631905b9847c38d347af8ea94d4b5",
    "row": {
      "id": "auto-s40-8bebd400df05",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Mofu",
      "playerRaw": "RC MOFU Ψ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 305,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "94a5d597b2904965a38aca3f3b0061d3",
    "row": {
      "id": "auto-s40-2bfff8b5d6f3",
      "date": "2026-03-30",
      "region": "ME",
      "player": "EXV mAximum24",
      "playerRaw": "EXV mAximum24",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 307,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "40c22348303a49f8a8706331b00055d2",
    "row": {
      "id": "auto-s40-0e28c55113cd",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ぽたえる",
      "playerRaw": "NEXUS Nxthan",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 314,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "4cff2b127ab347fa815a975411f8d48e",
    "row": {
      "id": "auto-s40-4f68c7f7a6b8",
      "date": "2026-03-30",
      "region": "ME",
      "player": "おーくん",
      "playerRaw": "RGL おーくん",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "88181029896a4a0481fda93d63d9a8d1",
    "row": {
      "id": "auto-s40-9463fa755821",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Fraymy",
      "playerRaw": "xRB AmiaNC.",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 330,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c34fb8f4e6da4345a26cd5bf33847f52",
    "row": {
      "id": "auto-s40-acf12e673c81",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Asuka",
      "playerRaw": "VOLARE Asuka",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 337,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "71df52357f7340aa9cd9fbb1945f97c8",
    "row": {
      "id": "auto-s40-68171ba6a17c",
      "date": "2026-03-30",
      "region": "ME",
      "player": "まろやかれおちゃあいと",
      "playerRaw": "らる二キ LIZAǃǃӜ",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 346,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "91daec98be17480a9086a588526de349",
    "row": {
      "id": "auto-s40-3ff806730fe6",
      "date": "2026-03-30",
      "region": "ME",
      "player": "falcon 6xω",
      "playerRaw": "falcon 6xω",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 348,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ff18843dd7f743ac8e7b09566628a6e7",
    "row": {
      "id": "auto-s40-74c94ba96820",
      "date": "2026-03-30",
      "region": "ME",
      "player": "強き者は多くを語らない",
      "playerRaw": "強き者は多くを語らない",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 358,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "e0216d55079443f4927cc551cb1600a5",
    "row": {
      "id": "auto-s40-9c7f672f68fd",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ВIG Malitryоna",
      "playerRaw": "ВIG Malitryоna",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 360,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2b08f9919df14bbd90ae95db167db8cf",
    "row": {
      "id": "auto-s40-208b8273fcf7",
      "date": "2026-03-30",
      "region": "ME",
      "player": "りむた",
      "playerRaw": "A_α Rimuta",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 368,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "5b3fccebc7d04bc88bddd5b2aa331263",
    "row": {
      "id": "auto-s40-4c9c3663f9a4",
      "date": "2026-03-30",
      "region": "ME",
      "player": "ZFA ぷしん",
      "playerRaw": "ZFA ぷしん",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 381,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "25945a39f1564a22aab8ea7808feac98",
    "row": {
      "id": "auto-s40-4b214cbb5541",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Reo",
      "playerRaw": "IGNUM Reo",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 390,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "39bd6c50ee894a2ea32306d15cae7eb5",
    "row": {
      "id": "auto-s40-36237e387d0f",
      "date": "2026-03-30",
      "region": "ME",
      "player": "Anastasyaǃ3",
      "playerRaw": "REBEL Anastasya3",
      "event": "Solo Victory Cup",
      "round": "Day 2 · Round 2 / 賞金決勝",
      "rank": 400,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=ME&round=S40_SoloVictoryCup_Round2_Day2_ME",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  }
];

const must=(ok,msg)=>{if(!ok)throw Error('S40_ME_DAY2 '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
function proofValid(p){
 const s=p.row;
 return /^[0-9a-f]{32}$/.test(p.account)&&s.id==='auto-s40-'+hash([EVENT+'/'+W,[p.account]]).slice(0,12)&&
 s.source===SOURCE&&s.date===DATE&&s.region==='ME'&&s.seasonId==='S40'&&s.chapter===7&&s.season===2&&s.tournamentId===TOUR&&
 s.kind==='賞金決勝'&&s.round==='Day 2 · Round 2 / 賞金決勝'&&s.verified===true&&s.prize===null&&s.reviewOnly!==true&&
 Number.isSafeInteger(s.rank)&&s.rank>=1&&s.rank<=800&&[s.points,s.kills,s.vrs,s.matches].every(n=>Number.isSafeInteger(n)&&n>=0)&&
 s.matches>=1&&s.matches<=3&&s.vrs<=s.matches&&s.points===100*s.vrs;
}
function project(p){
 const {reviewReason,reviewOnly,...r}=p.row;
 return {...r,prize:r.vrs*100,note:'保存済みの成熟した連続順位表・本人Epic IDのハッシュを照合。公式決勝は1VR=$100、100pt/VR。'+r.vrs+'VR、規則上の賞金$'+r.vrs*100+'（実際の支払いは未確認）。規則: '+RULE+' Tracker: '+TRACKER};
}
function approval(p,r){
 return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:AT,
 approvedBy:'ChatGPT / owner-authorized historical evidence review',source:r.source,rule:RULE,
 originalHash:hash(p),recordHash:hash(r),evidence:'Exact original Epic UUID and mature contiguous saved ranking; official Round 2 $100 per VR, Tracker confirms 100 points per VR. No claim of full leaderboard or paid receipt.'};
}
function validRow(r,e){
 const p=PROOF.find(x=>x.row.id===r?.id);
 return !!p&&proofValid(p)&&e?.id===r.id&&e.recordId===r.id&&e.decision==='published'&&e.policy===POLICY&&
 e.source===r.source&&e.rule===RULE&&e.originalHash===hash(p)&&e.recordHash===hash(r)&&JSON.stringify(r)===JSON.stringify(project(p));
}
function apply(dry){
 must(PROOF.length===42&&new Set(PROOF.map(p=>p.row.id)).size===42&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===3,'locked proof');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const catalog=db.tournaments.catalog.find(t=>t.id===TOUR);
 must(catalog?.team==='solo'&&catalog.seasonId==='S40'&&catalog.sourceEventIds.includes(EVENT),'catalog mismatch');
 const slots=read('calendar-history/2026-03.json').sessions.filter(s=>s.id===KEY&&s.sourceWindowId===W&&s.eventId===EVENT&&s.region==='ME'&&s.tournamentId===TOUR&&s.seasonId==='S40'&&s.dateJst===DATE&&s.stage==='決勝'&&s.round==='Day 2 · Round 2'&&s.url===SOURCE);
 must(slots.length===1&&Date.parse(slots[0].endUtc)-Date.parse(slots[0].startUtc)===3600000,'calendar mismatch');
 const slot=slots[0],win={...slot,key:KEY,windowId:W,end:Date.parse(slot.endUtc),kind:'賞金決勝',round:'Day 2 · Round 2 / 賞金決勝'};
 const accounts=linkedAccounts({results:db.results,players:db.players}).accounts;
 const cash=rs=>rs.reduce((n,r)=>n+Math.round((r.prize||0)*100),0);
 const personal=rs=>rs.reduce((n,r)=>n+personalCents(r)*roster(r).length,0);
 const before=db.results.length,oldCash=cash(db.results),oldPersonal=personal(db.results);
 const added=[],present=[],held=[],remove=new Set();
 for(const p of PROOF){
  const s=p.row,old=db.results.filter(r=>r.id===s.id);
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
 must(added.length+present.length+held.length===42&&db.results.length===before+added.length&&delta<=30000&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'2026年3月30日 ME Solo Victory Cup 決勝戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S40_ME_DAY2 '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
