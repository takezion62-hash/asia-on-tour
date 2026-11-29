'use strict';
const crypto=require('node:crypto');
const POLICY='verified-unreal-naw-s39-part2-20261129';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-unreal-cup-chapter-7-season-1-official-rules';
const profiles={
  "ぼんばーずべいび": [
    "ぼんばーずべいび",
    "a0ed2b15-f365-481a-9e99-d30eba5ab0d7"
  ],
  "Teddy": [
    "Teddy",
    "bc21ab3c-0a5f-4da8-b83c-7b085084aae0"
  ],
  "くりたる": [
    "FTW kulitalu 10ǃ",
    "02463a80-d495-4907-b95d-2e0bf0bfa887"
  ],
  "狂乱のネコドラゴン": [
    "狂乱のネコドラゴン",
    "80598cd5-c734-4d46-a1cf-4dbb2f6204e6"
  ],
  "AUR t3eny 19ǃ": [
    "AUR t3eny 19ǃ",
    "047f53cb-6435-4354-abe8-dc8e75fbfb75"
  ],
  "ぽっちゃまǃǃ": [
    "ぽっちゃまǃǃ",
    "0615240e-d3fe-4ba0-bb54-149bb75e6fc3"
  ],
  "adsbh122b1h": [
    "adsbh122b1h",
    "37334ee1-7d8c-4e2b-8396-eaa8d5fcd5fa"
  ],
  "琉気屋詩寝": [
    "琉気屋詩寝",
    "fe53481b-976d-4da4-8ad3-77c7c5803be4"
  ],
  "ｍayuto": [
    "ｍayuto",
    "1c4357c5-1304-4c07-a5e1-58c163e86fa1"
  ],
  "chacha": [
    "twitter chachafn",
    "ecce3c61-edab-487a-a243-26d176f84c25"
  ],
  "kenken2k": [
    "kenken2k",
    "4d8bf6d6-4ce9-4f4c-966f-6fe0841bd73e"
  ],
  "しんぴよ": [
    "FTW しんぴよ",
    "7e86b1f1-39c0-4a12-bb19-4df48d7bdaee"
  ],
  "ジョーhit": [
    "ジョーhit",
    "02ae013a-e582-4994-9e71-3bdf94aed00b"
  ],
  "s2._.にゃんおぇǃ": [
    "s2._.にゃんおぇǃ",
    "af603511-35ab-49e3-92de-f4acbc8926a9"
  ],
  "PANDA": [
    "MMC PANDA",
    "46d7aaf9-94e4-4a61-93af-6314df94b2fc"
  ],
  "mmc sunesama 7ǃ": [
    "mmc sunesama 7ǃ",
    "aaad73a7-2e54-4b2a-8d5b-8f8520da0cec"
  ],
  "Aster": [
    "Aster",
    "0165b42f-4fa6-4033-852c-86b2c8fa2c71"
  ],
  "みやぐらーる": [
    "みやぐらーる",
    "dff2ea39-6a1f-44e6-af71-c9d2aa28ebd0"
  ],
  "orca Roma2006": [
    "orca Roma2006",
    "07d779d3-7ac0-4ff3-9f3f-550c7f8bd505"
  ],
  "ぴぃたこ": [
    "ぴぃたこ",
    "6ecdddc1-b766-4695-9d49-d76b778f7660"
  ]
};
const GOLD=[
  [
    2184,
    [
      "ぼんばーずべいび",
      "Teddy"
    ],
    394,
    256,
    9,
    39,
    1
  ],
  [
    2185,
    [
      "くりたる",
      "狂乱のネコドラゴン"
    ],
    396,
    256,
    10,
    29,
    1
  ],
  [
    2186,
    [
      "AUR t3eny 19ǃ",
      "ぽっちゃまǃǃ"
    ],
    398,
    256,
    10,
    21,
    1
  ],
  [
    2187,
    [
      "adsbh122b1h",
      "琉気屋詩寝"
    ],
    402,
    256,
    8,
    26,
    0
  ],
  [
    2188,
    [
      "ｍayuto",
      "chacha"
    ],
    425,
    254,
    6,
    37,
    1
  ],
  [
    2189,
    [
      "kenken2k",
      "しんぴよ"
    ],
    450,
    253,
    9,
    32,
    1
  ],
  [
    2190,
    [
      "ジョーhit",
      "s2._.にゃんおぇǃ"
    ],
    468,
    252,
    10,
    11,
    1
  ],
  [
    2191,
    [
      "PANDA",
      "mmc sunesama 7ǃ"
    ],
    476,
    252,
    10,
    22,
    0
  ],
  [
    2192,
    [
      "Aster",
      "みやぐらーる"
    ],
    482,
    251,
    9,
    26,
    1
  ],
  [
    2193,
    [
      "orca Roma2006",
      "ぴぃたこ"
    ],
    491,
    251,
    10,
    23,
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
 return {id:'owner-unreal-naw-s39-part2-20261129-r'+rank,date:'2025-12-21',region:'NAW',player:names.join(' / '),players:names,playerRaw:names.map(n=>profiles[n][0]).join(' / '),event:'$1 Million Unreal Cup',round:'Session 1 / 賞金決勝',rank,points,matches,kills,vrs,prize:100,prizePerPlayer:50,teamPrize:100,kind:'賞金決勝',seasonId:'S39',chapter:7,season:1,tournamentId:'ch7s1-one-million-unreal-cup',source,profiles:links,verified:true,note};
}
function awardValid(x){
 const r=project(x);
 return r.region==='NAW'&&r.seasonId==='S39'&&r.players.length===2&&new Set(r.players).size===2&&r.players.every(n=>profiles[n])&&r.matches>=1&&r.matches<=10&&r.vrs>=0&&r.vrs<=r.matches&&r.rank>=201&&r.rank<=500&&r.prize===100&&r.prizePerPlayer===50&&r.kind==='賞金決勝';
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T09:33:59Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:RULE,originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, team kills, matches, wins, roster, $100 team / $50 each; official session and NAW rank prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
