'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const json=f=>JSON.parse(read(f));

async function boot(){
 const elements=new Map();
 const element=selector=>{
  if(!elements.has(selector))elements.set(selector,{value:'',innerHTML:'',textContent:'',dataset:{},handlers:{},addEventListener(event,fn){this.handlers[event]=fn}});
  return elements.get(selector);
 };
 const document={querySelector:selector=>selector==='#source-rules'?{querySelector:element,dataset:{}}:element(selector)};
 vm.runInNewContext(read('source-rules.js'),{document,URL,console,fetch:async file=>({ok:true,json:async()=>json(file.replace(/^\.\//,''))})});
 await new Promise(resolve=>setImmediate(resolve));
 const search=value=>{const node=element('#source-rule-search');node.value=value;node.handlers.input();return element('#source-rule-results').innerHTML};
 const region=value=>{const node=element('#source-rule-region');node.value=value;node.handlers.change();return element('#source-rule-results').innerHTML};
 return {search,region,element};
}
test('Arenas Fight Night retains all payout tiers and groups unknown regions without empty cards',async()=>{
 const app=await boot();
 const html=app.search('ch8s1-arenas-fight-night');
 assert.equal((html.match(/class="source-rule-cash-region"/g)||[]).length,3);
 for(const r of ['EU','BR','NAE'])assert.ok(html.includes('<h4>'+r+'</h4>'));
 assert.ok(html.includes('対象外・未確認地域：OCE / ASIA / ME / NAW'));
 for(const amount of [600,300,100])assert.equal((html.match(new RegExp('USD '+amount+'</strong>','g'))||[]).length,3);
 const missing=app.region('ME');
 assert.doesNotMatch(missing,/class="source-rule-cash-grid"/);
 assert.ok(missing.includes('対象外・未確認地域：ME'));
 const found=app.region('EU');
 assert.equal((found.match(/class="source-rule-cash-region"/g)||[]).length,1);
 assert.doesNotMatch(found,/source-rule-cash-unknown/);
});
test('Champion Cate Meowdy rule specs remain complete in a compact four-item grid',async()=>{
 const app=await boot(),html=app.search('ch8s1-champion-cate-meowdy-fncs-cup-battle-royale');
 const grid=html.match(/<div class="source-rule-spec-grid">([\s\S]*?)<\/div><\/div>/)?.[1];
 assert.ok(grid);
 for(const phrase of ['開催部門','トリオ','現金賞金','USD 0','開催時間','約180分','試合数の上限','スキン大会 最大11試合'])assert.ok(grid.includes(phrase),phrase);
 assert.equal((grid.match(/class="source-rule-fact"/g)||[]).length,4);
 assert.ok(html.includes('上位350'));
 assert.equal((html.match(/試合数の上限/g)||[]).length,1);
 assert.ok(html.includes('Epic公式大会ルール'));
});
test('rulebook language is consistent and compact grid uses responsive widths',async()=>{
 const app=await boot();
 assert.ok(app.search('no-such-rule-xyz').includes('条件に合う大会がありません。'));
 assert.ok(read('index.html').includes('自動更新も同じデータを参照して判定します。'));
 assert.match(read('source-rules.css'),/\.source-rule-spec-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
