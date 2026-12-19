// TEAM LINE rules (team-line-rules.js).   node tests/team-line-test.js
const T = require('../team-line-rules.js');
const res = []; const ck = (n, c, note) => res.push([n, !!c, c ? '' : JSON.stringify(note ?? null).slice(0, 400)]);

// urgency
ck('three levels in her order', T.URGENCY.map((u) => u[0]).join() === 'fyi,today,urgent');
ck('labels', T.urgencyLabel('urgent') === 'Urgent now' && T.urgencyLabel('today') === 'Answer today' && T.urgencyLabel('x') === 'FYI');

// 12-hour Central times
const now = '2026-12-18T20:00:00Z'                      // 2:00 PM Central
ck('today shows only the time, 12-hour', T.when('2026-12-18T19:05:00Z', now) === '1:05 PM', T.when('2026-12-18T19:05:00Z', now))
ck('yesterday', T.when('2026-12-17T15:30:00Z', now) === 'Yesterday 9:30 AM', T.when('2026-12-17T15:30:00Z', now))
ck('older shows the date', /^Dec 15, /.test(T.when('2026-12-15T15:30:00Z', now)), T.when('2026-12-15T15:30:00Z', now))
ck('late evening Central is still today', T.when('2026-12-19T03:30:00Z', '2026-12-19T04:00:00Z') === '9:30 PM')
ck('never 24-hour time', !/1[3-9]:|2[0-3]:/.test(T.when('2026-12-18T23:15:00Z', now)))

// names
ck('first name from name', T.first('Krystal Land') === 'Krystal')
ck('first name from email when no name', T.first('', 'mary.evans@mo-care.com') === 'Mary')

// unread + seen
const msgs = [
  { id: 'a', author: 'krystal@x', created_at: '2026-12-18T19:00:00Z' },
  { id: 'b', author: 'me@x', created_at: '2026-12-18T19:01:00Z' },
  { id: 'c', author: 'mary@x', created_at: '2026-12-18T19:02:00Z' },
]
ck('never opened: others\' messages count, mine do not', T.unread(msgs, null, 'me@x') === 2)
ck('opened after the first', T.unread(msgs, '2026-12-18T19:00:30Z', 'me@x') === 1)
ck('opened after all', T.unread(msgs, '2026-12-18T19:03:00Z', 'me@x') === 0)
const reads = [{ person: 'krystal@x', read_at: '2026-12-18T19:01:30Z' }, { person: 'mary@x', read_at: '2026-12-18T19:00:30Z' }, { person: 'me@x', read_at: '2026-12-18T19:05:00Z' }]
ck('seen by: only people who opened after it, never me', JSON.stringify(T.seenBy(msgs[1], reads, 'me@x')) === '["krystal@x"]', T.seenBy(msgs[1], reads, 'me@x'))

// reactions
const rx = [{ message_id: 'a', person: 'me@x', emoji: '❤️' }, { message_id: 'a', person: 'mary@x', emoji: '👍' }, { message_id: 'a', person: 'zach@x', emoji: '👍' }, { message_id: 'b', person: 'x', emoji: '👍' }]
const g = T.reactionsFor('a', rx, 'me@x')
ck('reactions grouped in the fixed order', g.map((x) => x.emoji).join() === '👍,❤️', g)
ck('counts and mine', g[0].people.length === 2 && !g[0].mine && g[1].mine)

// Procedure matching
const sops = [
  { id: 's1', title: 'Caregiver call-in under 4 hours', when: 'A caregiver calls in sick less than 4 hours before a shift', steps: ['Find cover in AxisCare', 'Tell the family'] },
  { id: 's2', title: 'New client home visit', when: 'A family is ready for the first home visit', steps: ['Book the visit', 'Bring the folder'] },
  { id: 's3', title: 'Call-in draft', status: 'draft', when: 'caregiver call in sick shift' },
  { id: 's4', title: 'Old call-in rule', status: 'retired', when: 'caregiver call in sick shift' },
  { id: 's5', title: 'Mileage', when: 'caregiver drives a client', steps: ['Log miles'] },
]
const m = T.matchSops('Hey, a caregiver just called in sick for her 2pm shift, what do I do?', sops)
ck('the call-in Procedure comes first', m[0] && m[0].id === 's1', m)
ck('drafts and retired never show', !m.some((x) => x.id === 's3' || x.id === 's4'), m)
ck('a weak match is left out', !m.some((x) => x.id === 's5'), m)
ck('too short to match', T.matchSops('ok thanks', sops).length === 0)
ck('home visit question', (T.matchSops('When is the home visit for the new client family?', sops)[0] || {}).id === 's2')
ck('search: every word must be there', T.searchSops('call 4', sops).map((s) => s.id).join() === 's1', T.searchSops('call 4', sops))
ck('search: empty lists every live Procedure, by title', T.searchSops('', sops).map((s) => s.id).join() === 's1,s5,s2', T.searchSops('', sops).map((s) => s.id))

