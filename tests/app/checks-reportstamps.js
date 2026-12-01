// Big batch pick 15 (2026-12-01): evidence reports get trusted timestamps. After the report PDF,
// a small zip is saved next to it: the PDF, fingerprints.txt and the timestamps over it. All
// evidence › Evidence reports shows how many timestamps a report has.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const r = await page.evaluate(async () => {
    let signed = null;
    PP_TSA.stampAll = async hash => { signed = hash; return [{ service: 'DigiCert', file: 'digicert', time: '2026-12-01 15:00:00', query: new Uint8Array([1, 2]), reply: new Uint8Array([3, 4]) }, { service: 'Sectigo', file: 'sectigo', time: '2026-12-01 15:00:01', query: new Uint8Array([5]), reply: new Uint8Array([6]) }, { service: 'FreeTSA', error: 'no answer' }]; };
    const rep = { blob: new Blob([new Uint8Array([37, 80, 68, 70, 1, 2, 3])], { type: 'application/pdf' }), name: 'PageProof_evidence_IMG_1_site.com_PP-S-ABC.pdf', id: 'PP-S-ABC', copySha: 'ab'.repeat(32) };
    await FC.logReport({ id: rep.id, file: rep.name, url: 'https://site.com/x', site: 'site.com', photo: 'IMG_1.jpg', client: 'Client A Media' });
    const z = await PP_RSTAMP.stamp(rep, { url: 'https://site.com/x' });
    const bytes = new Uint8Array(await z.blob.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    // The hash signed is the SHA-256 of fingerprints.txt as stored in the zip.
    const fpStart = text.indexOf('fingerprints.txt') + 'fingerprints.txt'.length;
    const fpText = text.slice(fpStart, text.indexOf('\n', text.indexOf('their picture', fpStart)) + 1);
    const want = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fpText)));
    await FC.stampReport(rep.id, z.stamps, z.name);
    const list = (await chrome.storage.local.get('fcReports')).fcReports;
    return { name: z.name, stamps: z.stamps, failed: z.failed, files: ['PageProof_evidence_IMG_1_site.com_PP-S-ABC.pdf', 'fingerprints.txt', 'README.txt', 'timestamps/digicert.tsr', 'timestamps/sectigo.tsq'].every(f => text.includes(f)), noFree: !text.includes('timestamps/freetsa.tsr'), same: signed && [...signed].join() === [...want].join(), saved: list[list.length - 1].stamps };
  });
  ok(r.name === 'PageProof_evidence_IMG_1_site.com_PP-S-ABC_timestamps.zip', 'The zip is named after the report: ' + r.name);
  ok(r.files && r.noFree, 'It holds the report, fingerprints.txt, README.txt and each timestamp that answered');
  ok(r.same, 'The timestamps sign the fingerprints list (report PDF + their picture)');
  ok(r.stamps.join() === 'DigiCert,Sectigo' && r.failed.join() === 'FreeTSA' && r.saved.join() === 'DigiCert,Sectigo', 'Who signed is kept with the report');
  await page.goto(url('app.html#library?tab=reports')); await page.waitForTimeout(2500);
  const tag = await page.evaluate(() => (document.querySelector('#evReports .evts') || {}).textContent || '');
  ok(/2 timestamps/.test(tag), 'All evidence › Evidence reports shows "✓ 2 timestamps" (' + tag + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
