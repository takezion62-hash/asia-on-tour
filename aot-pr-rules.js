/* GENERATED from tournament-rules.json by scripts/build-aot-pr-rules.cjs. DO NOT EDIT. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.AotPRRules=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const VERSION='1.0.0';
  const policies={
  "ch7s3-solo-victory-cup": {
    "season": "S41",
    "legacyCutoffSeasons": [
      "S41",
      "S42"
    ],
    "finalProof": null,
    "advance": {
      "EU": 4000,
      "NAC": 2000,
      "NAW": 800,
      "ME": 800,
      "OCE": 800,
      "BR": 800
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules"
  },
  "ch7s4-solo-victory-cup": {
    "season": "S42",
    "legacyCutoffSeasons": [
      "S41",
      "S42"
    ],
    "finalProof": "round-two",
    "advance": {
      "EU": 4000,
      "NAC": 2000,
      "NAW": 800,
      "ME": 800,
      "OCE": 800,
      "BR": 800
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-4-official-rules"
  },
  "ch7s3-solo-reload-victory-cup": {
    "season": "S41",
    "legacyCutoffSeasons": [
      "S41",
      "S42"
    ],
    "finalProof": "reload-day",
    "advance": {
      "EU": 1600,
      "NAC": 800,
      "NAW": 320,
      "ME": 320,
      "OCE": 320,
      "BR": 320
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-3-official-rules"
  },
  "ch7s4-solo-reload-victory-cup": {
    "season": "S42",
    "legacyCutoffSeasons": [
      "S41",
      "S42"
    ],
    "finalProof": "round-two",
    "advance": {
      "EU": 1600,
      "NAC": 800,
      "NAW": 320,
      "ME": 320,
      "OCE": 320,
      "BR": 320
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-4-official-rules"
  },
  "ch7s4-console-zero-build-solo-victory-cup": {
    "season": "S42",
    "finalProof": "round-two",
    "advance": {
      "EU": 2000,
      "NAC": 2000,
      "NAW": 1000,
      "ME": 1000,
      "OCE": 1000,
      "BR": 1000
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-4-official-rules"
  },
  "ch7s4-reload-duos-victory-cup": {
    "season": "S42",
    "finalProof": "round-two",
    "advance": {
      "EU": 300,
      "NAC": 300,
      "NAW": 120,
      "ME": 120,
      "OCE": 120,
      "BR": 120
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-victory-cups-chapter-7-season-4-official-rules"
  },
  "ch7s4-reload-zero-build-duos-cash-cup": {
    "season": "S42",
    "advance": {
      "EU": 20,
      "NAC": 20,
      "NAW": 20,
      "ME": 20,
      "OCE": 20,
      "BR": 20
    },
    "finalProof": "round-two",
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-zero-build-reload-cash-cups-chapter-7-season-4-official-rules"
  },
  "ch7s4-fncs-division-1-practice": {
    "season": "S42",
    "advance": {
      "EU": 50,
      "NAC": 50,
      "NAW": 50,
      "ME": 50,
      "OCE": 50,
      "BR": 50
    },
    "finalProof": "fncs-week",
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fncs-practice-cups-chapter-7-season-4-official-rules"
  },
  "ch7s4-performance-evaluation": {
    "season": "S42",
    "advance": {
      "EU": 50,
      "NAC": 50,
      "NAW": 50,
      "ME": 50,
      "OCE": 50,
      "BR": 50
    },
    "finalProof": "round-two",
    "source": "https://www.fortnite.com/competitive/events/S42_PerformanceEvaluation/"
  },
  "ch7s4-performance-evaluation-trios": {
    "season": "S42",
    "advance": {
      "EU": 33,
      "NAC": 33,
      "NAW": 33,
      "ME": 33,
      "OCE": 33,
      "BR": 33
    },
    "finalProof": "round-two",
    "source": "https://www.fortnite.com/competitive/events/S42_PerformanceEvaluationTrios/"
  },
  "ch7s4-playstation-nickeh30-icon-cup": {
    "season": "S42",
    "advance": {
      "EU": 100,
      "NAC": 100,
      "NAW": 100,
      "ME": 100,
      "OCE": 100,
      "BR": 100
    },
    "finalProof": "mixed",
    "mixed": {
      "season": "S42",
      "root": "S42_PSNickEh30",
      "rates": {
        "EU": 1500,
        "NAC": 1000,
        "NAW": 500,
        "BR": 500,
        "ME": 250,
        "OCE": 250
      }
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/playstation-nick-eh-30-cup"
  },
  "ch7s2-playstation-clix-cup-br": {
    "season": "S40",
    "advance": {
      "EU": 100,
      "NAC": 100,
      "NAW": 100,
      "ME": 100,
      "OCE": 100,
      "BR": 100
    },
    "finalProof": "mixed",
    "mixed": {
      "season": "S40",
      "root": "S40_PlayStationCupClix",
      "rates": {
        "EU": 750,
        "NAC": 750,
        "NAW": 250,
        "BR": 250,
        "ME": 250,
        "OCE": 250
      }
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/playstation-clix-cup-official-rules"
  },
  "ch5s3-squads-victory-cup": {
    "season": "S30",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 150,
      "ME": 150,
      "OCE": 150,
      "BR": 150
    },
    "source": "https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-3-official-rules"
  },
  "ch5s3-solo-victory-cup": {
    "season": "S30",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 7000,
      "BR": 2000,
      "ME": 2000,
      "OCE": 2000
    },
    "source": "https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-3-official-rules"
  },
  "ch5s3-zb-solo-victory": {
    "season": "S30",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 7000,
      "BR": 2000,
      "ME": 2000,
      "OCE": 2000
    },
    "source": "https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-3-official-rules"
  },
  "ch5s4-solo-victory-cup": {
    "season": "S31",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 15000,
      "BR": 2500,
      "ME": 2000,
      "OCE": 1500
    },
    "source": "https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-4-official-rules"
  },
  "ch5s4-zb-solo-victory": {
    "season": "S31",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 3000,
      "BR": 1000,
      "ME": 1000,
      "OCE": 600
    },
    "source": "https://www.fortnite.com/news/fortnite-victory-cash-cups-chapter-5-season-4-official-rules"
  },
  "ch6s2-console-duos-victory": {
    "season": "S35",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 500,
      "NAC": 500,
      "NAW": 250,
      "OCE": 250,
      "ME": 250,
      "BR": 250
    },
    "source": "https://www.fortnite.com/news/fortnite-duos-console-victory-cash-cups-may-2025-official-rules"
  },
  "ch6s3-console-duos-victory": {
    "season": "S36",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 500,
      "NAC": 500,
      "NAW": 250,
      "BR": 250,
      "OCE": 250,
      "ME": 250
    },
    "source": "https://www.fortnite.com/news/fortnite-duos-console-victory-cash-cups-chapter-6-season-3-official-rules"
  },
  "ch6s4-console-duos-victory": {
    "season": "S37",
    "finalProof": "round-two",
    "strictEventRound": true,
    "advance": {
      "EU": 500,
      "NAC": 500,
      "NAW": 250,
      "OCE": 250,
      "ME": 250,
      "BR": 250
    },
    "source": "https://www.fortnite.com/competitive/rules-guidelines/rules-library/fortnite-duos-console-victory-cash-cups-chapter-6-season-4-official-rules"
  }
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
