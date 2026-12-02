// Breaking News › Fill the portal for me (2026-12-02). Put into the portal's tab only when you pick
// that tab on the Portal rows tab. A small PageProof box types one row at a time into the open
// Add URLs form (finding each box by its label) and attaches the photos. It NEVER presses ADD URL or
// SAVE: you check the row and press it yourself. When you do, the row is marked entered and the
// box moves to the next one.
(() => {
  const api = globalThis.browser || globalThis.chrome;
  if (window.__ppBnFill) { window.__ppBnFill.reload(); return; }
  const LABEL = { new: 'New Image Found', pool: 'New Image-Pool', rec: 'Recycled Registered', recn: 'Recycled Not Registered', none: 'No Image Found' };
  let data = null, client = '', idx = 0, busy = false;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:2147483647';
  const root = host.attachShadow({ mode: 'closed' });
  document.documentElement.append(host);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ------------------------------------------------------------ finding the form's boxes
  const norm = s => String(s || '').replace(/\s+/g, ' ').replace(/[*:]+\s*$/, '').trim().toLowerCase();
  const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length)) && getComputedStyle(el).visibility !== 'hidden';
  const isCtl = el => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.type !== 'hidden' && el.type !== 'submit' && el.type !== 'button';
  // Every element whose own words are exactly the label (like "Image URL 1" or "Search Date *").
  function labels(re) {
    const out = [];
    for (const el of document.querySelectorAll('label,span,div,p,th,td,legend,strong,b,h4,h5,h6,dt')) {
      if (host.contains(el) || !visible(el)) continue;
      const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ');
      const t = norm(own) || (el.children.length === 0 ? norm(el.textContent) : '');
      if (t && re.test(t)) out.push(el);
    }
    return out;
  }
  // The box that belongs to a label: label[for], a box inside it, or the next box after it.
  function ctlOf(el, kind) {
    const ok = c => c && isCtl(c) && (visible(c) || (kind === 'file' && c.type === 'file')) && (!kind || (kind === 'file' ? c.type === 'file' : c.type !== 'file'));
    if (el.htmlFor) { const c = document.getElementById(el.htmlFor); if (ok(c)) return c; }
    const inner = [...el.querySelectorAll('input,select,textarea')].find(ok); if (inner) return inner;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    w.currentNode = el; let n, steps = 0;
    while ((n = w.nextNode()) && steps++ < 400) {
      if (host.contains(n)) continue;
      if (ok(n)) return n;
      if (kind === 'file' && n.type === 'file' && isCtl(n)) return n;   // file boxes are often hidden behind a button
    }
    return null;
  }
  function field(re, nth = 0, kind) {
    const seen = [];
    for (const l of labels(re)) { const c = ctlOf(l, kind); if (c && !seen.includes(c)) seen.push(c); }
    return seen[nth] || null;
  }
  const setVal = (el, v) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const d = Object.getOwnPropertyDescriptor(proto, 'value');
    el.focus();
    if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function pickOptions(sel, words) {
    const want = words.map(w => w.toLowerCase());
    let hit = 0;
    for (const o of sel.options) {
      const on = want.includes(norm(o.textContent));
      if (sel.multiple) { if (o.selected !== on) { o.selected = on; } if (on) hit++; }
      else if (on && !hit) { setVal(sel, o.value); hit++; }
    }
    if (sel.multiple) sel.dispatchEvent(new Event('change', { bubbles: true }));
    return hit;
  }
  // The "+" next to the last image row adds another one.
  function plusAfter(el) {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    w.currentNode = el; let n, steps = 0;
    while ((n = w.nextNode()) && steps++ < 200) {
      if (/^(BUTTON|A|SPAN|I)$/.test(n.tagName) && visible(n) && (/^\+$/.test(n.textContent.trim()) || /add/i.test(n.getAttribute('aria-label') || n.title || ''))) return n;
      if (/^(BUTTON)$/.test(n.tagName) && /add url|save/i.test(n.textContent)) return null;
    }
    return null;
  }
  async function picFile(p) {
    const r = await api.runtime.sendMessage({ type: 'bnPic', url: p.img });
    if (!r || !r.ok) throw new Error((r && r.error) || 'no answer');
    const bin = atob(r.data), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    // Bug check 2026-12-02: a news site's WebP or PNG picture was attached as-is under a .jpg
    // name. It is redrawn as a real JPEG first, the same as the photos saved to Downloads.
    let blob = new Blob([u8], { type: r.type || 'image/jpeg' });
    if (!/jpe?g/i.test(r.type || 'image/jpeg')) {
      try {
        const bmp = await createImageBitmap(blob);
        const c = new OffscreenCanvas(bmp.width, bmp.height), x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0); bmp.close && bmp.close();
        blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
      } catch (e) { /* attached as it came */ }
    }
    return new File([blob], p.file, { type: 'image/jpeg' });
  }
  async function attach(input, file) {
    const dt = new DataTransfer(); dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // Fill numbered rows (Image URL 1, 2…): adds rows with "+" when the form has too few.
  async function fillList(list, base, fill, notes, kind) {
    for (let i = 0; i < list.length; i++) {
      const re = new RegExp('^' + base + ' ' + (i + 1) + '$'), any = new RegExp('^' + base + '( \\d+)?$');
      let c = field(re, 0, kind) || field(any, i, kind);
      if (!c && i) {
        const last = field(any, i - 1, kind);
        const plus = last && plusAfter(last);
        if (plus) { plus.click(); await wait(500); c = field(re, 0, kind) || field(any, i, kind); }
      }
      if (!c) { notes.push('Could not find "' + base.replace(/\\/g, '') + ' ' + (i + 1) + '". Fill it by hand.'); continue; }
      await fill(c, list[i], i, notes);
    }
  }

  // "#Found (New)" has two number boxes after it: URL and Image.
  function counts(re, vals) {
    const l = labels(re)[0]; if (!l) return;
    let c = ctlOf(l); if (!c) return;
    setVal(c, vals[0]);
    if (vals.length < 2) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT); w.currentNode = c; let n, k = 0;
    while ((n = w.nextNode()) && k++ < 60) if (isCtl(n) && visible(n) && n !== c) { setVal(n, vals[1]); break; }
  }

  // ------------------------------------------------------------ one row
  async function fillRow(r) {
    const notes = [];
    const set = (re, v, nth = 0) => { const c = field(re, nth); if (c) { setVal(c, v); return true; } notes.push('Could not find the box for ' + re.source.replace(/[\^$\\()?]/g, '').replace(/ \d\+/g, '') + '.'); return false; };
    const dateBox = field(/^search date$/);
    if (dateBox) setVal(dateBox, dateBox.type === 'date' ? r.day : r.date); else notes.push('Could not find Search Date.');
    if (r.url) set(/^url found$/, r.url);
    const sel = field(/^found from url$/);
    const words = r.statuses.map(s => LABEL[s]);
    if (sel && sel.tagName === 'SELECT') { if (pickOptions(sel, words) < words.length) notes.push('Pick "' + words.join('", "') + '" in Found from URL yourself.'); }
    else notes.push('Pick "' + words.join('", "') + '" in Found from URL yourself.');
    await wait(600);   // the form adds the image boxes after the choice
    const img = async (c, p) => { setVal(c, p.img); };
    const up = async (c, p, i, n) => { try { await attach(c, await picFile(p)); } catch (e) { n.push('Photo ' + (i + 1) + ' could not be attached (' + e.message + '): attach ' + p.file + ' from Downloads by hand.'); } };
    if (r.news.length) {
      counts(/^#\s*found \(new\)$/, ['1', String(r.news.length)]);
      await fillList(r.news, 'image url', img, notes, 'text');
      await fillList(r.news, 'upload image', up, notes, 'file');
      await fillList(r.news, 'artwork description', async (c, p) => setVal(c, p.desc || ''), notes);
    }
    if (r.pools.length) {
      counts(/^#\s*found \(pool\)$/, ['1', String(r.pools.length)]);
      await fillList(r.pools, 'pool image url', img, notes, 'text');
      await fillList(r.pools, 'upload pool image', up, notes, 'file');
    }
    if (r.recs.length) {
      counts(/^#\s*found \(recycled\)$/, [String(r.recs.length)]);
      await fillList(r.recs, 'copyright file name', async (c, p) => { if (p.file) setVal(c, p.file); }, notes);
      notes.push('Type the Original Article URL for each recycled photo.');
    }
    if (r.note) { const n = field(/^notes?$/); if (n) setVal(n, r.note); }
    return notes;
  }

  // ------------------------------------------------------------ the box
  const rowsFor = () => (data ? data.rows : []).filter(r => r.client === client && !r.done);
  function draw(msg = '', notes = []) {
    const cls = data ? [...new Set(data.rows.map(r => r.client))] : [];
    const rows = rowsFor(), r = rows[idx];
    const left = data ? data.rows.filter(x => !x.done).length : 0;
    root.innerHTML = `<style>
      .b{width:360px;font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#1B2130;background:#fff;border:1px solid #DDE2EC;border-radius:12px;box-shadow:0 12px 40px rgba(20,26,45,.25);overflow:hidden}
      .h{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#2563EB;color:#fff;font-weight:600}.h span{flex:1}
      .h button{background:none;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1}
      .c{padding:12px;display:flex;flex-direction:column;gap:8px}
      select,button.x{font:inherit}
      .k{color:#5B6478;font-size:12.5px}.u{word-break:break-all;font-size:12.5px;color:#2563EB}
      .t{display:inline-block;border-radius:5px;padding:1px 7px;font-size:12px;font-weight:600;background:#E8EEFC;color:#2563EB;margin:0 4px 2px 0}
      .r{display:flex;gap:6px;flex-wrap:wrap}
      .x{border:1px solid #DDE2EC;background:#fff;border-radius:7px;padding:6px 10px;cursor:pointer;color:#1B2130}
      .x.p{background:#2563EB;border-color:#2563EB;color:#fff;font-weight:600}
      .x:disabled{opacity:.5;cursor:default}
      .n{background:#FFF4CE;border-radius:7px;padding:6px 8px;font-size:12.5px}.n div{margin:2px 0}
      .m{font-size:12.5px;color:#0F7B0F;font-weight:600}
      .f{font-size:11.5px;color:#8A93A6}
    </style><div class="b" role="dialog" aria-label="PageProof: fill the portal"><div class="h"><span>PageProof · Breaking News rows</span><button data-a="x" title="Close" aria-label="Close">×</button></div><div class="c">
      ${!data ? '<div>No rows to fill. Press Fill the portal for me in PageProof again.</div>' : `
      <label class="k">Client open in the portal <select data-a="cl">${cls.map(c => `<option ${c === client ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      ${r ? `<div><b>Row ${idx + 1} of ${rows.length}</b> <span class="k">for ${esc(client)}</span></div>
        <div class="k">Search Date <b style="color:#1B2130">${esc(r.date)}</b></div>
        ${r.url ? `<div class="u">${esc(r.url)}</div>` : '<div class="k">URL Found: left empty</div>'}
        <div>${r.statuses.map(s => `<span class="t">${esc(LABEL[s])}</span>`).join('')}${r.news.length + r.pools.length ? `<span class="k">${r.news.length + r.pools.length} photo${r.news.length + r.pools.length === 1 ? '' : 's'}</span>` : ''}</div>
        <div class="r"><button class="x p" data-a="fill" ${busy ? 'disabled' : ''}>${busy ? 'Filling…' : 'Fill this row'}</button><button class="x" data-a="done">I pressed ADD URL: next</button><button class="x" data-a="skip">Skip</button></div>`
        : `<div class="m">Every row for ${esc(client)} is done.${left ? ' ' + left + ' left for other clients: pick one above.' : ''}</div>`}
      ${msg ? `<div class="m">${esc(msg)}</div>` : ''}
      ${notes.length ? `<div class="n">${notes.map(n => `<div>${esc(n)}</div>`).join('')}</div>` : ''}
      <div class="f">PageProof only types into the form. Check it, then press ADD URL yourself.</div>`}
    </div></div>`;
  }
  root.addEventListener('change', e => { if (e.target.dataset.a === 'cl') { client = e.target.value; idx = 0; draw(); } });
  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    const k = a.dataset.a, r = rowsFor()[idx];
    if (k === 'x') { host.remove(); delete window.__ppBnFill; document.removeEventListener('click', onPortalClick, true); return; }
    if (k === 'fill' && r && !busy) {
      busy = true; draw();
      let notes = [];
      try { notes = await fillRow(r); } catch (err) { notes = ['Something went wrong while filling: ' + (err.message || err)]; }
      busy = false; filled = r.key;
      draw(notes.length ? 'Filled what it could. Check the form.' : 'Filled. Check the form, then press ADD URL.', notes);
    }
    if (k === 'done' && r) await markDone(r);
    if (k === 'skip' && r) { idx = (idx + 1) % Math.max(1, rowsFor().length); draw(); }
  });
  let filled = '';
  async function markDone(r) {
    r.done = true; filled = '';
    try {
      const cur = (await api.storage.local.get('bnFillDone')).bnFillDone || {};
      cur[data.day + '#' + r.key] = 1;
      await api.storage.local.set({ bnFillDone: cur });
    } catch (e) { /* the row can be marked on the Portal rows tab */ }
    if (idx >= rowsFor().length) idx = 0;
    draw('Marked entered.');
  }
  // You pressed the portal's own ADD URL or SAVE AND ADD ANOTHER after PageProof filled a row.
  function onPortalClick(e) {
    if (host.contains(e.target)) return;
    const b = e.target.closest && e.target.closest('button,input[type=submit],a');
    if (!b || !filled) return;
    if (!/^(add url|save and add another)$/i.test((b.textContent || b.value || '').trim())) return;
    const r = rowsFor()[idx];
    if (r && r.key === filled) setTimeout(() => markDone(r), 300);
  }
  document.addEventListener('click', onPortalClick, true);
  async function reload() {
    try { data = (await api.storage.local.get('bnFill')).bnFill || null; } catch (e) { data = null; }
    if (data && !data.rows.some(r => r.client === client)) client = (data.rows[0] || {}).client || '';
    idx = 0; if (!host.isConnected) document.documentElement.append(host);
    draw();
  }
  // test.fill: the checks fill a row without the closed box (this lives in PageProof's own world, not the site's).
  window.__ppBnFill = { reload, test: { fill: async i => { await reload(); const r = (data ? data.rows : [])[i]; if (!r) return ['no row']; filled = r.key; client = r.client; idx = rowsFor().indexOf(r); return fillRow(r); } } };
  reload();
})();
