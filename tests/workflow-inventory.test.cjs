'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../.github/workflows');
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const names=fs.readdirSync(dir).filter(name=>/\.ya?ml$/.test(name)).sort();
const scheduled={
 'auto-sync.yml':"17 0,4,8,12,16,20 * * *",
 'history-sync.yml':"41 1,5,9,13,17,21 * * *",
 'participation-sync.yml':"53 2,8,14,20 * * *",
 'calendar-history.yml':"29 2 * * *"
};
const permitted=[
 'auto-sync.yml','history-sync.yml','participation-sync.yml','calendar-history.yml',
 'review-timing.yml','nightly-full-tests.yml',
 'reviewed-candidate-publication.yml','published-attendance-recheck.yml','tests.yml','build-season-data.yml','safe-sync-merge-tests.yml',
 'focused-failure-recheck.yml',
 'scan-coverage-tests.yml','calendar.yml','special-achievements.yml',
 'player-lookup.yml','player-names.yml','tournament-entry.yml','tournament-rules-check.yml','unreal-auto-check.yml','osirion-probe.yml','live-tracker-probe.yml','live-tracker-sync.yml','auto-update-launch-watchdog.yml','independent-operations-monitor.yml'
].sort();
test('Actions are consolidated to approved reusable workflows, with no one-off publisher',()=>{
 assert.deepEqual(names,permitted);
 for(const name of names){
  const workflow=read(name);
  assert.match(workflow,/^name:\s*\S+/m,name);
  assert.match(workflow,/^permissions:\s*$/m,name);
 }
});
test('critical scheduled scanners preserve their cadence and secure concurrency',()=>{
 for(const [name,cron] of Object.entries(scheduled)){
  const text=read(name);
  assert.ok(text.includes("cron: '"+cron+"'"),name+': original schedule must remain unchanged');
  assert.match(text,/cancel-in-progress:\s*false/,name);
  assert.match(text,/contents:\s*write/,name);
 }
});
test('unreviewed corrections cannot be replayed from old Actions menus',()=>{
 assert.ok(names.every(name=>!/manual-review-|manual-history-approval|publish-reviewed-|correct-20\d{6}|fix-unreal-oce|repair-session-dates|manual-unreal/.test(name)));
 const entry=read('reviewed-candidate-publication.yml');
 assert.match(entry,/preview_only:/);
 assert.match(entry,/NOT_CONFIRMED/);
 assert.match(entry,/CONFIRM/);
 assert.match(entry,/gh pr create/);
 assert.doesNotMatch(entry,/git push origin HEAD:main/);
});
test('full suite and focused safety checks remain registered',()=>{
 const main=read('tests.yml');
 assert.match(main,/npm run validate/);
 assert.match(main,/npm run test:unit/);
 assert.match(main,/npm run test:e2e/);
 assert.match(read('scan-coverage-tests.yml'),/tests\/scan-coverage\.test\.cjs/);
 assert.match(read('safe-sync-merge-tests.yml'),/tests\/safe-sync-merge\.test\.cjs/);
});

test('parallel checks keep the original required status fail-closed',()=>{
 const main=read('tests.yml');
 const block=name=>{
  const marker='\n  '+name+':\n';
  const start=main.indexOf(marker);
  assert.ok(start>=0,'missing job: '+name);
  const rest=main.slice(start+marker.length);
  const next=rest.search(/\n  [a-z][a-z0-9_-]*:\n/);
  return next<0?rest:rest.slice(0,next);
 };
 const unit=block('unit'),browser=block('browser'),gate=block('test');
 assert.match(unit,/run: npm run validate/);
 assert.match(unit,/run: npm run test:unit/);
 assert.match(browser,/run: npm run test:e2e/);
 assert.match(browser,/npx playwright install --with-deps chromium/);
 assert.match(browser,/if: always\(\)/);
 assert.match(browser,/name: site-test-report/);
 assert.match(gate,/name: JSON検証・単体テスト・PCスマホ回帰テスト/);
 assert.match(gate,/needs: \[classify, unit, browser, browser-focused, smoke, preflight\]/);
 assert.match(gate,/run: node scripts\/ci-required-gate\.cjs/);
 const classify=block('classify'),smoke=block('smoke');
 assert.match(classify,/fetch-depth: 0/);
 assert.match(classify,/git show/);
 assert.match(browser,/if: needs\.classify\.outputs\.mode == 'full'/);
 assert.match(smoke,/if: needs\.classify\.outputs\.mode == 'data'/);
 assert.match(smoke,/npm run test:e2e -- tests\/ci-data-smoke\.spec\.cjs/);
 assert.match(gate,/if: \$\{\{ always\(\) \}\}/);
 assert.match(gate,/UNIT_RESULT: \$\{\{ needs\.unit\.result \}\}/);
 assert.match(gate,/BROWSER_RESULT: \$\{\{ needs\.browser\.result \}\}/);
 assert.match(gate,/SCOPE_RESULT:/);
 assert.match(gate,/SMOKE_RESULT:/);
 assert.doesNotMatch(unit,/needs: \[browser\]/);
 assert.doesNotMatch(browser,/needs: \[unit\]/);
});

