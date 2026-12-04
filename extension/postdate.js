// Hidden post dates (4.94, the chosen picks 1-10, 2026-11-30).
// Facebook Reels and LinkedIn hide when a post went up ("1y", or nothing at all). The date still
// exists, and PageProof reads it from places anyone can check again:
//  - LinkedIn, X and TikTok: the post number in the link. These sites build every post number
//    from the moment the post was made (LinkedIn: the first 41 bits are thousandths of a second
//    since 1970; X: the same, counted from 4 Nov 2010; TikTok: the first 32 bits are seconds).
//    Edits never change it. No page has to be opened.
//  - Facebook: post numbers hold no date, but Facebook sends the date with the post
//    ("creation_time") when it opens in a signed-in browser. readHere() finds the one that
//    belongs to THIS post (the number nearest the post's own number in Facebook's data).
//  - Facebook Reels backup: the reel's plain video page (facebook.com/watch/?v=...).
//  - The page's own date tags (article:published_time, datePublished) and a shown <time>.
// Never a guess: when two sources are more than a day apart, nothing is used until a person
// picks one (combine() returns ms: null and disagree: true).
(() => {
  const DAY = 864e5;
  const X_EPOCH = 1288834974657n;
  const IG_EPOCH = 1314220021721;
  const sane = ms => typeof ms === 'number' && isFinite(ms) && ms > Date.UTC(2004, 0, 1) && ms < Date.now() + DAY;
  const big = s => { try { return BigInt(s); } catch (e) { return null; } };
  const host = u => { try { return new URL(u).hostname.replace(/^(www\.|m\.|mobile\.|web\.)/, '').toLowerCase(); } catch (e) { return ''; } };

  // The date written into the post number of a LinkedIn, X or TikTok link. null when there is none.
  function fromLink(url) {
    const u = String(url || ''), h = host(u);
    let m;
    if (/(^|\.)linkedin\.com$/.test(h) || /^urn:li:/i.test(u)) {
      let s = u; try { s = decodeURIComponent(u); } catch (e) { /* as it is */ }
      m = /urn:li:(?:activity|share|ugcPost)[:(]+(\d{18,20})/i.exec(s) || /-(?:activity|share|ugcPost)-(\d{18,20})(?:-|\/|$|\?)/i.exec(s);
      if (m) { const n = big(m[1]); const ms = n == null ? NaN : Number(n >> 22n); if (sane(ms)) return { ms, from: 'link', site: 'LinkedIn', how: 'the LinkedIn post number ' + m[1] + ' (its first 41 bits are the time it was posted)' }; }
      return null;
    }
    if (/(^|\.)(x|twitter)\.com$/.test(h)) {
      m = /\/status(?:es)?\/(\d{15,20})/.exec(u);
      if (m) { const n = big(m[1]); const ms = n == null ? NaN : Number((n >> 22n) + X_EPOCH); if (sane(ms) && ms > Date.UTC(2010, 10, 4)) return { ms, from: 'link', site: 'X', how: 'the X post number ' + m[1] + ' (it holds the time it was posted)' }; }
      return null;
    }
    // 2026-12-04: Instagram. The code in a post link (/p/Dbl7QdlyABq/) is the post number written
    // in 64 letters (A-Z a-z 0-9 - _); its first 41 bits are thousandths of a second since
    // 24 Aug 2011 (Instagram's own start), so it holds the moment the post was made.
    if (/(^|\.)instagram\.com$/.test(h)) {
      m = /\/(?:p|reels?|tv)\/([A-Za-z0-9_-]{10,11})(?:[/?#]|$)/.exec(u);
      if (m) {
        const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
        let n = 0n; for (const ch of m[1]) n = n * 64n + BigInt(A.indexOf(ch));
        const ms = Number(n >> 23n) + IG_EPOCH;
        if (sane(ms) && ms > IG_EPOCH) return { ms, from: 'link', site: 'Instagram', how: 'the Instagram post code ' + m[1] + ' (it holds the time the post was made, to the thousandth of a second)' };
      }
      return null;
    }
    if (/(^|\.)tiktok\.com$/.test(h)) {
      m = /\/(?:video|photo)\/(\d{18,20})/.exec(u);
      if (m) { const n = big(m[1]); const ms = n == null ? NaN : Number(n >> 32n) * 1000; if (sane(ms)) return { ms, from: 'link', site: 'TikTok', how: 'the TikTok post number ' + m[1] + ' (its first 32 bits are the time it was posted)' }; }
      return null;
    }
    return null;
  }
  const isFacebook = url => /(^|\.)(facebook\.com|fb\.watch)$/.test(host(url));
  // Sites that hide the exact date on the post itself ("Hidden date" tag when PageProof found it).
  const hides = url => /(^|\.)(facebook\.com|fb\.watch|linkedin\.com)$/.test(host(url));
  // The numbers and codes that name this post in its address (Facebook's data mentions them).
  function idsIn(url) {
    const out = [];
    try {
      const x = new URL(url);
      const add = v => { if (v && /^(\d{8,}|pfbid\w{20,})$/.test(v) && !out.includes(v)) out.push(v); };
      for (const seg of x.pathname.split('/')) add(seg);
      for (const k of ['v', 'story_fbid', 'fbid', 'video_id']) add(x.searchParams.get(k));
    } catch (e) { /* not a link */ }
    return out;
  }
  // A Facebook reel or video as its plain video page, where Facebook often still prints the date.
  function videoPage(url) {
    if (!isFacebook(url)) return '';
    try {
      const x = new URL(url);
      const m = /\/(?:reel|reels|videos)\/(?:[^/]+\/)?(\d{8,})/.exec(x.pathname) || (x.pathname.startsWith('/watch') ? [0, x.searchParams.get('v')] : null);
      return m && /^\d{8,}$/.test(m[1] || '') && !x.pathname.startsWith('/watch') ? 'https://www.facebook.com/watch/?v=' + m[1] : '';
    } catch (e) { return ''; }
  }

  // Runs INSIDE the post's tab (put there with files: ['postdate.js']). Every date this page holds
  // for its own post, each with where it came from. Nothing is clicked or changed.
  function readHere(opts = {}) {
    const url = location.href, out = [];
    const l = fromLink(url); if (l) out.push(l);
    // Facebook's data: the date nearest this post's own number.
    const ids = idsIn(url);
    try { const og = document.querySelector('meta[property="og:url"]'); if (og) for (const v of idsIn(og.content)) if (!ids.includes(v)) ids.push(v); } catch (e) { /* none */ }
    if (ids.length) {
      let best = null;
      const KEY = /"(creation_time|publish_time|created_time)"\s*:\s*(\d{10})\b/g;
      for (const s of document.querySelectorAll('script')) {
        const t = s.textContent || '';
        if (t.length < 40 || !/creation_time|publish_time|created_time/.test(t)) continue;
        for (const id of ids) {
          let i = -1, n = 0;
          while ((i = t.indexOf(id, i + 1)) >= 0 && n++ < 60) {
            const a = Math.max(0, i - 2500), win = t.slice(a, i + 2500);
            for (const m of win.matchAll(KEY)) {
              const d = Math.abs(a + m.index - i), ms = Number(m[2]) * 1000;
              if (sane(ms) && (!best || d < best.d)) best = { d, ms, key: m[1], raw: m[2], id };
            }
          }
        }
      }
      if (best) out.push({ ms: best.ms, from: opts.video ? 'video' : 'data', how: (opts.video ? 'the video page\'s data' : 'Facebook\'s own post data') + ' (' + best.key + ' ' + best.raw + ', next to the post number ' + best.id + ')' });
    }
    // The page's own date tags.
    try {
      const meta = n => { const e = document.querySelector(`meta[property="${n}"], meta[name="${n}"], meta[itemprop="${n}"]`); return e ? e.content : ''; };
      let p = meta('article:published_time') || meta('og:video:release_date') || meta('datePublished') || meta('uploadDate');
      if (!p) for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { const j = JSON.parse(s.textContent); for (const o of [].concat(j['@graph'] || j)) { p = p || o.datePublished || o.uploadDate || o.dateCreated || ''; } } catch (e) { /* bad tag */ }
        if (p) break;
      }
      const ms = Date.parse(p);
      if (p && sane(ms)) out.push({ ms, from: 'tags', how: 'the page\'s own date tag (' + String(p).slice(0, 40) + ')', day: !/T\d/.test(p) });
    } catch (e) { /* none */ }
    // A date the post shows (X and others put an exact time in <time datetime>).
    try {
      const root = document.querySelector('[role="main"] article, main article, article') || null;
      const tm = root && root.querySelector('time[datetime]');
      const ms = tm ? Date.parse(tm.getAttribute('datetime')) : NaN;
      if (sane(ms)) out.push({ ms, from: 'shown', how: 'the date shown on the post (' + tm.getAttribute('datetime').slice(0, 30) + ')' });
    } catch (e) { /* none */ }
    return { url, at: new Date().toISOString(), found: out };
  }

  // Which source wins when they agree: the post number, then Facebook's data, the video page,
  // the shown date, then the page's tags.
  const RANK = { link: 0, data: 1, video: 2, shown: 3, tags: 4 };
  const WORD = { link: 'post number', data: 'post data', video: 'video page', shown: 'shown on the post', tags: 'date tag' };
  // One answer from all the sources. pick = the source a person chose when they disagreed.
  function combine(sources, pick) {
    const seen = new Map();
    for (const s of sources || []) if (s && sane(s.ms) && !seen.has(s.from)) seen.set(s.from, s);
    const list = [...seen.values()].sort((a, b) => (RANK[a.from] ?? 9) - (RANK[b.from] ?? 9));
    if (!list.length) return null;
    // A date-only tag (no time) may be up to a day out: allow it a little more room.
    const far = (a, b) => Math.abs(a.ms - b.ms) > DAY + (a.day || b.day ? DAY / 2 : 0);
    const disagree = list.some((a, i) => list.slice(i + 1).some(b => far(a, b)));
    const chosen = pick && seen.get(pick);
    const main = disagree ? chosen || null : list[0];
    const agree = main ? list.filter(s => s !== main && !far(s, main)).length : 0;
    return { ms: main ? main.ms : null, from: main ? main.from : '', how: main ? main.how : '', day: !!(main && main.day), sources: list, disagree, picked: !!(disagree && chosen), ways: main ? 1 + agree : 0 };
  }
  // "3 March 2025, 2:14:07 PM EST" (the time zone of this computer, named).
  function long(ms, day) {
    const d = new Date(ms);
    if (day) return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' });
  }
  const short = (ms, day) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...(day ? { timeZone: 'UTC' } : {}) });
  // "read from the LinkedIn post number" — short words for a banner or a row.
  const said = r => !r ? '' : ({ link: 'read from the ' + ((r.sources.find(s => s.from === 'link') || {}).site || '') + ' post number', data: 'read from Facebook\'s own post data', video: 'read from the reel\'s video page', shown: 'shown on the post', tags: 'from the page\'s date tag' }[r.from] || '').replace('the  post', 'the post');

  // The post date of a copy in Copies found: its link, what was read in a quiet tab (c.pdate),
  // and the date tags of its page.
  function ofCopy(c) {
    if (!c) return null;
    const s = [];
    const l = fromLink(c.url); if (l) s.push(l);
    for (const x of (c.pdate && c.pdate.sources) || []) s.push(x);
    let tag = c.post && c.post.date;
    try { if (!tag && c.pf && c.pf.ok && c.pf.soc && globalThis.PP_SOCIAL) tag = ((PP_SOCIAL.fromTags(c.pf.soc, c.pf.url || c.url) || {}).post || {}).date; } catch (e) { /* none */ }
    if (!tag && c.pf && c.pf.ok && c.pf.published) tag = c.pf.published;
    const ms = Date.parse(tag || '');
    if (tag && sane(ms)) s.push({ ms, from: 'tags', how: 'the page\'s own date tag', day: /T00:00:00(\.000)?Z$/.test(String(tag)) });
    return combine(s, c.pdate && c.pdate.pick);
  }
  globalThis.PP_POSTDATE = { fromLink, readHere, combine, ofCopy, idsIn, videoPage, isFacebook, hides, long, short, said, WORD };
})();
