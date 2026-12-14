function auditBatch(meta,engines,published,archive,seasonIds) {
  class URLShim {
    constructor(s) {
      const m=String(s).match(/^([a-z][a-z0-9+.-]*:)\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(#.*)?$/i);
      if(!m)throw Error("invalid URL");
      this.protocol=m[1].toLowerCase();
      let authority=m[2],auth=authority.includes("@")?authority.split("@")[0]:"";
      this.username=auth.split(":")[0];this.password=auth.split(":")[1]||"";
      this.hostname=authority.split("@").pop().split(":")[0].toLowerCase();
      this.pathname=m[3]||"/";this.hash=m[5]||"";
      const q=(m[4]||"").split("&").filter(Boolean).map(x=>{
        const i=x.indexOf("=");const dec=z=>{try{return decodeURIComponent(z.replace(/\+/g," "))}catch{return z}};
        return [dec(i<0?x:x.slice(0,i)),dec(i<0?"":x.slice(i+1))];
      });this.searchParams={get:k=>q.find(v=>v[0]===k)?.[1]??null};
    }
  }
  const URLImpl=typeof URL==="function"?URL:URLShim;
  const load=src=>{const m={exports:{}};new Function("module","URL",src)(m,URLImpl);return m.exports};
  const manifest=meta.manifest;
  const opts=new Function("URL","siteData","manifest","rawAll","regions",meta.helper)(URLImpl,{tournaments:meta.tour,schedule:{seasonId:"S44"}},manifest,()=>published,["ME","EU","NAC","NAE","NAW","OCE","BR"]);
  published.sort((a,b)=>a.__aotOrder-b.__aotOrder);
  if(published.length!==seasonIds.reduce((n,id)=>n+manifest.scopes[id].count,0))throw Error("published count mismatch");
  if(published.some(x=>!seasonIds.includes(x.seasonId)))throw Error("season mismatch");
  const bridge=load(meta.bridge),knownPlayers=new Set(meta.knownPlayers), metrics=["score","attendance","placement","eliminations","bonus","qualificationBonus","appearances","roundRecords","participationScore","participationRecords"];
  const rows={},summary=[],reports=[];
  const add=(p,stage)=>{if(!Object.hasOwn(rows,p.name))Object.defineProperty(rows,p.name,{value:Array(engines.length).fill(null),enumerable:true});rows[p.name][stage]=metrics.map(k=>p[k]||0)};
  for(let i=0;i<engines.length;i++){
    const api=load(engines[i].code),merged=bridge.merge(published,archive,{classify:opts.classify,sessionKey:api.sessionKey,knownPlayers});
    const r=api.calculate(merged.records,opts);reports.push(r);
    for(const p of r.ranked)add(p,i);
    summary.push({stage:engines[i].stage,version:api.VERSION,input:merged.records.length,archiveCredit:merged.creditedRows,archivePlayers:merged.creditedPlayers,players:r.playerCount,recordCount:r.recordCount,ignored:r.ignored,duplicateCount:r.duplicateCount,conflictingCount:r.conflictingDuplicateCount,archiveIncluded:r.archivedParticipationIncluded??null,publishedAttendanceIncluded:r.publishedParticipationIncluded??null,parts:metrics.map(k=>r.ranked.reduce((a,x)=>a+(x[k]||0),0))});
  }
  const api=load(engines.at(-1).code),merged=bridge.merge(published,archive,{classify:opts.classify,sessionKey:api.sessionKey,knownPlayers});
  const reverse=api.calculate(merged.records.slice().reverse(),opts),last=reports.at(-1);
  const reversed=last.ranked.filter(p=>!reverse.byName.has(p.name)||Math.abs(reverse.byName.get(p.name).score-p.score)>1e-7||reverse.byName.get(p.name).rank!==p.rank).map(x=>x.name);
  const regionSummary={};
  for(const region of ["NAE"]){
    const report=api.calculate(merged.records,{...opts,region});
    regionSummary[region]={count:report.recordCount,players:report.playerCount,points:report.ranked.reduce((n,p)=>n+p.score,0),ranked:report.ranked.map(p=>[p.name,p.score,p.appearances])};
  }
  return {seasonIds,published:published.length,archive:archive.length,knownRoster:knownPlayers.size,reviewOnly:published.filter(x=>x.reviewOnly===true).length,naePublished:published.filter(x=>x.region==="NAE").length,naeArchive:archive.filter(x=>x.region==="NAE").length,unknownClass:published.filter(x=>opts.classify(x).series==="unknown").length,ids:published.map(x=>x.id),metrics,summary,rows,regionSummary,reverse:{different:reversed,players:reverse.playerCount,records:reverse.recordCount},runtime:typeof URL==="function"?"native URL":"URL compatibility shim"};
}