test('browser suite retains both device projects, bounded concurrency, retries and failure evidence',()=>{
 const config=fs.readFileSync(path.resolve(__dirname,'../playwright.config.cjs'),'utf8');
 assert.match(config,/workers:\s*2/);
 assert.match(config,/retries:\s*process\.env\.CI\s*\?\s*1\s*:\s*0/);
 assert.match(config,/name:\s*'PC'/);
 assert.match(config,/name:\s*'スマホ'/);
 assert.match(config,/trace:\s*'retain-on-failure'/);
 assert.match(config,/screenshot:\s*'only-on-failure'/);
 assert.match(config,/testMatch:\s*'\*\*\/\*\.spec\.cjs'/);
});


test('focused failure rechecks stay diagnostics; changed PRs keep the same strict required gate',()=>{
 const focused=read('focused-failure-recheck.yml'),main=read('tests.yml');
 assert.match(focused,/workflow_dispatch:/);
 assert.match(focused,/name: Failed tests only \(NOT full-suite approval\)/);
 assert.doesNotMatch(focused,/^  push:|^  pull_request:/m);
 assert.match(focused,/npm run test:failed:unit/);
 assert.match(focused,/npm run test:failed:e2e/);
 assert.match(main,/unit-failure-report/);
 assert.match(main,/test-results\/last-run.json/);
 assert.match(main,/needs: \[classify, unit, browser, browser-focused, smoke, preflight\]/);
 assert.match(main,/if: \$\{\{ always\(\) \}\}/);
});

test('records-only CI keeps semantic safety, generated-index checks and PC/mobile smoke',()=>{
 const main=read('tests.yml');
 assert.match(main,/PUSH_BEFORE_SHA:/);
 assert.match(main,/PUSH_AFTER_SHA:/);
 assert.match(main,/GITHUB_REF.*refs\/heads\/main/);
 assert.match(main,/git show "\$BASE_SHA:scripts\/ci-change-scope\.cjs"/);
 assert.match(main,/node scripts\/build-season-data\.cjs --check/);
 assert.match(main,/node scripts\/build-candidate-triage\.cjs --check/);
 assert.match(main,/tests\/source-results-store\.test\.cjs/);
 assert.match(main,/tests\/source-results-split\.test\.cjs/);
 assert.match(main,/tests\/candidate-triage\.test\.cjs/);
 assert.match(main,/npm run validate/);
 assert.match(main,/if: needs\.classify\.outputs\.mode == 'data'/);
 assert.match(main,/if: needs\.classify\.outputs\.mode == 'full'/);
 assert.match(main,/npm run test:e2e -- tests\/ci-data-smoke\.spec\.cjs/);
 assert.match(main,/run: node scripts\/ci-required-gate\.cjs/);
 const approval=read('reviewed-candidate-publication.yml');
 assert.match(approval,/npm run validate/);
 assert.match(approval,/node scripts\/build-season-data\.cjs --check/);
 assert.match(approval,/node scripts\/build-candidate-triage\.cjs --check/);
 assert.match(approval,/tests\/data-validation\.test\.cjs/);
 assert.doesNotMatch(approval,/npm run test:e2e/);
 assert.match(approval,/gh pr create/);
});

