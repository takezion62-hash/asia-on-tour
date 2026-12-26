'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../player-lookup.js');
const { lookup, matchingWindows, summary } = require('../scripts/player-lookup.cjs');
const { parsePlayer, getPlayer } = require('../scripts/clutch-player.cjs');

const A = 'a'.repeat(32), B = 'b'.repeat(32);
const url = 'https://fortnitetracker.com/profile/all/old/events?id=' + A;
const player = (name, accountId) => ({ name, epicAccountId: accountId, epicAccountVerified: true });
const players = { candidates: [player('Alpha', A), player('Beta', B)], confirmedAliases: { Alpha: ['Old'] } };
const roster = P.registry(players, []);
const who = roster.resolve('Alpha');
const catalog = [{ id: 'demo', name: 'Example', sourceEventIds: ['S44_Example'], seasonId: 'S44' }];
const session = (region = 'NAE', round = 'Round1') => ({
  eventId: 'epicgames_S44_Example_' + region, windowId: 'S44_Example_' + round + '_' + region,
  region, date: '2026-12-01', rank: 10
});
const row = (id, extra = {}) => ({
  id, region: 'NAE', date: '2026-12-01', tournamentId: 'demo', seasonId: 'S44',
  player: 'Old', verified: true, prize: 50, rank: 10, kills: 0, event: 'Example',
  source: 'https://www.fortnite.com/competitive/events/S44_Example/?region=NAE&round=S44_Example_Round1_NAE',
  ...extra
});
const compare = extra => P.compare({ roster, who, catalog, published: [], pending: [], attendance: [], reviewed: [], ...extra });

