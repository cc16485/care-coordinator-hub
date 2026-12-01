// 1630 (Samantha 2026-11-30): the Step 2 "Resend" button is now "Send a Step 2 reminder" (the server sends the short reminder),
// and a Step 2 Sent recorded after the orientation welcome reads "no Step 2 text" (the server sends nothing then).
// node tests/step2-reminder-button-1630-test.js
const fs = require('fs'), path = require('path'), vm = require('vm')
const R = path.join(__dirname, '..'), E = fs.readFileSync(path.join(R, 'caregivers-engine.js'), 'utf8'), H = fs.readFileSync(path.join(R, 'hire-remind.js'), 'utf8')
let pass = 0, fail = 0; const ck = (n, c) => { if (c) pass++; else fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + n) }
ck('both files still parse', (() => { try { new vm.Script(E); new vm.Script(H); return true } catch (e) { console.log(e.message); return false } })())
ck('the Step 2 chip button reads "Send a Step 2 reminder", no "Resend" button left there', /btn\(`step2Sent\(\$\{id\},true\)`, 'Send a Step 2 reminder'/.test(E) && !/'Resend', 'Resend the Step 2 message/.test(E))
ck('the button tooltip has no double quote (the helper does not escape it)', !/'Send a Step 2 reminder', '[^']*"/.test(E))
ck('the confirm says a short reminder with their link', /a Step 2 reminder\?\\n\\nThey get a short text and email/.test(E))
ck('a quiet Sent is explained in the alert and on the chip', /m\.state === 'quiet' \? '\\n\\nNo Step 2 text was sent: their orientation welcome already asked them/.test(E) && /state === 'quiet' \? ' · no Step 2 text \(the orientation welcome already asked for it\)'/.test(E))
ck('the hire reminders panel: tooltip and history say reminder', /Sends a short Step 2 reminder/.test(H) && /'Step 2 reminder \(office\)'/.test(H) && !/Step 2 message again/.test(H))
ck('no em dash or GoHighLevel in the new words', !/—|GoHighLevel/.test(E.split('\n').filter((l) => /Step 2 reminder|no Step 2 text/.test(l)).join('\n')))
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
