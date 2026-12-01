// Evidence reports get trusted timestamps (big batch #15, 2026-12-01). A capture pack was already
// timestamped; an evidence report had fingerprints only. Now, after the report PDF is saved, a
// small zip is saved next to it: the same PDF, a fingerprints list (the PDF and their picture as
// it was downloaded for the report) and the three trusted timestamps (DigiCert, Sectigo, FreeTSA,
// with the spares if one doesn't answer) over that list. Uses tsa.js and zip.js.
const PP_RSTAMP = (() => {
  const enc = s => new TextEncoder().encode(s);
  const hex = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
  // r = PP_EVIDENCE.make's answer; extra = { url, site }. Returns { blob, name, stamps } (stamps = names that signed).
  async function stamp(r, extra = {}) {
    const pdf = new Uint8Array(await r.blob.arrayBuffer());
    const now = new Date();
    const lines = [await hex(pdf) + '  ' + r.name];
    if (r.copySha) lines.push(r.copySha + '  their picture, as downloaded for this report');
    const fp = enc(lines.join('\n') + '\n');
    const stamps = await PP_TSA.stampAll(new Uint8Array(await crypto.subtle.digest('SHA-256', fp)));
    const good = stamps.filter(t => !t.error);
    const readme = enc([
      'PAGEPROOF EVIDENCE REPORT - TRUSTED TIMESTAMPS',
      '==============================================',
      '',
      'Report:        ' + r.name,
      'Match ID:      ' + (r.id || ''),
      'Their page:    ' + (extra.url || ''),
      'Stamped (UTC): ' + now.toISOString(),
      '',
      'fingerprints.txt lists the SHA-256 fingerprint of the report PDF' + (r.copySha ? ' and of their picture as it was downloaded' : '') + '.',
      'Each timestamp below signs the SHA-256 of fingerprints.txt, which proves the report (and their copy) existed at that time.',
      'Check one with OpenSSL:  openssl ts -reply -in timestamps/digicert.tsr -text',
      '',
      ...stamps.map(t => t.error ? t.service + ': not available (' + t.error + ')' : t.service + ': signed ' + (t.time || '(see receipt)') + ' UTC  ->  timestamps/' + t.file + '.tsr'),
      ''].join('\r\n'));
    const files = [{ name: r.name, bytes: pdf }, { name: 'fingerprints.txt', bytes: fp }, { name: 'README.txt', bytes: readme },
      ...good.flatMap(t => [{ name: 'timestamps/' + t.file + '.tsr', bytes: t.reply }, { name: 'timestamps/' + t.file + '.tsq', bytes: t.query }])];
    return { blob: PP_ZIP(files, now), name: r.name.replace(/\.pdf$/i, '') + '_timestamps.zip', stamps: good.map(t => t.service), failed: stamps.filter(t => t.error).map(t => t.service) };
  }
  return { stamp };
})();
