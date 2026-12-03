// Light or dark for every PageProof page. Light is the default; the choice is shared by all pages
// (the switch sits in the top bar of the full PageProof page) and changes open pages straight away.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const root = document.documentElement;
  // Shown inside the full PageProof page? Then the page's own logo line is left out (the menu has it).
  try { if (window.top !== window) root.classList.add('framed'); } catch (e) { root.classList.add('framed'); }
  const set = t => { root.dataset.theme = t === 'dark' ? 'dark' : 'light'; };
  // A quick first guess from this page's own memory, so the page doesn't flash white first.
  try { set(localStorage.getItem('pp-theme2') || 'light'); } catch (e) { set('light'); }
  try {
    api.storage.local.get('ppTheme').then(r => { set(r.ppTheme); try { localStorage.setItem('pp-theme2', r.ppTheme || 'light'); } catch (e) { /* blocked */ } });
    api.storage.onChanged.addListener(ch => { if (ch.ppTheme) { set(ch.ppTheme.newValue); try { localStorage.setItem('pp-theme2', ch.ppTheme.newValue || 'light'); } catch (e) { /* blocked */ } } });
  } catch (e) { /* not inside the extension */ }
  // Close any open "more" menu when clicking anywhere else.
  document.addEventListener('click', e => {
    for (const d of document.querySelectorAll('details.more[open]')) if (!d.contains(e.target)) d.open = false;
  });
  // 4.124 Mac support: on a Mac, the Windows words in PageProof's pages say the Mac thing instead
  // (Ctrl+V = ⌘V, File Explorer = Finder, the folder window's Select Folder button = Select).
  // Only text PageProof itself shows is changed, never a captured page.
  try {
    const nav = navigator, plat = String((nav.userAgentData && nav.userAgentData.platform) || nav.platform || '');
    if (/mac/i.test(plat) || /Macintosh|Mac OS X/.test(nav.userAgent || '')) {
      const RULES = [
        [/Ctrl\+(\w), or Cmd\+\w on a Mac/g, '⌘$1'], [/\bCtrl\+(?=[A-Z0-9])/g, '⌘'], [/\bAlt\+Shift\+P\b/g, 'Option+Shift+P'],
        [/\bFile Explorer\b/g, 'Finder'], [/\bSelect Folder\b/g, 'Select']
      ];
      const TEST = /Ctrl\+|Alt\+Shift|File Explorer|Select Folder/;
      const fix = t => RULES.reduce((a, [re, to]) => a.replace(re, to), t);
      const ATTRS = ['title', 'placeholder', 'aria-label', 'data-why'];
      const walk = node => {
        if (node.nodeType === 3) { if (TEST.test(node.data)) node.data = fix(node.data); return; }
        if (node.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|IFRAME)$/.test(node.tagName)) return;
        for (const a of ATTRS) { const v = node.getAttribute(a); if (v && TEST.test(v)) node.setAttribute(a, fix(v)); }
        if (node.tagName === 'INPUT') return;
        if (!TEST.test(node.textContent || '') && !node.querySelector('[title],[placeholder],[aria-label],[data-why]')) return;
        for (const c of node.childNodes) walk(c);
      };
      const start = () => {
        walk(document.body || document.documentElement);
        new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') walk(m.target); else for (const n of m.addedNodes) walk(n); } })
          .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
    }
  } catch (e) { /* words stay as they are */ }
})();