test('第2弾レビュー入口は従来の個別承認を残して安全な一括照合・監査を追加',()=>{
 const entry=read('reviewed-candidate-publication.yml');
 assert.match(entry,/batch-safe/);
 assert.match(entry,/manual-ids/);
 assert.match(entry,/batch_limit:/);
 assert.match(entry,/node scripts\/review-batch\.cjs/);
 assert.match(entry,/node scripts\/manual-approval\.cjs/);
 assert.match(entry,/NOT_CONFIRMED/);
 assert.match(entry,/CONFIRM/);
 assert.match(entry,/git add -A source-results season-data review-reports/);
 assert.match(entry,/gh pr create/);
 assert.doesNotMatch(entry,/git push origin HEAD:main/);
 assert.doesNotMatch(entry,/npm run test:e2e/);
 const timing=read('review-timing.yml');
 assert.match(timing,/workflow_run:/);
 assert.match(timing,/Data and site tests/);
 assert.match(timing,/pages build and deployment/);
 assert.match(timing,/ref: main/);
 assert.match(timing,/permissions:\s*\n\s*actions: read\s*\n\s*contents: read/);
 assert.match(timing,/node scripts\/review-timing\.cjs/);
 assert.doesNotMatch(timing,/contents: write/);
});

test('第3弾はワークフロー数を増やさず依頼ブランチを安全に受け付ける',()=>{
 const entry=read('reviewed-candidate-publication.yml');
 assert.match(entry,/ops\/review-request\/\*\*/);
 assert.match(entry,/review-requests\/launch\.json/);
 assert.match(entry,/ref: main/);
 assert.match(entry,/node scripts\/review-request\.cjs/);
 assert.match(entry,/node scripts\/review-batch\.cjs/);
 assert.match(entry,/actions: write/);
 assert.match(entry,/gh pr create/);
 assert.match(entry,/gh workflow run tests\.yml/);
 assert.match(entry,/review_base_sha=\$AOT_REQUEST_BASE/);
 assert.match(entry,/git diff --cached --check/);
 assert.match(entry,/No new evidence-backed results/);
 assert.doesNotMatch(entry,/git push origin HEAD:main/);
 const tests=read('tests.yml');
 assert.match(tests,/DISPATCH_BASE_SHA:/);
 assert.match(tests,/review_base_sha:/);
 assert.match(tests,/git merge-base --is-ancestor "\$BASE_SHA" refs\/remotes\/origin\/main/);
 assert.match(tests,/git show "\$BASE_SHA:scripts\/ci-change-scope\.cjs"/);
 assert.match(tests,/npm run test:e2e -- tests\/ci-data-smoke\.spec\.cjs/);
});

test('03:00 JST nightly full suite is scheduled daily and creates deduplicated incident issue',()=>{
 const nightly=read('nightly-full-tests.yml');
 assert.match(nightly,/cron: '0 18 \* \* \*'/);
 assert.match(nightly,/workflow_dispatch:/);
 assert.match(nightly,/npm run test:unit/);
 assert.match(nightly,/npm run validate/);
 assert.match(nightly,/node scripts\/build-season-data.cjs --check/);
 assert.match(nightly,/node scripts\/run-historical-dry-runs.cjs/);
 assert.match(nightly,/npm run test:e2e -- --shard=/);
 assert.match(nightly,/name: 夜間・全PCスマホ画面テスト/);
 assert.match(nightly,/issues: write/);
 assert.match(nightly,/gh issue list/);
 assert.match(nightly,/gh issue create/);
 assert.match(nightly,/gh issue comment/);
 assert.doesNotMatch(nightly,/git push|--force/);
 const main=read('tests.yml');
 assert.match(main,/name: 変更画面だけPC・スマホテスト/);
 assert.match(main,/FOCUSED_UNIT_FILES:/);
 assert.match(main,/FOCUSED_BROWSER_FILES:/);
 assert.match(main,/FOCUSED_PUBLISHER_FILES:/);
 assert.match(main,/FOCUSED_BROWSER_RESULT:/);
 assert.match(main,/run: node scripts\/ci-focused-tests.cjs/);
});

