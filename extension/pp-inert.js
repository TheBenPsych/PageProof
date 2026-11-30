// Outside web pages are only ever READ here (their pictures, titles, links): never shown, never
// run. Even so, Chrome checks every onclick= / onerror= style attribute against PageProof's
// safety rules the moment a page is turned into a document (DOMParser), and logs
// "Executing inline event handler violates Content Security Policy" on the extensions page for
// each one, although nothing runs. So before parsing, every on...= attribute inside a tag is
// renamed (data-pp-on...), also the ones written without a space before them
// (src="x"onerror=..., <img/onerror=...>, <img onerror>) that the old rename missed.
// Text between tags and quoted attribute values are left exactly as they are.
// rename: optional, gets 'on' as written (on / On / ON / oN) and returns the new start
// (archive.js uses it to put the page back exactly afterwards).
(function () {
  const TAG = /<[a-zA-Z][^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>?/g;
  const ATTR = /("[^"]*"|'[^']*')|(?<=[\s\/"'])(on)(?=[a-z])/gi;
  globalThis.ppInertHtml = function (html, rename) {
    const to = typeof rename === 'function' ? rename : () => 'data-pp-on';
    return String(html == null ? '' : html).replace(TAG, tag => tag.replace(ATTR, (m, quoted, on) => (quoted ? m : to(on))));
  };
})();
