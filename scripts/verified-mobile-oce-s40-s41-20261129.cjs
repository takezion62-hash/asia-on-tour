'use strict';
// Owner-provided Tracker screenshots, exact dates, ranks and original Epic UUIDs.
const crypto=require('node:crypto');
const POLICY='verified-mobile-oce-s40-s41-20261129';
const SERIES='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-series-chapter-7-official-rules';
const EARLY='https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-fortnite-mobile-series-battle-it-out-in-blitz';
const VC='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-victory-cups-chapter-7-season-3-official-rules';
const profiles={
  "Reo": [
    "Reo",
    "25945a39-f156-4a22-aab8-ea7808feac98"
  ],
  "MMC KAAN BABA": [
    "KAAN BABA GOTY",
    "2bf3a503-80fa-49ff-a655-2c23c2e384cf"
  ],
  "GR ここより世界に痛みを": [
    "GR ここより世界に痛みを",
    "3117887e-72f6-4a96-b05e-a97a49a9e251"
  ],
  "gurabon": [
    "yotta guɿäʙöɴ-ɷ-",
    "389794a1-6b87-4df9-b412-34d9da42f2a3"
  ]
};
// Image order (1–10), JST date, season, region, event suffix, window suffix,
// stage, canonical name, rank, points, matches, eliminations, VR, USD.
const GOLD=[
 [1,"2026-08-17",41,"OCE","MobileVictoryCup_RES","MobileVictoryCup_Day5_Round2_RES","Day 5 · Round 2","Reo",4,100,2,21,1,100],
 [2,"2026-08-17",41,"OCE","MobileVictoryCup_RES","MobileVictoryCup_Day5_Round2_RES","Day 5 · Round 2","MMC KAAN BABA",8,100,3,11,1,100],
 [3,"2026-08-16",41,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier14","MarQualifier 14","Reo",2,119,6,16,1,1000],
 [4,"2026-07-25",41,"OCE","MobileSeriesHeat4","MobileSeriesHeat4July","Heat 4 · July","Reo",8,99,6,18,0,150],
 [5,"2026-06-28",41,"OCE","MobileVictoryCup_BR","MobileVictoryCup_Day2_Round2_BR","Day 2 · Round 2","GR ここより世界に痛みを",6,100,2,6,1,100],
 [6,"2026-06-28",41,"OCE","MobileVictoryCup_BR","MobileVictoryCup_Day2_Round2_BR","Day 2 · Round 2","Reo",8,100,3,7,1,100],
 [7,"2026-06-20",41,"OCE","MobileSeriesHeat2","MobileSeriesHeat2June","Heat 2 · June","Reo",5,102,6,20,1,150],
 [8,"2026-05-17",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier11","MarQualifier 11","Reo",4,180,10,19,2,400],
 [9,"2026-05-17",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier11","MarQualifier 11","gurabon",8,113,10,0,0,250],
 [10,"2026-05-03",40,"OCE","MobileSeriesCupQual","MobileSeriesCup_MarQualifier10","MarQualifier 10","Reo",1,234,10,24,4,700]
];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const uuid=url=>{try{const u=new URL(url);const id=u.searchParams.get('id');return u.protocol==='https:'&&u.hostname==='fortnitetracker.com'&&u.pathname.startsWith('/profile/all/')&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'')?id.toLowerCase():null}catch{return null}};
const ruleFor=x=>x[4].startsWith('MobileVictoryCup_')?VC:x[2]<=40?EARLY:SERIES;
function project(x){
 const [shot,date,s,region,eventSuffix,windowSuffix,stage,player,rank,points,matches,kills,vrs,prize]=x;
 const seasonId='S'+s,season=s-38,eventId=seasonId+'_'+eventSuffix,windowId=seasonId+'_'+windowSuffix+'_'+region;
 const isRES=eventSuffix==='MobileVictoryCup_RES',isBR=eventSuffix==='MobileVictoryCup_BR',isHeat=eventSuffix.startsWith('MobileSeriesHeat');
 const event=isRES?'Mobile Reload (Elite Stronghold) Victory Cup':isBR?'Mobile Battle Royale Victory Cup':isHeat?'Mobile Series Heats':'Mobile Series';
 const tournamentId='ch7s'+season+'-'+(isRES?'mobile-reload-elite-stronghold-victory-cup':isBR?'mobile-battle-royale-victory-cup':isHeat?'mobile-series-heats':'mobile-series-monthly-qualifier');
 const [raw,id]=profiles[player],profileUrl='https://fortnitetracker.com/profile/all/'+encodeURIComponent(raw)+'/events?id='+id;
 const source='https://fortnitetracker.com/events/epicgames_'+eventId+'_'+region+'?window='+windowId;
 const note='2026/11/29ユーザー提供OCE Tracker画像'+shot+'・本人Epic ID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、'+kills+'キル、'+vrs+'VR、個人賞金$'+prize+'。'+(isRES||isBR?'公式1VR=$100。':isHeat?'Heatsの順位賞金。上位4名のQualifier進出とは別で、当該順位は未突破。サイト賞金決勝カテゴリは本戦決勝を意味しない。':'賞金付きQualifierの順位賞金。Group Stage進出とは区別。')+' 実際の支払完了は未確認。公式根拠: '+ruleFor(x);
 return {id:'owner-mobile-oce-s40-s41-20261129-'+String(shot).padStart(2,'0'),date,region,player,players:[player],playerRaw:raw,event,round:stage+' / 賞金決勝',rank,points,matches,kills,vrs,prize,prizePerPlayer:prize,teamPrize:prize,kind:'賞金決勝',seasonId,chapter:7,season,tournamentId,source,profileUrl,profiles:[{name:player,url:profileUrl}],verified:true,note};
}
function awardValid(x){
 const r=project(x);
 if(r.region!=='OCE'||r.vrs>r.matches||r.matches<1)return false;
 if(x[4].startsWith('MobileVictoryCup_'))return x[2]===41&&r.matches<=3&&r.prize===100*r.vrs&&r.points===100*r.vrs;
 if(x[4].startsWith('MobileSeriesHeat'))return x[2]===41&&r.matches<=6&&r.prize===(r.rank>=5&&r.rank<=8?150:r.rank>=9&&r.rank<=16?100:-1);
 if(x[4]!=='MobileSeriesCupQual')return false;
 return x[2]===40?r.matches<=10&&r.prize===({1:700,4:400,8:250})[r.rank]:x[2]===41&&r.matches<=6&&r.rank===2&&r.prize===1000;
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T03:46:30Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:ruleFor(x),originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, kills, matches, wins and award; official session and prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
