const test=require('node:test'),assert=require('node:assert/strict');
const {expected,published}=require('../scripts/check-name-release.cjs');
test('name release checks the exact public history, not an existing alias or an older revision',()=>{
 const before={candidates:[{name:'Old'},{name:'B'}],confirmedAliases:{Old:['New']}};
 const row={from:'Old',to:'New',epic:'1'.repeat(32),auto:false};
 const after=structuredClone(before);
 after.candidates[0].nameHistory=[row];
 const changes=expected(before,after);
 assert.ok(!published(changes,before));
 assert.ok(published(changes,after));
 for(const change of [x=>x.candidates[0].nameHistory[0].epic='2'.repeat(32),x=>x.candidates[0].nameHistory.push(row),x=>x.candidates.push(x.candidates[0])]){
  const data=structuredClone(after);change(data);assert.ok(!published(changes,data));
 }
 for(const change of [x=>x.candidates.pop(),x=>x.candidates[0].name='Changed',x=>x.confirmedAliases={},x=>x.candidates[0].nameHistory.push(row),x=>x.candidates[0].extra=true]){
  const data=structuredClone(after);change(data);assert.throws(()=>expected(before,data));
 }
 assert.throws(()=>expected(before,before));
});
