process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '150';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
const ROUTES = (process.env.ROUTES || 'home,found,keep,keep?tab=progress,keep?tab=clients,keep?tab=settings,search,searches,credit,watching,owners,clients,photos,regs,skipped,library,capture,tocapture,weekly,tools,inspect,compare,markup,files,openfiles,verify,settings,stats,health,hidden,team,backups,moving,computer,browser,who,review,ssearch,whatsnew,help,setup,connect,reconnect').split(',');
const SEL = 'a[href], button, [data-act], [role=tab], [role=button], summary, .crow, .nav, select';
(async () => {
  const { ctx, url } = await start();
  let page = await ctx.newPage();
  const errs = []; let where = 'start';
  const hook = p => { p.on('pageerror', e => errs.push({ where, page: p.url().split('/').pop(), msg: String(e.message).slice(0, 200), stack: String(e.stack || '').split('\n').slice(0, 4).join(' | ') })); p.on('dialog', d => d.dismiss().catch(() => {})); };
  hook(page);
  ctx.on('page', p => { if (p !== page && !p.__main) { hook(p); setTimeout(() => { if (!p.__main) p.close().catch(() => {}); }, 2500); } });
  await ctx.addInitScript(() => { window.close = () => console.log('closed'); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const bad = [];
  for (const r of ROUTES) {
    where = r + ' (open)';
    await page.goto(url(r)); await page.waitForTimeout(1500);
    const shown = await page.evaluate(() => typeof state !== 'undefined' ? state.shown : '?').catch(() => '?');
    const base = r.split('?')[0];
    
    const n = await page.evaluate(s => document.querySelectorAll(s).length, SEL);
    const lim = Math.min(n, +process.env.MAX || 120);
    for (let i = 0; i < lim; i++) {
      if (page.isClosed()) { page = await ctx.newPage(); page.__main = 1; hook(page); await page.goto(url(r)); await page.waitForTimeout(900); }
      if (!(await page.url()).endsWith(r)) { await page.goto(url(r)); await page.waitForTimeout(900); }
      const d = await page.evaluate(([s, i]) => { const e = document.querySelectorAll(s)[i]; if (!e) return null; const b = e.getBoundingClientRect(); const href = e.getAttribute('href') || ''; if (!b.width || !b.height || e.disabled || /^(https?:|mailto)/.test(href) || e.type === 'file' || e.closest('#side') && !e.closest('.subs') && i > 0) return null; return { t: (e.dataset.act ? e.dataset.act + ':' : '') + (e.getAttribute('aria-label') || e.textContent || e.className).trim().replace(/\s+/g, ' ').slice(0, 40), href, tag: e.tagName }; }, [SEL, i]).catch(() => null);
      if (!d || /^(Delete|Reset|Restore|Erase|Wipe|Clear everything)/i.test(d.t)) continue;
      where = r + ' › ' + d.tag + ' "' + d.t + '"';
      try {
        if (d.tag === 'SELECT') { await page.evaluate(([s, i]) => { const e = document.querySelectorAll(s)[i]; if (e.options.length > 1) { e.selectedIndex = e.options.length - 1; e.dispatchEvent(new Event('change', { bubbles: true })); } }, [SEL, i]); }
        else await page.evaluate(([s, i]) => document.querySelectorAll(s)[i].click(), [SEL, i]);
      } catch (e) { continue; }
      await page.waitForTimeout(350);
      if (d.href.startsWith('#')) {
        const s2 = await page.evaluate(() => [location.hash.slice(1).split('?')[0], typeof state !== 'undefined' ? state.shown : '?']).catch(() => null);
        if (s2 && s2[0] && s2[0] !== s2[1] && !['search', 'searches', 'results', 'inspect', 'compare', 'markup', 'files', 'openfiles', 'verify'].includes(s2[0])) bad.push(`${where}: link #${s2[0]} showed ${s2[1]}`);
      }
      await page.keyboard.press('Escape').catch(() => {});
    }
    console.log('done', r, n, 'errors so far', errs.length);
  }
  const seen = new Set();
  for (const e of errs) { const k = e.msg + e.stack; if (seen.has(k)) continue; seen.add(k); console.log('ERR', e.where, '|', e.page, '|', e.msg, '|', e.stack); }
  for (const b of [...new Set(bad)]) console.log('NAV', b);
  await ctx.close(); process.exit(0);
})();
