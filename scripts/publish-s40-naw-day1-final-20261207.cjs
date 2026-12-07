'use strict';
// Locked 19 S40 NAW final rows, from mature contiguous saved provider pages.
// Only these exact UUIDs/rows; no new global automatic award policy.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..');
const {loadReviewDb,writeReviewDb,upsertPublicationLog}=require('./reviewed-publication-core.cjs');
const {sameScannedCandidate,leaderboardCoverage,candidateObserved}=require('./verified-partial-page.cjs');
const {validateOriginal,collision}=require('./manual-approval-core.cjs');
const {validateData,personalCents,roster}=require('./data-checks.cjs');
const {identityProof}=require('./saved-candidate-recheck.cjs');
const {linkedAccounts}=require('./osirion-sync.cjs');
const POLICY='verified-s40-naw-day1-final-20261207';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-2-official-rules';
const TRACKER='https://fortnitetracker.com/events/epicgames_S40_SoloVictoryCup_NAW?window=S40_SoloVictoryCup_Round2_Day1_NAW';
const EVENT='S40_SoloVictoryCup',W='S40_SoloVictoryCup_Round2_Day1_NAW',KEY='epicgames_'+EVENT+'_NAW/'+W;
const TOUR='ch7s2-solo-victory',DATE='2026-03-23',AT='2026-12-07T08:31:22Z';
const SOURCE='https://www.fortnite.com/competitive/events/'+EVENT+'/?region=NAW&round='+W;
const PROOF=[
  {
    "account": "facede25f8fd4f47be4decb0796abd33",
    "row": {
      "id": "auto-s40-400035005ade",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "モバイル勢のまかろん",
      "playerRaw": "BRN 916GonLuck",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 68,
      "points": 0,
      "kills": 5,
      "vrs": 0,
      "prize": null,
      "kind": "賞金決勝",
      "matches": 2,
      "seasonId": "S40",
      "chapter": 7,
      "season": 2,
      "tournamentId": "ch7s2-solo-victory",
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2512ed089c99409fb69d2cc3de7c35c6",
    "row": {
      "id": "auto-s40-18e9fbd67f62",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "ちからV2",
      "playerRaw": "NEXUS ちからV2ǃ",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 135,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "87a1c23bddb1423ea0ec34a0c2e28fdd",
    "row": {
      "id": "auto-s40-20dc4b4098ed",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "そーすきむ",
      "playerRaw": "NŁT kim2sd4vex",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 158,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "1ec763a9ecbf4b1385d3702e7a64b22c",
    "row": {
      "id": "auto-s40-893848b6f114",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "でーもんくらげǃ",
      "playerRaw": "でーもんくらげǃ",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 206,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "4ca4fb7d0e20494a8eecfe03bb15e331",
    "row": {
      "id": "auto-s40-f2ad1e101a4f",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "テルハルル",
      "playerRaw": "BoF てるはるるの相方popo",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 230,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "2fda3f8f2c2749f5b57daee2c7c8b3f0",
    "row": {
      "id": "auto-s40-ba6f2213735e",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "R1ze",
      "playerRaw": "Helix R1ze 777",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 280,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "0ab44e46947c4f988644b13b672e530e",
    "row": {
      "id": "auto-s40-18cf54a17502",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "りあにー",
      "playerRaw": "maroanal獅子奮迅fvǃ",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 327,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "40c22348303a49f8a8706331b00055d2",
    "row": {
      "id": "auto-s40-b1089f499247",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "ぽたえる",
      "playerRaw": "NEXUS Nxthan",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c640a465776d4417bd9ebedee4c68928",
    "row": {
      "id": "auto-s40-379937ea5824",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "huggyfv",
      "playerRaw": "Huggyfn7",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 353,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "c34fb8f4e6da4345a26cd5bf33847f52",
    "row": {
      "id": "auto-s40-8bdf3f7ebf84",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "Asuka",
      "playerRaw": "VOLARE Asuka",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 367,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "801068c3cddd4d658d568722a9d253e4",
    "row": {
      "id": "auto-s40-76855ec848b3",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "なずな",
      "playerRaw": "TsV なずねぎ",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 376,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "089efc6653494ead997a8ba493d45568",
    "row": {
      "id": "auto-s40-7f68c9fc6306",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "Ares.Mea",
      "playerRaw": "Ares.Mea",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 447,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "ae3cafe60c10413cb91fdf4f869443c8",
    "row": {
      "id": "auto-s40-7402d1138822",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "らむ",
      "playerRaw": "UC.R1zexxy傑",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "a5995aa8c11d4db18c4f6fa5c11f2a69",
    "row": {
      "id": "auto-s40-8e4c3295e611",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "しゃか",
      "playerRaw": "Herb しゃか",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 479,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "efc66221dacf48ccb99070ecef604791",
    "row": {
      "id": "auto-s40-19c3f99562dd",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "Melon",
      "playerRaw": "m3nr7ggwron251",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 503,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "fdf1fe49261b471ca32603346bfa7e33",
    "row": {
      "id": "auto-s40-e9781f074804",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "はむたろう",
      "playerRaw": "UC.はむねぎ",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 513,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "aa5a5f035ef24a8c90b003dcf9385b8e",
    "row": {
      "id": "auto-s40-e7db99bd3952",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "Zagouの弟",
      "playerRaw": "NŁT zagouの弟",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 526,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "5b3fccebc7d04bc88bddd5b2aa331263",
    "row": {
      "id": "auto-s40-e19467dc17ec",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "ZFA ぷしん",
      "playerRaw": "ZFA ぷしん",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 535,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  },
  {
    "account": "32fab8de7cd041a1aa87fabf285e40f0",
    "row": {
      "id": "auto-s40-590ad30652ad",
      "date": "2026-03-23",
      "region": "NAW",
      "player": "あおねこ",
      "playerRaw": "Celis あおねこ416",
      "event": "Solo Victory Cup",
      "round": "Day 1 · Round 2 / 賞金決勝",
      "rank": 546,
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
      "source": "https://www.fortnite.com/competitive/events/S40_SoloVictoryCup/?region=NAW&round=S40_SoloVictoryCup_Round2_Day1_NAW",
      "verified": true,
      "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。現金賞金の確定情報なし。"
    }
  }
];

const must=(ok,msg)=>{if(!ok)throw Error('S40_NAW_DAY1 '+msg)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const read=name=>JSON.parse(fs.readFileSync(path.join(ROOT,name),'utf8'));
function proofValid(p){
 const s=p.row;
 return /^[0-9a-f]{32}$/.test(p.account)&&s.id==='auto-s40-'+hash([EVENT+'/'+W,[p.account]]).slice(0,12)&&
 s.source===SOURCE&&s.date===DATE&&s.region==='NAW'&&s.seasonId==='S40'&&s.chapter===7&&s.season===2&&s.tournamentId===TOUR&&
 s.kind==='賞金決勝'&&s.round==='Day 1 · Round 2 / 賞金決勝'&&s.verified===true&&s.prize===null&&s.reviewOnly!==true&&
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
 must(PROOF.length===19&&new Set(PROOF.map(p=>p.row.id)).size===19&&PROOF.every(proofValid)&&PROOF.reduce((n,p)=>n+p.row.vrs,0)===0,'locked proof');
 const db=loadReviewDb(ROOT),reviewed=read('history-sync-reviewed.json');
 const catalog=db.tournaments.catalog.find(t=>t.id===TOUR);
 must(catalog?.team==='solo'&&catalog.seasonId==='S40'&&catalog.sourceEventIds.includes(EVENT),'catalog mismatch');
 const slots=read('calendar-history/2026-03.json').sessions.filter(s=>s.id===KEY&&s.sourceWindowId===W&&s.eventId===EVENT&&s.region==='NAW'&&s.tournamentId===TOUR&&s.seasonId==='S40'&&s.dateJst===DATE&&s.stage==='決勝'&&s.round==='Day 1 · Round 2'&&s.url===SOURCE);
 must(slots.length===1&&Date.parse(slots[0].endUtc)-Date.parse(slots[0].startUtc)===3600000,'calendar mismatch');
 const slot=slots[0],win={...slot,key:KEY,windowId:W,end:Date.parse(slot.endUtc),kind:'賞金決勝',round:'Day 1 · Round 2 / 賞金決勝'};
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
 must(added.length+present.length+held.length===19&&db.results.length===before+added.length&&delta===0&&cash(db.results)===oldCash+delta&&personal(db.results)===oldPersonal+delta,'unexpected count or cash delta');
 if(remove.size){
  db.reviews.history.proposals=db.reviews.history.proposals.filter(x=>!remove.has(x.id));
  db.reviews.history.manualReviewedAt=AT;
  db.statuses.history.found=db.reviews.history.proposals.length;
  db.statuses.history.manualReviewCandidates=db.reviews.history.proposals.length;
  db.statuses.history.reviewOnlyCandidates=db.reviews.history.proposals.filter(x=>x.reviewOnly===true).length;
  db.statuses.history.manuallyPublished=(db.statuses.history.manuallyPublished||0)+added.length;
  db.statuses.history.lastReviewedBatchAt=AT;db.ledger.reviewedAt=AT;reviewed.reviewedAt=AT;
  if(added.length)upsertPublicationLog(db.updates,{id:POLICY,date:'2026-12-07',title:'2026年3月23日 NAW Solo Victory Cup 決勝戦績追加',description:'公式1VR=$100・保存済み連続順位表・本人Epic IDを照合。',recordIds:added.map(r=>r.id)});
  const errors=[...validateData({results:db.results,players:db.players,tournaments:db.tournaments}).errors,...require('./validate-approvals.cjs').audit(db.results,db.ledger,db.players),...require('./validate-updates.cjs').validateUpdateLog(db.results,db.updates)];
  must(!errors.length,JSON.stringify(errors.slice(0,10)));
  if(!dry){writeReviewDb(ROOT,db);fs.writeFileSync(path.join(ROOT,'history-sync-reviewed.json'),JSON.stringify(reviewed,null,2)+'\n')}
 }
 const out={dry,added:added.length,present:present.length,held,prize:delta/100,remaining:db.reviews.history.proposals.length};
 console.log('S40_NAW_DAY1 '+JSON.stringify(out));return out;
}
module.exports={validRow,apply};
if(require.main===module){must(process.argv.length===3&&['--dry-run','--apply'].includes(process.argv[2]),'usage');apply(process.argv[2]==='--dry-run')}
