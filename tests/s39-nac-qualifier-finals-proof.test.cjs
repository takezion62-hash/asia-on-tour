'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {decide,confirmedRound2Proof}=require('../scripts/verified-s39-reload-dec.cjs');
// Fixed evidence from main 78131db2: the original pending rows, official
// sessions, and independently published Round 2 rows. Public Tracker
// corroboration is pinned in the implementation.
const candidates=[
  {
    "id": "auto-s39-0760f48c6e6c",
    "date": "2025-12-14",
    "region": "NAC",
    "player": "Asuka / Rabbit",
    "playerRaw": "VOLARE Asuka / Yotta Rabbitǃ",
    "event": "Reload Duos Victory Cup",
    "round": "Event 3 · Round 1 / 予選",
    "rank": 192,
    "points": 346,
    "kills": 45,
    "vrs": 2,
    "prize": 0,
    "kind": "予選",
    "matches": 8,
    "seasonId": "S39",
    "chapter": 7,
    "season": 1,
    "tournamentId": "ch7s1-reload-duos-victory",
    "source": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event3Round1_NAC",
    "verified": true,
    "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。",
    "players": [
      "Asuka",
      "Rabbit"
    ],
    "teamAccountIds": [
      "c34fb8f4e6da4345a26cd5bf33847f52",
      "ec15b32867e6418cb4db64f1490403bd"
    ],
    "reviewReason": "S39 12月の公式開催枠のみ個別承認"
  },
  {
    "id": "auto-s39-70c0dd3b050f",
    "date": "2025-12-15",
    "region": "NAC",
    "player": "Asuka / Rabbit",
    "playerRaw": "VOLARE Asuka / Yotta Rabbitǃ",
    "event": "Reload Duos Victory Cup",
    "round": "Event 4 · Round 1 / 予選",
    "rank": 106,
    "points": 354,
    "kills": 47,
    "vrs": 1,
    "prize": 0,
    "kind": "予選",
    "matches": 8,
    "seasonId": "S39",
    "chapter": 7,
    "season": 1,
    "tournamentId": "ch7s1-reload-duos-victory",
    "source": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event4Round1_NAC",
    "verified": true,
    "note": "大会APIウィンドウと本人確認済みEpic IDによる登録。賞金額を推定せず登録。",
    "players": [
      "Asuka",
      "Rabbit"
    ],
    "teamAccountIds": [
      "c34fb8f4e6da4345a26cd5bf33847f52",
      "ec15b32867e6418cb4db64f1490403bd"
    ],
    "reviewReason": "S39 12月の公式開催枠のみ個別承認"
  }
];
const finals=[
  {
    "id": "owner-historical-duos-20261205-s39-nac-e3-r34",
    "date": "2025-12-14",
    "region": "NAC",
    "event": "Reload Duos Victory Cup",
    "round": "Event 3 · Round 2 / 賞金決勝",
    "kind": "賞金決勝",
    "player": "Asuka / Rabbit",
    "players": [
      "Asuka",
      "Rabbit"
    ],
    "playerRaw": "Asuka / Rabbit",
    "profiles": [
      {
        "name": "Asuka",
        "url": "https://fortnitetracker.com/profile/all/Asuka/events?id=c34fb8f4-e6da-4345-a26c-d5bf33847f52"
      },
      {
        "name": "Rabbit",
        "url": "https://fortnitetracker.com/profile/all/Rabbit/events?id=ec15b328-67e6-418c-b4db-64f1490403bd"
      }
    ],
    "teamAccountIds": [
      "c34fb8f4e6da4345a26cd5bf33847f52",
      "ec15b32867e6418cb4db64f1490403bd"
    ],
    "rank": 34,
    "points": 100,
    "matches": 3,
    "kills": 7,
    "vrs": 1,
    "prize": 200,
    "teamPrize": 200,
    "prizePerPlayer": 100,
    "source": "https://fortnitetracker.com/events/epicgames_S39_ReloadCashVictoryCup_Dec_NAC?window=S39_ReloadCashVictoryCup_Event3Round2_NAC",
    "verified": true,
    "seasonId": "S39",
    "chapter": 7,
    "season": 1,
    "tournamentId": "ch7s1-reload-duos-victory",
    "note": "2026/12/5提供Tracker画像 2220・本人UUID・1VR各$100。 入金自体は未確認。規則: https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-1-official-rules"
  },
  {
    "id": "auto-s39-d60ce4ee0484",
    "date": "2025-12-15",
    "region": "NAC",
    "player": "Asuka / Rabbit",
    "playerRaw": "VOLARE Asuka / Yotta Rabbitǃ",
    "event": "Reload Duos Victory Cup",
    "round": "Event 4 · Round 2 / 賞金決勝",
    "rank": 146,
    "points": 0,
    "kills": 7,
    "vrs": 0,
    "prize": 0,
    "kind": "賞金決勝",
    "matches": 3,
    "seasonId": "S39",
    "chapter": 7,
    "season": 1,
    "tournamentId": "ch7s1-reload-duos-victory",
    "source": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event4Round2_NAC",
    "verified": true,
    "note": "S39 12月の公式決勝・本人Epic ID2名・成熟順位表で0VRを確認。現金賞金$0。規則: https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-1-official-rules",
    "players": [
      "Asuka",
      "Rabbit"
    ],
    "prizePerPlayer": 0
  }
];
const sessions=[
  {
    "id": "epicgames_S39_ReloadCashVictoryCup_Dec_NAC/S39_ReloadCashVictoryCup_Event3Round1_NAC",
    "seasonId": "S39",
    "name": "Reload Duos Victory Cup",
    "eventId": "S39_ReloadCashVictoryCup_Dec",
    "region": "NAC",
    "tournamentId": "ch7s1-reload-duos-victory",
    "series": "victory-cup",
    "mode": "reload",
    "round": "Event 3 · Round 1",
    "stage": "予選",
    "sourceWindowId": "S39_ReloadCashVictoryCup_Event3Round1_NAC",
    "startUtc": "2025-12-14T00:00:00.000Z",
    "endUtc": "2025-12-14T02:00:00.000Z",
    "dateJst": "2025-12-14",
    "timeJst": "09:00",
    "url": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event3Round1_NAC"
  },
  {
    "id": "epicgames_S39_ReloadCashVictoryCup_Dec_NAC/S39_ReloadCashVictoryCup_Event4Round1_NAC",
    "seasonId": "S39",
    "name": "Reload Duos Victory Cup",
    "eventId": "S39_ReloadCashVictoryCup_Dec",
    "region": "NAC",
    "tournamentId": "ch7s1-reload-duos-victory",
    "series": "victory-cup",
    "mode": "reload",
    "round": "Event 4 · Round 1",
    "stage": "予選",
    "sourceWindowId": "S39_ReloadCashVictoryCup_Event4Round1_NAC",
    "startUtc": "2025-12-14T19:00:00.000Z",
    "endUtc": "2025-12-14T21:00:00.000Z",
    "dateJst": "2025-12-15",
    "timeJst": "04:00",
    "url": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/?region=NAC&round=S39_ReloadCashVictoryCup_Event4Round1_NAC"
  }
];
const catalog=[
  {
    "id": "ch7s1-reload-duos-victory",
    "name": "Reload Duos Victory Cup",
    "chapter": 7,
    "season": 1,
    "seasonId": "S39",
    "sourceEventIds": [
      "S39_ReloadCashVictoryCup_Dec",
      "S39_ReloadCashVictoryCup_Jan"
    ],
    "series": "victory-cup",
    "mode": "reload",
    "subtype": "reload-duos-victory-cup",
    "team": "duo",
    "platform": "cross-platform",
    "unknownFields": [],
    "evidence": [
      {
        "text": "Osirionの過去大会開催履歴で公式EpicイベントID・大会名称を確認。個別の通過・賞金・報酬を推定せず確認候補として登録。",
        "url": "https://www.fortnite.com/competitive/events/S39_ReloadCashVictoryCup_Dec/"
      }
    ]
  }
];
const now=Date.parse('2026-12-18T05:00:00Z');
function fixture(i){
 const row=structuredClone(candidates[i]);
 const session=sessions.find(s=>s.url===row.source);
 const win={key:session.id,eventId:session.eventId,windowId:session.sourceWindowId,
  dateJst:session.dateJst,end:Date.parse(session.endUtc),region:row.region,seasonId:row.seasonId,
  tournamentId:row.tournamentId,kind:row.kind,round:row.round};
 const cp={rankingOrderValid:true,nextPage:2,pages:2,totalPages:80,complete:false,
  lastSeenRank:200,lastSuccessAt:'2026-12-17T02:00:00Z',emptyAttempts:0,proposals:[structuredClone(row)]};
 const data={reviewSession:session,results:structuredClone(finals),tournaments:{catalog},
  players:{candidates:row.players.map(name=>({name})),confirmedAliases:{}},
  verifiedAccounts:row.players.map((player,j)=>({player,epicAccountId:row.teamAccountIds[j],confirmed:true}))};
 return {row,win,cp,data};
}
for(let i=0;i<candidates.length;i++){
 test('Exact NAC qualifier corroboration '+candidates[i].id,()=>{
  const {row,win,cp,data}=fixture(i);
  const result=decide(row,win,cp,data,now);
  assert.equal(result.approved,true,result.reason);
  assert.equal(result.record.prize,0);assert.equal(result.record.prizePerPlayer,0);
  assert.match(result.record.round,/予選突破/);assert.match(result.record.note,/決勝実出場を独立照合/);
  assert.equal(data.results.length,2);
 });
 test('No broad boundary bypass '+candidates[i].id,()=>{
  const {row,win,cp,data}=fixture(i);
  const call=()=>decide(row,win,cp,data,now);
  const original=structuredClone(data.results);
  data.results=[];assert.equal(call().approved,false);
  data.results=structuredClone(original);
  data.results.forEach(f=>f.verified=false);assert.equal(call().approved,false);
  data.results=structuredClone(original);
  data.results.forEach(f=>f.source+='&other=1');assert.equal(call().approved,false);
  data.results=structuredClone(original);
  data.results.forEach(f=>f.rank+=1);assert.equal(call().approved,false);
  data.results=structuredClone(original);
  cp.proposals[0].points+=1;assert.equal(call().approved,false);
  cp.proposals=[structuredClone(row)];cp.rankingOrderValid=false;assert.equal(call().approved,false);
  cp.rankingOrderValid=true;
  assert.equal(confirmedRound2Proof({...row,id:'auto-s39-unknown'},String(i+3),300,
   {kind:'partial',lastSeenRank:200},original),null);
  assert.equal(confirmedRound2Proof({...row,teamAccountIds:['0'.repeat(32),'1'.repeat(32)]},
   String(i+3),300,{kind:'partial',lastSeenRank:200},original),null);
 });
}
