'use strict';
// Owner-provided Tracker screenshots, exact dates, ranks and original Epic UUIDs.
const crypto=require('node:crypto');
const POLICY='verified-mobile-br-me-s39-s42-20261129';
const SERIES='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-series-chapter-7-official-rules';
const EARLY='https://www.fortnite.com/competitive/rules-guidelines/rules-library/1-million-dollar-fortnite-mobile-series-battle-it-out-in-blitz';
const MINI='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-mobile-victory-cups-chapter-7-season-4-official-rules';
const profiles={
  "Reo": [
    "Reo",
    "25945a39-f156-4a22-aab8-ea7808feac98"
  ],
  "MMC KAAN BABA": [
    "KAAN BABA GOTY",
    "2bf3a503-80fa-49ff-a655-2c23c2e384cf"
  ],
  "gurabon": [
    "yotta guɿäʙöɴ-ɷ-",
    "389794a1-6b87-4df9-b412-34d9da42f2a3"
  ],
  "Grape": [
    "שًٍَِّ今際の際שًٍَِّ",
    "7a19efe1-b04c-47b1-9963-a30a95276437"
  ]
};
// Image order (1–10), JST date, season, region, event suffix, window suffix,
// stage, canonical name, rank, points, matches, eliminations, VR, USD.
const GOLD=[
 [1,"2026-08-17",41,"BR","MobileSeriesCupQual","MobileSeriesCup_MarQualifier14","MarQualifier 14","Reo",11,82,6,11,1,300],
 [2,"2026-08-02",41,"BR","MobileSeriesCupQual","MobileSeriesCup_MarQualifier13","MarQualifier 13","Reo",7,97,6,17,0,500],
 [3,"2026-06-21",41,"BR","MobileSeriesHeat1","MobileSeriesHeat1June","Heat 1 · June","Reo",11,85,6,14,0,100],
 [4,"2026-06-21",41,"BR","MobileSeriesHeat1","MobileSeriesHeat1June","Heat 1 · June","MMC KAAN BABA",15,43,6,7,0,100],
 [5,"2026-05-04",40,"BR","MobileSeriesCupQual","MobileSeriesCup_MarQualifier10","MarQualifier 10","Reo",4,171,10,8,2,400],
 [6,"2026-02-23",39,"BR","MobileSeriesCupFebQual","MobileSeriesCup_FebQualifier6","FebQualifier 6","Reo",4,96,10,5,2,400],
 [7,"2026-10-18",42,"ME","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event5_Round2","Event 5 · Round 2","Reo",11,100,4,11,1,50],
 [8,"2026-10-18",42,"ME","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event5_Round2","Event 5 · Round 2","gurabon",14,100,2,4,1,50],
 [9,"2026-10-18",42,"ME","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event5_Round2","Event 5 · Round 2","Grape",15,100,4,8,1,50],
 [10,"2026-10-04",42,"ME","MobileVictoryCup_ReloadminiV","MobileVictoryCup_Event3_Round2","Event 3 · Round 2","Reo",2,100,4,26,1,50]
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
 const note='2026/11/29ユーザー提供BR/ME Tracker画像'+shot+'・本人Epic ID・開催枠照合。'+rank+'位、'+points+'pt、'+matches+'試合、'+kills+'キル、'+vrs+'VR、個人賞金$'+prize+'。'+(isMini?'公式1VR=$50。':isHeat?'Heatsの順位賞金。上位4名のQualifier進出とは別で、当該順位は未突破。':'賞金付きQualifierの順位賞金。Group Stage進出とは区別。')+' 実際の支払完了は未確認。公式根拠: '+ruleFor(x);
 return {id:'owner-mobile-br-me-s39-s42-20261129-'+String(shot).padStart(2,'0'),date,region,player,players:[player],playerRaw:raw,event,round:stage+' / 賞金決勝',rank,points,matches,kills,vrs,prize,prizePerPlayer:prize,teamPrize:prize,kind:'賞金決勝',seasonId,chapter:7,season,tournamentId,source,profileUrl,profiles:[{name:player,url:profileUrl}],verified:true,note};
}
function awardValid(x){
 const r=project(x);
 if(r.matches<1||r.vrs>r.matches)return false;
 if(x[2]===42)return r.region==='ME'&&r.prize===50*r.vrs&&r.points===100*r.vrs&&r.matches<=6;
 if(r.region!=='BR')return false;
 if(x[4].startsWith('MobileSeriesHeat'))return x[2]===41&&r.matches<=6&&r.prize===(r.rank>=5&&r.rank<=8?150:r.rank>=9&&r.rank<=16?100:-1);
 if(x[2]===41)return r.matches<=6&&r.prize===({1:1200,2:1000,3:800,4:700,5:600,6:600,7:500,8:500,9:400,10:400,11:300,12:300,13:250,14:250})[r.rank];
 return [39,40].includes(x[2])&&r.matches<=10&&r.prize===({1:700,2:600,3:500,4:400,5:250,6:250,7:250,8:250,9:200,10:200,11:200,12:200,13:100,14:100,15:100,16:100})[r.rank];
}
function approval(x){const r=project(x);return {id:r.id,recordId:r.id,decision:'published',policy:POLICY,approvedAt:'2026-11-29T05:00:17Z',approvedBy:'Owner screenshots and supplied Tracker Epic UUIDs',source:r.source,rule:ruleFor(x),originalHash:hash(x),recordHash:hash(r),evidence:'Exact screenshot rank, points, kills, matches, wins and award; official session and prize rules'};}
function verifyRow(r,e){const x=GOLD.find(x=>r?.id===project(x).id);return Boolean(x&&awardValid(x)&&e&&JSON.stringify(e)===JSON.stringify(approval(x))&&JSON.stringify(r)===JSON.stringify(project(x)));}
module.exports={GOLD,profiles,POLICY,project,approval,verifyRow,uuid,awardValid};