test('published attendance recheck is a reusable offline preview with explicitly confirmed data PRs',()=>{
 const workflow=read('published-attendance-recheck.yml');
 const preview=workflow.slice(workflow.indexOf('  preview:\n'),workflow.indexOf('  prepare:\n'));
 const prepare=workflow.slice(workflow.indexOf('  prepare:\n'));
 assert.ok(preview.length>0&&prepare.length>0);
 assert.match(workflow,/^permissions:\s*\n  contents: read/m);
 const group=read('auto-sync.yml').match(/^\s*group: (\S+)/m)?.[1];
 assert.equal(group,'aot-provider-results-main');
 assert.ok(workflow.includes("group: ${{ (github.event_name == 'push' || (github.event_name == 'workflow_dispatch' && !inputs.preview_only)) && '"+group+"' || format('aot-attendance-preview-{0}', github.ref) }}"));
 assert.match(workflow,/^  queue: max$/m);
 assert.match(workflow,/cancel-in-progress: false/);
 assert.match(workflow,/preview_only:[\s\S]*?default: true/);
 assert.doesNotMatch(workflow,/^  schedule:/m);
 // The direct-operation route is deliberately limited to a single request file.
 const push=workflow.slice(workflow.indexOf('  push:\n'),workflow.indexOf('  pull_request:\n'));
 assert.equal(push,"  push:\n    branches:\n      - 'ops/attendance-recheck/**'\n    paths:\n      - 'review-requests/attendance-recheck.json'\n");
 assert.match(prepare,/github.event_name == 'push' && !github.event.deleted/);
 assert.match(prepare,/git show "\$REQUEST_SHA:review-requests\/attendance-recheck\.json"/);
 assert.match(prepare,/node scripts\/published-attendance-request\.cjs/);
 assert.ok(prepare.indexOf('node scripts/published-attendance-request.cjs')<prepare.indexOf('published-attendance-phase5.cjs --apply'));
 assert.match(prepare,/test "\$\(cat \.phase5-base\)" = "\$AOT_ATTENDANCE_REQUEST_BASE"/);
 assert.match(prepare,/steps\.correction\.outputs\.has_changes == 'true'/);
 assert.match(preview,/github.event_name == 'pull_request' \|\| inputs.preview_only/);
 assert.match(preview,/persist-credentials: false/);
 assert.match(preview,/published-attendance-phase5\.cjs --dry-run/);
 assert.doesNotMatch(preview,/contents: write|--apply|git push|gh pr create/);
 assert.match(prepare,/github.event_name == 'workflow_dispatch' && !inputs.preview_only/);
 assert.match(prepare,/test "\$GITHUB_REF" = refs\/heads\/main/);
 assert.match(prepare,/test "\$CONFIRMATION" = CONFIRM/);
 assert.match(prepare,/ref: main/);
 assert.match(prepare,/published-attendance-phase5\.cjs --apply/);
 assert.match(prepare,/npm run validate/);
 assert.match(prepare,/git diff --cached --check/);
 assert.match(prepare,/test "\$\(git rev-parse origin\/main\)" = "\$BASE"/);
 assert.match(prepare,/gh pr create --base main/);
 assert.match(prepare,/gh workflow run tests\.yml/);
 assert.doesNotMatch(prepare,/gh pr merge|git push origin HEAD:main|git push origin main/);
});

test('live tracker measurement is explicitly approved, manual-only and read-only',()=>{
 const workflow=read('live-tracker-probe.yml');
 assert.match(workflow,/^on:\s*\n  workflow_dispatch:/m);
 assert.doesNotMatch(workflow,/^  (?:push|pull_request|schedule|workflow_run):/m);
 assert.match(workflow,/^permissions:\s*\n  contents: read/m);
 assert.doesNotMatch(workflow,/:\s*write\b|git push|gh pr create/);
 assert.match(workflow,/if: github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow,/ref: main/);
 assert.match(workflow,/persist-credentials: false/);
 assert.match(workflow,/cancel-in-progress: false/);
 for(const name of ['auto-sync.yml','history-sync.yml','participation-sync.yml']){
  const group=read(name).match(/^\s*group: (\S+)/m)?.[1];
  assert.equal(group,'aot-provider-results-main');
  assert.ok(workflow.includes('group: '+group));
 }
 assert.match(workflow,/node --test tests\/live-tracker-probe\.test\.cjs/);
 assert.match(workflow,/node scripts\/live-tracker-probe\.cjs/);
});

test('live refresh shares provider queue and publishes only the provisional snapshot',()=>{
 const w=read('live-tracker-sync.yml');
 assert.match(w,/^on:\s*\n  workflow_dispatch:/m);
 assert.doesNotMatch(w,/^  (?:schedule|push|workflow_run|pull_request):/m);
 assert.match(w,/confirm_manual:/);
 assert.match(w,/inputs\.confirm_manual == true/);
 assert.match(w,/github\.actor == github\.repository_owner/);
 assert.match(w,/github\.triggering_actor == github\.repository_owner/);
 assert.match(w,/github\.event_name == 'workflow_dispatch'/);
 assert.match(w,/node scripts\/live-tracker-sync\.cjs --check-due/);
 assert.match(w,/if: steps\.due\.outputs\.due == 'true'/);
 assert.match(w,/group: aot-provider-results-main/);
 assert.match(w,/cancel-in-progress: false/);
 assert.match(w,/github\.ref == 'refs\/heads\/main'/);
 assert.match(w,/node --test tests\/live-tracker-sync\.test\.cjs/);
 assert.match(w,/git add -- live-snapshot\.json/);
 assert.match(w,/git diff --cached --name-only/);
 assert.doesNotMatch(w,/git add -A|git add[^\n]*source-results|git push [^\n]*--force|--apply/);
});


