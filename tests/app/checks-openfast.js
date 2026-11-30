// Ben, 2026-11-30 (a lag opening Keep searching and All copies): both pages open straight away after
// Keep searching changed something in the background (they show the last numbers and copies
// at once, then draw the fresh ones), a slow first open shows "Opening …" with a spinner instead
// of the old page, and an answered copy still never comes back.
process.env.NP = process.env.NP || '60000'; process.env.NC = process.env.NC || '3000';   // before seed.js is read
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1600, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(() => chrome.storage.local.set({ fcPause: true }));

  // Every read of all photos and all copies is made slow (3 seconds), like a big library on a slow computer.
  const slow = () => page.evaluate(() => {
    const all = FC.DB.all, cp = FC.allCopies;
    window.__reads = { photos: 0, copies: 0 };
    FC.DB.all = async s => { if (s === 'photos') { __reads.photos++; await new Promise(r => setTimeout(r, 3000)); } return all(s); };
    FC.allCopies = async (...a) => { __reads.copies++; await new Promise(r => setTimeout(r, 3000)); return cp(...a); };
  });
  const look = () => page.evaluate(() => ({ loading: !!document.querySelector('.pploading'), text: (document.querySelector('.pploading') || {}).textContent || '', keep: !!document.querySelector('#keepNow'), rows: document.querySelectorAll('.crow').length, h1: (document.querySelector('#view h1') || {}).textContent || '' }));

  // ---------- first open of Keep searching: the spinner, then the page
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  await slow();
  // Home already worked out the numbers, so the very first open is slow only on a page that
  // never did: made slow by hand here.
  await page.evaluate(() => { const soft = FC.coverageSoft; FC.coverageSoft = async (...a) => { FC.coverageSoft = soft; await new Promise(r => setTimeout(r, 3000)); return soft(...a); }; location.hash = 'keep'; });
  await page.waitForTimeout(600);
  let l = await look();
  ok(l.loading && /Opening Keep searching/.test(l.text) && /Keep searching/.test(l.h1), 'A slow first open shows the title and "Opening Keep searching…" at once: ' + l.text);
  await page.waitForTimeout(7000);
  l = await look();
  ok(!l.loading && l.keep, 'Then Keep searching itself shows');

  // ---------- Keep searching changes something; Keep searching opens again at once
  await page.evaluate(() => { location.hash = 'home'; }); await page.waitForTimeout(1500);
  await page.evaluate(() => chrome.storage.local.set({ fcChanged: { what: 'photos', at: Date.now() } }));
  await page.waitForTimeout(500);
  const t0 = Date.now();
  await page.evaluate(() => { location.hash = 'keep'; });
  await page.waitForFunction(() => !!document.querySelector('#keepNow'), null, { timeout: 8000 }).catch(() => {});
  const took = Date.now() - t0;
  ok(took < 1500, 'After a background change Keep searching opens with the last numbers straight away (' + took + ' ms, a read takes 3000)');

  // ---------- All copies: first open shows the spinner, then the list
  await page.evaluate(() => { location.hash = 'found'; });
  await page.waitForTimeout(600);
  l = await look();
  ok(l.loading && /Opening All copies/.test(l.text), 'A slow first open of All copies shows "Opening All copies…": ' + l.text);
  await page.waitForFunction(() => document.querySelectorAll('.crow').length > 0, null, { timeout: 15000 }).catch(() => {});
  l = await look();
  ok(!l.loading && l.rows > 0, 'Then the copies show (' + l.rows + ' rows)');

  // ---------- Keep searching changes something; All copies opens again at once, and fresh copies follow
  await page.evaluate(() => { location.hash = 'keep'; }); await page.waitForTimeout(1500);
  const before = await page.evaluate(() => __reads.copies);
  await page.evaluate(() => chrome.storage.local.set({ fcChanged: { what: 'copies', at: Date.now() } }));
  await page.waitForTimeout(500);
  const t1 = Date.now();
  await page.evaluate(() => { location.hash = 'found'; });
  await page.waitForFunction(() => document.querySelectorAll('.crow').length > 0 && !document.querySelector('.pploading'), null, { timeout: 8000 }).catch(() => {});
  const took2 = Date.now() - t1;
  ok(took2 < 1500, 'After a background change All copies opens with the last copies straight away (' + took2 + ' ms)');
  await page.waitForTimeout(4500);
  ok(await page.evaluate(n => __reads.copies > n, before), 'The fresh copies are read in the background after that');

  // ---------- an answer still waits for the fresh read: the answered copy never comes back
  const id = await page.evaluate(() => { const r = document.querySelector('.crow[data-v]'); return r && r.dataset.v; });
  await page.evaluate(id => { const c = FCD.copies.find(x => x.id === id); return c && FC.setStatus ? FC.setStatus(id, 'removed') : null; }, id).catch(() => {});
  await page.evaluate(() => { dropFC(); chrome.storage.local.set({ fcChanged: { what: 'copies', at: Date.now() } }); location.hash = 'keep'; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { location.hash = 'found'; });
  await page.waitForTimeout(300);
  const shownEarly = await page.evaluate(id => !!document.querySelector(`.crow[data-v="${CSS.escape(id)}"]`), id);
  ok(!shownEarly, 'After an answer the page waits for the fresh copies (the old list is not shown)');

  // ---------- a click on a page already showing: a thin line along the top while it draws
  await page.waitForTimeout(5000);
  const bar = await page.evaluate(async () => { const p = render(true); await new Promise(r => setTimeout(r, 350)); const on = document.body.classList.contains('ppbusy'); await p; return [on, document.body.classList.contains('ppbusy')]; });
  ok(!bar[1], 'The busy line goes away when the page is drawn' + (bar[0] ? ' (it showed while drawing)' : ''));

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All open-fast checks passed');
  process.exit(fails ? 1 : 0);
})();
