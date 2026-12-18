'use strict';
// Proof-backed S42 Mobile Mini Venture Round 1/2 separation. A different
// rank or a different free-text round alone is never enough to ignore a row.
// Both exact source windows must belong to the same event, session and region.
function distinctVerifiedMobileQualifier(r,x){
 if(!r||!x||r.id===x.id||
  x.seasonId!=='S42'||x.eventId!=='S42_MobileVictoryCup_ReloadminiV'||
  x.tournamentId!=='ch7s4-mobile-reload-mini-venture-victory-cup'||
  x.event!=='Mobile Reload (Mini Venture) Victory Cup'||x.mode!=='reload-zero-build'||
  !['EU','NAC','NAW','NAE','BR','ME','OCE','ASIA'].includes(x.region)||
  !/^\d{4}-\d{2}-\d{2}$/.test(x.date)||
  r.seasonId!==x.seasonId||r.date!==x.date||r.region!==x.region||
  r.tournamentId!==x.tournamentId||r.event!==x.event||
  r.verified!==true||r.kind!=='予選'||r.prize!==0)return false;
 const m=/^Event ([1-9]\d*) · Round 2 \/ 賞金決勝$/.exec(x.round);
 if(!m)return false;
 const prefix='S42_MobileVictoryCup_Event'+m[1]+'_Round';
 const final=prefix+'2_'+x.region,qualifier=prefix+'1_'+x.region;
 const tracker=w=>'https://fortnitetracker.com/events/epicgames_'+x.eventId+'_'+x.region+'?window='+w;
 const epic=w=>'https://www.fortnite.com/competitive/events/'+x.eventId+'/?region='+x.region+'&round='+w;
 if(x.windowId!==final||x.source!==tracker(final))return false;
 if(r.windowId!==undefined&&r.windowId!==qualifier)return false;
 if(r.eventId!==undefined&&r.eventId!==x.eventId)return false;
 if(!['Event '+m[1]+' · Round 1 / 予選','Event '+m[1]+' · Round 1 / 予選突破'].includes(r.round))return false;
 return r.source===epic(qualifier)||r.source===tracker(qualifier);
}
function overlapsMobileOwnerResult(r,x,aliases,epicId,canonical=aliases.get(x.name)||x.name){
 if(r.id===x.id)return true;
 if(r.date!==x.date||r.region!==x.region||
  !(r.tournamentId===x.tournamentId||r.source===x.source))return false;
 if(distinctVerifiedMobileQualifier(r,x))return false;
 const id=epicId(x.profileUrl);
 return Boolean(r.rank===x.rank||(r.players||[r.player]).some(y=>(aliases.get(y)||y)===canonical)||
  (id&&((r.profiles||[]).some(y=>epicId(y.url)===id)||epicId(r.profileUrl)===id)));
}
module.exports={distinctVerifiedMobileQualifier,overlapsMobileOwnerResult};