test('independent operations monitor is hourly and isolates PR tests from issue-writing main jobs',()=>{
 const w=read('independent-operations-monitor.yml');
 assert.match(w,/^on:\s*\n  schedule:\s*\n    - cron: '31 \* \* \* \*'/m);
 assert.match(w,/^  workflow_dispatch:/m);
 assert.match(w,/^  pull_request:/m);
 assert.doesNotMatch(w,/^  (?:push|workflow_run|pull_request_target):/m);
 assert.match(w,/^permissions:\s*\n  contents: read\nconcurrency:/m);
 assert.match(w,/cancel-in-progress: false/);
 const start=w.indexOf('\n  test:\n'),monitorStart=w.indexOf('\n  monitor:\n');
 assert.ok(start>=0&&monitorStart>start);
 const checks=w.slice(start,monitorStart),monitor=w.slice(monitorStart);
 assert.match(checks,/node --test tests\/independent-operations-monitor\.test\.cjs/);
 assert.match(checks,/persist-credentials: false/);
 assert.doesNotMatch(checks,/\bwrite\b|GH_TOKEN|github\.token|run: node scripts\/independent-operations-monitor\.cjs/);
 assert.match(monitor,/needs: test/);
 assert.match(monitor,/if: github\.repository == 'takezion62-hash\/asia-on-tour' && github\.ref == 'refs\/heads\/main' && \(github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'\)/);
 assert.match(monitor,/permissions:\s*\n\s*contents: read\s*\n\s*actions: read\s*\n\s*issues: write/);
 assert.match(monitor,/ref: main/);
 assert.match(monitor,/persist-credentials: false/);
 assert.match(monitor,/timeout-minutes: 4/);
 assert.match(monitor,/run: node scripts\/independent-operations-monitor\.cjs/);
 assert.doesNotMatch(w,/contents: write|actions: write|pull-requests: write|git push|gh pr merge|gh workflow run/);
});

test('tournament registration is owner-only and requires confirmation and successful CI',()=>{
 const workflow=read('tournament-entry.yml');
 for(const guard of ["github.ref == 'refs/heads/main'",'github.actor == github.repository_owner','github.triggering_actor == github.repository_owner','default: false','if: inputs.reviewed','gh pr create','gh workflow run tests.yml','test "$state" = success','--match-head-commit "$head"']){
  assert.ok(workflow.includes(guard),guard);
 }
 assert.ok(workflow.indexOf('test "$state" = success')<workflow.indexOf('gh pr merge'));
 assert.doesNotMatch(workflow,/git push .*:main|--admin|--force/);
});

test('name management has independent opt-in, review and CI gates',()=>{
 const y=read('player-names.yml');
 for(const item of ['github.actor == github.repository_owner','github.triggering_actor == github.repository_owner','default: false','node scripts/manage-names.cjs','git add players.json','test "$state" = success','--match-head-commit "$head"'])assert.ok(y.includes(item),item);
 assert.doesNotMatch(y,/--force|--admin|:main\s/);
});

test('player lookup is a manual, owner-only, read-only report for one player',()=>{
 const lookup=read('player-lookup.yml');
 assert.match(lookup,/^  workflow_dispatch:/m);
 assert.doesNotMatch(lookup,/^  (schedule|push|pull_request|workflow_run|workflow_call):|: write|git push|gh pr/m);
 assert.match(lookup,/^permissions:\n  contents: read\n/m);
 assert.match(lookup,/github\.ref == 'refs\/heads\/main'/);
 for(const actor of ['actor','triggering_actor'])assert.ok(lookup.includes('github.'+actor+' == github.repository_owner'));
 assert.match(lookup,/default: local/);
 assert.match(lookup,/persist-credentials: false/);
 assert.match(lookup,/if: inputs\.mode == 'clutch'\n        env:\n          CLUTCH_API_KEY:/);
 assert.equal(lookup.match(/secrets\./g)?.length,1);
 assert.equal(lookup.match(/run: node scripts\/player-lookup\.cjs$/gm)?.length,2);
 assert.doesNotMatch(lookup,/run:.*inputs\./);
 assert.match(lookup,/retention-days: 7/);
});
