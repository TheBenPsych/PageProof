// Skip photos in a big search (2026-12-02, Ben): each photo square on a big search's page has a
// Skip button and a tick box (Skip ticked does several at once). A skipped photo is left out of
// this search only: its search tabs close, the square and the counts say Skipped, and Search it
// again puts it back once the search is done. Not the same as Stop searching this photo.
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
    const pics = n => Array.from({ length: n }, (_, i) => ({ i, name: 'photo' + i + '.jpg', thumb: px, w: 100, h: 80, links: [], runs: Object.fromEntries(E.map(e => [e, { state: 'wait' }])) }));
    await RS_DB.put('jobs', 'bgjob', { id: 'bgjob', created: new Date().toISOString(), kind: 'fifty', engines: E, bg: true, started: true, pics: pics(10) });
    const loc = { id: 'loc', created: new Date().toISOString(), kind: '', engines: E, started: true, finished: new Date().toISOString(), pics: pics(4) };
    loc.pics[3].runs = Object.fromEntries(E.map(e => [e, { state: 'done' }]));
    await RS_DB.put('jobs', 'loc', loc);
  });
  // ---- a search running in the small pinned tab (this page only watches it)
  await page.goto(url('revsearch.html?job=bgjob')); await page.waitForSelector('.nstrip');
  let a = await page.evaluate(() => ({ skip: document.querySelectorAll('.nfpw .nfskip').length, tick: document.querySelectorAll('.nfpw .nftick input').length, all: !!document.getElementById('skipAll'), sel: !!document.getElementById('skipSel') }));
  ok(a.skip === 10 && a.tick === 10, 'Every waiting photo square has a Skip button and a tick box (' + a.skip + ', ' + a.tick + ')');
  ok(a.all && a.sel, 'Tick all waiting is offered, and the picked photo has Skip this photo');
  await page.evaluate(() => document.querySelector('.nfpw[data-i="1"] .nfskip').click());
  ok(await page.evaluate(() => /Skipping/.test(document.querySelector('.nfpw[data-i="1"] .nfs').textContent)), 'The square says Skipping… at once');
  await page.waitForFunction(() => /Skipped/.test(document.querySelector('.nfpw[data-i="1"] .nfs').textContent) && !/Skipping/.test(document.querySelector('.nfpw[data-i="1"] .nfs').textContent), null, { timeout: 8000 }).catch(() => {});
  a = await page.evaluate(async () => { const j = await RS_DB.get('jobs', 'bgjob'); return { st: j.pics[1].runs.google.state, sk: !!j.pics[1].skipped, other: j.pics[2].runs.google.state, sq: document.querySelector('.nfpw[data-i="1"] .nfs').textContent, prog: document.getElementById('progCard').textContent, btn: !!document.querySelector('.nfpw[data-i="1"] .nfskip') }; });
  ok(a.sk && a.st === 'skip' && a.other === 'wait', 'Only that photo is skipped (saved with the search)');
  ok(/Skipped/.test(a.sq) && !a.btn, 'Its square says Skipped and has no Skip button any more (' + a.sq + ')');
  ok(/0 of 9 photos done/.test(a.prog) && /1 skipped/.test(a.prog), 'The counts leave it out and say 1 skipped');
  ok(await page.evaluate(() => /Skipped by you/.test(document.querySelector('.nfilm .nfh').textContent)), 'The key shows Skipped by you');
  // tick two, Skip ticked
  await page.evaluate(() => document.querySelector('.nfpw[data-i="3"] .nftick input').click()); await page.evaluate(() => document.querySelector('.nfpw[data-i="4"] .nftick input').click());
  ok(await page.evaluate(() => /Skip ticked \(2\)/.test(document.getElementById('skipTicked').textContent) && /2 ticked/.test(document.getElementById('skipBulk').textContent)), 'Ticking two photos shows Skip ticked (2)');
  await page.evaluate(() => document.querySelector('#skipTicked').click());
  await page.waitForFunction(() => document.querySelectorAll('.nfp.s-skip').length === 3 && !/Skipping/.test(document.querySelector('.nstrip').textContent), null, { timeout: 8000 }).catch(() => {});
  a = await page.evaluate(async () => { const j = await RS_DB.get('jobs', 'bgjob'); return { sk: j.pics.filter(p => p.skipped).map(p => p.i).join(), prog: document.getElementById('progCard').textContent }; });
  ok(a.sk === '1,3,4' && /3 skipped/.test(a.prog) && /of 7 photos done/.test(a.prog), 'Skip ticked skips both (' + a.sk + ')');
  await page.evaluate(() => document.querySelector('#skipAll').click());
  ok(await page.evaluate(() => R.skipTick.size === 7 && document.querySelectorAll('.nfpw.tk').length === 7), 'Tick all waiting ticks every photo not skipped');
  await page.evaluate(() => document.querySelector('#skipClear').click());
  ok(await page.evaluate(() => R.skipTick.size === 0), 'Clear unticks them');
  // ---- a photo being searched on this page: its tabs close and the search goes on
  await page.goto(url('revsearch.html?job=loc')); await page.waitForSelector('.nstrip');
  a = await page.evaluate(async () => {
    const p = job.pics[0], closed = [];
    api.tabs.remove = id => { closed.push(id); return Promise.resolve(); };
    p.runs.google.state = 'go'; p.runs.google.tabId = 4242;
    let fin = false;
    R.tasks.set(4242, { p, engine: 'google', tabId: 4242, done: () => { fin = true; }, start: Date.now() });
    renderResults();
    const hadBtn = !!document.querySelector('.nfpw[data-i="0"] .nfskip');
    document.querySelector('.nfpw[data-i="0"] .nfskip').click();
    await new Promise(r => setTimeout(r, 300));
    return { hadBtn, fin, closed: closed.join(), tasks: R.tasks.size, runs: job.engines.map(e => p.runs[e].state).join(), sq: document.querySelector('.nfpw[data-i="0"] .nfs').textContent, done3: !document.querySelector('.nfpw[data-i="3"] .nfskip') };
  });
  ok(a.hadBtn && a.fin && a.closed === '4242' && a.tasks === 0, 'Skipping the photo being searched closes its search tab and frees the search to go on');
  ok(a.runs === 'skip,skip,skip' && /Skipped/.test(a.sq), 'All its sites are skipped and the square says Skipped');
  ok(a.done3, 'A finished photo has no Skip button');
  await page.evaluate(() => document.querySelector('.nfpw[data-i="0"] .nfp').click()); await page.waitForSelector('#unskipSel');
  ok(/Skipped by you/.test(await page.textContent('#selcard')), 'The photo card says it was skipped by you');
  ok(await page.evaluate(() => /Search the rest \(2\)/.test(document.getElementById('restBtn').textContent)), 'Search the rest leaves the skipped photo out (2)');
  await page.evaluate(() => document.querySelector('#unskipSel').click()); await page.waitForTimeout(300);
  a = await page.evaluate(() => ({ runs: job.engines.map(e => job.pics[0].runs[e].state).join(), sk: !!job.pics[0].skipped, rest: document.getElementById('restBtn').textContent }));
  ok(a.runs === 'wait,wait,wait' && !a.sk && /Search the rest \(3\)/.test(a.rest), 'Search it again puts it back (' + a.rest + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
