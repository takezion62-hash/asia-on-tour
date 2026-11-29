'use strict';
const crypto=require('node:crypto');
const POLICY='verified-mobile-scott-me-nac-20261129';
const SERIES='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-series-chapter-7-official-rules';
const MOBILE='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-victory-cups-chapter-7-season-3-official-rules';
const SCOTT='https://www.fortnite.com/competitive/rules-guidelines/rules-library/scott-pilgrim-cup-chapter-7-mini-season-official-rules';
const profiles={
  "Reo": [
    "Reo",
    "25945a39-f156-4a22-aab8-ea7808feac98"
  ],
  "むちむちまま": [
    "AXIS むちままǃǃ",
    "070c85dc-6fa0-4c65-90bb-fa309839c9db"
  ],
  "ゆらぎ": [
    "ptt ゆらぎとたいが",
    "5ce51f7c-1555-46fc-a8fb-d8aa296175b2"
  ],
  "Esosa Vee": [
    "たけしfnbr",
    "2f96ac71-de6d-4f16-90e7-01273f91acf5"
  ],
  "ВIG Malitryоna": [
    "ВIG Malitryоna",
    "e0216d55-0794-43f4-927c-c551cb1600a5"
  ],
  "Herb merrymint": [
    "Herb merrymint",
    "16e23c77-a545-4e43-84cd-69fc7fe135d7"
  ],
  "しゃか": [
    "Herb しゃか",
    "a5995aa8-c11d-4db1-8c4f-6fa5c11f2a69"
  ],
  "NBL ぐんさん PULISIC": [
    "NBL ぐんさん PULISIC",
    "290d9299-7edd-4ca5-ae32-01f2dc94fca7"
  ],
  "Crs くるただにょりーǃǃ": [
    "Crs るた",
    "56db84f0-3378-4ee9-b303-da349abd3d6d"
  ]
};
const GOLD=[
 [1,"2026-08-16",41,"ME","MobileSeriesCupQual","MobileSeriesCup_MarQualifier14","MarQualifier 14",["Reo"],3,126,6,16,0,800],
 [2,"2026-07-27",41,"NAC","MobileVictoryCup_ZBReload","MobileVictoryCup_Day3_Round2_ZBReload","Day 3 · Round 2",["Reo"],1,200,3,23,2,200],
 [3,"2026-11-26",43,"ME","ScottPilgrimCup","ScottPilgrimCup","Session 1",["むちむちまま","ゆらぎ"],36,453,9,32,1,0],
 [4,"2026-11-26",43,"ME","ScottPilgrimCup","ScottPilgrimCup","Session 1",["Esosa Vee","ВIG Malitryоna"],61,434,9,15,0,0],
 [5,"2026-11-26",43,"ME","ScottPilgrimCup","ScottPilgrimCup","Session 1",["Herb merrymint","しゃか"],77,422,11,20,0,0],
 [6,"2026-11-26",43,"ME","ScottPilgrimCup","ScottPilgrimCup","Session 1",["NBL ぐんさん PULISIC","Crs くるただにょりーǃǃ"],91,413,9,14,1,0]
];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=url=>{try{const u=new URL(url),id=u.searchParams.get('id');return u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')?id.toLowerCase():null}catch{return null}};
const ruleFor=x=>x[4]==='ScottPilgrimCup'?SCOTT:x[4]==='MobileVictoryCup_ZBReload'?MOBILE:SERIES;
function project(x){
 const [shot,date,s,region,eventSuffix,windowSuffix,stage,names,rank,points,matches,kills,vrs,prize]=x;
 const seasonId='S'+s,season=s-38,eventId=seasonId+'_'+eventSuffix,windowId=seasonId+'_'+windowSuffix+'_'+region;
 const scott=s===43,zb=eventSuffix==='MobileVictoryCup_ZBReload',skin=scott&&rank<=50;
 const event=scott?'Scott Pilgrim Cup Battle Royale':zb?'Mobile Zero Build Reload (Elite Stronghold) Victory Cup':'Mobile Series';
 const tournamentId='ch7s'+season+'-'+(scott?'scott-pilgrim-cup-battle-royale':zb?'mobile-zero-build-reload-elite-stronghold-victory-cup':'mobile-series-monthly-qualifier');
 const links=names.map(name=>({name,url:'https://fortnitetracker.com/profile/all/'+encodeURIComponent(profiles[name][0])+'/events?id='+profiles[name][1]}));
 const source='https://fortnitetracker.com/events/epicgames_'+eventId+'_'+region+'?window='+windowId;
 const kind=scott?(skin?'スキン大会':'参加確認'):'賞金決勝';
 const round=scott?(skin?'単一開催枠 / スキン獲得':'単一開催枠 / 参加確認'):stage+' / 賞金決勝';
 const note='2026/11/29ユーザー提供Tracker画像'+shot+'、本人Epic UUID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、'+kills+'キル、'+vrs+'VR。'+(scott?'ME上位50組がScott Pilgrim Outfit・Scott’s 1-UP! Back Bling対象。'+(skin?'順位報酬対象。':'順位報酬対象外。')+'8pt以上のScott! Emoticon条件達成。現金賞金$0。配布完了は未確認。':(zb?'1VR=$100。':'順位賞金。Group Stage進出とは区別。')+'個人賞金$'+prize+'。支払完了は未確認。')+' 公式規則: '+ruleFor(x);
 return {id:'owner-mobile-scott-me-nac-20261129-'+String(shot).padStart(2,'0'),date,region,player:names.join(' / '),players:names,playerRaw:names.map(n=>profiles[n][0]).join(' / '),event,round,rank,points,matches,kills,vrs,prize,prizePerPlayer:prize/names.length,teamPrize:prize,kind,seasonId,chapter:7,season,tournamentId,source,...(names.length===1?{profileUrl:links[0].url}:{}),profiles:links,verified:true,note};
}
function awardValid(x){
 const r=project(x);
 if(r.matches<1||r.vrs>r.matches||!Number.isSafeInteger(r.points)||r.points<0)return false;
 if(x[4]==='ScottPilgrimCup')return r.region==='ME'&&r.seasonId==='S43'&&r.players.length===2&&r.matches<=11&&r.prize===0&&r.points>=8&&r.kind===(r.rank<=50?'スキン大会':'参加確認');
 if(x[4]==='MobileVictoryCup_ZBReload')return r.region==='NAC'&&r.seasonId==='S41'&&r.players.length===1&&r.matches<=3&&r.prize===100*r.vrs&&r.points===100*r.vrs;
 return r.region==='ME'&&r.seasonId==='S41'&&r.players.length===1&&r.matches<=6&&r.rank===3&&r.prize===800;
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T05:37:27Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:ruleFor(x),originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, team kills, matches, wins and reward; official session and reward rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
