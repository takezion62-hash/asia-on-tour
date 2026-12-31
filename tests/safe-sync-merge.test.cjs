'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mergeSnapshots,logicalKey,mergeCheckpoint,mergeNewPlayerBackfill,changedSources}=require('../scripts/safe-sync-merge.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
const ROW=id=>({
 id,date:'2026-11-07',region:'NAC',tournamentId:'s43-solo-vc',seasonId:'S43',
 player:'Hero',event:'Solo Victory Cup Battle Royale',
 round:'Event 3 · Round 2 / 賞金決勝',kind:'賞金決勝',rank:42,
 points:50,kills:3,vrs:0,matches:3,prize:0,verified:true,
 source:'https://www.fortnite.com/competitive/events/S43_SoloVictoryCup/?region=NAC&round=S43_SoloVictoryCup_Event3Round2_NAC'
});
const LOG=(id,ids)=>({
 id,date:'2026-11-07',type:'records',title:'公式規則で自動承認：過去大会'+ids.length+'戦績',
 description:'only source-backed winners',recordIds:ids
});
const PREFIXES=['history','auto'];
function docSet(scope){
 const p=scope==='history'?'history-sync':'auto-sync';
 return {
  'results.json':[ROW('already')],
  'updates.json':{version:1,entries:[LOG('old-log',['already'])]},
  [p+'-status.json']:{version:1,checkedAt:'2026-11-07T10:00:00Z',found:0,manualReviewCandidates:0,manuallyPublished:50},
  [p+'-review.json']:{version:1,status:'review',proposals:[]},
  [p+'-scan.json']:{version:1,checkedAt:'2026-11-07T10:00:00Z',windows:{
    'e/w':{nextPage:1,pages:1,complete:false,proposals:[ROW('cached')]}
  }}
 };
}
const SNAP=(scope,docs)=>({version:1,scope,docs,sources:{'rules':'immutable','players':'immutable'}});
function scenario(scope='history'){
 const p=scope==='history'?'history-sync':'auto-sync';
 const base=SNAP(scope,docSet(scope)),scanned=clone(base),latest=clone(base);
 const row=ROW('new-scanned');row.date='2026-11-08';row.rank=18;
 scanned.docs['results.json'].push(row);
 scanned.docs['updates.json'].entries.unshift(LOG('new-log',['new-scanned']));
 scanned.docs[p+'-scan.json'].checkedAt='2026-11-07T11:00:00Z';
 scanned.docs[p+'-scan.json'].windows['e/w']={
  nextPage:2,pages:2,complete:true,proposals:[ROW('cached'),row]
 };
 scanned.docs[p+'-review.json'].proposals=[{
  id:'held-only',player:'HeldHero',reviewReason:'unverified payout',verified:true,prize:null
 }];
 scanned.docs[p+'-status.json'].checkedAt='2026-11-07T11:00:00Z';
 const fresh=ROW('manual-added');fresh.date='2026-11-09';fresh.player='New Hero';
 latest.docs['results.json'].push(fresh);
 latest.docs['updates.json'].entries.unshift(LOG('manual-log',['manual-added']));
 latest.docs[p+'-scan.json'].windows['new/event']={
  nextPage:3,pages:3,complete:true,proposals:[]
 };
 latest.docs[p+'-review.json'].proposals=[{
  id:'another-hold',player:'AnotherHero',reviewReason:'cash uncertain',verified:true,prize:null
 }];
 latest.docs[p+'-status.json'].checkedAt='2026-11-07T10:30:00Z';
 latest.docs[p+'-status.json'].manuallyPublished=51;
 return {scope,p,base,scanned,latest,row,fresh};
}
test('history/recent: replay scan additions without overwriting new manual results/updates/review/scan',()=>{
 for(const scope of PREFIXES){
  const x=scenario(scope);
  const {docs,report}=mergeSnapshots(scope,x.base,x.scanned,x.latest);
  assert.equal(report.appended,1);
  assert.equal(report.keptPending,2);
  assert.equal(docs['results.json'].length,3);
  assert.deepEqual(docs['results.json'][0],ROW('already'));
  assert.deepEqual(docs['results.json'][1],x.fresh);
  assert.deepEqual(docs['results.json'][2],x.row);
  assert.equal(docs['updates.json'].entries.length,3);
  assert.equal(docs['updates.json'].entries[1].id,'manual-log');
  assert.ok(docs['updates.json'].entries.some(e=>e.id==='new-log'));
  assert.deepEqual(docs[x.p+'-review.json'].proposals.map(e=>e.id),['another-hold','held-only']);
  assert.equal(docs[x.p+'-review.json'].checkedAt,'2026-11-07T11:00:00Z',
   'provider scan timestamp must advance on a conflict-safe review merge');
  assert.equal(docs[x.p+'-scan.json'].windows['e/w'].nextPage,2);
  assert.equal(docs[x.p+'-scan.json'].windows['new/event'].nextPage,3);
  assert.equal(docs[x.p+'-status.json'].manuallyPublished,51);
  assert.equal(docs[x.p+'-status.json'].found,2);
 }
});
test('review freshness moves forward, preserving newer manual timestamps and every pending candidate',()=>{
 for(const scope of PREFIXES){
  const x=scenario(scope);
  x.latest.docs[x.p+'-review.json'].checkedAt='2026-11-07T12:00:00Z';
  const out=mergeSnapshots(scope,x.base,x.scanned,x.latest);
  assert.equal(out.docs[x.p+'-review.json'].checkedAt,'2026-11-07T12:00:00Z');
  assert.deepEqual(out.docs[x.p+'-review.json'].proposals.map(row=>row.id),
   ['another-hold','held-only']);
  x.latest.docs[x.p+'-review.json'].checkedAt='2026-11-07T10:00:00Z';
  x.scanned.docs[x.p+'-review.json'].checkedAt='2026-11-07T10:45:00Z';
  const next=mergeSnapshots(scope,x.base,x.scanned,x.latest);
  assert.equal(next.docs[x.p+'-review.json'].checkedAt,'2026-11-07T11:00:00Z');
 }
});
test('history delta enrollment and page cursors survive source-verified merge to newer main',()=>{
 const x=scenario('history'),file='history-sync-scan.json';
 const staged={version:1,initializedAt:'2026-11-18T08:00:00Z',
  knownAccountIds:['a'.repeat(32),'b'.repeat(32)],
  work:{'test-window':{nextPage:2,pages:2,accountIds:['b'.repeat(32)]}},enrolledCount:1};
 x.scanned.docs[file].newPlayerBackfill=clone(staged);
 const out=mergeSnapshots('history',x.base,x.scanned,x.latest);
 assert.deepEqual(out.docs[file].newPlayerBackfill,staged);
 assert.equal(out.report.appended,1);
 const base2=SNAP('history',clone(out.docs)),scan2=clone(base2),latest2=clone(base2);
 scan2.docs[file].newPlayerBackfill.work['test-window'].nextPage=3;
 scan2.docs[file].newPlayerBackfill.work['test-window'].pages=3;
 const next=mergeSnapshots('history',base2,scan2,latest2);
 assert.equal(next.docs[file].newPlayerBackfill.work['test-window'].nextPage,3);
 const concurrent=clone(base2);
 concurrent.docs[file].newPlayerBackfill.work['test-window'].nextPage=4;
 assert.throws(()=>mergeSnapshots('history',base2,scan2,concurrent),
  /concurrent new-player delta checkpoints differ/);
});
test('new-player backfill merge preserves remote state on read-only scans',()=>{
 const baseline={version:1,initializedAt:'2026-11-18T08:00:00Z',
  knownAccountIds:['a'.repeat(32)],work:{},enrolledCount:0};
 const later=clone(baseline);
 later.knownAccountIds.push('b'.repeat(32));
 assert.deepEqual(mergeNewPlayerBackfill(baseline,baseline,later),later);
 assert.deepEqual(mergeNewPlayerBackfill(baseline,later,baseline),later);
 assert.deepEqual(mergeNewPlayerBackfill(undefined,baseline,undefined),baseline);
});
test('race/retry idempotency: same scanned delta already safely merged is never written twice',()=>{
 const x=scenario();let a=mergeSnapshots(x.scope,x.base,x.scanned,x.latest);
 const next=SNAP(x.scope,{...x.latest.docs,...a.docs});
 const again=mergeSnapshots(x.scope,x.base,x.scanned,next);
 assert.equal(again.report.appended,0);
 assert.equal(again.report.alreadyPublished,1);
 assert.deepEqual(again.docs['results.json'],a.docs['results.json']);
 assert.deepEqual(again.docs['updates.json'],a.docs['updates.json']);
});
test('same source record added by another bot (different ID) is skipped rather than duplicated',()=>{
 const x=scenario();const concurrent=clone(x.row);concurrent.id='manual-equal';
 x.latest.docs['results.json'].push(concurrent);
 x.latest.docs['updates.json'].entries.unshift(LOG('equal-log',['manual-equal']));
 const out=mergeSnapshots(x.scope,x.base,x.scanned,x.latest);
 assert.equal(out.report.appended,0);
 assert.equal(out.report.alreadyPublished,1);
 assert.equal(out.docs['results.json'].filter(r=>r.date===x.row.date&&r.player===x.row.player).length,1);
 assert.ok(out.docs['updates.json'].entries.every(r=>r.id!=='new-log'));
});
test('same player+window with different verified score is held for review without changing public rank/cash',()=>{
 const x=scenario();const published={...x.row,id:'manual-conflict',rank:17,prize:100};
 x.latest.docs['results.json'].push(published);
 x.latest.docs['updates.json'].entries.unshift(LOG('conflict-log',['manual-conflict']));
 const out=mergeSnapshots(x.scope,x.base,x.scanned,x.latest);
 assert.equal(out.report.appended,0);
 assert.equal(out.report.reviewConflicts,1);
 assert.equal(out.docs['results.json'].find(r=>r.id==='manual-conflict').rank,17);
 assert.equal(out.docs['results.json'].find(r=>r.id==='manual-conflict').prize,100);
 const review=out.docs[x.p+'-review.json'].proposals.find(p=>p.id==='new-scanned');
 assert.ok(review);
 assert.match(review.reviewReason,/競合/);
});
test('manual reviewed ID suppresses stale scanner approval and reopened pending candidate',()=>{
 const x=scenario();
 const out=mergeSnapshots(x.scope,x.base,x.scanned,x.latest,{
  version:1,entries:[{id:'new-scanned',decision:'already-published'},{id:'held-only',decision:'published'}]
 });
 assert.equal(out.report.appended,0);
 assert.equal(out.docs[x.p+'-review.json'].proposals.length,1);
 assert.equal(out.docs[x.p+'-review.json'].proposals[0].id,'another-hold');
});
test('scanner must not mutate or delete baseline public rows or update announcements',()=>{
 const x=scenario();
 x.scanned.docs['results.json'][0].rank=99;
 assert.throws(()=>mergeSnapshots(x.scope,x.base,x.scanned,x.latest),/changed\/deleted existing results/);
 const y=scenario();
 y.scanned.docs['updates.json'].entries.find(x=>x.id==='old-log').title='rewritten cash announcement';
 assert.throws(()=>mergeSnapshots(y.scope,y.base,y.scanned,y.latest),/changed\/deleted existing entries/);
});
test('fail closed if player identity or approval rule source changed on remote during scan',()=>{
 const x=scenario();x.latest.sources['rules']='changed';
 assert.throws(()=>mergeSnapshots(x.scope,x.base,x.scanned,x.latest),/fresh scan required/);
});
test('concurrent checkpoint reset wins over stale scanned progression',()=>{
 const base={nextPage:6,pages:6,complete:false,proposals:[ROW('x')]};
 const scanned={...base,nextPage:7,pages:7,proposals:[ROW('x'),ROW('y')]};
 const latest={nextPage:0,pages:0,complete:false,proposals:[],epicIdsRetained:true};
 const final=mergeCheckpoint(base,scanned,latest,[],'epic/round');
 assert.deepEqual(final,latest);
});
test('new approved rows cannot contain review-only, unverifiable or missing prizes',()=>{
 for(const invalid of [
  {verified:false},{reviewOnly:true},{kind:'参加確認'},{prize:undefined}
 ]){
  const x=scenario();Object.assign(x.scanned.docs['results.json'][1],invalid);
  assert.throws(()=>mergeSnapshots(x.scope,x.base,x.scanned,x.latest),/unverified publication/);
 }
});
test('roster and regional window identity never mistake distinct finals for the same row',()=>{
 const one=ROW('a');
 assert.equal(logicalKey(one),logicalKey({...one,id:'b'}));
 assert.notEqual(logicalKey(one),logicalKey({...one,region:'EU'}));
 assert.notEqual(logicalKey(one),logicalKey({...one,round:'Event 4 · Round 2 / 賞金決勝',source:'https://foo.test'}));
});

