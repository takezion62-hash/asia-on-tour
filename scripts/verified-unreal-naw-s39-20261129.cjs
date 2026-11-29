'use strict';
const crypto=require('node:crypto');
const POLICY='verified-unreal-naw-s39-20261129';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-unreal-cup-chapter-7-season-1-official-rules';
const profiles={
  "Rialy": [
    "Rialy",
    "25ea1e72-f303-4595-aeb2-b52cc68d7f96"
  ],
  "CRPS": [
    "CRPS",
    "84fb257e-2db5-48ab-a04b-dad3cd91353e"
  ],
  "Astell": [
    "Astell",
    "42a5d553-7982-40b6-a66e-cd921ea2cc4e"
  ],
  "SayarA": [
    "SayarA",
    "ad8596d6-7af5-48e9-a0e7-e9ba9e4913c7"
  ],
  "けーじぇー": [
    "AXIS けーじぇーマンEX",
    "14a8951c-a981-4234-aacb-d496b88008e3"
  ],
  "素人A": [
    "素人A",
    "f48bcc92-0dd6-4f2f-8b58-cd77e9a9d2fd"
  ],
  "ルビー": [
    "INFL ルビー",
    "3d3f63c0-0888-4b19-b580-7203307cf478"
  ],
  "くさちゃん": [
    "GENIUS くさちゃんskrr",
    "850c756b-65d9-4a2a-a0bd-82472d8d64a2"
  ],
  "ぜろむ": [
    "ぜろむ",
    "b9ed3e6b-f276-4ff5-95d8-fc41eaf2ac65"
  ],
  "ばぶっち": [
    "ばぶっち",
    "df703bc8-2052-4755-9e57-224173dde6eb"
  ],
  "ナルトのかぐやを探しています": [
    "ナルトのかぐやを探しています",
    "a48e6562-6921-423d-96f2-f53c6ea42546"
  ],
  "Jaemon": [
    "Jaemon",
    "dcc5f4df-088a-4bca-b405-8b9b0fb2f97c"
  ],
  "sana": [
    "sana",
    "b243b7f2-21f8-4b44-9da9-8e68c7e65b32"
  ],
  "あくりゅありー": [
    "ダークネスアクチュアリー",
    "f06feadc-08bd-4215-b7e9-783fb2e8f0fb"
  ],
  "しんむ": [
    "rebel しんむ",
    "03b015cc-3489-46f7-b262-3199f8c60cda"
  ],
  "りあにー": [
    "REBEL りあにー",
    "0ab44e46-947c-4f98-8644-b13b672e530e"
  ],
  "Ray": [
    "NEOS Rayǃ",
    "7d82dff4-dbec-4c00-8bb9-1c6de2344c2b"
  ],
  "h.tr_ .": [
    "h.tr_ .",
    "c4727341-e373-4443-9d05-314b9eb8d6a1"
  ],
  "Wonder of U": [
    "T1 demuś 10ǃǃ",
    "8bf9579c-86cd-4ba4-a5a8-739edda8d014"
  ],
  "陸奥 怜.": [
    "陸奥 怜.",
    "d30a2c9f-8643-4499-af8e-34844b445eff"
  ]
};
const GOLD=[
  [
    2174,
    [
      "Rialy",
      "CRPS"
    ],
    308,
    263,
    10,
    38,
    1
  ],
  [
    2175,
    [
      "Astell",
      "SayarA"
    ],
    314,
    262,
    4,
    37,
    1
  ],
  [
    2176,
    [
      "けーじぇー",
      "素人A"
    ],
    326,
    261,
    9,
    18,
    1
  ],
  [
    2177,
    [
      "ルビー",
      "くさちゃん"
    ],
    330,
    261,
    10,
    27,
    0
  ],
  [
    2178,
    [
      "ぜろむ",
      "ばぶっち"
    ],
    334,
    260,
    9,
    18,
    2
  ],
  [
    2179,
    [
      "ナルトのかぐやを探しています",
      "Jaemon"
    ],
    348,
    259,
    6,
    38,
    1
  ],
  [
    2180,
    [
      "sana",
      "あくりゅありー"
    ],
    357,
    259,
    10,
    19,
    0
  ],
  [
    2181,
    [
      "しんむ",
      "りあにー"
    ],
    377,
    257,
    8,
    36,
    1
  ],
  [
    2182,
    [
      "Ray",
      "h.tr_ ."
    ],
    389,
    257,
    9,
    21,
    0
  ],
  [
    2183,
    [
      "Wonder of U",
      "陸奥 怜."
    ],
    390,
    257,
    9,
    21,
    0
  ]
];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=url=>{try{const u=new URL(url),id=u.searchParams.get('id');return u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')?id.toLowerCase():null}catch{return null}};
function project(x){
 const [shot,names,rank,points,matches,kills,vrs]=x;
 const source='https://fortnitetracker.com/events/epicgames_S39_1MillionUnrealCup_NAW?window=S39_1MillionUnrealCup_NAW';
 const links=names.map(name=>({name,url:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(profiles[name][0])+'/events?id='+profiles[name][1]}));
 const note='2026/11/29ユーザー提供Tracker画像'+shot+'、本人Epic UUID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、チーム'+kills+'キル、'+vrs+'VR。NAW201〜500位の順位賞金はチーム$100・各$50。支払完了は未確認。公式規則: '+RULE;
 return {id:'owner-unreal-naw-s39-20261129-r'+rank,date:'2025-12-21',region:'NAW',player:names.join(' / '),players:names,playerRaw:names.map(n=>profiles[n][0]).join(' / '),event:'$1 Million Unreal Cup',round:'Session 1 / 賞金決勝',rank,points,matches,kills,vrs,prize:100,prizePerPlayer:50,teamPrize:100,kind:'賞金決勝',seasonId:'S39',chapter:7,season:1,tournamentId:'ch7s1-one-million-unreal-cup',source,profiles:links,verified:true,note};
}
function awardValid(x){
 const r=project(x);
 return r.region==='NAW'&&r.seasonId==='S39'&&r.players.length===2&&new Set(r.players).size===2&&r.players.every(n=>profiles[n])&&r.matches>=1&&r.matches<=10&&r.vrs>=0&&r.vrs<=r.matches&&r.rank>=201&&r.rank<=500&&r.prize===100&&r.prizePerPlayer===50&&r.kind==='賞金決勝';
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T07:52:41Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:RULE,originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, team kills, matches, wins, roster, $100 team / $50 each; official session and NAW rank prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
