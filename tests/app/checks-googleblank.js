// Google's blank results pages (4.106, Ben 2026-12-02): when Google limits an internet connection it
// sends its results page with an empty list (or a lone "Continue" page). That is "Google is
// limiting", never "found nothing": the search tab says rsLimited, Google rests an hour and the
// photo is not marked empty.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '../../extension/rsearch.js'), 'utf8');
const RV = fs.readFileSync(path.join(__dirname, '../../extension/revsearch.js'), 'utf8');
const piece = (start, end) => { const a = SRC.indexOf(start), b = SRC.indexOf(end, a); if (a < 0 || b < 0) throw new Error('missing ' + start); return SRC.slice(a, b); };
const code = 'const engine = "google";\n' + piece('  const OWN =', '\n', 0) + '\n' + piece('  const realUrl =', '  const sizeIn') + piece('  const clean =', '\n') + '\n' + piece('  function googleBlank()', '  // ---------- handing the picture over') + '\nwindow.__blank = googleBlank;';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const test = async html => { await page.setContent(html); await page.addScriptTag({ content: code }); return page.evaluate(() => window.__blank()); };
  ok(await test('<a href="https://www.google.com/x">All</a><div id="search"><div id="rso"></div></div><footer>Help</footer>'), 'an empty results list on Google is a blank page');
  ok(await test('<p>Before you continue</p><button>Continue</button>'), 'a page with only a Continue button is a blank page');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div>')), 'a page with a real result is not blank');
  ok(!(await test('<div id="search"><div id="rso"><div>No matches for your search</div></div></div>')), 'Google saying "no matches" in its list is a real answer, not blank');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div><button>Continue</button>')), 'a Continue button next to real results is ignored');
  await browser.close();
  // Wiring: the tab reports it, the search page rests Google and never counts it as empty.
  ok(/if \(!links\.length && googleBlank\(\)\) return send\(\{ type: 'rsLimited' \}\)/.test(SRC), 'readResults sends rsLimited for a blank Google page');
  ok(/msg\.type === 'rsLimited'\) onLimited\(t\)/.test(RV), 'the search page handles rsLimited');
  const on = RV.slice(RV.indexOf('async function onLimited'), RV.indexOf('function captchaCleared'));
  ok(/finishTask\(t, 'skip'/.test(on) && !/finishTask\(t, 'done'/.test(on), 'a blank page finishes as skipped (not done), so it is not "nothing found"');
  ok(/fcRest/.test(on) && /fcRobotAt/.test(on) && /fcRestWhy/.test(on), 'Google rests and the speed ladder steps down');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
