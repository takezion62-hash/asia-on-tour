'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {merge}=require('../scripts/register-tournament.cjs');
const db=['tournaments','schedule','tournament-rules'].map(n=>require('../'+n+'.json'));
function sample(){
 const source='https://www.fortnite.com/competitive/rules-guidelines/rules-library/test-only';
 const common={id:'ch8s1-test-only-fixture',seasonId:'S44',series:'skin-cup',team:'duo',chapter:8,season:1,evidence:[{text:'test',url:source}]};
 const eventId='S44_TestOnlyFixture',subtype='test-only-fixture',name='Test Only Fixture';
 const catalog={...common,name,mode:'battle-royale',platform:'cross-platform',sourceEventIds:[eventId],unknownFields:[],subtype};
 const rule={...common,autoApproval:'review-only',source,eventIds:[eventId],sessionMinutes:180,matchCaps:{'スキン大会':11},note:'',cosmeticPrizes:{rankRewards:['test']},cosmeticRanks:{EU:50}};
 const session={id:'s44_testonlyfixture-eu-2026-12-18-1800-session-1',tournamentId:common.id,name,eventId,mode:catalog.mode,series:common.series,seasonId:'S44',region:'EU',startUtc:'2026-12-18T18:00:00Z',endUtc:'2026-12-18T21:00:00Z',dateJst:'2026-12-19',timeJst:'03:00',round:'Session 1',stage:'単一ラウンド',url:'https://www.fortnite.com/competitive/events/S44_TestOnlyFixture/?region=EU',evidence:source,rewardType:'cosmetic'};
 return {catalog:[catalog],rules:[rule],sessions:[session],subtypeOptions:[{id:subtype,label:name}]};
}
test('append only, preserve exact rules, block duplicates',()=>{
 const before=structuredClone(db),result=merge(sample(),db);
 assert.deepEqual(db,before);
 for(const [i,k] of ['catalog','sessions','rules'].entries())assert.deepEqual(result[i][k].slice(0,-1),db[i][k]);
 assert.equal(result[2].rules.at(-1).autoApproval,'review-only');
 assert.throws(()=>merge(sample(),result));
});
test('reject inconsistent or privileged additions',()=>{
 for(const change of [x=>x.rules[0].autoApproval='verified-team-rank',x=>x.rules[0].cashFinalAutoApproval=true,x=>x.sessions[0].dateJst='2026-12-18',x=>x.sessions[0].evidence='javascript:void(0)',x=>x.rules[0].cosmeticRanks.EU=0,x=>x.rules[0].cosmeticRanks.OCE=50,x=>x.sessions.push(x.sessions[0]),x=>x.rules[0].source='https://example.org/',x=>x.catalog[0].name='<img>',x=>x.sessions[0].eventId='S44_Other']){
  const input=sample();change(input);assert.throws(()=>merge(input,db));
 }
});
test('personal cash tiers are ordered, no automatic approval',()=>{
 const x=sample(),r=x.rules[0];
 for(const item of [x.catalog[0],x.sessions[0],r])item.series='cash-cup';
 delete x.sessions[0].rewardType;delete r.cosmeticRanks;delete r.cosmeticPrizes;
 r.matchCaps={'単一ラウンド':10};
 r.cashPrizes={basis:'per-player',currency:'USD',tiers:{EU:[{through:1,perPlayer:100}]}};
 merge(x,db);
 r.cashPrizes.tiers.EU.push({through:1,perPlayer:200});
 assert.throws(()=>merge(x,db));
});
