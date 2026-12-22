// Regression guard for audit H-1: ATS-controlled listing fields must never
// reach the /salaries top-25 list unescaped, and job ids in hrefs must stay
// clean slugs.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { esc, escAttr, safeUrl, safeId } from '../lib/htmlutil.js';

function salariesHtml() {
  for (const p of ['out/salaries/index.html', 'out/salaries.html']) {
    if (existsSync(p)) return readFileSync(p, 'utf-8');
  }
  return null;
}

describe('salary page hardening (audit H-1)', () => {
  it('esc() neutralises angle brackets, ampersands and quotes used in a stored-XSS payload', () => {
    const evil = '</a></li><img src=x onerror=alert(1)>';
    const out = esc(evil);
    expect(out).not.toMatch(/</);
    expect(out).toContain('&lt;');
    expect(escAttr('"><script>alert(1)</script>')).not.toMatch(/</);
  });

  it('safeUrl() rejects javascript:, data: and protocol-relative URLs', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>', '//evil.example/apply', ' https://ok.example/a']) {
      if (bad.trim().startsWith('https')) expect(safeUrl(bad)).not.toBe('');
      else expect(safeUrl(bad), bad).toBe('');
    }
    expect(safeUrl('https://jobs.ashbyhq.com/acme/abc')).toMatch(/^https:\/\/jobs\.ashbyhq\.com/);
  });

  it('safeId() only passes clean slugs', () => {
    expect(safeId('acme-senior-agent-engineer')).toBe('acme-senior-agent-engineer');
    for (const bad of ['"><script>', 'a/b', '../etc', '', null]) expect(safeId(bad)).toBe('');
  });

  it('built /salaries page renders only escaped text and clean slug hrefs', () => {
    const html = salariesHtml();
    if (html === null) return; // page not built in this run
    const hrefs = [...html.matchAll(/href="\/jobs\/([^"/]+)\/"/g)].map((m) => m[1]);
    for (const h of hrefs) expect(h, h).toMatch(/^[a-z0-9-]+$/);
    expect(html).not.toMatch(/onerror=/i);
    expect(html.toLowerCase()).not.toContain('<meta http-equiv');
  });
});
