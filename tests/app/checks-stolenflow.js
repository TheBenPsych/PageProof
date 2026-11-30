// The whole Stolen claim, start to finish, the way the team does it (2026-11-30 double check):
// Stolen opens "Finish this claim" in the copy panel; Part 1 (right photo, on their page, viable
// company); Capture now makes a real capture of a pretend page and saving the pack ticks Capture
// and the evidence report by themselves; the legal portal form (Date of Infringement from the page's
// own date, the case number from the saved pack); Finish later and Not finished; Sent to legal;
// a LinkedIn post's hidden date in the steps and the form; the waiting-for-a-capture warning;
// the 3-year limit tag; and Undo of a Stolen while its steps are open.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const PAGE = '<!doctype html><html><head><title>Pretend story</title><meta property="article:published_time" content="2025-03-10T15:00:00Z"></head><body><h1>A pretend story</h1><img src="https://flowsite.test/wp-content/uploads/pic.jpg" width=600 height=400><p>' + 'Words. '.repeat(300) + '</p></body></html>';
  await ctx.route('https://flowsite.test/**', r => r.fulfill({ contentType: 'text/html', body: PAGE }));
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  const T = (ms = 900) => page.waitForTimeout(ms);
  // One new copy on the pretend site: the same photo (98%) and PageProof found it on their page.
  const id = await page.evaluate(async () => {
    const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k);
    const c = (await FC.allCopies()).find(x => x.status === 'new' && !/^news/.test(x.site));
    Object.assign(c, { url: 'https://flowsite.test/story/1', key: 'flowsite.test/story/1', site: 'flowsite.test', match: 'same', pct: 98, firstSeen: new Date().toISOString(), img: 'https://flowsite.test/wp-content/uploads/pic.jpg' }); delete c.pf;
    await FC.DB.put('copies', c);
    k['flowsite.test'] = 'company'; await FC.meta.set('siteKinds', k);
    FC.touch('copies'); return c.id;
  });
  const cl = () => page.evaluate(async id => ((await FC.meta.get('claims')) || {})[id] || {}, id);
  const steps = () => page.evaluate(() => [...document.querySelectorAll('#claimsteps .clstep')].map(s => s.dataset.step + ':' + (s.classList.contains('y') ? 'done' : s.classList.contains('s') ? 'skip' : s.classList.contains('lock') ? 'lock' : s.classList.contains('cur') ? 'next' : 'todo')).join(' '));
  const tabN = f => page.evaluate(f => { const b = [...document.querySelectorAll('[data-act="ffilter"]')].find(x => x.dataset.v === f); return b ? +b.querySelector('span').textContent : -1; }, f);

  // ---- 1. Stolen opens the steps; Part 1 step 1 is already ticked by PageProof
  await page.goto(url('app.html#found')); await T(1800);
  await page.evaluate(id => ACTS.openrow(id), id); await T(3000);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await T(1500);
  ok(await page.evaluate(async id => (await FC.DB.get('copies', id)).status === 'stolen' && state.open === id, id), 'Stolen is saved and the copy stays open');
  ok(await page.evaluate(() => /Same photo: 98% lines up/.test(document.querySelector('#claimsteps .clstep[data-step=good]').innerText)), 'step 1 already knows it is the same photo (98%)');
  await page.locator('#claimsteps [data-act="clyes"][data-v="onPage"]').click(); await T(1200);
  let s = await steps();
  ok(s === 'good:done owner:next capture:lock report:lock portal:lock', 'the steps: after Yes, it is there: right photo done, owner next, Part 2 locked (' + s + ')');
  ok(await page.evaluate(() => /Step 2 of 5/.test(document.querySelector('#claimsteps .cshero').textContent) && /1 of 5 steps done/.test(document.querySelector('#claimsteps .csn').textContent)), 'the header says Step 2 of 5 and 1 of 5 steps done');

  // ---- 2. Seemingly viable opens Part 2 at Capture
  await page.locator('#claimsteps [data-act="entstatus"]').click(); await T(1500);
  s = await steps();
  ok(s === 'good:done owner:done capture:next report:todo portal:todo', 'Seemingly viable opens Part 2 at Capture (' + s + ')');
  ok(await page.locator('.dfoot [data-act="clsent"][disabled]').count() === 1, 'Sent to legal stays greyed until capture and report are done or skipped');

  // ---- 3. Capture now: a real capture; saving the pack ticks Capture and the report
  const vp = ctx.waitForEvent('page', { predicate: x => x.url().includes('viewer.html'), timeout: 180000 });
  await page.locator('#claimsteps .clstep.on [data-act="capturecopy"]').click();
  const v = await vp;
  v.on('pageerror', e => { fails++; console.log('PAGEERROR viewer', String(e).slice(0, 300)); });
  await v.waitForSelector('#pack');
  await v.waitForFunction(() => !document.getElementById('pack').disabled, null, { timeout: 180000 });
  await v.fill('#caseRef', 'CASE-4242');
  const dl = v.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await v.click('#pack');
  const anyway = await v.waitForSelector('#ckAnyway', { state: 'visible', timeout: 4000 }).catch(() => null);
  if (anyway) await v.click('#ckAnyway');
  ok(!!(await dl), 'the evidence pack is saved from the capture page');
  // the PageProof page makes the report by itself (it downloads a PDF)
  let rep = false;
  for (let i = 0; i < 40 && !rep; i++) { await T(500); rep = await page.evaluate(async () => ((await chrome.storage.local.get('fcReports')).fcReports || []).some(r => /flowsite\.test/.test(r.url))); }
  ok(rep, 'the evidence report is made by itself after the pack is saved');
  await v.close(); await page.bringToFront(); await T(1800);
  s = await steps();
  ok(s === 'good:done owner:done capture:done report:done portal:next', 'without a reload, Capture and the report are ticked and the portal form is next (' + s + ')');
  ok(await page.evaluate(async id => !!(await FC.DB.get('copies', id)).packAt, id), 'the copy is marked captured');

  // ---- 4. The legal portal form
  const pv = await page.evaluate(() => { const p = document.getElementById('portalcard'); if (!p) return null; const g = k => { const r = p.querySelector(`[data-v="${k}"]`); return r ? r.querySelector('.pv') ? r.querySelector('.pv').textContent.trim() : r.textContent.trim() : null; }; return { inf: NT.portal.v.infDate, why: NT.portal.v.infDateWhy, caseNo: NT.portal.v.caseNo, grab: NT.portal.v.screengrab, dom: NT.portal.v.domain, infRow: g('infDate') }; });
  ok(pv && pv.inf === new Date('2025-03-10T15:00:00Z').toLocaleDateString('en-US') && /date tag/.test(pv.why), 'Date of Infringement comes from their page\'s own date: ' + JSON.stringify(pv && [pv.inf, pv.why]));
  ok(pv && pv.caseNo === 'CASE-4242' && /\.zip$/.test(pv.grab || '') && pv.dom === 'flowsite.test', 'the form has the case number and pack name from the saved capture: ' + JSON.stringify(pv && [pv.caseNo, pv.grab]));
  ok(await page.locator('.dfoot [data-act="clsent"]:not([disabled])').count() === 1, 'Sent to legal can now be pressed');

  // ---- 5. Finish later, Not finished, Continue
  const nf0 = await tabN('Not finished');
  await page.locator('.dfoot [data-act="cllater"]').click(); await T(1500);
  ok(await page.evaluate(id => state.open !== id, id), 'Finish later opens the next copy');
  ok((await cl()).at === 'Put it in the legal portal', 'Finish later remembers the step: ' + (await cl()).at);
  await page.locator('[data-act="ffilter"][data-v="Not finished"]').click(); await T(1500);
  const row = await page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${CSS.escape(id)}"]`); return r && { chip: (r.querySelector('.clchip') || {}).textContent }; }, id);
  ok(row && /5 of 5/.test(row.chip), 'Not finished lists it at 5 of 5: ' + JSON.stringify(row));
  const wait = await page.evaluate(async id => (await needsCapture()).up.some(c => c.id === id), id);
  ok(!wait, 'it is not in the waiting-for-a-capture warning (it was captured)');
  await page.evaluate(id => ACTS.openrow(id), id); await T(1200);
  ok(await page.evaluate(() => { const o = document.querySelector('#claimsteps .clstep.on'); return o && o.dataset.step === 'portal'; }), 'opening it again goes straight to the portal step');

  // ---- 6. Sent to legal
  await page.locator('.dfoot [data-act="clsent"]').click(); await T(1500);
  const c6 = await cl();
  ok(!!c6.sent && c6.by === 'Ben Tester', 'Sent to legal saves the date and your name (' + c6.by + ')');
  ok(await tabN('Not finished') === nf0 - 1 || await tabN('Not finished') < nf0, 'it leaves Not finished');
  await page.evaluate(() => { state.fFilter = 'Stolen'; state.fView = 'list'; state.fq = 'flowsite'; render(true); }); await T(1500);
  ok(await page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${CSS.escape(id)}"]`); return !!r && [...r.querySelectorAll('.tag.ok')].some(t => /Sent to legal/.test(t.textContent)); }, id), 'the Stolen tab shows "Sent to legal" on the row');


  // ---- 6b. The Not finished step chip follows the real next step
  const id6 = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.status === 'new' && !/^news|flowsite/.test(x.site) && x.match === 'same' && x.pct >= 95);
    return c.id;
  });
  await page.evaluate(() => { state.fFilter = 'New'; state.fq = ''; render(true); }); await T(1200);
  await page.evaluate(id => ACTS.openrow(id), id6); await T(1200);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await T(1500);
  await page.locator('#claimsteps [data-act="clyes"][data-v="onPage"]').click(); await T(1200);
  // look back at the finished step 1, then Finish later
  await page.evaluate(() => ACTS.clstep('good')); await T(900);
  await page.locator('.dfoot [data-act="cllater"]').click(); await T(1500);
  const chip = async () => { await page.evaluate(() => { state.fFilter = 'Not finished'; render(true); }); await T(1300); return page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${CSS.escape(id)}"] .clchip`); return r && r.textContent; }, id6); };
  let ch = await chip();
  ok(/^2 of 5/.test(ch || ''), 'Finish later after looking back at step 1 still saves step 2 as the next step (' + ch + ')');
  // carry on: the company is viable, then just open another copy (no Finish later)
  await page.evaluate(id => ACTS.openrow(id), id6); await T(1200);
  await page.locator('#claimsteps [data-act="entstatus"]').click(); await T(1500);
  await page.evaluate(() => { state.open = ''; render(true); }); await T(900);
  ch = await chip();
  ok(/^3 of 5/.test(ch || '') && /Capture/.test(ch || ''), 'after more steps are done without Finish later, the chip moves on (' + ch + ')');

  // ---- 7. A LinkedIn post: its hidden date shows in the steps and fills the form
  const li = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.status === 'new' && !/flowsite/.test(x.site));
    // a LinkedIn activity id carries the time it went up (7290000000000000000 >> 22)
    Object.assign(c, { url: 'https://www.linkedin.com/posts/someone_a-post-activity-7290000000000000000-AbCd', key: 'linkedin.com/posts/someone_a-post-activity-7290000000000000000-abcd', site: 'linkedin.com', match: 'same', pct: 99, acct: { handle: 'someone', platform: 'LinkedIn', url: 'https://www.linkedin.com/in/someone' }, postChk: { state: 'seen' } });
    c.use = FC.useOf(c); await FC.DB.put('copies', c);
    const k = (await FC.meta.get('siteKinds')) || {}; k['linkedin.com'] = 'company'; await FC.meta.set('siteKinds', k);
    FC.touch('copies');
    return { id: c.id, ms: Number(BigInt('7290000000000000000') >> 22n) };
  });
  await page.evaluate(() => { state.fFilter = 'New'; state.fTab = 'social'; }); await page.goto(url('app.html#found')); await T(1800);
  await page.evaluate(id => ACTS.openrow(id), li.id); await T(1200);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await T(1800);
  await page.evaluate(() => ACTS.clstep('good')); await T(1000);
  const liStep = await page.evaluate(() => { const b = document.querySelector('#claimsteps .clstep[data-step="good"]'); return b && b.textContent; });
  ok(!!liStep && /Posted /.test(liStep), 'a LinkedIn post shows when it went up in step 1: ' + String(liStep).match(/Posted [^A-Z]*\d{4}/));
  const liInf = await page.evaluate(async id => { const c = FCD.copies.find(x => x.id === id); return (await ntPortalValues(c, FCD.photos.get(c.photo), null)).infDate; }, li.id);
  ok(liInf === new Date(li.ms).toLocaleDateString('en-US'), 'its Date of Infringement is the post date (' + liInf + ')');

  // ---- 8. Undo a Stolen while its steps are open
  await page.keyboard.press('Escape'); await T(300);
  await page.evaluate(() => { const b = document.querySelector('#toast [data-act="undo"], #toast button'); if (b) b.click(); else ACTS.undo && ACTS.undo(); }); await T(1800);
  ok(await page.evaluate(async id => (await FC.DB.get('copies', id)).status === 'new', li.id), 'Undo takes the LinkedIn Stolen back');

  // ---- 9. Waiting for a capture and the 3-year limit
  const old = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.status === 'stolen' && !x.packAt && !/flowsite|linkedin/.test(x.site));
    c.firstSeen = new Date(Date.now() - (2 * 365 + 300) * 86400000).toISOString(); c.answered = new Date(Date.now() - 9 * 86400000).toISOString();
    await FC.DB.put('copies', c); FC.touch('copies'); return c.id;
  });
  await page.goto(url('app.html#home')); await T(2500);
  const home = await page.evaluate(() => ({ lim: !!document.getElementById('jobLimit'), wait: /waiting|capture/i.test((document.querySelector('.jobs, #jobs, main') || document.body).innerText) }));
  ok(home.lim && home.wait, 'Home warns about the 3-year limit and copies waiting for a capture ' + JSON.stringify(home));
  await page.evaluate(() => { state.fFilter = 'Not finished'; state.fTab = 'all'; state.fq = ''; }); await page.goto(url('app.html#found')); await T(2000);
  const r9 = await page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${CSS.escape(id)}"]`); return { row: !!r, lim: r && !!r.querySelector('.lim3'), bar: !!document.getElementById('nfWait') }; }, old);
  ok(r9.row && r9.lim && r9.bar, 'Not finished shows the old copy with its 3-year tag, under the waiting-for-a-capture warning ' + JSON.stringify(r9));

  // a social copy whose link was the account page: a saved capture of the post itself counts
  const rpOk = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.status === 'stolen' && !x.packAt && !/flowsite|linkedin/.test(x.site) && Date.parse(x.firstSeen) > Date.now() - 400 * 86400000);
    c.rp = { post: 'https://flowsite.test/posts/77' }; await FC.DB.put('copies', c);
    const l = (await chrome.storage.local.get('log')).log || [];
    l.push({ id: 'cap-rp', captureId: 'PP-C-RP', time: new Date().toISOString(), url: 'https://flowsite.test/posts/77', title: 'Post', saves: [{ at: new Date().toISOString(), file: 'x.zip', sha256: 'ab'.repeat(32) }] });
    await chrome.storage.local.set({ log: l }); FC.touch('copies');
    return !(await needsCapture()).up.some(x => x.id === c.id);
  });
  ok(rpOk, 'a saved capture of the post itself (not the account page) takes the copy off the waiting list');
  // the capture queue lists it
  await page.goto(url('app.html#library')); await T(2200);
  await page.locator('#cqOpen').click(); await T(1500);
  ok(await page.evaluate(id => CQ.items.some(x => x.id === id), old), 'Capture them one by one lists it');
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