test('source fingerprint check detects newly registered player identities and rule changes',()=>{
 const original={'players.json':'a','tournament-rules.json':'b'};
 assert.deepEqual(changedSources(original,{...original}),[]);
 assert.deepEqual(changedSources(original,{...original,'players.json':'new'}),['players.json']);
 assert.deepEqual(changedSources(original,{'players.json':'new','extra.cjs':'c'}),['extra.cjs','players.json','tournament-rules.json']);
 assert.throws(()=>changedSources(null,original),/invalid approval source fingerprints/);
});
test('history and recent workflows refresh and rescan after identity change without bypassing the safety guard',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const root=path.resolve(__dirname,'../.github/workflows');
 for(const [name,scope,command] of [
  ['history-sync.yml','history','node scripts/osirion-sync.cjs --history'],
  ['auto-sync.yml','auto','node scripts/osirion-sync.cjs']
 ]){
  const workflow=fs.readFileSync(path.join(root,name),'utf8');
  assert.ok(workflow.includes('check-sources '+scope),name+' checks approval input before merge');
  assert.ok(workflow.includes(command),name+' rescans using current identities');
  assert.match(workflow,/npm run validate/,name);
  assert.match(workflow,/fresh_source_retries/,name);
  assert.match(workflow,/git reset --hard origin\/main/,name);
  assert.ok(workflow.includes('merge '+scope),name+' retains fail-closed merge');
 }
});

