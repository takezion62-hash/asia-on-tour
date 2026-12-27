const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const workflow=fs.readFileSync(path.resolve(__dirname,'../.github/workflows/player-names.yml'),'utf8');
const block=part=>part.split('        run: |\n')[1].trimEnd().split('\n').map(l=>l.slice(10)).join('\n');
const prepare=block(workflow.split('        id: prepare')[1].split('\n  release:')[0]);
const publish=block(workflow.split('      - name: Publish only the checked revision')[1]);
const mocks=`
git(){
 case "$1" in
  diff) if [[ $2 == --quiet ]]; then [[ $MODE == unchanged ]]; else echo players.json; fi ;;
  rev-parse) if [[ $2 == HEAD^ ]]; then echo base; else echo checked; fi ;;
  push) [[ $3 == HEAD:refs/heads/player-names/42-2 ]] || exit 92 ;;
 esac
}
sleep(){ :; }
node(){ [[ $MODE != delayed || \${2:-} != --live ]]; }
gh(){
 case "$1 $2" in
  'auth setup-git') : ;;
  'workflow run') echo DISPATCH ;;
  'pr create')
    case "$MODE" in
     auto) echo https://github.com/example/project/pull/1 ;;
     error) echo offline >&2; return 1 ;;
     *) echo 'GraphQL: GitHub Actions is not permitted to create or approve pull requests (createPullRequest)' >&2; return 1 ;;
    esac ;;
  'pr list')
    [[ $* == *'--base main --head player-names/42-2'* && $* == *'headRefOid == "checked"'* && $* == *'isCrossRepository == false'* ]] || exit 93
    if [[ $MODE != timeout ]]; then echo https://github.com/example/project/pull/2; fi ;;
  'run list')
    [[ $* == *'--commit checked'* ]] || exit 94
    if [[ $MODE == auto ]]; then [[ $* == *'--event workflow_dispatch'* ]] || exit 95; else [[ $* == *'--event pull_request'* ]] || exit 96; fi
    case "$MODE" in failed) echo failure ;; pending) : ;; *) echo success ;; esac ;;
  'pr view') if [[ $MODE == changed ]]; then echo main:other:OPEN; else echo main:checked:OPEN; fi ;;
  api*) if [[ $MODE == stale ]]; then echo moved; else echo base; fi ;;
  'pr merge') if [[ $MODE == blocked ]]; then return 1; fi; echo "MERGED $*" ;;
  *) exit 91 ;;
 esac
}
`;
for(const mode of ['manual','auto','timeout','error','failed','pending','unchanged','stale','changed','blocked','delayed']){
 test('name publication / '+mode,()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'name-pr-'));
  try{
   const summary=path.join(dir,'summary'),out=path.join(dir,'out');
   const run=(script,env={})=>spawnSync('bash',['-c',mocks+script],{cwd:dir,encoding:'utf8',env:{
    PATH:'/usr/bin:/bin',MODE:mode,GITHUB_STEP_SUMMARY:summary,GITHUB_OUTPUT:out,GITHUB_REPOSITORY:'example/project',
    GITHUB_SERVER_URL:'https://github.com',GITHUB_RUN_ID:'42',GITHUB_RUN_ATTEMPT:'2',GITHUB_SHA:'base',...env
   }});
   const first=run(prepare);
   assert.equal(first.status,mode==='error'?1:0,first.stderr);
   if(mode==='error')return;
   if(mode==='unchanged'){assert.ok(!fs.existsSync(out));assert.match(fs.readFileSync(summary,'utf8'),/変更なし/);return}
   const outputs=Object.fromEntries(fs.readFileSync(out,'utf8').trim().split('\n').map(s=>[s.split('=')[0],s.slice(s.indexOf('=')+1)]));
   assert.equal(outputs.head,'checked');
   const result=run(publish,{pr:'',...outputs});
   const ok=['manual','auto'].includes(mode),body=fs.readFileSync(summary,'utf8');
   assert.equal(result.status,ok?0:1,result.stderr+result.stdout+body);
   assert.equal(result.stdout.includes('MERGED'),ok||mode==='delayed');
   assert.equal(result.stdout.includes('DISPATCH'),mode==='auto');
   assert.equal(body.includes('✅ 公開確認済み'),ok);
   if(ok)assert.match(result.stdout,/--match-head-commit checked/);
   if(mode!=='auto'){
    assert.ok(body.includes('https://github.com/example/project/compare/main...player-names/42-2?expand=1'));
    assert.match(body,/未公開/);assert.match(body,/Create pull request/);
   }
   if(mode==='stale')assert.match(body,/main が更新/);
   if(mode==='delayed')assert.match(body,/配信未確認/);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
 });
}
