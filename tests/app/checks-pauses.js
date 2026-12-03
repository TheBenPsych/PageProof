// Pauses and cool-downs (2026-12-02, Ben: "how often we have to pause or take a break"): every
// robot check, "too many requests", broken-site rest, speed ladder step down, day limit and Keep
// searching break is kept as one line, with the searches in between and the speed setting at the
// time. Shown in Settings › How PageProof is doing and in the Save stats for Claude file.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  const r = await rs.evaluate(async () => {
    await chrome.storage.local.set({ fcKeep: { on: true, pace: 'Faster', ladder: true }, fcLadder: { g: { step: 3, at: Date.now(), cap: 3, day: new Date().toDateString() } }, rsSettings: { speed: 'quick' } });
    // 5 Google searches, then a robot check while Keep searching ran.
    for (let i = 0; i < 5; i++) statEngine({ engine: 'google', p: { runs: { google: { count: 2 } } }, start: Date.now() - 4000 }, 'done');
    PP_STATS.pause('google', 'robot', { ms: 3600000, job: 'keep' });
    await new Promise(r => setTimeout(r, 300));
    await PP_STATS.flush();
    // 3 more (one of them saved by another page first), then Google "stopped working".
    PP_STATS.ran('google', 2); await PP_STATS.flush();
    statEngine({ engine: 'google', p: { runs: {} } }, 'fail', 'No answer from the page.');
    await FC.engineResults({ google: 0 }, 'p1', true);    // one empty result: not a pause yet
    const all = await chrome.storage.local.get('fcEngines'); all.fcEngines.google.zeros = 9; await chrome.storage.local.set(all);
    await FC.engineResults({ google: 0 }, 'p2', true);    // the 10th in a row
    // A big search on Quick hits Bing's robot check; Instagram says "too many requests".
    PP_STATS.ran('bing', 4);
    PP_STATS.pause('bing', 'robotAsk', { job: 'fifty' });
    await PP_PACE.rest('instagram.com', '429');
    await PP_PACE.rest('https://news.example.com/a', 'robot check');
    // Google sends a blank page (limiting this connection): one pause, rested 20 minutes the first time (4.125).
    job = { id: 'tb', kind: 'keep', auto: true, engines: ['yandex'], pics: [] };
    const t = { engine: 'yandex', p: { runs: { yandex: {} } }, done() {} };
    try { await onLimited(t); } catch (e) { /* the page has no tasks: only the stats matter here */ }
    await new Promise(r => setTimeout(r, 300));
    await PP_STATS.flush();
    const st = await PP_STATS.all();
    return { pz: st.pz, c: st.days[PP_STATS.dayKey()].c };
  });
  const ev = r.pz.ev, g = ev.filter(e => e.src === 'google');
  ok(g.length === 2 && g[0].kind === 'robot' && g[0].since === 5 && g[0].ms === 3600000, 'A robot check is kept with the 5 searches before it ' + JSON.stringify(g[0]));
  ok(g[1].kind === 'zeros' && g[1].since === 3 && g[1].n === 10, 'Google found nothing 10 in a row: kept, with the searches since the last pause (2 + 1 = 3) ' + JSON.stringify(g[1]));
  ok(g[0].sp && g[0].sp.keep === 'Faster' && g[0].sp.lad === 40 && g[0].sp.big === 'quick', 'Each pause notes the speed setting at the time (Keep Faster, ladder 40 s, big searches Quick)');
  const b = ev.find(e => e.src === 'bing'), ig = ev.find(e => e.src === 'instagram.com'), web = ev.find(e => e.src === 'web');
  ok(b && b.kind === 'robotAsk' && b.since === 4 && b.job === 'fifty', 'A robot check in a search you watch is kept too');
  ok(ig && ig.kind === '429' && ig.ms === 3600000 && ig.n === 1, 'Instagram\'s "too many requests" is kept with its rest time');
  ok(web && web.kind === 'guard' && web.site === 'example.com' && !JSON.stringify(ev).includes('/a'), 'Another website\'s robot guard is kept by plain website name only');
  ok(r.c['pz.google.robot'] === 1 && r.c['pz.google.zeros'] === 1 && r.c['pz.google.min'] === 420, 'The day counts pauses and minutes resting per site');
  ok(r.pz.run.google === 0 && r.pz.run.bing === 0, 'The count of searches starts again after each pause');
  const bl = ev.find(e => e.src === 'yandex');
  ok(bl && bl.kind === 'blank' && bl.ms === 1200000 && bl.since === 1, 'A blank results page (limiting) is kept as a pause ' + JSON.stringify(bl));
  await rs.close();

  // ---- the page and the file
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('app.html#stats')); await page.waitForTimeout(2500);
  const txt = await page.textContent('#ssPauses');
  ok(/Pauses and cool-downs/.test(txt) && /Google Lens/.test(txt) && /Instagram/.test(txt) && /Keep Faster \(ladder 40 s\)/.test(txt) && /Big search quick/.test(txt), 'Settings › How PageProof is doing shows each site\'s pauses and the speed they happened at');
  const file = await page.evaluate(async () => PP_REPORT.text(await PP_REPORT.model('7')));
  const [top, raw] = file.split('----- full numbers (for Claude) -----');
  ok(/Pauses and cool-downs/.test(top) && /Google Lens: 2 pauses/.test(top) && /after 5 searches · Keep Faster \(ladder 40 s\)/.test(top), 'The stats file lists the pauses in plain words');
  let j = null; try { j = JSON.parse(raw); } catch (e) { /* bad */ }
  ok(j && j.pauses && j.pauses.ev.length === ev.length, 'and every pause line in the full numbers');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
