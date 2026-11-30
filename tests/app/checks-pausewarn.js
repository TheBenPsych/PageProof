// Keep searching paused also holds every big search (they run in the same pinned tab). New search,
// the search's own page and All searches say so, with a Resume button that starts it again.
const { start } = require('./h.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('revsearch.html?view=past')); await page.waitForSelector('.nhead');
  await page.evaluate(async () => {
    const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', E = ['google', 'yandex', 'bing'];
    const pics = Array.from({ length: 10 }, (_, i) => ({ i, name: 'photo' + i + '.jpg', thumb: px, w: 100, h: 80, links: [], runs: Object.fromEntries(E.map(e => [e, { state: 'wait' }])) }));
    await RS_DB.put('jobs', 'held', { id: 'held', created: new Date().toISOString(), kind: '', engines: E, bg: true, started: true, pics });
    await chrome.storage.local.set({ fcPause: Date.now() });
  });
  // ---- New search
  await page.goto(url('revsearch.html')); await page.waitForSelector('.nhead');
  ok(await page.evaluate(() => /Searching is paused/.test((document.getElementById('pauseBar') || {}).textContent || '') && /waits for it/.test(document.getElementById('pauseBar').textContent) && !!document.getElementById('pauseResume')), 'New search: paused bar with Resume');
  // ---- All searches
  await page.goto(url('revsearch.html?view=past')); await page.waitForSelector('.arun');
  let a = await page.evaluate(() => ({ bar: (document.getElementById('pauseBar') || {}).textContent || '', run: document.querySelector('.arun').textContent }));
  ok(/Searching is paused/.test(a.bar) && /big search below waits/.test(a.bar), 'All searches: paused bar above the running search');
  ok(/Paused/.test(a.run) && /press Resume/.test(a.run) && !/In the small pinned/.test(a.run), 'Its Running now card says Paused instead of the pinned tab');
  // ---- the search's own page
  await page.goto(url('revsearch.html?job=held')); await page.waitForSelector('.nres');
  a = await page.evaluate(() => ({ bar: (document.getElementById('pauseBar') || {}).textContent || '', pin: !!document.getElementById('bgBar') }));
  ok(/Searching is paused/.test(a.bar) && /won't move until you press Resume/.test(a.bar) && !a.pin, 'Search page: paused bar instead of "runs in the pinned tab"');
  await page.evaluate(() => document.getElementById('pauseResume').click()); await page.waitForTimeout(600);
  a = await page.evaluate(async () => ({ p: (await chrome.storage.local.get('fcPause')).fcPause, bar: !!document.getElementById('pauseBar'), pin: !!document.getElementById('bgBar') }));
  ok(!a.p && !a.bar && a.pin, 'Resume clears the pause and the bar goes at once');
  await page.evaluate(() => chrome.storage.local.set({ fcPause: Date.now() })); await page.waitForTimeout(600);
  ok(await page.evaluate(() => !!document.getElementById('pauseBar')), 'Pausing on another page brings the bar back at once');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
