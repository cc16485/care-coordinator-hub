// 2026-12-01 (Krystal: an applicant signed the background check forms, the Hub texted "you can start the background checks",
// but the Checklist refused the FCSR sheet and recording a check). The checks open once the background forms are signed
// (step1_landed.bg); references still wait for all of Step 1. node tests/bg-checks-open-test.js
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../caregivers-engine.js', 'utf8');
const fn = src.slice(src.indexOf('function bgrStep1Wait('), src.indexOf('\n}\n', src.indexOf('function bgrStep1Wait(')) + 3);
let said = []; const ctx = { OFFERS: [], alert: (m) => said.push(m) }; vm.createContext(ctx); vm.runInContext(fn, ctx);
const res = []; const ck = (n, c) => res.push([n, !!c]);
const robin = { first: 'Robin', last: 'Sample', onboarding_path: 'new', offer_id: 'o1', step1_landed: { bg: '2026-12-01T01:26:36Z' } };
const none = { first: 'Pat', last: 'Practice', onboarding_path: 'new', offer_id: 'o2' };
const done = { first: 'Jordan', last: 'Example', onboarding_path: 'new', offer_id: 'o3', step1_landed: { bg: 'x', done: 'y' } };
said = []; ck('background forms signed: checks open, no message', ctx.bgrStep1Wait(robin, 'checks') === false && !said.length);
said = []; ck('background forms signed: references still wait, and say why', ctx.bgrStep1Wait(robin) === true && /background checks are open/.test(said[0]) && /references wait/.test(said[0]));
said = []; ck('nothing signed: checks wait, and say the background forms are missing', ctx.bgrStep1Wait(none, 'checks') === true && /has not signed the background check forms/.test(said[0]));
said = []; ck('Step 1 done: checks and references open', ctx.bgrStep1Wait(done, 'checks') === false && ctx.bgrStep1Wait(done) === false && !said.length);
ck('old path is never held', ctx.bgrStep1Wait({ onboarding_path: 'old' }) === false);
ck('OIG, Screening desk and Record a check pass checks; references do not', (src.match(/bgrStep1Wait\(c, 'checks'\)/g) || []).length === 3
  && /async function askReferences[\s\S]{0,200}bgrStep1Wait\(c\)\)/.test(src) && /function bgrRecordForPerson[\s\S]{0,250}bgrStep1Wait\(candidates\.find\(x => x\.id === boardId\)\)\)/.test(src));
let all = true; for (const [n, g] of res) { all = all && g; console.log((g ? 'PASS  ' : 'FAIL  ') + n); }
console.log(all ? 'ALL ' + res.length + ' CHECKS PASS' : 'FAILED'); process.exit(all ? 0 : 1);
