// Quick PDF (Ben, 2026-12-01): a small button inside the blue "Capture this page" card of the
// pop-up. It takes the same full-page capture (banner, scroll boxes) but only saves a plain PDF
// in Downloads › PageProof › Quick PDFs: no evidence pack, no fingerprints or timestamps, no
// server check, nothing in the capture log, and the capture is cleared from the browser after.
const { start } = require('./h.js');
const http = require('http');
const fs = require('fs');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>Harbor news</title><body style="margin:0;font:18px Georgia,serif"><h1>Harbor plan wins council vote</h1><p>' + 'The council voted to approve the plan. '.repeat(200) + '</p><div style="height:200px;overflow:auto;border:1px solid #999;width:400px">' + '<p>Comment line</p>'.repeat(40) + '</div></body>'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const { ctx, url } = await start();
  // The test browser saves downloads under a made-up name, so note the name PageProof asked for.
  await ctx.addInitScript(() => { if (location.pathname.endsWith('/viewer.html') && globalThis.chrome && chrome.downloads) { const o = chrome.downloads.download; chrome.downloads.download = function (opt) { globalThis.__asked = opt && opt.filename; return o.apply(this, arguments); }; } });
  const site = await ctx.newPage(); await site.setViewportSize({ width: 1400, height: 900 });
  await site.goto('http://127.0.0.1:' + srv.address().port + '/story'); await site.waitForTimeout(600);

  // 1) The pop-up: Quick PDF sits inside the blue card, on its right, with a tip.
  const sp = await ctx.newPage(); await sp.setViewportSize({ width: 400, height: 760 });
  sp.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await sp.goto(url('popup.html')); await site.bringToFront(); await sp.waitForTimeout(300);
  await sp.evaluate(() => draw()); await sp.waitForTimeout(1200);
  const p = await sp.evaluate(() => {
    const c = document.getElementById('cap').getBoundingClientRect(), q = document.getElementById('quick');
    if (!q) return null;
    const b = q.getBoundingClientRect(), t = document.querySelector('#cap .mct').getBoundingClientRect();
    return { inside: b.left > c.left && b.right <= c.right && b.top >= c.top && b.bottom <= c.bottom, right: c.right - b.right, gap: b.left - t.right, label: q.textContent.trim(), tip: q.title };
  });
  ok(p && p.inside && p.right < 20 && p.gap >= 0, 'Quick PDF sits inside the blue card on its right, not over the words: ' + JSON.stringify(p));
  ok(p && p.label === 'Quick PDF' && /plain PDF/.test(p.tip) && /No evidence pack, fingerprints or timestamps/.test(p.tip), 'it says Quick PDF and its tip explains it');
  await sp.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/quick-popup.png' : '/dev/null' }).catch(() => {});

  // 2) Pressing it: a capture page that only saves the PDF.
  const [v] = await Promise.all([ctx.waitForEvent('page', { predicate: x => x.url().includes('viewer.html'), timeout: 60000 }), sp.click('#quick')]);
  v.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  ok(/[?&]quick=1/.test(v.url()), 'the capture page opens in Quick PDF mode');
  await v.setViewportSize({ width: 1400, height: 900 });
  await v.waitForSelector('#quickBox:not([hidden])', { timeout: 120000 });
  await v.waitForTimeout(800);
  const r = await v.evaluate(async () => {
    const seen = id => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; };
    const id = new URLSearchParams(location.search).get('id');
    const dls = await chrome.downloads.search({ orderBy: ['-startTime'] });
    const { log = [] } = await chrome.storage.local.get('log');
    return { proof: seen('proof'), caseBox: seen('caseBox'), saveBox: seen('saveBox'), details: seen('detailsBox'), quickBox: seen('quickBox'),
      where: document.getElementById('qWhere').textContent, status: document.getElementById('status').textContent, pill: document.querySelector('#domain .pill').textContent,
      asked: globalThis.__asked || '', file: (dls[0] || {}).filename || '', state: (dls[0] || {}).state, inLog: log.some(e => e.id === id), rec: !!(await PP_DB.get(id)), thumb: !!(await PP_DB.get('thumb-' + id)),
      sections: document.querySelectorAll('#preview img').length };
  });
  ok(r.quickBox && !r.proof && !r.caseBox && !r.saveBox && !r.details, 'only the "Quick PDF saved" card shows: no proof steps, case details or evidence pack: ' + JSON.stringify({ proof: r.proof, caseBox: r.caseBox, saveBox: r.saveBox }));
  ok(/^PageProof\/Quick PDFs\/PageProof_Quick_127\.0\.0\.1_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.pdf$/.test(r.asked), 'the PDF is saved in Downloads › PageProof › Quick PDFs: ' + r.asked);
  ok(/Quick PDFs/.test(r.where) && /not an evidence pack/.test(r.status) && /Quick PDF saved/.test(r.pill), 'the page says where it went and that it is not an evidence pack');
  ok(!r.inLog && !r.rec && !r.thumb, 'nothing kept: no capture log line, the capture cleared, no Evidence library picture');
  ok(/1 extra section/.test(r.status), 'scroll boxes are still captured, like a normal capture: ' + r.status.slice(0, 160));
  for (let i = 0; i < 40 && r.state !== 'complete'; i++) { await v.waitForTimeout(250); r.state = await v.evaluate(async () => ((await chrome.downloads.search({ orderBy: ['-startTime'] }))[0] || {}).state); }
  let head = '';
  try { head = fs.readFileSync(r.file).slice(0, 5).toString(); } catch (e) { head = 'unreadable: ' + e.message; }
  ok(head === '%PDF-', 'the saved file is a PDF: ' + head);
  await v.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/quick-viewer.png' : '/dev/null' }).catch(() => {});

  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
