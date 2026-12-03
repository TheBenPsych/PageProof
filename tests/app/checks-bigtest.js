// Tools › Big shoots test (2026-12-03, Ben): a folder picked by hand is sorted the Smart way, the
// Smart frames are searched first and every other frame after, and the report says what Smart
// caught or missed. The photos never become client photos.
const { start } = require('./h.js');
const path = require('path');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(() => chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } }));
  await page.goto(url('app.html#bigtest')); await page.waitForTimeout(1500);
  ok(await page.isVisible('#btStart [data-act="btpick"]'), 'The test page opens with Pick the test folder');
  // A made-up 150-frame shoot: 5 moments of 30 frames each (drawn here), one frame in a Selects folder.
  const r = await page.evaluate(async () => {
    const opened = [];
    RS_JOB.open = async job => { opened.push(job.id); };            // no real searches in the check
    const draw = async (s, f) => {
      const c = new OffscreenCanvas(400, 300), x = c.getContext('2d');
      let seed = s * 9973 + 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) { const v = rnd() > 0.5 ? 230 : 25; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(gx * 50 + (f % 3), gy * 37.5 + (f % 2), 50, 37.5); }
      return new File([await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })], 'x.jpg', { type: 'image/jpeg' });
    };
    const handles = new Map();
    for (let s = 0; s < 5; s++) for (let f = 0; f < 30; f++) {
      const rel = (s === 2 && f === 7 ? 'Selects/' : '') + 'DSC_' + String(4000 + s * 30 + f) + '.jpg';
      const file = await draw(s, f);
      handles.set(rel, { getFile: async () => new File([file], rel.split('/').pop(), { type: 'image/jpeg' }) });
    }
    const t = { id: 'btcheck', name: 'Red carpet test A', folder: 'Red carpet', created: new Date().toISOString(), state: 'reading', hide: false,
      frames: [...handles.keys()].map(rel => ({ id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) })), jobs: { 1: [], 2: [] } };
    await PP_BIGTEST.put(t); BT.open = t.id; history.replaceState(null, '', '#bigtest?id=' + t.id);
    const photosBefore = (await FC.DB.all('photos')).length;
    await btRun(t, handles);
    const t2 = await PP_BIGTEST.get('btcheck');
    const j1 = await Promise.all(t2.jobs[1].map(id => RS_DB.get('jobs', id))), j2 = await Promise.all(t2.jobs[2].map(id => RS_DB.get('jobs', id)));
    return { state: t2.state, sort: t2.sort, n1: j1.reduce((a, j) => a + j.pics.length, 0), n2: j2.reduce((a, j) => a + j.pics.length, 0), jobs2: j2.length, opened: opened.length,
      firstQueued: opened[0] === t2.jobs[1][0], tagged: j1.every(j => j.bigTest && j.bigTest.ph === 1), likely: t2.frames.filter(f => f.why && f.why.length).map(f => f.id),
      leads: t2.frames.filter(f => f.lead).length, photosAfter: (await FC.DB.all('photos')).length, photosBefore, fcIds: [...j1, ...j2].some(j => j.pics.some(p => p.fcId)) };
  });
  console.log(JSON.stringify(r));
  ok(r.state === 'running' && r.sort && r.sort.big === 1 || r.sort.big === 2, 'The folder is read and sorted the Smart way (' + JSON.stringify(r.sort) + ')');
  ok(r.leads >= 4 && r.leads <= 12, 'Look-alike sets get one lead frame each (' + r.leads + ' leads)');
  ok(r.likely.includes('Selects/DSC_4067.jpg'), 'A frame in a Selects folder is a likely frame');
  ok(r.n1 > 0 && r.n1 < 25 && r.n1 + r.n2 === 150, 'Search 1 has only the Smart frames (' + r.n1 + '), search 2 every other frame (' + r.n2 + ')');
  ok(r.jobs2 === Math.ceil(r.n2 / 50), 'At most 50 photos per search (' + r.jobs2 + ' searches for the rest)');
  ok(r.firstQueued && r.tagged, 'The Smart search is queued first');
  ok(r.photosAfter === r.photosBefore && !r.fcIds, 'The test photos are not added to any client');
  // Pretend the searches ran: the lead of moment 1 finds page A; another frame of moment 1 finds A and
  // page B (Smart wakes that set, so B counts as caught); a resting frame of a moment whose lead found
  // nothing finds page C (missed by Smart).
  const rep = await page.evaluate(async () => {
    const t = await PP_BIGTEST.get('btcheck');
    const F = id => t.frames.find(f => f.id === id);
    const set0 = t.frames.filter(f => f.bigSet && f.bigSet === F('DSC_4000.jpg').bigSet);
    const lead0 = set0.find(f => f.lead), other0 = set0.find(f => !f.lead && f.ph === 2);
    const set3 = t.frames.filter(f => f.bigSet && f.bigSet === F('DSC_4095.jpg').bigSet), rest3 = set3.find(f => f.ph === 2);
    const link = (u, s) => ({ url: u, site: s, rescued: true, pct: 90, thumb: '' });
    const add = { [lead0.id]: [link('https://news-a.example/story', 'news-a.example')], [other0.id]: [link('https://news-a.example/story', 'news-a.example'), link('https://blog-b.example/post', 'blog-b.example')], [rest3.id]: [link('https://shop-c.example/item', 'shop-c.example')] };
    const base = Date.now() - 3600000;
    for (const id of [...t.jobs[1], ...t.jobs[2]]) {
      const j = await RS_DB.get('jobs', id);
      j.pics.forEach((p, k) => { p.t0 = base + (j.bigTest.ph - 1) * 1800000; for (const e of Object.keys(p.runs)) p.runs[e] = { state: 'done', at: p.t0 + 60000 + k * 1000 }; p.links = add[p.btId] || []; });
      j.finished = new Date().toISOString();
      await RS_DB.put('jobs', id, j);
    }
    const rp = await PP_BIGTEST.report(t);
    return { pages: rp.pages, caught: rp.caught, missed: rp.missed, woken: rp.wokenN, smartN: rp.smartN, n1: rp.n1, n2: rp.n2, set0: set0.length, missedSite: rp.rows.filter(x => !x.smart).map(x => x.site), how: rp.rows.map(x => x.site + ':' + x.how) };
  });
  console.log(JSON.stringify(rep));
  ok(rep.pages === 3 && rep.caught === 2 && rep.missed === 1, 'Report: 3 pages found, Smart caught 2, missed 1');
  ok(rep.missedSite.join() === 'shop-c.example', 'The missed page is the one only a resting frame found');
  ok(rep.woken === rep.set0 - 1 && rep.smartN === rep.n1 + rep.woken, 'A set whose lead found a copy counts as searched by Smart (' + rep.woken + ' woken frames)');
  ok(rep.how.includes('blog-b.example:woken') && rep.how.includes('news-a.example:lead'), 'Each page says how Smart found it (' + rep.how.join(', ') + ')');
  await page.evaluate(() => render(true)); await page.waitForTimeout(1200);
  const ui = await page.evaluate(() => ({ verdict: (document.querySelector('#btVerdict') || {}).textContent || '', rows: document.querySelectorAll('.bttab tbody tr').length, miss: document.querySelectorAll('.bttab tr.miss').length, run: !!document.querySelector('#btRun'), print: !!document.querySelector('[data-act="btprint"]') }));
  ok(/Smart caught 2 of 3 pages/.test(ui.verdict) && ui.rows === 3 && ui.miss === 1 && !ui.run && ui.print, 'The report shows the verdict, the copies table and Print (' + ui.verdict + ')');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'bigtest-report.png'), fullPage: true }).catch(() => {});
  await page.click('[data-act="bthide"]'); await page.waitForTimeout(800);
  ok(/Test shoot/.test(await page.textContent('#btReport h2')), 'Hide the name puts "Test shoot" on the report');
  // print layout: only the report
  await page.evaluate(() => document.body.classList.add('btprinting')); await page.emulateMedia({ media: 'print' });
  const pv = await page.evaluate(() => ({ side: getComputedStyle(document.querySelector('.side')).display, top: getComputedStyle(document.querySelector('.top')).display, rep: getComputedStyle(document.querySelector('#btReport')).display, btn: document.querySelector('[data-act="btprint"]').getClientRects().length ? 'shown' : 'none' }));
  console.log(JSON.stringify(pv));
  ok(pv.side === 'none' && pv.top === 'none' && pv.rep !== 'none' && pv.btn === 'none', 'Printing shows only the report');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'bigtest-print.png'), fullPage: true }).catch(() => {});
  await page.emulateMedia({ media: 'screen' }); await page.evaluate(() => document.body.classList.remove('btprinting'));
  // the list and the Tools card
  await page.goto(url('app.html#tools')); await page.waitForTimeout(1200);
  ok(await page.isVisible('#btTool a[href="#bigtest"]'), 'Tools shows a Big shoots test card');
  await page.evaluate(() => { BT.open = ''; location.hash = 'bigtest'; }); await page.waitForTimeout(1200);
  ok((await page.$$('#btList .btrow')).length === 1, 'The test page lists the test');
  await page.click('[data-act="btopen"]'); await page.waitForTimeout(1200);
  await page.click('[data-act="btdel"]'); await page.waitForTimeout(1000);
  ok(!(await PP_LIST(page)), 'Delete this test removes it');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
async function PP_LIST(page) { return page.evaluate(async () => (await PP_BIGTEST.list()).length); }
