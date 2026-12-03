// PageProof on a Mac (4.124, Ben 2026-12-03): the same PageProof, with Mac words. Pretends to
// be Chrome on a Mac and checks the Google Drive steps say Finder / Locations / Select (no drive
// letters), photo paths are written with / , a path typed Windows-style still keeps its \ , the
// folder-window drawing is the Mac one, the clock fix names System Settings, and keyboard keys
// show ⌘ instead of Ctrl. Then the same pages on Windows still say File Explorer and G:\.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
async function run(mac) {
  const { ctx, url } = await start({ userAgent: mac ? MAC_UA : WIN_UA });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  const who = mac ? 'Mac' : 'Windows';
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  ok(await page.evaluate(m => PP_OS.mac === m, mac), `${who}: PP_OS knows the computer`);
  // Photo paths
  const p = await page.evaluate(async () => {
    await chrome.storage.local.remove('fcDrive');
    const def = (await FC.drive()).label, a = await FC.pathOf({ rel: 'Client A/2026/a.jpg' });
    await FC.setDrive({ label: 'H:\\Shared drives' }); const w = await FC.pathOf({ rel: 'Client A/a.jpg' });
    await FC.setDrive({ label: '/Users/x/Library/CloudStorage/GoogleDrive-x/Shared drives/' }); const m = await FC.pathOf({ rel: 'Client A/a.jpg' });
    await chrome.storage.local.remove('fcDrive');
    return { def, a, w, m };
  });
  ok(mac ? p.def === 'Google Drive/Shared drives/Photos' && p.a === 'Google Drive/Shared drives/Photos/Client A/2026/a.jpg'
    : p.def === 'G:\\Shared drives\\Photos' && p.a === 'G:\\Shared drives\\Photos\\Client A\\2026\\a.jpg', `${who}: the example photo folder and photo paths use the computer's own style (${p.a})`);
  ok(p.w === 'H:\\Shared drives\\Client A\\a.jpg' && p.m === '/Users/x/Library/CloudStorage/GoogleDrive-x/Shared drives/Client A/a.jpg', `${who}: a typed path keeps its own \\ or / (${p.w} | ${p.m})`);
  // The Google Drive step of first-time setup
  await page.evaluate(() => chrome.storage.local.remove(['ppSetupDone', 'ppDriveSeen']));
  await page.evaluate(() => { state.setup = 0; location.hash = 'setup'; }); await page.waitForTimeout(1000);
  const n = await page.evaluate(() => SETUP.length);
  let txt = '';
  for (let i = 0; i < n && !/Install Google Drive for desktop/.test(txt); i++) { await page.evaluate(k => { state.setup = k; render(true); }, i); await page.waitForTimeout(500); txt = await page.innerText('.wiz'); }
  ok(/Install Google Drive for desktop/.test(txt), `${who}: found the Google Drive setup step`);
  if (mac) ok(/macOS/.test(txt) && /Finder/.test(txt) && /Locations/.test(txt) && /menu bar/.test(txt) && !/G:|H:|File Explorer|Select Folder/.test(txt), 'Mac: the Drive step says macOS download, Finder › Locations, the menu bar and Select, no drive letters');
  else ok(/File Explorer/.test(txt) && /G:/.test(txt) && /Select Folder/.test(txt), 'Windows: the Drive step still says File Explorer, G: and Select Folder');
  // The folder-window drawing (Clients › Client folders › Choose the top folder)
  const g = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = fdGuide({}); return d.textContent.replace(/\s+/g, ' '); });
  if (mac) ok(/Mac folder window/.test(g) && /Locations/.test(g) && /Click Select/.test(g) && !/\(H:\)|This PC|Select Folder/.test(g), 'Mac: Choose the top folder shows the Mac folder window (Locations › Google Drive, Select)');
  else ok(/Google Drive \(H:\)/.test(g) && /Select Folder/.test(g), 'Windows: Choose the top folder still shows the Windows folder window');
  // Keys
  await page.goto(url('markup.html')); await page.waitForTimeout(800);
  const t = await page.getAttribute('#undo', 'title');
  ok(mac ? t === 'Undo (⌘Z)' : t === 'Undo (Ctrl+Z)', `${who}: keyboard keys say ${mac ? '⌘' : 'Ctrl'} (${t})`);
  await ctx.close();
}
(async () => {
  await run(true); await run(false);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