test('Epic ID, hyphenated UUID, exact approved alias and Tracker profile resolve to one identity', () => {
  for (const x of ['Old', A.toUpperCase(), url, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'])
    assert.deepEqual(roster.resolve(x), who);
  for (const x of ['alpha', 'Alph', A + 'a', 'a-' + A.slice(1), 'https://evil.invalid/?id=' + A,
    url + '&id=' + B, url.replace('https:', 'http:'), url.replace('fortnitetracker.com','fortnitetracker.com.evil.invalid'),
    url.replace('/profile/all/', '/events/'), url.replace('https://','https://fake@')])
    assert.throws(() => roster.resolve(x));
});
test('only authoritative links can connect former names; collisions or mixed accounts block lookup', () => {
  const names = { candidates: [{ name: 'Alpha' }], confirmedAliases: { Alpha: ['Old'] } };
  const profile = row('a', { profiles: [{ name: 'Old', url }] });
  assert.deepEqual(P.registry(names, [profile]).resolve('Alpha'), who);
  for (const mark of [{ reported: true }, { partial: true }, { verified: false }, { reviewOnly: true }])
    assert.throws(() => P.registry(names, [{ ...profile, ...mark }]).resolve('Alpha'));
  assert.throws(() => P.registry(players, [row('b', { player: 'Beta', profileUrl: url })]).resolve(A));
  assert.throws(() => P.registry(players, [row('c', { profileUrl: url.replace(A, B) })]).resolve('Old'));
  assert.throws(() => P.registry({ ...players, confirmedAliases: { Alpha: ['Old'], Beta: ['Old'] } }, []).resolve('Old'));
  assert.throws(() => P.registry({candidates:[{...player('Alpha', B),trackerProfileUrl:url}]},[]).resolve('Alpha'));
});
test('one selected player, explicit team IDs take precedence; unknown IDs never inherit another name', () => {
  const other = row('bad', { teamAccountIds: [B] });
  assert.equal(compare({ published: [other] }).rows.length, 0);
  assert.equal(compare({ published: [row('bad', {teamAccountIds:[A,A]})] }).rows.length, 0);
  const different = compare({ published: [row('bad', { player:'Beta', teamAccountIds:[A] })] }).rows[0];
  assert.equal(different.status, 'conflict');
  assert.equal(different.personalPrize, null);
  const r = compare({ who: roster.resolve('c'.repeat(32)), published: [row('a')], sessions: [session()] });
  assert.deepEqual([r.counts.conflict, r.rows[0].recordId], [1, null]);
});
test('regional identity, early windows and both source hosts; reject ambiguous links', () => {
  assert.equal(P.recordSlot(row('a')).key, P.observation(session()).key);
  assert.equal(P.recordSlot(row('a', {seasonId:'S21',region:'NAW',
    source:'https://fortnitetracker.com/events/epicgames_S21_SoloCashCup_NAW?window=S21_SoloCashCup_NAW_Event6_Round2'})).region,'NAW');
  assert.equal(P.recordSlot(row('a', {source:row('a').source.replace('/?','/leaderboard?')})).region,'NAE');
  for (const source of [row('a').source + '&window=X', row('a').source + '&region=ME',
    row('a').source.replace('www.fortnite.com','evil.invalid'), 'javascript:void(0)'])
    assert.equal(P.recordSlot(row('a', { source })), null);
  for (const extra of [{ region:'NAC' },{ windowId:'S43_Example_Round1_NAE' },{ windowId:'S44_Example_NAW_Round1_NAE' },
    {eventId:'epicgames_S44_Example_EU'},{ eventId:'S44_X/../../test' },{ date:'2026-02-29' },
    {rank:0},{rank:1.5},{points:'12'},{vrs:3,matches:2}]) assert.throws(() => P.observation({...session(), ...extra}));
});
test('same window is counted once, regions and rounds stay separate; ASIA excluded', () => {
  const match = row('a');
  const r = compare({ published: [match], pending: [match], sessions: [session(), session(), session('ASIA'),
    session('NAC'), session('NAE','Round2')], saved: [session()] });
  assert.deepEqual([r.rows.length, r.counts.candidate, r.counts.published], [3,2,1]);
  assert.deepEqual(r.rows.find(x=>x.recordId).sources, ['AOT','Clutch','Osirion']);
  assert.equal(r.rows.filter(x=>x.region==='ASIA').length,0);
  assert.equal(r.rows.find(x=>x.region==='NAC').personalPrize, null);
  assert.equal(compare({ saved: [session()] }).rows.length, 0);
});
test('never adopt external rewards, approvals or injected links; local team award needs an explicit per-player share', () => {
  const team = row('t', {player:'Beta / Alpha', players:['Beta','Alpha'], prize:200});
  const paid = compare({ published: [{...team,prizePerPlayer:100}] }).rows[0];
  assert.equal(paid.personalPrize,100);
  for (const variant of [team,{...team,prizePerPlayer:101},{...team,prizePerPlayer:100,kind:'予選'},
    {...team,prizePerPlayer:100,reviewOnly:true}]) assert.equal(compare({published:[variant]}).rows[0].personalPrize,null);
  for (const [kind, field] of [['pending','pending'],['attendance','attendance']]) {
    const r = compare({ [field]: [row('a')], sessions: [session()] }).rows[0];
    assert.equal(r.status,kind);
    assert.equal(r.personalPrize,null);
  }
  const x = compare({ sessions:[{...session(), status:'published',prize:999, verified:true,source:'javascript:alert(1)'}] }).rows[0];
  assert.equal(x.status,'candidate');
  assert.equal(x.personalPrize,null);
  assert.ok(x.source.startsWith('https://www.fortnite.com/'));
});
test('unmapped events and missing, voided, contradictory or incomplete evidence are held separately', () => {
  assert.equal(compare({ catalog:[], sessions:[session()] }).counts.unmapped,1);
  assert.equal(compare({ reviewed:undefined, sessions:[session()] }).counts.conflict,1);
  assert.equal(compare({ reviewed:[{decision:'voided-not-published',source:row('a').source}], sessions:[session()] }).counts.conflict,1);
  assert.equal(compare({ published:[row('a',{source:''})], sessions:[session()] }).counts.conflict,2);
  const stat = compare({ published:[row('a')], sessions:[{...session(),rank:2}] }).rows[0];
  assert.deepEqual([stat.rank,stat.clutch.rank,stat.status,stat.personalPrize],[10,2,'conflict',null]);
  assert.equal(compare({sessions:[session(),{...session(),rank:4}]}).counts.conflict,1);
  assert.equal(compare({published:[row('a')], sessions:[{...session(),eventId:'S44_Other'}]}).counts.conflict,2);
});
test('two-day standings and the day-two leaderboard are distinct evidence; day one is not a fresh candidate', () => {
  const finals = row('final',{round:'Day 1–2 Finals / 賞金決勝',source:row('a').source.replace('Round1','Day2')});
  const r = compare({ published:[finals], sessions:[session('NAE','Day1')], saved:[{...session('NAE','Day2'),rank:15}] });
  assert.deepEqual([r.counts.published,r.counts.candidate,r.counts.conflict],[1,0,1]);
  const result = r.rows.find(x=>x.combined);
  assert.deepEqual([result.rank,result.osirion.rank,result.personalPrize],[10,15,50]);
});
test('monthly loading selects exact aliases; invalid file names, dates and counts fail closed', () => {
  const m = { month:'2026-12', count:1 };
  const index = {version:1,total:1,months:[m],players:[{name:'Old',months:[m.month],count:1}]};
  const month = {version:1,month:m.month,entries:[row('a')]};
  assert.deepEqual(P.archiveMonths(index,who,roster),[m]);
  assert.deepEqual(P.archiveMonths(index,roster.resolve(B),roster),[]);
  assert.deepEqual(P.archiveRows(month,m),month.entries);
  for (const extra of [{total:2},{months:[m,m]},{months:[{...m,month:'../private'}]},{version:2}])
    assert.throws(()=>P.archiveMonths({...index,...extra},who,roster));
  for (const extra of [{entries:[]},{month:'2026-11'},{entries:[row('b',{date:'2026-10-01'})]}])
    assert.throws(()=>P.archiveRows({...month,...extra},m));
});
test('saved standings need an exact participant, matching event and window, completion and no void decision', () => {
  const key = P.observation(session()).key;
  const run = (ids, complete=true, reviewed=new Map(), k=key) => matchingWindows(
    {windows:{[k]:{complete, proposals:[row('x',{teamAccountIds:ids})]}}}, A,reviewed,new Set([k]));
  assert.equal(run([A,B]).length,1);
  for (const x of [run([B]),run([A,'invalid']),run([A,A]),run([A],false),
    run([A],true,new Map([['x','voided-not-published']])),run([A],true,new Map(),'another')]) assert.equal(x.length,0);
});
test('Clutch parsing binds the player, uses JST and only explicit team standings, preserving real zeros', () => {
  const sample = {...session(),rank:3,kills:15,beginTime:'2026-11-30T16:15:00Z',teamStanding:{rank:41,points:0,eliminations:0,games:2,wins:0}};
  const r = parsePlayer({data:{player:{accountId:A},sessions:[sample,session('ASIA'),{unknown:true}]}},A);
  assert.deepEqual([r.skipped,r.asia,r.sessions.length],[1,1,1]);
  const s = r.sessions[0];
  assert.deepEqual([s.rank,s.date,s.kills,s.matches,s.points,s.vrs],[41,'2026-12-01',0,2,0,0]);
  const partial = parsePlayer({account_id:A,sessions:[{event_id:sample.eventId,window_id:sample.windowId,rank:2,kills:7}]},A).sessions[0];
  assert.deepEqual([partial.rank,partial.kills,partial.date],[null,null,null]);
});
test('unknown schemas, mixed IDs and truncated responses never masquerade as no participation', () => {
  for (const body of [{}, {accountId:B,sessions:[]}, {accountId:A,sessions:[{...session(),accountId:B}]},
    {accountId:A,sessions:[{}]}, {accountId:A,sessions:[{...session(),beginTime:'2026-12-01'}]},
    {accountId:A,sessions:[session()],hasMore:true}, {accountId:A,sessions:[session()],totalSessions:2},
    {accountId:A,player:{accountId:B},sessions:[]},{accountId:A,other:[]},{accountId:A,error:'bad',sessions:[]}])
    assert.throws(()=>parsePlayer(body,A));
  assert.equal(parsePlayer({accountId:A,sessions:[]},A).sessions.length,0);
});
test('one server request to a fixed endpoint; never forward query strings or reveal provider secrets', async () => {
  let calls=0;
  const key='private-dummy';
  const request = async(url, opts)=>{
    calls++;
    assert.equal(url,'https://clutchfn.com/data-api/v1/players/'+A);
    assert.equal(opts.headers['x-api-key'],key);
    assert.equal(opts.redirect,'error');
    assert.ok(opts.signal);
    return Response.json({accountId:A,sessions:[session()],echo:key},{headers:{'x-ratelimit-remaining-day':'249'}});
  };
  const data = await getPlayer(A,{key,request});
  assert.equal(data.remaining,249);
  assert.ok(!JSON.stringify(data).includes(key));
  await assert.rejects(getPlayer(A,{request}),/CLUTCH_API_KEY/);
  await assert.rejects(getPlayer(A+'?x=1',{key,request}),/本人/);
  assert.equal(calls,1);
  for (const status of [401,403,404,429,503]) {
    await assert.rejects(getPlayer(A,{key,request:async()=>new Response(key,{status,headers:{'retry-after':'23'}})}),
      e=>e.message.includes(String(status))&&!e.message.includes(key)&&(status!==429||e.message.includes('23秒')));
  }
  await assert.rejects(getPlayer(A,{key,request:async()=>{throw Error(key);}}),/接続できません/);
  await assert.rejects(getPlayer(A,{key,request:async()=>new Response('html')}),/JSON/);
  await assert.rejects(getPlayer(A,{key,request:async()=>new Response('{',{headers:{'content-type':'application/json'}})}),/読み取れません/);
});
test('report re-import reconstructs only normalized observations and never trusts embedded rows', () => {
  const report={format:P.format, accountId:A, mode:'clutch',checkedAt:'2026-12-19T11:00:00Z',skipped:0,
    rows:[{status:'published',prize:123}],sessions:[{...session(),accountId:A,prize:900,source:'javascript:bad'}],saved:[]};
  const packet=P.packet(report);
  assert.ok(!('rows' in packet) && !('prize' in packet.sessions[0]) && !('source' in packet.sessions[0]));
  for (const change of [{mode:'local'},{sessions:[session()]},{format:'v0'},{saved:[{...session(),accountId:B}]},
    {skipped:-1},{sessions:[{...session('ASIA'),accountId:A}]}]) assert.throws(()=>P.packet({...report,...change}));
});
test('real data: ID-first lookup works without credentials and never requests the network in local mode', async()=>{
  for (const id of ['8baf28eab51548e69232d03509c13382','bc21e86cc3cf4761a52906a8e4fd910b']) {
    const report=await lookup(id,{request:()=>assert.fail('offline')});
    assert.equal(report.who.accountId,id);
    assert.ok(report.counts.published>0);
    assert.ok(report.rows.every(r=>r.region!=='ASIA'));
    assert.equal(new Set(report.rows.map(r=>r.key)).size,report.rows.length);
    assert.equal(P.packet(report).accountId,id);
    assert.ok(summary(report).includes(id));
  }
});
test('mobile BR is a mode before EU/OCE/BR, while the mini-V suffix is part of the exact window',()=>{
  for (const region of ['EU','OCE','BR']) {
    const eventId='epicgames_S41_MobileVictoryCup_BR_'+region;
    const windowId='S41_MobileVictoryCup_Day2_Round2_BR_'+region;
    const item=P.slot(eventId,windowId,region);
    assert.equal(item.region,region);
    assert.equal(item.base,'S41_MobileVictoryCup_BR');
    assert.equal(P.slot(item.base,windowId,region).key,item.key);
    assert.equal(P.slot(eventId,windowId,'NAW'),null);
    assert.equal(P.slot('epicgames_S41_Other_BR_'+region,windowId,region),null);
  }
  const mini=P.slot('epicgames_S42_MobileVictoryCup_ReloadminiV_OCE','S42_MobileVictoryCup_Event5_Round2_OCE_mg','OCE');
  assert.equal(mini.region,'OCE');
  assert.ok(mini.key.endsWith('_OCE_mg'));
});
test('different event/window stems need the exact verified pair without inheriting another player’s result',()=>{
  const s={...session(),windowId:'S44_Short_Round1_NAE'};
  const external=row('b',{player:'Beta',source:row('a').source.replace('S44_Example_Round1','S44_Short_Round1')});
  assert.equal(compare({sessions:[s]}).counts.conflict,1);
  assert.equal(compare({sessions:[s],published:[{...external,verified:false}]}).counts.conflict,1);
  const r=compare({sessions:[s],published:[external]});
  assert.equal(r.counts.candidate,1);
  assert.deepEqual([r.rows[0].recordId,r.rows[0].personalPrize],[null,null]);
});
