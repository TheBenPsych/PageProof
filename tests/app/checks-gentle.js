// Ben, 2026-11-30 (PC stutters while searching): searches ease off while someone uses the
// computer, by an amount set for that computer; built-in graphics are never used while they
// work; Pause is only a choice; search tabs skip videos, fonts and ads; the settings show it.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#ssearch')); await page.waitForTimeout(1500);

  // 1. How gentle, by computer. Every computer keeps searching.
  const G = await page.evaluate(() => ({
    strong: ppGentleLimits(16, ppHwLimits('Strong', 16, 32), 'Strong'),
    normal: ppGentleLimits(4, ppHwLimits('Normal', 4, 8), 'Normal'),
    light: ppGentleLimits(2, ppHwLimits('Light', 2, 4), 'Light'),
    picked: ppGentleLimits(8, ppHwLimits('Light', 8, 16), 'Light'),
  }));
  ok(G.strong.roomy && G.strong.checks === 2 && !G.strong.gpu && !G.strong.rest, 'Strong PC while in use: 2 checks on the processor, no rests');
  ok(!G.normal.roomy && G.normal.checks === 1 && G.normal.rest, 'Normal PC while in use: 1 check with a short rest after each');
  ok(G.light.checks === 1 && G.light.dl >= 1, 'Light PC while in use: still searching, 1 check at a time');
  ok(!G.picked.roomy, 'A PC set to Light by hand is treated as a smaller PC even with many cores');

  // 2. Which graphics count as a separate card.
  const K = await page.evaluate(() => [
    PP_ALIGN.gpuKind({ vendor: 'nvidia', architecture: 'ada', description: 'NVIDIA GeForce RTX 4070' }),
    PP_ALIGN.gpuKind({ vendor: 'nvidia', description: 'NVIDIA Tegra' }),
    PP_ALIGN.gpuKind({ vendor: 'amd', architecture: 'rdna-3', description: 'AMD Radeon RX 7800 XT' }),
    PP_ALIGN.gpuKind({ vendor: 'amd', architecture: 'rdna-2', description: 'AMD Radeon(TM) Graphics' }),
    PP_ALIGN.gpuKind({ vendor: 'intel', architecture: 'gen-12lp', description: 'Intel(R) UHD Graphics 770' }),
    PP_ALIGN.gpuKind({ vendor: 'intel', architecture: 'xe-hpg', description: '' }),
    PP_ALIGN.gpuKind({}),
    PP_ALIGN.gpuKind({ vendor: 'intel', architecture: 'xe-3lpg', description: 'Intel(R) Arc(TM) B390 GPU' }),
    PP_ALIGN.gpuKind({ vendor: 'intel', description: 'Intel(R) Arc(TM) B580 Graphics' }),
    PP_ALIGN.gpuKind({ vendor: 'intel', description: 'Intel(R) Arc(TM) A370M Graphics' }),
    PP_ALIGN.gpuKind({ vendor: 'intel', architecture: 'xe-2lpg', description: 'Intel(R) Arc(TM) 140V GPU' }),
  ]);
  ok(K.join() === 'separate,built-in,separate,built-in,built-in,separate,unknown,built-in,separate,separate,built-in', 'Graphics kinds: NVIDIA card / Tegra / Radeon RX / AMD APU / Intel UHD / Intel Arc / nothing known / Arc B390 built in / Arc B580 card / Arc A370M laptop card / Arc 140V built in: ' + K.join());

  // 3. The choice: Gentle to start with, Full speed, and Pause only when picked.
  const g0 = await page.evaluate(async () => { await chrome.storage.local.remove('ppWhileUsing'); return ppUseMode(); });
  ok(g0 === 'gentle', 'Gentle is the starting choice');
  const shown = await page.evaluate(() => ({ use: !!document.querySelector('#usesel'), light: !!document.querySelector('[data-act="lightpages"]'), txt: (document.querySelector('#sxUse') || {}).textContent || '' }));
  ok(shown.use && shown.light && /On this computer/.test(shown.txt), 'Settings › Searching shows While I\'m using my PC (with what it does on this computer) and Lighter search pages');
  await page.selectOption('#usesel', 'pause'); await page.waitForTimeout(800);
  ok(await page.evaluate(async () => (await chrome.storage.local.get('ppWhileUsing')).ppWhileUsing === 'pause'), 'Picking Pause Keep searching is saved');
  const pz = await page.evaluate(async () => {
    const q = chrome.idle.queryState; chrome.idle.queryState = async () => 'active';
    const a = await ppGentle(); chrome.idle.queryState = async () => 'idle'; const b = await ppGentle(); chrome.idle.queryState = q;
    await chrome.storage.local.set({ ppWhileUsing: 'full' });
    chrome.idle.queryState = async () => 'active'; const c = await ppGentle(); chrome.idle.queryState = q;
    return { a, b, c };
  });
  ok(pz.a.pause && pz.a.gentle, 'Pause + someone at the PC: Keep searching waits');
  ok(!pz.b.pause && !pz.b.gentle, 'Pause + nobody at the PC: full speed');
  ok(!pz.c.gentle, 'Full speed: never eases off');
  await page.evaluate(() => chrome.storage.local.set({ ppWhileUsing: 'gentle' }));

  // 4. Lighter search pages: rules only for that one tab, gone when it closes, off by choice.
  const L = await page.evaluate(async () => {
    const t = await chrome.tabs.create({ url: 'about:blank', active: false });
    await ppLightTab(t.id, 'https://www.bing.com/images');
    const on = (await chrome.declarativeNetRequest.getSessionRules()).filter(r => r.condition.tabIds && r.condition.tabIds.includes(t.id)).length;
    await chrome.tabs.remove(t.id); await new Promise(r => setTimeout(r, 800));
    const after = (await chrome.declarativeNetRequest.getSessionRules()).filter(r => r.condition.tabIds && r.condition.tabIds.includes(t.id)).length;
    await chrome.storage.local.set({ ppLightPages: false });
    const t2 = await chrome.tabs.create({ url: 'about:blank', active: false });
    await ppLightTab(t2.id, 'https://www.bing.com/images');
    const off = (await chrome.declarativeNetRequest.getSessionRules()).filter(r => r.condition.tabIds && r.condition.tabIds.includes(t2.id)).length;
    await chrome.tabs.remove(t2.id); await chrome.storage.local.set({ ppLightPages: true });
    return { on, after, off };
  }).catch(e => ({ err: String(e) }));
  ok(L.on === 2 && L.after === 0, 'A search tab gets its own two light rules, removed when it closes (' + JSON.stringify(L) + ')');
  ok(L.off === 0, 'With Lighter search pages off, no rules are added');

  // 5. The stats: gentle minutes add up as they go, and the report shows them.
  const rep = await page.evaluate(async () => {
    PP_STATS.add('strain.gentle'); PP_STATS.add('strain.gentleSec', 185); PP_STATS.add('strain.hic', 2); PP_STATS.max('strain.hicMax', 240);
    await PP_STATS.flush();
    return PP_REPORT.text(await PP_REPORT.model('today'));
  });
  ok(/Worked gently while you used the PC: 1 times, 3 min/.test(rep), 'Stats: gently 1 time for 3 min (from seconds added as it goes)');
  ok(/PC hiccups noticed[^\n]*: 2 · longest 240 ms/.test(rep), 'Stats: hiccups and the longest one');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All gentle checks passed');
  process.exit(fails ? 1 : 0);
})();
