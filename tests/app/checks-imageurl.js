// Big batch pick 14 (2026-12-01): the picture's own page in the pack. A capture started from a
// copy in Copies found also opens the picture's own address and saves image-url.pdf (address,
// server answer, picture) and the picture file, fingerprinted with the rest of the pack.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // A tiny real JPEG (1x1 grey), stretched by the PDF page.
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64');
  let picHits = 0;
  const srv = http.createServer((q, r) => {
    if (q.url.startsWith('/pic.jpg')) { picHits++; r.writeHead(200, { 'content-type': 'image/jpeg', 'last-modified': 'Mon, 30 Nov 2026 10:00:00 GMT' }); return r.end(Buffer.concat([jpg, Buffer.alloc(400)])); }
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end('<title>Pretend blog</title><body style="font:18px sans-serif;margin:40px"><h1>Pretend blog post</h1><p>' + 'Words. '.repeat(200) + '</p></body>');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, sw, url } = await start();
  await ctx.addInitScript(() => { globalThis.PP_TSA_SERVICES = []; globalThis.PP_TSA_SPARES = []; globalThis.PP_TSA_WAITS = []; });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await page.evaluate(([u, img]) => chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, fcCapFor: { url: u, id: 'x', at: Date.now(), pic: '', img } }), [base + '/post', base + '/pic.jpg']);
  const site = await ctx.newPage(); await site.goto(base + '/post'); await site.waitForTimeout(900); await site.bringToFront();
  const [v] = await Promise.all([
    ctx.waitForEvent('page', { predicate: x => x.url().includes('viewer.html'), timeout: 120000 }),
    sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); startCapture(t); }),
  ]);
  v.on('pageerror', e => { fails++; console.log('PAGEERROR viewer', String(e).slice(0, 300)); });
  await v.waitForSelector('#pack');
  await v.waitForFunction(() => !document.getElementById('pack').disabled, null, { timeout: 180000 });
  await v.fill('#caseRef', 'CASE-1');
  const dl = v.waitForEvent('download', { timeout: 60000 }).catch(() => null);
  await v.click('#pack');
  const ck = await v.$('#ckAnyway'); if (ck && await ck.isVisible()) await ck.click();
  const d = await dl;
  const buf = d ? require('fs').readFileSync(await d.path()) : Buffer.alloc(0);
  const t = buf.toString('latin1');
  ok(/\.zip$/.test(d ? d.suggestedFilename() : ''), 'The pack is saved');
  ok(picHits >= 1 && t.includes('image-url.pdf') && t.includes('image-url.jpg'), 'The pack holds image-url.pdf and the picture itself (image-url.jpg)');
  const fpAt = t.lastIndexOf('fingerprints.sha256');
  ok(/[0-9a-f]{64}  image-url\.pdf/.test(t) && /[0-9a-f]{64}  image-url\.jpg/.test(t), 'Both are in the fingerprints list (so the timestamps cover them)');
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
