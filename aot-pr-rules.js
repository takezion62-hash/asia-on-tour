/* ASIA ON TOUR — declarative PR evidence policy registry.
 * Not a new official rulebook. Migrated unchanged from AotPR v1.13.4.
 * Eligibility is explicit by tournament ID; absence means no inferred cutoff.
 * Regional limits are not extrapolated to NAE or other regions.
 */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AotPRRules=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const VERSION='1.0.0';
  const regions=(eu,nac,other)=>({EU:eu,NAC:nac,NAW:other,ME:other,OCE:other,BR:other});
  const uniform=n=>regions(n,n,n);
  const source41='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules';
  const source42='https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-4-official-rules';
  const policies={
    'ch7s3-solo-victory-cup':{season:'S41',legacyCutoffSeasons:['S41','S42'],advance:regions(4000,2000,800),finalProof:null,source:source41},
    'ch7s4-solo-victory-cup':{season:'S42',legacyCutoffSeasons:['S41','S42'],advance:regions(4000,2000,800),finalProof:'round-two',source:source42},
    'ch7s3-solo-reload-victory-cup':{season:'S41',legacyCutoffSeasons:['S41','S42'],advance:regions(1600,800,320),finalProof:'reload-day',source:source41},
    'ch7s4-solo-reload-victory-cup':{season:'S42',legacyCutoffSeasons:['S41','S42'],advance:regions(1600,800,320),finalProof:'round-two',source:source42},
    'ch7s4-console-zero-build-solo-victory-cup':{season:'S42',advance:regions(2000,2000,1000),finalProof:'round-two',source:source42},
    'ch7s4-reload-duos-victory-cup':{season:'S42',advance:regions(300,300,120),finalProof:'round-two',source:source42},
    'ch7s4-reload-zero-build-duos-cash-cup':{season:'S42',advance:uniform(20),finalProof:'round-two',source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-zero-build-reload-cash-cups-chapter-7-season-4-official-rules'},
    'ch7s4-fncs-division-1-practice':{season:'S42',advance:uniform(50),finalProof:'fncs-week',source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/fncs-practice-cups-chapter-7-season-4-official-rules'},
    'ch7s4-performance-evaluation':{season:'S42',advance:uniform(50),finalProof:'round-two',source:'https://www.fortnite.com/competitive/events/S42_PerformanceEvaluation/'},
    'ch7s4-performance-evaluation-trios':{season:'S42',advance:uniform(33),finalProof:'round-two',source:'https://www.fortnite.com/competitive/events/S42_PerformanceEvaluationTrios/'},
    'ch7s4-playstation-nickeh30-icon-cup':{season:'S42',advance:uniform(100),finalProof:'mixed',mixed:{season:'S42',root:'S42_PSNickEh30',rates:{EU:1500,NAC:1000,NAW:500,BR:500,ME:250,OCE:250}},source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/playstation-nick-eh-30-cup'},
    'ch7s2-playstation-clix-cup-br':{season:'S40',advance:uniform(100),finalProof:'mixed',mixed:{season:'S40',root:'S40_PlayStationCupClix',rates:{EU:750,NAC:750,NAW:250,BR:250,ME:250,OCE:250}},source:'https://www.fortnite.com/competitive/rules-guidelines/rules-library/playstation-clix-cup-official-rules'}
  };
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
