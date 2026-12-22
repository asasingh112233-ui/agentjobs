import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const share = require('../public/shortlist-share.js');

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));
const live = data.jobs.filter((j) => j.status !== 'closed');

function attachStreams(win) {
  win.CompressionStream = globalThis.CompressionStream;
  win.DecompressionStream = globalThis.DecompressionStream;
  win.TextEncoder = globalThis.TextEncoder;
  win.TextDecoder = globalThis.TextDecoder;
}

describe('shortlist-share encoder/decoder', () => {
  it('round-trips a 3-role shortlist using both z1. (deflate-raw) and j1. (fallback)', async () => {
    const roles = live.slice(0, 3);
    const expected = roles.map((j) => ({
      id: j.id,
      title: String(j.title || '').trim(),
      company: String(j.company || '').trim(),
      location: String(j.location || '').trim(),
      applyUrl: share.sanitizeUrl(j.applyUrl || j.sourceUrl),
      verifiedAt: String(j.verifiedAt || '').slice(0, 10),
    }));

    const z = await share.encodeShortlist(roles, { origin: SITE });
    expect(z.format).toBe('z1');
    expect(z.payload.startsWith('z1.')).toBe(true);
    expect(z.url.startsWith(SITE + '/s#z1.')).toBe(true);
    expect(z.roleCount).toBe(3);
    expect(z.truncated).toBe(false);
    expect(z.isLong).toBe(false);
    expect(z.warnings).toEqual([]);

    const decodedZ = await share.decodeShortlist('#' + z.payload);
    expect(decodedZ.ok).toBe(true);
    expect(decodedZ.format).toBe('z1');
    expect(decodedZ.truncated).toBe(false);
    expect(decodedZ.roles).toEqual(expected);

    const j = await share.encodeShortlist(roles, { origin: SITE, forceUncompressed: true });
    expect(j.format).toBe('j1');
    expect(j.payload.startsWith('j1.')).toBe(true);
    expect(j.url.startsWith(SITE + '/s#j1.')).toBe(true);
    expect(z.urlLength).toBeLessThan(j.urlLength);

    const decodedJ = await share.decodeShortlist(j.payload);
    expect(decodedJ.ok).toBe(true);
    expect(decodedJ.format).toBe('j1');
    expect(decodedJ.roles).toEqual(expected);
  });

  it('caps payloads at 20 roles, keeps realistic snapshots compact, and warns on truncation or length', async () => {
    const twenty = live.slice(0, 20);
    const enc20 = await share.encodeShortlist(twenty, { origin: SITE });
    expect(enc20.format).toBe('z1');
    expect(enc20.roleCount).toBe(20);
    expect(enc20.totalCount).toBe(20);
    expect(enc20.truncated).toBe(false);
    expect(enc20.urlLength).toBeLessThan(3000);

    const dec20 = await share.decodeShortlist('#' + enc20.payload);
    expect(dec20.ok).toBe(true);
    expect(dec20.roles.length).toBe(20);
    expect(dec20.roles[0].id).toBe(twenty[0].id);
    expect(dec20.roles[19].id).toBe(twenty[19].id);

    const twentyFive = live.slice(0, 25);
    const enc25 = await share.encodeShortlist(twentyFive, { origin: SITE });
    expect(enc25.roleCount).toBe(20);
    expect(enc25.totalCount).toBe(25);
    expect(enc25.truncated).toBe(true);
    expect(enc25.warnings.some((w) => w.includes('first 20 of 25'))).toBe(true);

    // Explicitly trigger long URL warning using j1. on 20 real roles.
    const longFallback = await share.encodeShortlist(twenty, { origin: SITE, forceUncompressed: true });
    expect(longFallback.isLong).toBe(true);
    expect(longFallback.urlLength).toBeGreaterThan(share.WARN_URL_LENGTH);
    expect(longFallback.warnings.some((w) => w.includes('over 2000'))).toBe(true);

    // Decoder also caps hand-crafted payloads > 20 roles.
    const overTuple = twentyFive.map((r) => share.toTuple(r));
    const overPayload = 'j1.' + Buffer.from(JSON.stringify(overTuple), 'utf8').toString('base64url');
    const decOver = await share.decodeShortlist('#' + overPayload);
    expect(decOver.ok).toBe(true);
    expect(decOver.roles.length).toBe(20);
    expect(decOver.truncated).toBe(true);
  });

  it('rejects empty/invalid/corrupted hashes and sanitizes unsafe applyUrl schemes', async () => {
    expect((await share.decodeShortlist('')).reason).toBe('empty');
    expect((await share.decodeShortlist('#')).reason).toBe('empty');
    expect((await share.decodeShortlist('#z1.')).reason).toBe('invalid');
    expect((await share.decodeShortlist('#z1.!!!invalid!!!')).reason).toBe('invalid');
    expect((await share.decodeShortlist('#j1.not-valid-json')).reason).toBe('invalid');
    expect((await share.decodeShortlist('#v9.abc')).reason).toBe('invalid');

    const emptyArr = 'j1.' + Buffer.from('[]', 'utf8').toString('base64url');
    expect((await share.decodeShortlist('#' + emptyArr)).reason).toBe('empty');

    const notArray = 'j1.' + Buffer.from('{"a":1}', 'utf8').toString('base64url');
    expect((await share.decodeShortlist('#' + notArray)).reason).toBe('invalid');

    const huge = 'j1.' + 'A'.repeat(40000);
    expect((await share.decodeShortlist('#' + huge)).reason).toBe('too_large');

    expect(share.sanitizeUrl('javascript:alert(1)')).toBe('#');
    expect(share.sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBe('#');
    expect(share.sanitizeUrl('vbscript:msgbox(1)')).toBe('#');
    expect(share.sanitizeUrl('not a url')).toBe('#');
    expect(share.sanitizeUrl('https://example.com/apply?a=1')).toBe('https://example.com/apply?a=1');
    expect(share.sanitizeUrl('http://example.com/jobs')).toBe('http://example.com/jobs');

    const xssPayload = 'j1.' + Buffer.from(JSON.stringify([
      [
        '../evil<script>',
        '<img src=x onerror=alert(1)> Role',
        '<b>Acme</b>',
        '<script>alert(2)</script>',
        'javascript:alert(3)',
        '2026-12-20',
      ],
    ]), 'utf8').toString('base64url');

    const decoded = await share.decodeShortlist('#' + xssPayload);
    expect(decoded.ok).toBe(true);
    expect(decoded.roles[0].applyUrl).toBe('#');
    expect(share.isValidSlug(decoded.roles[0].id)).toBe(false);
  });
});

describe('/saved share UI and /s static export', () => {
  it('ships out/saved.html, out/s.html, and out/s/index.html wired to external scripts only', () => {
    for (const [file, scripts] of [
      ['out/saved.html', ['/shortlist-share.js', '/saved.js']],
      ['out/s.html', ['/shortlist-share.js', '/s.js']],
      ['out/s/index.html', ['/shortlist-share.js', '/s.js']],
    ]) {
      expect(existsSync(file), file).toBe(true);
      const html = readFileSync(file, 'utf-8');
      for (const s of scripts) expect(html, `${file} -> ${s}`).toContain(`src="${s}"`);
      expect(html, file).not.toContain('src="/_next/');
    }
    expect(readFileSync('out/s.html', 'utf-8')).toContain('noindex');
    expect(readFileSync('out/saved.html', 'utf-8')).toContain('id="saved-share"');
  });

  it('creates share links on /saved (including >20 warning) and hides stale links after remove', async () => {
    const shareJs = readFileSync('public/shortlist-share.js', 'utf-8');
    const savedJs = readFileSync('public/saved.js', 'utf-8');
    const subset = live.slice(0, 25);
    const savedDom = new JSDOM(readFileSync('out/saved.html', 'utf-8'), {
      url: SITE + '/saved',
      runScripts: 'outside-only',
    });
    attachStreams(savedDom.window);
    savedDom.window.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ...data, jobs: subset }),
    });
    const copied = [];
    Object.defineProperty(savedDom.window.navigator, 'clipboard', {
      value: { writeText: async (t) => { copied.push(t); } },
      configurable: true,
    });
    savedDom.window.eval(shareJs);
    savedDom.window.eval(savedJs);
    await new Promise((r) => setTimeout(r, 30));

    const doc = savedDom.window.document;
    const shareBtn = doc.getElementById('saved-share');
    expect(shareBtn.disabled).toBe(true);

    // Seed 22 saved jobs and re-run to verify truncation warning + copy link.
    savedDom.window.localStorage.setItem(
      'agentjobs_saved_v1',
      JSON.stringify(subset.slice(0, 22).map((j) => j.id))
    );
    savedDom.window.dispatchEvent(new savedDom.window.StorageEvent('storage', { key: 'agentjobs_saved_v1' }));
    expect(shareBtn.disabled).toBe(false);

    shareBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    const panel = doc.getElementById('saved-share-panel');
    const urlInput = doc.getElementById('saved-share-url');
    const openLink = doc.getElementById('saved-share-open');
    const warnEl = doc.getElementById('saved-share-warning');
    expect(panel.hidden).toBe(false);
    expect(urlInput.value.startsWith(SITE + '/s#z1.')).toBe(true);
    expect(openLink.getAttribute('href').startsWith('/s#z1.')).toBe(true);
    expect(warnEl.hidden).toBe(false);
    expect(warnEl.textContent).toContain('first 20 of 22');

    doc.getElementById('saved-share-copy').click();
    await new Promise((r) => setTimeout(r, 15));
    expect(copied).toEqual([urlInput.value]);
    expect(doc.getElementById('saved-share-status').textContent).toContain('Copied');

    // Removing a role keeps existing behavior and clears the stale share panel.
    doc.querySelector('[data-remove-saved]').click();
    expect(panel.hidden).toBe(true);
    expect(JSON.parse(savedDom.window.localStorage.getItem('agentjobs_saved_v1')).length).toBe(21);
  });

  it('renders valid roles safely on /s, sanitizes XSS/javascript:, and handles empty/corrupt hashes', async () => {
    const shareJs = readFileSync('public/shortlist-share.js', 'utf-8');
    const sJs = readFileSync('public/s.js', 'utf-8');
    const roles = live.slice(0, 3);
    const enc = await share.encodeShortlist(roles, { origin: SITE });

    // 1. Valid z1. shortlist
    const validDom = new JSDOM(readFileSync('out/s.html', 'utf-8'), {
      url: SITE + '/s#' + enc.payload,
      runScripts: 'outside-only',
    });
    attachStreams(validDom.window);
    validDom.window.eval(shareJs);
    validDom.window.eval(sJs);
    await new Promise((r) => setTimeout(r, 40));

    const vDoc = validDom.window.document;
    expect(vDoc.getElementById('shared-empty').hidden).toBe(true);
    expect(vDoc.getElementById('shared-count').textContent).toContain('3 shared roles');
    const items = vDoc.querySelectorAll('#shared-list .shared-item');
    expect(items.length).toBe(3);
    expect(items[0].textContent).toContain(roles[0].title);
    expect(items[0].textContent).toContain(roles[0].company);
    expect(items[0].querySelector('.shared-detail-link').getAttribute('href')).toBe('/jobs/' + encodeURIComponent(roles[0].id));
    expect(items[0].querySelector('.shared-apply-link').getAttribute('href')).toBe(share.sanitizeUrl(roles[0].applyUrl || roles[0].sourceUrl));

    // 2. XSS & javascript: payload (works even without CompressionStream via j1.)
    const xssPayload = 'j1.' + Buffer.from(JSON.stringify([
      ['bad/slug', '<img src=x onerror=alert(1)> Evil Role', '<script>x</script>', '<b>Remote</b>', 'javascript:alert(1)', '2026-12-20'],
    ]), 'utf8').toString('base64url');
    const xssDom = new JSDOM(readFileSync('out/s.html', 'utf-8'), {
      url: SITE + '/s#' + xssPayload,
      runScripts: 'outside-only',
    });
    xssDom.window.eval(shareJs);
    xssDom.window.eval(sJs);
    await new Promise((r) => setTimeout(r, 30));

    const xDoc = xssDom.window.document;
    expect(xDoc.querySelector('#shared-list img')).toBeNull();
    expect(xDoc.querySelector('#shared-list script')).toBeNull();
    expect(xDoc.querySelector('#shared-list .shared-detail-link')).toBeNull();
    expect(xDoc.querySelector('#shared-list .shared-role-title').textContent).toBe('<img src=x onerror=alert(1)> Evil Role');
    expect(xDoc.querySelector('#shared-list .shared-apply-link').getAttribute('href')).toBe('#');

    // 3. Empty hash
    const emptyDom = new JSDOM(readFileSync('out/s.html', 'utf-8'), {
      url: SITE + '/s',
      runScripts: 'outside-only',
    });
    emptyDom.window.eval(shareJs);
    emptyDom.window.eval(sJs);
    await new Promise((r) => setTimeout(r, 30));
    expect(emptyDom.window.document.getElementById('shared-empty').hidden).toBe(false);
    expect(emptyDom.window.document.getElementById('shared-list').hidden).toBe(true);

    // 4. Corrupted hash
    const badDom = new JSDOM(readFileSync('out/s.html', 'utf-8'), {
      url: SITE + '/s#z1.corrupted!!!',
      runScripts: 'outside-only',
    });
    attachStreams(badDom.window);
    badDom.window.eval(shareJs);
    badDom.window.eval(sJs);
    await new Promise((r) => setTimeout(r, 30));
    expect(badDom.window.document.getElementById('shared-empty').hidden).toBe(false);
    expect(badDom.window.document.getElementById('shared-empty-title').textContent).toContain('invalid or corrupted');
  });
});
