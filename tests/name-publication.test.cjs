const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const workflow=fs.readFileSync(path.resolve(__dirname,'../.github/workflows/player-names.yml'),'utf8');
const script=workflow.split('      - name: Publish only the checked revision')[1].split('        run: |\n')[1].split('\n').map(l=>l.slice(10)).join('\n');
const mocks=`
git(){ if [[ $1 == diff ]]; then [[ $MODE == unchanged ]]; elif [[ $1 == rev-parse ]]; then echo checked; fi; }
sleep(){ :; }
gh(){
 case "$1 $2" in
  'auth setup-git'|'workflow run') : ;;
  'pr create')
   case "$MODE" in
    denied) echo 'GraphQL: GitHub Actions is not permitted to create or approve pull requests (createPullRequest)' >&2; return 1 ;;
    error) echo offline >&2; return 1 ;;
    *) echo https://github.com/example/project/pull/1 ;;
   esac ;;
  'run list') if [[ $MODE == failed ]]; then echo failure; else echo success; fi ;;
  api*) if [[ $MODE == stale ]]; then echo moved; else echo base; fi ;;
  'pr merge') echo "MERGED $*" ;;
  *) exit 91 ;;
 esac
}
`;
for(const mode of ['denied','error','failed','unchanged','stale','success']){
 test('name publication / '+mode,()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'name-pr-'));
  try{
   const summary=path.join(dir,'summary');
   const result=spawnSync('bash',['-c',mocks+script],{cwd:dir,encoding:'utf8',env:{
    PATH:'/usr/bin:/bin',MODE:mode,GITHUB_STEP_SUMMARY:summary,GITHUB_REPOSITORY:'example/project',
    GITHUB_SERVER_URL:'https://github.com',GITHUB_RUN_ID:'42',GITHUB_RUN_ATTEMPT:'2',GITHUB_SHA:'base'
   }});
   assert.equal(result.status,['error','failed'].includes(mode)?1:0,result.stderr);
   assert.equal(result.stdout.includes('MERGED'),mode==='success');
   if(mode==='success')assert.match(result.stdout,/--match-head-commit checked/);
   const body=fs.readFileSync(summary,'utf8');
   if(mode==='denied'){
    assert.ok(body.includes('https://github.com/example/project/compare/main...player-names/42-2?expand=1'));
    assert.match(body,/未公開/);
    assert.match(body,/Create pull request/);
   }
   if(mode==='stale')assert.match(body,/main が更新/);
   if(mode==='unchanged')assert.match(body,/変更なし/);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
 });
}
