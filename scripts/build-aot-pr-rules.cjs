'use strict';
// Canonical data is tournament-rules.json; generated browser/Node snapshot
// is intentionally checked by CI. Never expand approval or PR scope implicitly.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const REGIONS=['EU','NAC','NAW','ME','OCE','BR'];
function resolvePolicies(master){
 const config=master?.aotPrEvidence;
 if(config?.version!=='1.0.0'||!config.policies||!Array.isArray(master.rules))throw Error('Invalid PR evidence master');
 const result={};
 for(const [id,entry] of Object.entries(config.policies)){
  const {advanceFromOfficial,advanceRegions,...p}=entry;
  const regions=advanceRegions??REGIONS;
  if(advanceRegions!==undefined&&(!advanceFromOfficial||!Array.isArray(regions)||!regions.length||new Set(regions).size!==regions.length||regions.some(r=>!REGIONS.includes(r)&&!(r==='NAE'&&p.season==='S44'))))throw Error('Invalid PR evidence regions '+id);
  if(advanceFromOfficial){
   const matches=master.rules.filter(x=>x.id===id&&x.seasonId===p.season);
   if(matches.length!==1||p.advance!==undefined)throw Error('Ambiguous PR rule '+id);
   const rule=matches[0];
   p.advance=Object.fromEntries(regions.map(region=>[region,rule.advance?.[region]]));
   p.source=rule.source;
   if(p.finalProof==='verified-window'){
    const w=p.windowProof;
    if(!w||!['event','day','named'].includes(w.format)||rule.eventIds?.length!==1||w.eventId!==rule.eventIds[0]||
     w.root!==(rule.windowIdPrefix||w.eventId)||!w.root.startsWith(p.season+'_')||
     (w.format==='named'&&(rule.roundWindows?.qualifier!=='Qualifier'||rule.roundWindows?.final!=='Final')))throw Error('Invalid PR window proof '+id);
   }
  }
  if((p.finalProof==='verified-window')!==!!p.windowProof||(p.windowProof&&!advanceFromOfficial))throw Error('Invalid PR window policy '+id);
  if(!/^S\d+$/.test(p.season)||!p.advance||Object.keys(p.advance).sort().join(',')!==regions.slice().sort().join(',')||
   Object.values(p.advance).some(n=>!Number.isSafeInteger(n)||n<=0)||
   ![null,'round-two','reload-day','fncs-week','mixed','verified-window'].includes(p.finalProof)||
   !/^https:\/\/www\.fortnite\.com\/(?:competitive\/|news\/)/.test(p.source||''))throw Error('Invalid PR evidence '+id);
  if(p.finalProof==='mixed'&&(!p.mixed||p.mixed.season!==p.season||
   !p.mixed.root?.startsWith(p.season+'_')||Object.keys(p.mixed.rates||{}).sort().join(',')!==REGIONS.slice().sort().join(',')||
   Object.values(p.mixed.rates).some(n=>!Number.isSafeInteger(n)||n<=0)))throw Error('Invalid mixed evidence '+id);
  result[id]=p;
 }
 return result;
}
function build(master){
 const policies=resolvePolicies(master);
 return '/* GENERATED from tournament-rules.json by scripts/build-aot-pr-rules.cjs. DO NOT EDIT. */\n'+
 `(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AotPRRules=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const VERSION='1.0.0';
  const policies=${JSON.stringify(policies,null,2)};
  function freeze(value){
    if(value&&typeof value==='object'&&!Object.isFrozen(value)){
      for(const child of Object.values(value))freeze(child);
      Object.freeze(value);
    }
    return value;
  }
  freeze(policies);
  const get=id=>Object.hasOwn(policies,id)?policies[id]:null;
  return Object.freeze({VERSION,policies,get});
});
`;
}
if(require.main===module){
 const output=build(JSON.parse(fs.readFileSync(path.join(ROOT,'tournament-rules.json'),'utf8')));
 const target=path.join(ROOT,'aot-pr-rules.js');
 if(process.argv.includes('--check')){
  if(fs.readFileSync(target,'utf8')!==output)throw Error('PR rule snapshot stale; run node scripts/build-aot-pr-rules.cjs');
 }else fs.writeFileSync(target,output);
}
module.exports={resolvePolicies,build};