// Regression: a rule-backed out-of-cutoff Round1 participant must survive
// safe concurrent merge, but false participation and prizes must not.
test('historical merge re-verifies official zero-cash Victory Cup participation',()=>{
 const {decide}=require('../scripts/verified-history-approval.cjs');
 const x=scenario('history');
 const win={key:'epicgames_S42_ReloadReloadSoloVictoryCup_ME/S42_ReloadSoloVictoryCup_Event5_Round1_ME',
  eventId:'S42_ReloadReloadSoloVictoryCup',windowId:'S42_ReloadSoloVictoryCup_Event5_Round1_ME',
  region:'ME',dateJst:'2026-10-24',seasonId:'S42',tournamentId:'ch7s4-solo-reload-victory-cup',
  kind:'予選',round:'Event 5 · Round 1 / 予選',series:'victory-cup'};
 const original={id:'auto-s42-1029384756ab',date:win.dateJst,region:win.region,
  seasonId:win.seasonId,tournamentId:win.tournamentId,event:'Solo Reload Victory Cup',
  round:win.round,kind:'予選',player:'A',rank:6130,points:120,kills:4,vrs:0,
  matches:7,prize:0,verified:true,
  source:'https://www.fortnite.com/competitive/events/'+win.eventId+'/?region='+win.region+'&round='+win.windowId};
 const cp={complete:true,rankingOrderValid:true,proposals:[original]};
 const approvalData={players:{candidates:[{name:'A'}]},
  tournaments:{catalog:[{id:win.tournamentId,seasonId:'S42',team:'solo',series:'victory-cup',
   name:'Solo Reload Victory Cup',sourceEventIds:[win.eventId]}]}};
 const choice=decide(original,win,cp,{...approvalData,results:x.base.docs['results.json']});
 assert.equal(choice.approved,true,choice.reason);
 assert.equal(choice.record.kind,'参加確認');
 x.scanned.docs['results.json'].push(choice.record);
 x.scanned.docs['updates.json'].entries[0].recordIds.push(original.id);
 x.scanned.docs['history-sync-scan.json'].windows[win.key]=cp;
 const ledger={version:1,entries:[]};
 const merged=mergeSnapshots('history',x.base,x.scanned,x.latest,ledger,approvalData);
 assert.equal(merged.report.appended,2);
 assert.equal(merged.docs['results.json'].find(r=>r.id===original.id).prize,0);
 const missing=clone(x.scanned);
 delete missing.docs['history-sync-scan.json'].windows[win.key];
 assert.throws(()=>mergeSnapshots('history',x.base,missing,x.latest,ledger,approvalData),/unverified publication/);
 for(const changed of [{rank:6129},{prize:100},{reviewOnly:true},{verified:false}]){
  const altered=clone(x.scanned);
  Object.assign(altered.docs['results.json'].at(-1),changed);
  assert.throws(()=>mergeSnapshots('history',x.base,altered,x.latest,ledger,approvalData),/unverified publication/);
 }
 const y=scenario('auto');
 y.scanned.docs['results.json'].push(choice.record);
 y.scanned.docs['updates.json'].entries[0].recordIds.push(original.id);
 assert.throws(()=>mergeSnapshots('auto',y.base,y.scanned,y.latest,ledger,approvalData),/unverified publication/);
});

