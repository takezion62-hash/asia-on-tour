'use strict';
// Owner-provided Tracker screenshots, exact dates, ranks and original Epic UUIDs.
const crypto=require('node:crypto');
const POLICY='verified-mobile-oce-br-s39-s40-s42-20261129';
const SERIES='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-series-chapter-7-official-rules';
const EARLY='https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-fortnite-mobile-series-battle-it-out-in-blitz';
const MINI='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-victory-cups-chapter-7-season-4-official-rules';
const profiles={
  "Reo": [
    "Reo",
    "25945a39-f156-4a22-aab8-ea7808feac98"
  ],
  "yoru": [
    "1750ドルプレイヤーシルスうお",
    "328560e7-639c-4516-af2d-07708715f675"
  ],
  "gurabon": [
    "yotta guɿäʙöɴ-ɷ-",
    "389794a1-6b87-4df9-b412-34d9da42f2a3"
  ],
  "あくりあ": [
    "あくりあ",
    "852a62b1-d38b-4072-b1c2-01460f27a9ca"
  ],
  "れぼりゅーしょん": [
    "YOTTAれぼりゅーしゅん",
    "34e9b17f-38a3-4b7a-a4a3-65eaab118c9a"
  ]
};
// Evidence row (1–11; rows 10 and 11 both use image 10), JST date, season, region, event suffix, window suffix,
// stage, canonical name, rank, points, matches, eliminations, VR, USD.
const GOLD=[
 [1,"2026-04-19",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier9","MarQualifier 9","Reo",3,176,10,12,2,500],
 [2,"2026-04-19",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier9","MarQualifier 9","yoru",15,50,9,2,0,100],
 [3,"2026-04-05",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier8","MarQualifier 8","yoru",10,112,10,4,1,200],
 [4,"2026-04-05",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier8","MarQualifier 8","Reo",15,3,1,0,0,100],
 [5,"2026-03-08",39,"OCE","MobileSeriesCupMarQual","MobileSeriesCup_MarQualifier7","MarQualifier 7","Reo",6,92,10,9,1,250],
 [6,"2026-02-08",39,"OCE","MobileSeriesCupFebQual","MobileSeriesCup_FebQualifier5","FebQualifier 5","gurabon",2,110,10,11,2,600],
 [7,"2026-02-08",39,"OCE","MobileSeriesCupFebQual","MobileSeriesCup_FebQualifier5","FebQualifier 5","yoru",6,80,10,5,0,250],
 [8,"2026-02-08",39,"OCE","MobileSeriesCupFebQual","MobileSeriesCup_FebQualifier5","FebQualifier 5","あくりあ",8,72,10,17,1,250],
 [9,"2026-02-08",39,"OCE","MobileSeriesCupFebQual","MobileSeriesCup_FebQualifier5","FebQualifier 5","Reo",9,64,10,9,0,200],
 [10,"2026-09-27",42,"BR","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event2_Round2","Event 2 · Round 2","Reo",4,100,4,16,1,50],
 [11,"2026-09-27",42,"BR","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event2_Round2","Event 2 · Round 2","れぼりゅーしょん",6,100,3,10,1,50]
];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=url=>{try{const u=new URL(url);const id=u.searchParams.get('id');return u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')?id.toLowerCase():null}catch{return null}};
const ruleFor=x=>x[2]===42?MINI:x[2]<=40?EARLY:SERIES;
function project(x){
 const [shot,date,s,region,eventSuffix,windowSuffix,stage,player,rank,points,matches,kills,vrs,prize]=x;
 const seasonId='S'+s,season=s-38,eventId=seasonId+'_'+eventSuffix,windowId=seasonId+'_'+windowSuffix+'_'+region;
 const isMini=s===42,isHeat=eventSuffix.startsWith('MobileSeriesHeat');
 const event=isMini?'Mobile Reload (Mini Venture) Victory Cup':isHeat?'Mobile Series Heats':'Mobile Series';
 const tournamentId='ch7s'+season+'-'+(isMini?'mobile-reload-mini-venture-victory-cup':isHeat?'mobile-series-heats':s===39&&eventSuffix.endsWith('JanQual')?'mobile-series-january-qualifier':s===39&&eventSuffix.endsWith('FebQual')?'mobile-series-february-qualifier':'mobile-series-monthly-qualifier');
 const [raw,id]=profiles[player],profileUrl='https://fortnitetracker.com/profile/all/'+encodeURIComponent(raw)+'/events?id='+id;
 const source='https://fortnitetracker.com/events/epicgames_'+eventId+'_'+region+'?window='+windowId;
 const note='2026/11/29ユーザー提供OCE/BR Tracker画像'+Math.min(shot,10)+'・本人Epic ID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、'+kills+'キル、'+vrs+'VR、個人賞金
 return {id:'owner-mobile-oce-br-s39-s40-s42-20261129-'+String(shot).padStart(2,'0'),date,region,player,players:[player],playerRaw:raw,event,round:stage+' / 賞金決勝',rank,points,matches,kills,vrs,prize,prizePerPlayer:prize,teamPrize:prize,kind:'賞金決勝',seasonId,chapter:7,season,tournamentId,source,profileUrl,profiles:[{name:player,url:profileUrl}],verified:true,note};
}
function awardValid(x){
 const r=project(x);
 if(r.matches<1||r.vrs>r.matches)return false;
 if(x[2]===42)return r.region==='BR'&&r.prize===50*r.vrs&&r.points===100*r.vrs&&r.matches<=6;
 return r.region==='OCE'&&[39,40].includes(x[2])&&r.matches<=10&&r.prize===({2:600,3:500,6:250,8:250,9:200,10:200,15:100})[r.rank];
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T04:10:57Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:ruleFor(x),originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, kills, matches, wins and award; official session and prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
+prize+'。'+(isMini?'公式1VR=$50。':'賞金付きQualifierの順位賞金。Group Stage進出とは区別。')+(shot===11?' キル数は平均3.33×3試合から算出。':'')+' 実際の支払完了は未確認。公式根拠: '+ruleFor(x);
 return {id:'owner-mobile-oce-br-s39-s40-s42-20261129-'+String(shot).padStart(2,'0'),date,region,player,players:[player],playerRaw:raw,event,round:stage+' / 賞金決勝',rank,points,matches,kills,vrs,prize,prizePerPlayer:prize,teamPrize:prize,kind:'賞金決勝',seasonId,chapter:7,season,tournamentId,source,profileUrl,profiles:[{name:player,url:profileUrl}],verified:true,note};
}
function awardValid(x){
 const r=project(x);
 if(x[2]===42)return r.region==='OCE'&&r.prize===50*r.vrs&&r.points===100*r.vrs&&r.matches<=6;
 if(r.event==='Mobile Series Heats')return r.region==='NAW'&&r.prize===(r.rank>=5&&r.rank<=8?150:r.rank>=9&&r.rank<=16?100:-1);
 return r.region==='NAW'&&x[2]===39&&r.matches<=10&&r.prize===({1:700,2:600,5:250,7:250,10:200,11:200,16:100})[r.rank];
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-28T14:39:08Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:ruleFor(x),originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, kills, matches, wins and award; official session and prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
