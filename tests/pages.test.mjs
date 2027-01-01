import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const SITE = 'https://agent-jobs.pages.dev';

function pageFile(p) {
  for (const f of [`out/${p}.html`, `out/${p}/index.html`]) {
    if (existsSync(f)) return f;
  }
  return null;
}

function metaTags(html) {
  const tags = {};
  for (const m of html.matchAll(/<meta\s+[^>]*>/g)) {
    const tag = m[0];
    const prop = tag.match(/(?:property|name)="([^"]+)"/);
    const content = tag.match(/content="([^"]*)"/);
    if (prop && content) tags[prop[1]] = content[1];
  }
  return tags;
}

describe('static pages render with real content', () => {
  it('home page: title, nav CTA and the request-based Featured wording', () => {
    const html = readFileSync('out/index.html', 'utf-8');
    expect(html).toContain('<title>');
    expect(html).toContain('href="/post"');
    expect(html).toContain('Featured Placements');
    const flat = html.replace(/<!--.*?-->/g, ' ');
    expect(html).toContain('Straight from the Source');
    expect(flat).toMatch(/of\s+[\d,]+\s+apply links last returned HTTP 200 at the scheduled/);
    expect(flat).not.toMatch(/[Ee]very apply link (is )?checked/i);
    expect(html).not.toContain('Verified at the Source');
    expect(html).not.toContain('Dataset verified');
    expect(html).not.toContain('Every listing on the board carries');
    expect(html).not.toContain('No verified roles match');
    expect(html).not.toContain('indexes verified');
  });

  it('regions pages: engineering scope, dated link status, no universal verified claim', () => {
    const idx = pageFile('regions');
    expect(idx, 'regions index file').toBeTruthy();
    const idxHtml = readFileSync(idx, 'utf-8');
    expect(idxHtml).toContain('AI &amp; engineering jobs by region');
    expect(idxHtml).not.toContain('Every apply link is checked');
    expect(idxHtml).toMatch(/re-checked on a schedule/);
    const regionFile = pageFile('regions/united-states');
    expect(regionFile, 'united-states region page').toBeTruthy();
    const regionHtml = readFileSync(regionFile, 'utf-8');
    expect(regionHtml).toContain('AI &amp; engineering jobs in United States');
    expect(regionHtml).toContain('apply link 200 (');
    expect(regionHtml).toContain('Link status is the last recorded scheduled check');
    expect(regionHtml).toContain('Remote scope as posted: ');
    expect(regionHtml).not.toContain('eligibility as posted');
    const ukFile = pageFile('regions/united-kingdom');
    if (ukFile) {
      const ukHtml = readFileSync(ukFile, 'utf-8');
      expect(ukHtml).not.toContain('eligibility as posted');
      for (const m of ukHtml.matchAll(/Remote scope as posted: [^<]*/g)) {
        expect(m[0], 'UK scope labels name a remote scope').toMatch(/[Rr]emote|EU|UK|Europe|Worldwide|Global/);
      }
    }
  });

  it('support pages exist and are not empty shells', () => {
    for (const page of ['privacy.html', 'terms.html', 'telegram.html', '404.html']) {
      const html = readFileSync(`out/${page}`, 'utf-8');
      expect(html.length, page).toBeGreaterThan(500);
      expect(html, page).toContain('<title>');
    }
  });

  it('every job page: canonical, OG image and matching JobPosting JSON-LD', () => {
    const failures = [];
    for (const job of data.jobs) {
      const path = `out/jobs/${job.id}.html`;
      if (!existsSync(path)) { failures.push(`${job.id}: page missing`); continue; }
      const html = readFileSync(path, 'utf-8');
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
      if (!canonical || canonical[1] !== `${SITE}/jobs/${job.id}`) failures.push(`${job.id}: canonical`);
      if (!html.includes(`${SITE}/og/jobs/${job.id}.png`) && !html.includes(`${SITE}/og-image.png`)) failures.push(`${job.id}: og image ref`);
      if (html.includes(`${SITE}/og/jobs/${job.id}.png`) && !existsSync(`out/og/jobs/${job.id}.png`)) failures.push(`${job.id}: og png missing`);
      if (!existsSync('out/og-image.png')) failures.push(`${job.id}: fallback og image missing`);
      const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      if (!ld) { failures.push(`${job.id}: no JSON-LD`); continue; }
      let parsed;
      try { parsed = JSON.parse(ld[1]); } catch { failures.push(`${job.id}: JSON-LD unparseable`); continue; }
      if (parsed['@type'] !== 'JobPosting' || parsed.title !== job.title) failures.push(`${job.id}: JSON-LD mismatch`);
      if (parsed.url !== `${SITE}/jobs/${job.id}`) failures.push(`${job.id}: JSON-LD url`);
      if (!parsed.description || /<[a-z/]/i.test(parsed.description)) failures.push(`${job.id}: JSON-LD description`);
      if (!parsed.datePosted || parsed.datePosted !== String(job.publishedAt || job.firstSeenAt || job.verifiedAt).slice(0, 10)) failures.push(`${job.id}: JSON-LD datePosted`);
      if (!parsed.hiringOrganization || parsed.hiringOrganization['@type'] !== 'Organization' || parsed.hiringOrganization.name !== job.company) failures.push(`${job.id}: JSON-LD hiringOrganization`);
      if (!parsed.employmentType) failures.push(`${job.id}: JSON-LD employmentType`);
      const remote = parsed.jobLocationType === 'TELECOMMUTE';
      if (remote) {
        if (!Array.isArray(parsed.applicantLocationRequirements) || !parsed.applicantLocationRequirements.length) failures.push(`${job.id}: remote requirements`);
      } else {
        if (!Array.isArray(parsed.jobLocation) || !parsed.jobLocation.length) failures.push(`${job.id}: jobLocation`);
        for (const place of parsed.jobLocation || []) {
          if (place['@type'] !== 'Place' || !place.address || place.address['@type'] !== 'PostalAddress') failures.push(`${job.id}: postal address`);
        }
      }
    }
    expect(failures, 'job page defects').toEqual([]);
  });

  it('the jobs index lists every non-expired role and hides expired ones', () => {
    const today = new Date().toISOString().slice(0, 10);
    const expired = data.jobs.filter((j) =>
      [j.expiresAt, j.closedAt].some((d) => d && d.slice(0, 10) < today));
    const html = readFileSync('out/jobs/index.html', 'utf-8');
    for (const j of expired) expect(html.includes(j.id), `${j.id} must be hidden`).toBe(false);
  });
});