test('discovery report freshness survives later manual status updates and old scanner retries',()=>{
 const x=scenario('history'),file=x.p+'-status.json';
 const discovery=(observedAt,eventId)=>({version:1,provider:'osirion',scope:'history',observedAt,totalEvents:1,entries:[{eventId}],automaticPublicationAuthorized:false});
 const older=discovery('2026-11-07T10:00:00Z','S43_OlderCup'),newer=discovery('2026-11-07T11:00:00Z','S43_NewerCup');
 x.scanned.docs[file].unmappedDiscovery=newer;x.latest.docs[file].unmappedDiscovery=older;
 x.latest.docs[file].checkedAt='2026-11-07T12:00:00Z';
 assert.deepEqual(mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[file].unmappedDiscovery,newer);
 x.scanned.docs[file].unmappedDiscovery=older;x.latest.docs[file].unmappedDiscovery=newer;
 assert.deepEqual(mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[file].unmappedDiscovery,newer);
});

test('reason-only updates replay only over untouched remote pending candidates',()=>{
 const x=scenario('history'),file=x.p+'-review.json';
 const row={id:'pending-reason',rank:5,reviewReason:'old'};
 x.base.docs[file].proposals=[row];
 x.latest.docs[file].proposals=[{...row}];
 x.scanned.docs[file].proposals=[{...row,reviewReason:'correct route'}];
 assert.equal(mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[file].proposals[0].reviewReason,'correct route');
 x.latest.docs[file].proposals[0].reviewReason='manual reason';
 assert.equal(mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[file].proposals[0].reviewReason,'manual reason');
 x.latest.docs[file].proposals=[{...row}];x.scanned.docs[file].proposals[0].rank=6;
 assert.equal(mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[file].proposals[0].rank,5);
});