// what people type is shown as typed, links tappable, nothing runs
ck('escapes html', T.linkify('<img src=x onerror=alert(1)>') === '&lt;img src=x onerror=alert(1)&gt;')
ck('links tappable', T.linkify('see https://cc.mo-care.com/x.html.') === 'see <a href="https://cc.mo-care.com/x.html" target="_blank" rel="noopener">https://cc.mo-care.com/x.html</a>.', T.linkify('see https://cc.mo-care.com/x.html.'))
ck('a quote in a link cannot break out', !/onmouseover/.test(T.linkify('https://a.com/"onmouseover="x').replace(/&quot;/g, '')) || /&quot;/.test(T.linkify('https://a.com/"onmouseover="x')))
ck('new lines kept', T.linkify('a\nb') === 'a<br>b')

// the page: wording rules (no em dashes, no 24-hour times) and the pieces it needs
const fs = require('fs'), path = require('path')
const page = fs.readFileSync(path.join(__dirname, '..', 'teamline.html'), 'utf8')
const visible = page.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')
ck('no em dashes on the page', !/—/.test(visible))
ck('no sentence starts with "And"', !/(^|[.!?]\s+|>\s*)And\b/.test(visible))
ck('says not to text Samantha\'s cell', /don't text or call Samantha's cell/.test(page))
ck('the phone link is the short one, no .html (her ask 12-18)', !/teamline\.html/.test(visible))
ck('texts never carry the message (said on the page)', /Texts never say what the message says/.test(page))
ck('signs in with the Hub session', /team_line_me/.test(page) && /signInWithPassword/.test(page))
ck('author is never sent from the page', !/author\s*:/.test(page.match(/var row = \{[^}]*\}/)[0]))

// PHONES (12-18): what the "Put Team Line on your phone" box shows
ck('phone: iPhone in Safari adds to Home Screen first', T.phoneState({ ios: true, standalone: false, push: true, permission: 'default' }) === 'add_first')
ck('phone: iPhone from the Home Screen can turn them on', T.phoneState({ ios: true, standalone: true, push: true, permission: 'default' }) === 'turn_on')
ck('phone: on when allowed and signed up', T.phoneState({ push: true, permission: 'granted', subscribed: true }) === 'on')
ck('phone: allowed but not signed up yet shows Turn on', T.phoneState({ push: true, permission: 'granted', subscribed: false }) === 'turn_on')
ck('phone: said no before', T.phoneState({ push: true, permission: 'denied' }) === 'blocked')
ck('phone: browser with no notifications', T.phoneState({ push: false }) === 'none')
ck('phone: key bytes', T.keyBytes('BAEC').length === 3 && T.keyBytes('BAEC')[0] === 4)
const key = (page.match(/TL_PUSH_KEY = '([A-Za-z0-9_-]+)'/) || [])[1] || ''
ck('phone: the notification key is a P-256 public key (65 bytes, starts 04)', T.keyBytes(key).length === 65 && T.keyBytes(key)[0] === 4)
ck('phone: the worker is only for /teamline', /register\('\/teamline-sw\.js', \{ scope: '\/teamline' \}\)/.test(page))
const sw = fs.readFileSync(path.join(__dirname, '..', 'teamline-sw.js'), 'utf8')
ck('phone: the worker shows the notification and opens the conversation, caches nothing', /showNotification/.test(sw) && /openWindow/.test(sw) && !/addEventListener\('fetch'/.test(sw))
const mf = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'teamline.webmanifest'), 'utf8'))
ck('phone: Home Screen app opens Team Line, standalone, with icons', mf.start_url === '/teamline' && mf.scope === '/teamline' && mf.display === 'standalone' && mf.icons.length >= 2 && /rel="manifest" href="\/teamline\.webmanifest"/.test(page))
const qr = fs.readFileSync(path.join(__dirname, '..', 'team-line-qr.svg'), 'utf8')
ck('phone: the square code is there and scales', /viewBox="0 0 264 264"/.test(qr) && /cc\.mo-care\.com\/teamline/.test(qr))
const sign = fs.readFileSync(path.join(__dirname, '..', 'team-line-sign.html'), 'utf8')
ck('phone: wall sign has the code, the short link, no em dashes', /team-line-qr\.svg/.test(sign) && /cc\.mo-care\.com\/teamline</.test(sign) && !/—/.test(sign.replace(/<!--[\s\S]*?-->/g, '')))
ck('phone: the wall sign never mentions Samantha\'s cell (her word 12-18)', !/Samantha|cell/i.test(sign.replace(/<!--[\s\S]*?-->/g, '')))
ck('phone: never says what the message says (said in the box)', /never what the message says/.test(page))
const hub = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
ck('Hub: Team Line is its own tab beside the Operations Board (2026-12-19)', /<div class="fpill" data-tab="teamline"[^>]*>[\s\S]{0,120}Team Line<\/div>/.test(hub) && /id="tab-teamline"/.test(hub) && /teamline\.html\?in=hub/.test(hub))
ck('Hub: Team Line is for everyone, not owners only', !/CC_OWNER_ONLY_TABS = \{[^}]*teamline/.test(hub))

const bad = res.filter((r) => !r[1])
res.forEach((r) => console.log((r[1] ? 'ok   ' : 'FAIL ') + r[0] + (r[1] ? '' : '  ' + r[2])))
console.log(`\n${res.length - bad.length}/${res.length} passed`)
process.exit(bad.length ? 1 : 0)
