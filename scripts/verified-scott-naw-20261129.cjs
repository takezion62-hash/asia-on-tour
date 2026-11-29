'use strict';
const crypto=require('node:crypto');
const POLICY='verified-scott-naw-20261129';
const RULE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/scott-pilgrim-cup-chapter-7-mini-season-official-rules';
const profiles={
  "32773": [
    "32773",
    "d57c0f71-68dd-4b65-8092-571f32e75484"
  ],
  "MGAVarietÿ": [
    "どらちぐとぴのǃǃ",
    "288db70f-bb01-4304-bf6b-e172b8c0ef34"
  ],
  "dyd モクローの羽": [
    "dyd モクローの羽",
    "cafc613f-d4ba-4b7c-9b43-c5acd743b576"
  ],
  "ポテットくらげ": [
    "ポテットくらげ",
    "921e73d4-7b17-4c18-87e3-66e0b25b5453"
  ],
  "さらちゃん": [
    "Gz さらちゃんだにょ",
    "dde6ddf6-4337-47d7-bd92-c22dde33eec2"
  ],
  "モルンǃ": [
    "モルンǃ",
    "1f6916ac-7ec9-4601-9a3b-b9718fac873d"
  ],
  "nia": [
    "IPF でーもんにあ",
    "afef96f7-a741-4ee3-9e98-4646fe359c74"
  ],
  "health": [
    "FA health",
    "c8dc8b2d-3e41-493d-b664-178791d0155d"
  ],
  "33 cold": [
    "33 cold",
    "353072a5-b8d3-419e-8aad-b98c5d2a9806"
  ],
  "orz potesy": [
    "orz potesy",
    "dd46ad58-3bd6-44fa-b35a-3d2ad6c34d5c"
  ],
  "arim": [
    "fct maxpantvex",
    "72601ffe-6496-4085-b951-29f18321dec2"
  ],
  "くどう そうた": [
    "meruafn6",
    "fff9c3c3-ea2f-4014-81a1-977d95287e2a"
  ],
  "coppfvǃ": [
    "coppfvǃ",
    "22e3eae9-0965-4685-887d-898c38efd9d6"
  ],
  "さばべる": [
    "NŁT さばべる styk",
    "469d92dc-f57e-46fc-b229-382e77bb6f4f"
  ],
  "ピヨピヨブレイド": [
    "cd8 ぷよぷよぶれいどfvǃ",
    "0cb0385f-e312-487b-8f5b-ebb48720770e"
  ],
  "luxa_su": [
    "luxa_su",
    "3c592f89-522a-423f-b998-df6645dc5b85"
  ],
  "らむだってばよǃǃ": [
    "らむだってばよǃǃ",
    "6da960fe-d09b-4e65-a0a8-ef149dde4e2a"
  ],
  "ぶどうあめ": [
    "candied grapesǃ",
    "37311716-7fff-46c3-a784-644428f1ca25"
  ],
  "ガイモンಥ_ಥ": [
    "ガイモンಥ_ಥ",
    "a15449c8-5773-4b13-a940-29e2e0fcf7ed"
  ]
};
// Existing canonical identities verified against the S42 source rows, not new accounts.
const confirmedNames={"どらちぐ":"MGAVarietÿ","merua":"くどう そうた","ramu6x":"らむだってばよǃǃ"};
const GOLD=[
  [
    1,
    [
      "MGAVarietÿ",
      "dyd モクローの羽"
    ],
    39,
    461,
    10,
    52,
    3
  ],
  [
    2,
    [
      "ポテットくらげ",
      "さらちゃん"
    ],
    120,
    428,
    10,
    23,
    2
  ],
  [
    3,
    [
      "モルンǃ",
      "32773"
    ],
    133,
    424,
    9,
    16,
    2
  ],
  [
    4,
    [
      "nia",
      "health"
    ],
    153,
    420,
    10,
    13,
    0
  ],
  [
    5,
    [
      "33 cold",
      "orz potesy"
    ],
    161,
    419,
    11,
    35,
    1
  ],
  [
    6,
    [
      "arim",
      "くどう そうた"
    ],
    170,
    417,
    10,
    38,
    1
  ],
  [
    7,
    [
      "coppfvǃ",
      "さばべる"
    ],
    173,
    416,
    11,
    43,
    2
  ],
  [
    8,
    [
      "ピヨピヨブレイド"
    ],
    183,
    414,
    11,
    36,
    2,
    "skyrv72"
  ],
  [
    9,
    [
      "luxa_su",
      "らむだってばよǃǃ"
    ],
    225,
    408,
    10,
    61,
    2
  ],
  [
    10,
    [
      "ぶどうあめ",
      "ガイモンಥ_ಥ"
    ],
    211,
    411,
    9,
    36,
    1
  ]
];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=url=>{try{const u=new URL(url),id=u.searchParams.get('id');return u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')?id.toLowerCase():null}catch{return null}};
function project(x){
 const [shot,names,rank,points,matches,kills,vrs,foreign]=x;
 const skin=rank<=100;
 const source='https://fortnitetracker.com/events/epicgames_S43_ScottPilgrimCup_NAW?window=S43_ScottPilgrimCup_NAW';
 const links=names.map(name=>({name,url:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(profiles[name][0])+'/events?id='+profiles[name][1]}));
 const note='2026/11/29ユーザー提供Tracker画像'+shot+'、本人Epic UUID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、チーム'+kills+'キル、'+vrs+'VR。NAW上位100組がScott Pilgrim Outfit・Scott’s 1-UP! Back Bling対象。'+(skin?'順位報酬対象。':'順位報酬対象外。')+'8pt以上のScott! Emoticon条件達成。現金賞金$0。配布完了は未確認。'+(foreign?'相方skyrv72はNAW主戦場（ユーザー確認）。ASIA名鑑・個人集計対象外。':'')+' 公式規則: '+RULE;
 return {id:'owner-scott-naw-20261129-r'+rank,date:'2026-11-26',region:'NAW',player:names.join(' / '),players:names,playerRaw:[...names.map(n=>profiles[n][0]),...(foreign?[foreign]:[])].join(' / '),...(foreign?{teamPlayers:[...names,foreign]}:{}),event:'Scott Pilgrim Cup Battle Royale',round:skin?'単一開催枠 / スキン獲得':'単一開催枠 / 参加確認',rank,points,matches,kills,vrs,prize:0,prizePerPlayer:0,teamPrize:0,kind:skin?'スキン大会':'参加確認',seasonId:'S43',chapter:7,season:5,tournamentId:'ch7s5-scott-pilgrim-cup-battle-royale',source,profiles:links,verified:true,note};
}
function awardValid(x){
 const r=project(x),team=r.teamPlayers||r.players;
 return r.region==='NAW'&&r.seasonId==='S43'&&team.length===2&&r.players.every(n=>profiles[n])&&r.matches>=1&&r.matches<=11&&r.vrs>=0&&r.vrs<=r.matches&&r.rank>=1&&r.prize===0&&r.points>=8&&r.kind===(r.rank<=100?'スキン大会':'参加確認')&&(!r.teamPlayers||r.rank===183&&r.players.length===1&&r.teamPlayers[1]==='skyrv72');
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T06:45:36Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:RULE,originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, team kills, matches, wins, eligible ASIA roster and reward; official session and reward rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,confirmedNames,POLICY,project,approval,verifyRow,uuid,awardValid};
