// Keep in touch (Ben, 2026-12-02): watched clients whose newest PUBLISHED work (date in the file
// name, then the folder name) is over a month old "go quiet". Home line, side panel, Reached out,
// Snooze, client page (switch, quiet bar, 12-month strip, history), Clients list column and tabs,
// Settings group, While you were away lines and the pop-up number. Made-up clients and files only.
process.env.NP = process.env.NP || '600';
process.env.NC = process.env.NC || '60';
const { start } = require('./h.js');
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const shot = (pg, n) => (process.env.SHOT_DIR ? pg.screenshot({ path: process.env.SHOT_DIR + '/touch-' + n + '.png' }).catch(() => {}) : null);
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1600, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);

  // 1) Dates in file names, including the 11302026 kind Ben sent.
  const d = await page.evaluate(() => {
    const f = s => { const x = PP_CHECKS.dateIn(s); return x ? x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate() : null; };
    return { a: f('11302026_Sample CD__P6A0464_Maker.jpg'), b: f('7.7.20.Alex.Sample.jpg'), c: f('20261130_set.jpg'), e: f('07.07.2020 Name.jpg'), g: f('7-7-20 x.jpg'), h: f('2020-07-07.jpg'), n1: f('IMG_4471.jpg'), n2: f('P6A0464.jpg'), n3: f('12312099_far.jpg'), n4: f('13.40.21.jpg'),
      how: (PP_CHECKS.dateHow('11302026_Sample.jpg') || {}).how };
  });
  ok(d.a === '2026-11-30' && d.b === '2020-7-7' && d.c === '2026-11-30' && d.e === '2020-7-7' && d.g === '2020-7-7' && d.h === '2020-7-7', 'dates read from many file name styles: ' + JSON.stringify(d));
  ok(!d.n1 && !d.n2 && !d.n3 && !d.n4, 'no date read from camera numbers, far-future or impossible dates');
  ok(/month-day-year/.test(d.how || ''), 'it says how it read the date: ' + d.how);

  // 2) Four watched clients: A quiet 90 days, B fine (3 days), C quiet 50 days (11302026 style),
  //    D has no dates at all and was switched on 40 days ago.
  await page.evaluate(async () => {
    const DAY = 864e5, ago = n => new Date(Date.now() - n * DAY);
    const dots = x => (x.getMonth() + 1) + '.' + x.getDate() + '.' + String(x.getFullYear()).slice(2);
    const flat = x => String(x.getMonth() + 1).padStart(2, '0') + String(x.getDate()).padStart(2, '0') + x.getFullYear();
    const mk = (cl, name, added) => ({ id: 'd:' + cl + '/Registered images/2026/' + name, client: cl, rel: cl + '/Registered images/2026/' + name, name, folder: cl + '/Registered images/2026', year: 2026, quarter: 4, day: 0, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, added: added || Date.now() - 100 * DAY });
    const ps = [];
    for (const [n, k] of [[90, 30], [120, 20], [150, 25], [200, 10]]) for (let i = 0; i < k; i++) ps.push(mk('Client A Media', dots(ago(n)) + '.Jordan.Hale-' + i + '.jpg'));
    for (const n of [3, 10, 20, 31, 45, 60]) ps.push(mk('Client B Media', dots(ago(n)) + '.Sam.Ortiz.jpg'));
    for (const n of [50, 80]) ps.push(mk('Client C Media', flat(ago(n)) + '_Sample CD__P6A0464_Maker.jpg'));
    await FC.DB.putMany('photos', ps);
    const since = n => new Date(Date.now() - n * DAY).toISOString();
    await chrome.storage.local.set({ ppTouch: { clients: { 'Client A Media': { on: true, since: since(10), at: since(10), contact: { who: 'Jordan Hale', email: 'jordan@example.com', phone: '(555) 010-0000' } }, 'Client B Media': { on: true, since: since(10), at: since(10) }, 'Client C Media': { on: true, since: since(10), at: since(10) }, 'Client D Media': { on: true, since: since(40), at: since(40) } }, checks: [], set: {} } });
  });

  // 3) Home: "3 clients have gone quiet" after strong claims / captures, with chips.
  await page.goto('about:blank'); await page.goto(url('app.html#home')); await page.waitForSelector('#homeJobs', { timeout: 30000 }); await page.waitForTimeout(1500);
  const h = await page.evaluate(() => {
    const j = document.getElementById('jobQuiet'); if (!j) return null;
    const ids = [...document.querySelectorAll('#homeJobs .job')].map(x => x.id);
    return { title: j.querySelector('.jt b').textContent, chips: [...j.querySelectorAll('.kt-chip')].map(c => c.textContent.trim()), btn: j.querySelector('.jb .btn').textContent, at: ids.indexOf('jobQuiet'), strong: ids.indexOf('jobStrong'), cap: ids.indexOf('jobCapture') };
  });
  ok(h && (/3 clients have gone quiet/.test(h.title) || /check-in: 3 clients to reach out to/.test(h.title)), 'Home says 3 clients have gone quiet (or this month\'s check-in): ' + JSON.stringify(h));
  ok(h && h.chips.length === 3 && /Client A Media 90 days/.test(h.chips.join('|')) && /Client C Media 50 days/.test(h.chips.join('|')) && /Client D Media no dates in names/.test(h.chips.join('|')), 'one chip per quiet client with its days: ' + (h && h.chips.join(' | ')));
  ok(h && h.at > Math.max(h.strong, h.cap), 'the line comes after strong claims and captures');
  await shot(page, 'home');

  // 4) See who: the side panel with a card per quiet client, Doing fine below.
  await page.click('#jobQuiet .jb .btn'); await page.waitForSelector('#ktPanel', { timeout: 10000 }); await page.waitForTimeout(500);
  const p = await page.evaluate(() => ({ cards: [...document.querySelectorAll('#ktPanel .kt-card')].map(c => c.dataset.kt), fine: document.querySelector('#ktPanel .kt-fine') ? document.querySelector('#ktPanel .kt-fine').textContent : '',
    a: (document.querySelector('#ktPanel .kt-card[data-kt="Client A Media"]') || {}).innerText || '', dd: (document.querySelector('#ktPanel .kt-card[data-kt="Client D Media"]') || {}).innerText || '', tabs: [...document.querySelectorAll('#ktPanel .kt-seg button')].map(b => b.textContent.trim()),
    w: document.getElementById('ktPanel').getBoundingClientRect().width }));
  ok(p.cards.join('|') === 'Client A Media|Client C Media|Client D Media', 'panel lists the quiet clients, longest quiet first: ' + p.cards.join(' | '));
  ok(/Client B Media/.test(p.fine), 'Client B Media is under Doing fine');
  ok(/published/.test(p.a) && /Usually sends new work every/.test(p.a) && /jordan@example.com/.test(p.a) && /Nobody has reached out yet/.test(p.a), 'a card shows the newest publish date, usual rhythm, contact and last check-in: ' + p.a.replace(/\s+/g, ' ').slice(0, 300));
  ok(/Can’t read a date/.test(p.dd) && /when Keep in touch was switched on/.test(p.dd), 'a client with no dates in names says so');
  ok(/^(Gone quiet|To reach out) 3\|Snoozed 0\|All watched 4\|History/.test(p.tabs.join('|')), 'panel tabs: ' + p.tabs.join(' | '));
  await shot(page, 'panel');

  // 5) Reached out on Client A: saved with your name, the client moves to Snoozed.
  await page.click('#ktPanel .kt-card[data-kt="Client A Media"] [data-act=ktreach]'); await page.waitForSelector('dialog.kt-modal[open]'); await page.waitForTimeout(300);
  const m = await page.evaluate(() => { const dl = document.querySelector('dialog.kt-modal'); return { msg: dl.querySelector('#ktMsg').textContent, who: dl.querySelector('.who').textContent }; });
  ok(/^Hi Jordan,/.test(m.msg) && /since /.test(m.msg), 'the ready message is filled in: ' + m.msg.slice(0, 120));
  await shot(page, 'reached');
  await page.click('dialog.kt-modal label:nth-child(2) span'); await page.fill('#ktNote', 'Said a new set is coming'); await page.click('#ktSave'); await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => { const t = (await chrome.storage.local.get(['ppTouch', 'ppTouchDirty'])); const c = t.ppTouch.checks.find(x => x.kind === 'reached'); return { c, dirty: t.ppTouchDirty, cards: [...document.querySelectorAll('#ktPanel .kt-card')].map(x => x.dataset.kt), tabs: [...document.querySelectorAll('#ktPanel .kt-seg button')].map(b => b.textContent.trim()) }; });
  ok(r.c && r.c.client === 'Client A Media' && r.c.how === 'call' && r.c.note === 'Said a new set is coming' && r.c.by && Date.parse(r.c.until) > Date.now() + 25 * 864e5, 'Reached out is saved: how, note, who, ask again in 30 days: ' + JSON.stringify(r.c));
  ok(r.dirty === true, 'it is marked to share with the team');
  ok(!r.cards.includes('Client A Media') && /Snoozed 1/.test(r.tabs.join('|')), 'Client A Media left Gone quiet for Snoozed');

  // 6) Snooze Client C for 2 weeks from the menu.
  await page.click('#ktPanel .kt-card[data-kt="Client C Media"] [data-act=ktsnooze]'); await page.waitForSelector('.kt-menu'); await shot(page, 'snooze');
  await page.click('.kt-menu [data-z="2w"]'); await page.waitForTimeout(1000);
  const s = await page.evaluate(async () => ({ c: (await chrome.storage.local.get('ppTouch')).ppTouch.checks.find(x => x.kind === 'snooze'), cards: [...document.querySelectorAll('#ktPanel .kt-card')].map(x => x.dataset.kt) }));
  ok(s.c && s.c.client === 'Client C Media' && Math.round((Date.parse(s.c.until) - Date.now()) / 864e5) >= 13, 'Snooze 2 weeks is saved: ' + JSON.stringify(s.c));
  ok(s.cards.join('|') === 'Client D Media', 'only Client D Media is left to reach out to');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(!(await page.$('#ktPanel')), 'Escape closes the panel');

  // 7) Client page: switch, quiet bar, 12-month strip, history card; switching on another client.
  await page.goto('about:blank'); await page.goto(url('app.html#photos?client=' + encodeURIComponent('Client D Media'))); await page.waitForSelector('#photoCtl', { timeout: 30000 }); await page.waitForTimeout(1200);
  const c = await page.evaluate(() => ({ sw: !!(document.querySelector('#ktSw input') || {}).checked, bar: (document.getElementById('ktBar') || {}).innerText || '', months: document.querySelectorAll('#ktCal .kt-months>div').length, hist: !!document.getElementById('ktHist') }));
  ok(c.sw && /No dated work yet/.test(c.bar) && c.months === 12 && c.hist, 'client page: switch on, quiet bar, 12 months and history: ' + JSON.stringify(c));
  await shot(page, 'client');
  await page.goto('about:blank'); await page.goto(url('app.html#photos?client=' + encodeURIComponent('Client A Media'))); await page.waitForSelector('#ktCal', { timeout: 30000 }); await page.waitForTimeout(800);
  const ca = await page.evaluate(() => ({ bar: (document.getElementById('ktBar') || {}).innerText || '', vals: [...document.querySelectorAll('#ktCal .kt-months b')].map(b => b.textContent), hist: document.getElementById('ktHist').innerText }));
  ok(/Reached out/.test(ca.bar) && /Back on the list/.test(ca.bar), 'a reached-out client shows a calm bar with when it comes back: ' + ca.bar.replace(/\s+/g, ' ').slice(0, 160));
  ok(ca.vals.filter(v => v !== '–').length >= 3, 'the strip counts photos per month: ' + ca.vals.join(','));
  ok(/called/.test(ca.hist) && /Said a new set is coming/.test(ca.hist) && /Jordan Hale/.test(ca.hist), 'history card shows the check-in and contact');
  await shot(page, 'client-a');
  await page.goto('about:blank'); await page.goto(url('app.html#photos?client=' + encodeURIComponent('Client E Media'))); await page.waitForSelector('#ktSw', { timeout: 30000 }); await page.waitForTimeout(600);
  ok(!(await page.$eval('#ktSw input', i => i.checked)), 'an unwatched client has the switch off');
  await page.click('#ktSw .switch'); await page.waitForTimeout(1200);
  const e = await page.evaluate(async () => ({ on: ((await chrome.storage.local.get('ppTouch')).ppTouch.clients['Client E Media'] || {}).on, sel: !!document.getElementById('ktDays') }));
  ok(e.on === true && e.sel, 'switching it on watches the client and shows "after N days"');

  // 8) Clients list: Newest work column before Searching, a mark, Keep in touch and Gone quiet tabs.
  await page.goto('about:blank'); await page.goto(url('app.html#clients')); await page.waitForSelector('#clientList', { timeout: 30000 }); await page.waitForTimeout(1500);
  const l = await page.evaluate(() => {
    const L = document.getElementById('clientList'), row = L.querySelector('.clr2[data-name="Client A Media"]');
    const nw = row && row.querySelector('.ktnw'), swc = row && row.querySelector('.clsw');
    const tabs = [...document.querySelectorAll('#clientCmd .wseg button')].map(b => b.textContent.trim());
    return { col: L.classList.contains('ktcol'), head: [...L.querySelectorAll('.clh2>span')].map(s => s.textContent).includes('Newest work'), nw: nw ? nw.textContent : '', before: nw && swc ? nw.getBoundingClientRect().right <= swc.getBoundingClientRect().left + 2 : false,
      bell: !!(row && row.querySelector('.kt-bell')), tabs, over: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  ok(l.col && l.head && /Snoozed|quiet/.test(l.nw) && l.before && l.bell, 'Newest work column sits before Searching, with the mark: ' + JSON.stringify(l));
  ok(l.tabs.some(t => /^Keep in touch 5$/.test(t)) && l.tabs.some(t => /^Gone quiet 1$/.test(t)), 'Keep in touch 5 and Gone quiet 1 tabs: ' + l.tabs.join(' | '));
  ok(!l.over, 'no sideways scrolling');
  if (l.over) console.log(await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 8).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right)).join('\n')));
  await shot(page, 'clients');
  await page.click('.clr2[data-name="Client F Media"] input[data-act=cpick]'); await page.waitForSelector('#clientBulk .ktb'); await page.click('#clientBulk .ktb'); await page.waitForTimeout(1200);
  ok(await page.evaluate(async () => !!((await chrome.storage.local.get('ppTouch')).ppTouch.clients['Client F Media'] || {}).on), 'the floating bar\'s Keep in touch watches picked clients');
  for (const w of [1366, 1280]) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(500);
    const z = await page.evaluate(() => { const row = document.querySelector('.clr2[data-name="Client A Media"]'), nw = row.querySelector('.ktnw'), n = row.querySelector('.cname').getBoundingClientRect(); return { vis: nw.getBoundingClientRect().width > 40, over: document.documentElement.scrollWidth > window.innerWidth + 1, name: n.width > 100 }; });
    ok(z.vis && !z.over && z.name, 'at ' + w + ' px wide the column still fits: ' + JSON.stringify(z));
  }
  await page.setViewportSize({ width: 1600, height: 1000 });

  // 9) Settings › General › Keep in touch.
  await page.goto('about:blank'); await page.goto(url('app.html#settings')); await page.waitForSelector('#sxKt', { timeout: 30000 });
  await page.selectOption('#sKtDays', '45'); await page.waitForTimeout(600);
  const st = await page.evaluate(async () => ({ rows: [...document.querySelectorAll('#sxKt .sx-row b')].map(b => b.textContent), days: (await chrome.storage.local.get('ppTouch')).ppTouch.set.days }));
  ok(st.rows.includes('Quiet after') && st.rows.includes('Monthly reminder') && st.rows.includes('Files with no date in the name') && st.rows.includes('Check-in message') && st.days === 45, 'Settings group saves Quiet after: ' + JSON.stringify(st));
  await shot(page, 'settings');
  await page.evaluate(async () => { const t = (await chrome.storage.local.get('ppTouch')).ppTouch; t.set.days = 31; await chrome.storage.local.set({ ppTouch: t }); });

  // 10) While you were away: new work after a check-in, and a client going quiet.
  const w = await page.evaluate(async () => {
    const DAY = 864e5, x = new Date(Date.now() - 2 * DAY), name = (x.getMonth() + 1) + '.' + x.getDate() + '.' + String(x.getFullYear()).slice(2) + '.New.Set.jpg';
    await PP_TOUCH.all();   // remember today's state
    await FC.DB.putMany('photos', [0, 1, 2].map(i => ({ id: 'd:Client A Media/Registered images/2026/' + name + i, client: 'Client A Media', rel: 'Client A Media/Registered images/2026/' + name.replace('.jpg', '-' + i + '.jpg'), name: name.replace('.jpg', '-' + i + '.jpg'), folder: 'Client A Media/Registered images/2026', year: 2026, quarter: 4, day: 0, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, added: Date.now() })));
    await new Promise(r => setTimeout(r, 2500));
    const t0 = Date.now() - 1000;
    PP_TOUCH.forget();   // as after the next look for new photos
    const all = await PP_TOUCH.all(); await new Promise(r => setTimeout(r, 400));
    return { items: await PP_TOUCH.sinceItems(t0 - 60000), count: (await chrome.storage.local.get('ppTouchCount')).ppTouchCount, a: all.rows.find(r => r.name === 'Client A Media').quiet };
  });
  ok(w.a === false && w.items.some(i => i[0] === 'ok' && /Client A Media sent new work: 3 photos/.test(i[1]) && /(after|day) .*called them/.test(i[1]) && /Off the quiet list/.test(i[1])), 'While you were away: "sent new work … after X called them. Off the quiet list.": ' + JSON.stringify(w.items));
  ok(w.count && w.count.w >= 5, 'the pop-up number is kept: ' + JSON.stringify(w.count));

  // 10b) Ben: in the monthly check-in, also list clients who still send work but nobody has
  //     spoken with for a month (last Reached out, else when watching began).
  await page.evaluate(async () => { const t = (await chrome.storage.local.get('ppTouch')).ppTouch; t.set.day = Math.min(28, new Date().getDate()); t.clients['Client B Media'].since = new Date(Date.now() - 40 * 864e5).toISOString(); t.clients['Client B Media'].at = new Date().toISOString(); await chrome.storage.local.set({ ppTouch: t }); PP_TOUCH.forget(); });
  await page.goto('about:blank'); await page.goto(url('app.html#home')); await page.waitForSelector('#jobQuiet', { timeout: 30000 }); await page.waitForTimeout(800);
  const due = await page.evaluate(() => ({ title: document.querySelector('#jobQuiet .jt b').textContent, sub: document.querySelector('#jobQuiet .jt span').textContent, chips: [...document.querySelectorAll('#jobQuiet .kt-chip')].map(c => c.textContent.trim()) }));
  ok(/check-in: \d+ clients? to reach out to/.test(due.title) && due.chips.some(c => /^Client B Media no talk 40 days$/.test(c)) && /still sending work but nobody has spoken with them for over 30 days/.test(due.sub), 'the monthly check-in lists a client still sending work that nobody spoke with for 40 days: ' + JSON.stringify(due));
  await page.click('#jobQuiet .jb .btn'); await page.waitForSelector('#ktPanel'); await page.waitForTimeout(400);
  const dp = await page.evaluate(() => ({ sec: (document.querySelector('#ktPanel .kt-sec') || {}).textContent || '', b: (document.querySelector('#ktPanel .kt-card[data-kt="Client B Media"]') || {}).innerText || '', tab: document.querySelector('#ktPanel .kt-seg button').textContent }));
  ok(/Time for a check-in \(1\)/.test(dp.sec) && /No talk for 40 days/.test(dp.b) && /Still sending work/.test(dp.b) && /^To reach out/.test(dp.tab), 'the panel has a Time for a check-in section: ' + JSON.stringify(dp).replace(/\s+/g, ' ').slice(0, 300));
  await shot(page, 'due');
  await page.click('#ktPanel .kt-card[data-kt="Client B Media"] [data-act=ktreach]'); await page.waitForSelector('dialog.kt-modal[open]'); await page.click('#ktSave'); await page.waitForTimeout(1200);
  ok(!(await page.$('#ktPanel .kt-card[data-kt="Client B Media"]')), 'after Reached out it leaves the check-in list');
  await page.evaluate(async () => { const t = (await chrome.storage.local.get('ppTouch')).ppTouch; t.set.talk = 0; await chrome.storage.local.set({ ppTouch: t }); PP_TOUCH.forget(); });
  const off = await page.evaluate(async () => (await PP_TOUCH.all()).due.length);
  ok(off === 0, 'Settings can switch it off');

  // 10c) Ben: everything is kept. The daily backup carries Keep in touch, and restoring it on a
  //     fresh browser brings back watched clients, check-ins, contacts and settings.
  const bk = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory(), my = await root.getDirectoryHandle('My Drive', { create: true });
    await RS_DB.put('handles', 'bkDir', await my.getDirectoryHandle('PageProof Backup', { create: true }));
    const snap = await PP_SYNC.snapshot();
    const before = (await chrome.storage.local.get('ppTouch')).ppTouch;
    await chrome.storage.local.remove(['ppTouch', 'ppTouchTeam']);
    await PP_SYNC.restore(JSON.parse(JSON.stringify(snap)));
    const after = (await chrome.storage.local.get('ppTouch')).ppTouch || {};
    return { inSnap: !!(snap.touch && snap.touch.clients), clients: Object.keys(after.clients || {}).length === Object.keys(before.clients).length, checks: (after.checks || []).length === before.checks.length, contact: ((after.clients || {})['Client A Media'] || {}).contact, talk: (after.set || {}).talk };
  });
  ok(bk.inSnap && bk.clients && bk.checks && bk.contact && bk.contact.email === 'jordan@example.com' && bk.talk === 0, 'the backup carries Keep in touch and a restore brings it all back: ' + JSON.stringify(bk));

  // 11) Pop-up: "Clients gone quiet" row opens Home's list.
  const sp = await ctx.newPage(); await sp.setViewportSize({ width: 400, height: 760 });
  sp.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await sp.goto(url('popup.html')); await sp.waitForTimeout(1500);
  const pr = await sp.evaluate(() => { const b = document.querySelector('#nums [data-go="home?touch=1"]'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
  ok(/Clients gone quiet/.test(pr), 'the pop-up shows Clients gone quiet: ' + pr);
  await shot(sp, 'popup');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
