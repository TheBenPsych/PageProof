// Bug check 3, Ben's picks 1, 3, 4 (2026-12-02):
//  1. Settings › Space used shows Saved searches (your photo's search copy and the results).
//  3. A Breaking News day that Google skipped (robot check) stays "to do" and runs again by itself.
//  4. Watching uses the kept library fingerprint list; a credit search reads only that client's photos.
// Made-up names only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async () => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    // a saved big search with a 300 KB search copy of the photo
    const blob = new Blob([new Uint8Array(300000)], { type: 'image/jpeg' });
    await RS_DB.put('jobs', 'rsTest1', { id: 'rsTest1', created: new Date().toISOString(), kind: 'fifty', engines: ['bing'], finished: true, pics: [{ i: 0, name: 'a.jpg', blob, thumb: 'data:image/jpeg;base64,AAAA', links: [], runs: {} }, { i: 1, name: 'b.jpg', blob, links: [], runs: {} }] });
  });

  // ---- 1. Space used
  await page.goto(url('app.html#health?tab=space'));
  let txt = '';
  for (let i = 0; i < 30 && !/Saved searches/.test(txt); i++) { await page.waitForTimeout(500); txt = await page.evaluate(() => (document.getElementById('sxParts') || document.body).innerText); }
  ok(/Saved searches[^\n]*\(1 searches, 1 of them big\)/.test(txt), 'Space used lists Saved searches with how many');
  const sz = await page.evaluate(() => state.storage && state.storage.sizes.srch);
  ok(sz >= 600000 && sz < 700000, 'its size counts the search copies of the photos (' + sz + ' bytes)');

  // ---- 4. Watching / credit search fingerprints
  const w = await page.evaluate(async () => {
    const look = 'ffff0000ffff0000';
    await FC.DB.putMany('photos', [{ id: 'd:Dana Example/a.jpg', client: 'Dana Example', name: 'a.jpg', look, lookV: 1 }, { id: 'd:Lee Sample/b.jpg', client: 'Lee Sample', name: 'b.jpg', look: '0f0f0f0f0f0f0f0f', lookV: 1 }]);
    FC.touch('photos'); PP_WATCH.dropLooks();
    const lib = await PP_WATCH.looks('');
    const dana = await PP_WATCH.looks('Dana Example');
    return { lib: !!lib.lib && lib.a instanceof Uint32Array, hit: PP_WATCH.nearest(lib, 'ffff0000ffff0001', ''), dana: dana.map(p => p.client), dhit: PP_WATCH.nearest(dana, look, 'Dana Example'), miss: PP_WATCH.nearest(await PP_WATCH.looks('Lee Sample'), look, 'Lee Sample') };
  });
  ok(w.lib && w.hit && w.hit.photo === 'd:Dana Example/a.jpg' && w.hit.dist === 1, 'Watching compares with the kept library fingerprint list ' + JSON.stringify(w.hit));
  ok(w.dana.join() === 'Dana Example' && w.dhit && !w.miss, 'a credit search reads only that client\'s photos');

  // ---- 3. Breaking News: Google resting -> the day stays to do and is tried again later
  const b = await page.evaluate(async () => {
    await PP_NEWS.addClient('Pat Sample'); await PP_NEWS.updClient('Pat Sample', x => { x.sites = ['nowhere.example']; });
    globalThis.PP_NEWS_URL = () => 'http://127.0.0.1:9/search';
    const until = Date.now() + 30 * 60000;
    await chrome.storage.local.set({ fcRest: { google: until } });
    const day = PP_NEWS.addDays(PP_NEWS.yesterday(), -1);
    await PP_NEWS.runDay(day, { by: 'auto' });
    const d = await PP_NEWS.getDay(day);
    const miss = await PP_NEWS.missing();
    const retry = (await chrome.storage.local.get('bnRetry')).bnRetry;
    await new Promise(r => setTimeout(r, 1500));
    const alarm = await new Promise(r => chrome.alarms.get('bnRetry', r));
    return { day, done: d.done, retryAt: d.retryAt, until, inMiss: miss.includes(day), retry, alarm: alarm && alarm.scheduledTime };
  });
  ok(b.done === false && b.inMiss, 'a day Google skipped stays "to do" ' + JSON.stringify({ done: b.done, inMiss: b.inMiss }));
  ok(b.retryAt >= b.until && b.retry && b.retry.day === b.day, 'it is set to run again after Google\'s rest');
  ok(b.alarm && b.alarm >= b.until, 'the background sets a reminder for that time');
  await page.goto(url('app.html#bn?day=' + b.day)); await page.waitForTimeout(1500);
  const card = await page.evaluate(() => document.body.innerText);
  ok(/was partly searched/.test(card) && /by itself at/.test(card), 'the day says it was partly searched and will run again by itself');
  // A pretend Google answering with no results (4.133: an unreadable page no longer counts as searched).
  const srv = require('http').createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<html><body><div id="search"></div></body></html>'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const gBase = 'http://127.0.0.1:' + srv.address().port;
  const b2 = await page.evaluate(async ({ day, gBase }) => {
    // Google back: the day finishes
    await chrome.storage.local.set({ fcRest: {} });
    globalThis.PP_NEWS_URL = () => gBase + '/search';
    await PP_NEWS.runDay(day, { by: 'auto' });
    const d2 = await PP_NEWS.getDay(day);
    return { done2: d2.done, retry2: d2.retryAt };
  }, { day: b.day, gBase });
  srv.close();
  ok(b2.done2 === true && !b2.retry2, 'once Google answers, the day is done ' + JSON.stringify(b2));

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
