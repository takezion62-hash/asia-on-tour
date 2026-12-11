'use strict';
// Replay only the Post Malone already-published attendance correction.
const M=require('./attendance-award-recheck.cjs');
const mode=process.argv[2];
if(process.argv.length!==3||!['--dry-run','--apply'].includes(mode))throw Error('Usage: --dry-run or --apply');
M.run(undefined,{dryRun:mode==='--dry-run',onlyPostMalone:true});