test('automation metrics distinguish old backlog, new discoveries, concurrent manual actions and retries',()=>{
 for(const scope of PREFIXES){
  const x=scenario(scope),q=x.p+'-review.json',s=x.p+'-status.json';
  const old={...x.row,reviewReason:'順位表不足'},stale=ROW('already');
  const manual={...ROW('manual-held'),date:'2026-11-10'};
  x.base.docs[q].proposals=[old,stale,manual];
  x.latest.docs[q].proposals.push(old,stale,manual);
  const a=mergeSnapshots(scope,x.base,x.scanned,x.latest,{version:1,entries:[{id:manual.id,decision:'published'}]});
  const m=a.docs[s].automationMetrics, v=m.latest;
  assert.equal(v.pendingAtStart,3);assert.equal(v.oldPublished,1);
  assert.equal(v.oldDuplicateResolved,1);assert.equal(v.oldOtherRemoved,1);
  assert.equal(v.newCandidates,1);assert.equal(v.newPublished,0);
  assert.equal(v.autoResolutionRate,66.67);assert.equal(v.autoPublicationRate,25);
  assert.equal(v.concurrentPublishedOrReviewed,1);assert.equal(v.pendingAtEnd,2);
  assert.equal(m.rolling.last7Runs.autoResolutionRate,66.67);
  const replay=mergeSnapshots(scope,x.base,x.scanned,SNAP(scope,clone(a.docs)),{version:1,entries:[{id:manual.id,decision:'published'}]});
  assert.deepEqual(replay.docs[s].automationMetrics,m);
 }
});
test('automation metrics exclude unproven duplicates, skip stale no-op runs and return null for zero denominators',()=>{
 const {measure,exactPublished,aggregate}=require('../scripts/automation-metrics.cjs');
 const x=scenario(),q=x.p+'-review.json',s=x.p+'-status.json';
 assert.equal(exactPublished({...ROW('already'),prize:null},ROW('already')),false);
 assert.equal(exactPublished({...ROW('already'),rank:1},ROW('already')),false);
 const a=mergeSnapshots(x.scope,x.base,x.scanned,x.latest);
 assert.equal(a.docs[s].automationMetrics.latest.autoResolutionRate,null);
 assert.equal(a.docs[s].automationMetrics.latest.newCandidatePublicationRate,50);
 const latest=SNAP(x.scope,clone(a.docs));
 const skipped=mergeSnapshots(x.scope,latest,clone(latest),latest);
 assert.deepEqual(skipped.docs[s].automationMetrics,a.docs[s].automationMetrics);
 const empty=aggregate([]);
 assert.equal(empty.autoResolutionRate,null);assert.equal(empty.autoPublicationRate,null);
});
test('saved-only recheck is measured without inheriting old provider traffic',()=>{
 const x=scenario(),q=x.p+'-review.json',s=x.p+'-status.json',k=x.p+'-scan.json';
 x.base.docs[q].proposals=[x.row];x.latest.docs[q].proposals.push(x.row);
 x.scanned.docs[k]=clone(x.base.docs[k]);
 x.scanned.docs[s].savedRecheck={checkedAt:'2026-11-07T11:00:00Z',checked:1,reasonUpdates:0,heldEvidence:0};
 x.scanned.docs[s].scannedPages=48;x.scanned.docs[s].providerTraffic={requests:99};
 const v=mergeSnapshots(x.scope,x.base,x.scanned,x.latest).docs[s].automationMetrics.latest;
 assert.equal(v.mode,'saved-recheck');assert.equal(v.oldPublished,1);assert.equal(v.providerRequests,null);
 assert.equal(v.scannedPages,null);assert.equal(v.savedRecheck.checked,1);
});

