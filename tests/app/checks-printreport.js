// The Evidence report prints cleanly (2026-12-03): every page is US Letter (612 x 792 points)
// at 300 dots per inch, and a long report (dates, damages, hidden data, site owner,
// fingerprints) goes onto a follow-on page instead of leaving parts out. Made-up pictures only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const ev = await page.evaluate(async () => {
    const jpeg = async c => new Blob([await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer()], { type: 'image/jpeg' });
    const dataUrl = b => new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
    const A = PP_SELFTEST.draw(4), copy = PP_SELFTEST.copyOf(A, 'headline', 4).c;
    const ours = { blob: await jpeg(A), name: 'a.jpg', w: A.width, h: A.height, hash: 'ab'.repeat(32), client: 'Test Client', path: 'H:\\Shared drives\\Made up\\Test Client\\2026\\a.jpg', reg: { app: '1-0000000000' },
      meta: { creator: 'Test Photographer', copyright: '© Test Photographer', camera: 'Camera X', taken: '1 May 2026' } };
    const long = 'https://news-example.com/2026/05/01/a-very-long-story-address-that-wraps-onto-more-than-one-line?utm_source=x&utm_medium=y&utm_campaign=z';
    const base = { url: long, site: 'news-example.com', title: 'A made-up story title that is long enough to wrap onto a second line in the report', engines: ['bing', 'yandex'], firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(), times: 1, match: 'same', pct: 88, use: 'Copied onto their site', by: 'Keep searching' };
    const opts = { caseNo: '12345', collector: 'Tester',
      checks: { pub: { date: '2026-05-01', from: 'the file name' }, damages: { lvl: 'ok', title: 'Statutory: registered in time', text: 'Applied within 3 months of publishing. Their post went up 1 May 2026.' }, pf: { ok: true, credit: '' }, purpose: ['Ads on the page (Google ads)'], kind: 'News site' },
      owner: { name: 'Made Up Media LLC', kind: 'company', how: ['About page', 'Privacy page'], clues: [1, 2, 3, 4, 5].map(i => ({ title: 'Clue ' + i, value: 'A made-up fact number ' + i + ' about who runs the site', src: 'their page' })) } };
    const r = await PP_EVIDENCE.make(ours, { ...base, img: await dataUrl(await jpeg(copy)) }, opts);
    const text = await r.blob.text();
    const boxes = text.match(/\/MediaBox \[[^\]]+\]/g) || [];
    const sizes = (text.match(/\/Width \d+ \/Height \d+/g) || []);
    const bytes = new Uint8Array(await r.blob.arrayBuffer()); let b64 = ''; for (let i = 0; i < bytes.length; i += 32768) b64 += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { boxes, sizes, m: r.match, b64: btoa(b64) };
  });
  if (process.env.PP_SAVE_PDF) require('fs').writeFileSync(process.env.PP_SAVE_PDF, Buffer.from(ev.b64, 'base64'));
  ok(ev.boxes.length >= 3 && ev.boxes.every(b => b === '/MediaBox [0 0 612 792]'), 'every page is US Letter: ' + ev.boxes.join(', '));
  ok(ev.sizes.length === ev.boxes.length && ev.sizes.every(s => s === '/Width 2480 /Height 3210'), 'every page is 300 dots per inch: ' + ev.sizes.join(', '));
  ok(ev.m && ev.m.details >= 20, 'the match page is still made: ' + JSON.stringify(ev.m));
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})();
