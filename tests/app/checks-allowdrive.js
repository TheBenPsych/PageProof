// 4.95 (Ben: "Drive constantly needs to be allowed"): the pop-up's Allow opens the Reconnect page
// in a normal tab (the browser's question can't show in the pop-up), the bar says why it's asking
// (after the update / after the browser restarted), the Reconnect page shows the browser's box
// with "Allow on every visit" marked, how often it asked, whether it was remembered, and a Drive
// that isn't answering offers Try again first (picking the folder again comes second).
const { start } = require('./h.js'); const { seed } = require('./seed.js');
process.env.NP = process.env.NP || '60'; process.env.NC = process.env.NC || '3';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, sw, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(async () => { await FC.setKeep({ on: true }); await chrome.storage.local.set({ ppTheme: 'light', ppReconnectVer: chrome.runtime.getManifest().version }); });

  // The pop-up: why it asks, and Allow opens the Reconnect page without asking in the pop-up.
  const pop = async why => {
    const sp = await ctx.newPage(); await sp.setViewportSize({ width: 340, height: 500 });
    sp.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
    await sp.goto(url('popup.html')); await sp.waitForSelector('#tools');
    await sp.evaluate(w => { window.activeTab = async () => ({ id: 1, url: 'about:blank', title: '' }); window.close = () => { window.closedIt = 1; }; FC.allowDrive = async () => { window.askedHere = 1; return true; }; return chrome.storage.local.set({ fcNeedsAllow: Date.now(), fcNeedsAllowWhy: w, fcDriveOk: 0 }); }, why);
    await sp.evaluate(() => draw()); await sp.waitForTimeout(300);
    return sp;
  };
  let sp = await pop('update');
  ok(/Drive needs one click\s*after the update/.test(await sp.evaluate(() => document.querySelector('.ibar').textContent.replace(/\s+/g, ' '))), 'pop-up bar: "Drive needs one click after the update"');
  await sp.close();
  sp = await pop('restart');
  ok(/after the browser restarted/.test(await sp.evaluate(() => document.querySelector('.ibar').textContent)), 'pop-up bar: "after the browser restarted"');
  const opened = ctx.waitForEvent('page', { timeout: 8000 }).catch(() => null);
  await sp.evaluate(() => document.getElementById('allow').click());
  const rp = await opened;
  ok(rp && /app\.html#reconnect$/.test(rp.url()), 'Allow in the pop-up opens the Reconnect page in a tab: ' + (rp && rp.url()));
  ok(!(await sp.evaluate(() => window.askedHere)), 'the pop-up never asks the browser itself (its question could count as No)');
  await sp.close(); if (rp) await rp.close();

  // 2026-12-01 (Ben: "Drive needs one click" stayed in the pop-up after the update while Health
  // said Connected and searching ran): a page that really reads Drive clears the leftover note,
  // and the pop-up trusts that. A real loss still shows the bar.
  sp = await pop('update');
  ok(!!(await sp.evaluate(() => document.querySelector('.ibar'))), 'real "needs one click" (nothing read Drive lately): the bar shows');
  const st = await sp.evaluate(async () => { const d = await FC.driveState(true); await new Promise(r => setTimeout(r, 300)); const o = await chrome.storage.local.get(['fcNeedsAllow', 'fcDriveOk']); return { d, need: o.fcNeedsAllow, ok: o.fcDriveOk }; });
  ok(st.d === 'granted' && !st.need && st.ok > 0, 'Drive read fine: the leftover note is cleared and fcDriveOk is set: ' + JSON.stringify(st));
  await sp.evaluate(() => chrome.storage.local.set({ fcNeedsAllow: Date.now(), fcStatus: { state: 'allow', text: 'Picked up after the update. Your browser needs one click', beat: Date.now() } }));
  await sp.evaluate(() => draw()); await sp.waitForTimeout(300);
  const t2 = await sp.evaluate(() => document.body.textContent.replace(/\s+/g, ' '));
  ok(!/Drive needs one click/.test(t2) && !/needs one click to let/.test(t2), 'Drive read in the last 2 minutes: no "Drive needs one click" bar, even with an old note and an old Keep searching line');
  await sp.evaluate(() => chrome.storage.local.set({ fcDriveOk: Date.now() - 5 * 60000 }));
  await sp.evaluate(() => draw()); await sp.waitForTimeout(300);
  ok(!!(await sp.evaluate(() => document.querySelector('.ibar'))), 'no Drive read for 5 minutes and the note is set: the bar comes back (the real warning stays)');
  await sp.evaluate(() => chrome.storage.local.set({ fcNeedsAllow: 0, fcStatus: null }));
  await sp.close();

  // The Reconnect page: the box with "Allow on every visit" marked, and how often it asked.
  const now = Date.now();
  await page.evaluate(n => chrome.storage.local.set({ fcNeedsAllowWhy: 'closed', fcAllowKept: null, fcAllowLog: [{ at: n - 9 * 86400000, lost: 'update' }, { at: n - 3600000, lost: 'update' }, { at: n - 1800000, lost: 'closed' }, { at: n - 60000, asked: 1, got: 'granted' }] }), now);
  // Ready = the Reconnect page is drawn (an empty page right after a reload counted as ready, so
  // the check sometimes read the page before it was drawn) and not still checking.
  const rcReady = () => page.waitForFunction(() => { const v = document.getElementById('view'); return v && /Allow on every visit/.test(v.textContent) && !/Checking…/.test(v.textContent) && typeof state !== 'undefined' && !state.rcBusy; }, null, { timeout: 30000 }).catch(() => {});
  await page.goto(url('app.html#reconnect')); await rcReady();
  const t = await page.evaluate(() => document.getElementById('view').textContent.replace(/\s+/g, ' '));
  ok(/Allow on every visit/.test(t) && /asked 2 times in the last 7 days/.test(t), 'Reconnect shows the "Allow on every visit" box and "asked 2 times in the last 7 days"');
  ok(/every PageProof tab was closed/.test(t), 'Reconnect says why: every PageProof tab was closed');
  await page.evaluate(n => chrome.storage.local.set({ fcAllowKept: { at: n, after: 'restart' } }), now);
  await page.reload(); await page.waitForTimeout(500); await rcReady();
  const kt = await page.evaluate(() => document.getElementById('view').textContent.replace(/\s+/g, ' '));
  ok(/remembered it by itself after the last restart/.test(kt), 'after a restart with no click: "remembered it by itself"' + (/remembered it by itself after the last restart/.test(kt) ? '' : ' (page says: ' + kt.slice(-260) + ' · kept ' + JSON.stringify(await page.evaluate(async () => (await chrome.storage.local.get('fcAllowKept')).fcAllowKept)) + ')'));

  // Drive not answering: Try again first, Pick the folder again second.
  await page.evaluate(() => { FC.driveStateSoft = async () => 'offline'; state.rc = null; V.reconnect.after(); });
  await page.waitForFunction(() => !!document.querySelector('#view [data-act="driveretry"]'), null, { timeout: 15000 }).catch(() => {});
  const b = await page.evaluate(() => [...document.querySelectorAll('#view [data-act="driveretry"], #view [data-act="drivepick"]')].map(x => x.dataset.act + (x.classList.contains('primary') ? '*' : '')));
  ok(b.join(',') === 'driveretry*,drivepick', 'Drive not answering: Try again (blue) comes before Pick the folder again: ' + b.join(','));

  // The background works out why: just updated / just started / tabs closed.
  const c = await sw.evaluate(() => { const n = Date.now(); return [driveCause({ ppUpdatedAt: n - 60000 }, n), driveCause({ ppStartedAt: n - 60000 }, n), driveCause({ ppUpdatedAt: n - 3600000, ppStartedAt: n - 7200000 }, n)]; });
  ok(c.join(',') === 'update,restart,closed', 'why it asks: ' + c.join(','));
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