test('invalid optional history yield does not discard verified scan additions or checkpoints',()=>{
 const x=scenario('history'),s='history-sync-status.json',k='history-sync-scan.json';
 const prior={version:1,scope:'regular-history-leaderboards',runs:[]};
 x.latest.docs[s].historyYield=prior;
 x.scanned.docs[s].historyYieldObservation={measuredAt:x.scanned.docs[k].checkedAt,windows:[{
  key:'e/w',tournamentId:'s43-solo-vc',region:'NAC',series:'victory-cup',seasonId:'S43',attempted:1,scanned:1,candidateIds:['missing']
 }]};
 const out=mergeSnapshots('history',x.base,x.scanned,x.latest);
 assert.equal(out.report.appended,1);
 assert.deepEqual(out.docs['results.json'].at(-1),x.row);
 assert.equal(out.docs[k].windows['e/w'].nextPage,2);
 assert.deepEqual(out.docs[s].historyYield,prior);
 assert.equal(out.docs[s].historyYieldHealth.state,'degraded');
 assert.match(out.docs[s].historyYieldHealth.message,/outside checkpoint/);
 assert.equal(out.docs[s].historyYieldObservation,undefined);
 // Mandatory source guard must still reject a changed approval input.
 const bad=clone(x.scanned);bad.sources.rules='changed';
 assert.throws(()=>mergeSnapshots('history',x.base,bad,x.latest));
 // A subsequent actual valid observation clears the advisory error.
 const next=clone(x.scanned),latest=clone(x.latest);
 latest.docs[s].historyYieldHealth=out.docs[s].historyYieldHealth;
 next.docs[s].historyYieldObservation.windows[0].candidateIds=[];
 const recovered=mergeSnapshots('history',x.base,next,latest);
 assert.equal(recovered.docs[s].historyYieldHealth.state,'ok');
});

test('historical S30 NAC attendance replays the archived end time without trusting scan timestamps',()=>{
 const {decide}=require('../scripts/verified-history-approval.cjs');
 const {verifiedHistoryAttendance}=require('../scripts/safe-sync-merge.cjs');
 const x=scenario('history');
 const eventId='S30_SoloZBVictoryCashCup',windowId=eventId+'_Event4Round1_NAC';
 const key='epicgames_'+eventId+'_NAC/'+windowId;
 const win={key,eventId,windowId,region:'NAC',dateJst:'2024-06-25',seasonId:'S30',
  tournamentId:'ch5s3-zb-solo-victory',kind:'予選',round:'Event 4 · Round 1 / 予選',
  series:'victory-cup',end:Date.parse('2024-06-25T02:00:00Z')};
 const epicAccountId='a'.repeat(32);
 const id='auto-s30-'+require('node:crypto').createHash('sha256')
  .update(JSON.stringify([eventId+'/'+windowId,[epicAccountId]])).digest('hex').slice(0,12);
 const row={id,date:win.dateJst,region:win.region,seasonId:'S30',tournamentId:win.tournamentId,
  event:'ZB Solo Victory Cup',round:win.round,kind:win.kind,player:'A',rank:5001,points:50,
  kills:4,vrs:0,matches:7,prize:0,verified:true,teamAccountIds:[epicAccountId],
  source:'https://www.fortnite.com/competitive/events/'+eventId+'/?region=NAC&round='+windowId};
 const cp={complete:false,rankingOrderValid:true,pages:51,nextPage:51,totalPages:60,
  lastSeenRank:5100,lastSuccessAt:'2024-06-25T06:00:00Z',proposals:[row]};
 x.scanned.docs['history-sync-scan.json'].windows[key]=cp;
 const data={players:{candidates:[{name:'A'}]},verifiedAccounts:[{player:'A',confirmed:true,epicAccountId}],
  tournaments:{catalog:[{id:win.tournamentId,seasonId:'S30',team:'solo',series:'victory-cup',
   name:row.event,sourceEventIds:[eventId]}]},results:x.base.docs['results.json']};
 const choice=decide(row,win,cp,data);
 assert.equal(choice.approved,true,choice.reason);
 assert.equal(choice.record.kind,'参加確認');
 assert.equal(choice.record.prize,0);
 const replay=(d=data)=>verifiedHistoryAttendance(choice.record,x.scanned,x.base,d);
 assert.equal(replay(),true);
 assert.equal(replay({...data,verifiedAccounts:[]}),false);
 cp.lastSuccessAt='2024-06-25T05:59:59Z';
 cp.end=0;
 assert.equal(replay(),false);
});
