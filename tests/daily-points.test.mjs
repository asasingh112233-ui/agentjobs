import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { topRegions, jobsForRegion } from '../lib/regions.mjs';
import { buildJobPostingLd, parseBaseSalary } from '../lib/job-ld.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const live = data.jobs.filter((j) => j.status !== 'closed');
const domData = { ...data, jobs: data.jobs.slice(0, 50) };

describe('/saved page and client persistence', () => {
  it('ships out/saved.html with empty state, canonical, nav link, and saved.js', () => {
    expect(existsSync('out/saved.html')).toBe(true);
    const savedHtml = readFileSync('out/saved.html', 'utf-8');
    expect(savedHtml).toContain('<link rel="canonical" href="' + SITE + '/saved"');
    expect(savedHtml).toContain('id="saved-empty"');
    expect(savedHtml).toContain('/saved.js');

    const homeHtml = readFileSync('out/index.html', 'utf-8');
    expect(homeHtml).toContain('href="/saved"');
  });

  it('persists saved jobs from app.js and renders/removes them on /saved', async () => {
    const appJs = readFileSync('public/app.js', 'utf-8');
    const savedJs = readFileSync('public/saved.js', 'utf-8');
    const homeDom = new JSDOM(readFileSync('out/index.html', 'utf-8'), { url: SITE + '/', runScripts: 'outside-only' });
    homeDom.window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
    homeDom.window.HTMLElement.prototype.scrollIntoView = () => {};
    homeDom.window.requestAnimationFrame = (cb) => setTimeout(cb, 0);
    homeDom.window.eval(appJs);
    homeDom.window.applyData(domData);

    const firstSave = homeDom.window.document.querySelector('[data-save-id]');
    expect(firstSave).toBeTruthy();
    const jobId = firstSave.getAttribute('data-save-id');
    firstSave.click();

    const stored = JSON.parse(homeDom.window.localStorage.getItem('agentjobs_saved_v1'));
    expect(stored).toEqual([jobId]);

    const savedDom = new JSDOM(readFileSync('out/saved.html', 'utf-8'), { url: SITE + '/saved', runScripts: 'outside-only' });
    savedDom.window.localStorage.setItem('agentjobs_saved_v1', JSON.stringify(stored));
    savedDom.window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
    savedDom.window.eval(savedJs);
    await new Promise((r) => setTimeout(r, 20));

    const items = savedDom.window.document.querySelectorAll('#saved-list .saved-item');
    expect(items.length).toBe(1);
    expect(items[0].getAttribute('data-job-id')).toBe(jobId);
    expect(savedDom.window.document.getElementById('saved-empty').hidden).toBe(true);

    savedDom.window.document.querySelector('[data-remove-saved]').click();
    expect(JSON.parse(savedDom.window.localStorage.getItem('agentjobs_saved_v1'))).toEqual([]);
    expect(savedDom.window.document.getElementById('saved-empty').hidden).toBe(false);
  });
});

describe('/jobs/rss.xml RSS 2.0 feed', () => {
  it('ships valid RSS 2.0 with the 100 newest verified roles and footer link', () => {
    expect(existsSync('out/jobs/rss.xml')).toBe(true);
    const rss = readFileSync('out/jobs/rss.xml', 'utf-8');
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('<atom:link href="' + SITE + '/jobs/rss.xml"');
    const items = [...rss.matchAll(/<item>[\s\S]*?<\/item>/g)];
    expect(items.length).toBe(100);
    expect(rss).toContain('<pubDate>');

    const homeHtml = readFileSync('out/index.html', 'utf-8');
    expect(homeHtml).toContain('href="/jobs/rss.xml"');
  });

  it('gives every /jobs/rss.xml item a one-line summary: role, company, location and apply link', () => {
    const rss = readFileSync('out/jobs/rss.xml', 'utf-8');
    const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    expect(items.length).toBe(100);
    const byId = new Map(data.jobs.map((j) => [j.id, j]));
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const oneLine = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    for (const [, block] of items) {
      const title = block.match(/<title>([\s\S]*?)<\/title>/)[1];
      const link = block.match(/<link>([\s\S]*?)<\/link>/)[1];
      const desc = block.match(/<description>([\s\S]*?)<\/description>/)[1];
      // One line: no newlines, no raw markup, only well-formed XML entities.
      expect(desc).not.toMatch(/[\r\n]/);
      expect(desc).not.toContain('<');
      expect(desc).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-f]+;)/i);
      const id = decodeURIComponent(link.slice((SITE + '/jobs/').length));
      const job = byId.get(id);
      expect(job, id).toBeTruthy();
      // role + company (same text as the item title), then location, then the apply link.
      expect(title).toBe(esc(oneLine(job.title) + ' at ' + oneLine(job.company)));
      expect(desc).toBe(esc([
        oneLine(job.title) + ' at ' + oneLine(job.company),
        oneLine(job.location),
        'Apply: ' + new URL(job.applyUrl || job.sourceUrl).href,
      ].join(' \u00b7 ')));
      expect(desc.split(' \u00b7 ')).toHaveLength(3);
      expect(desc).toContain('Apply: https://');
      expect(desc.length).toBeLessThanOrEqual(420);
      // No long description blob from the job summary leaks into the feed.
      const summaryStart = oneLine(job.summary).slice(0, 40);
      if (summaryStart.length === 40) expect(desc).not.toContain(summaryStart);
    }
  });

  it('/rss.xml uses the same one-line summary format without double-escaping', () => {
    expect(existsSync('out/rss.xml')).toBe(true);
    const rss = readFileSync('out/rss.xml', 'utf-8');
    const items = [...rss.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    expect(items.length).toBe(25);
    expect(rss).not.toContain('&amp;amp;');
    for (const [, block] of items) {
      const desc = block.match(/<description>([\s\S]*?)<\/description>/)[1];
      expect(desc).not.toMatch(/[\r\n]/);
      expect(desc).toMatch(/^\S.* at .+ \u00b7 .+ \u00b7 Apply: https:\/\//);
      expect(desc.split(' \u00b7 ')).toHaveLength(3);
    }
  });
});

describe('JobPosting JSON-LD enrichment', () => {
  it('includes baseSalary for ranges, TELECOMMUTE for remote, and validThrough when listed', () => {
    const salariedJob = live.find((j) => parseBaseSalary(j.salary));
    expect(salariedJob).toBeTruthy();
    const salariedHtml = readFileSync(`out/jobs/${salariedJob.id}.html`, 'utf-8');
    const ldMatch = salariedHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    const parsed = JSON.parse(ldMatch[1]);
    expect(parsed.baseSalary['@type']).toBe('MonetaryAmount');
    expect(parsed.baseSalary.value.minValue).toBeGreaterThan(0);
    expect(parsed.baseSalary.value.maxValue).toBeGreaterThanOrEqual(parsed.baseSalary.value.minValue);
    expect(parsed.datePosted).toBe(String(salariedJob.publishedAt || salariedJob.firstSeenAt || salariedJob.verifiedAt).slice(0, 10));
    expect(parsed.hiringOrganization.name).toBe(salariedJob.company);

    const remoteJob = live.find((j) => j.workMode === 'Remote');
    const remoteHtml = readFileSync(`out/jobs/${remoteJob.id}.html`, 'utf-8');
    const remoteLd = JSON.parse(remoteHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    expect(remoteLd.jobLocationType).toBe('TELECOMMUTE');

    const withExpiry = buildJobPostingLd({ ...salariedJob, validThrough: '2027-01-15T00:00:00Z' }, SITE);
    expect(withExpiry.validThrough).toBe('2027-01-15');
    expect(parseBaseSalary('$405K')).toBeNull();
  });

  it('emits PostalAddress jobLocation for on-site/hybrid roles and applicant requirements for remote roles', () => {
    const onsite = buildJobPostingLd({ ...live[0], location: 'San Francisco, CA', workMode: 'Onsite' }, SITE);
    expect(onsite.url).toBe(SITE + '/jobs/' + live[0].id);
    expect(onsite.jobLocationType).toBeUndefined();
    expect(onsite.jobLocation[0]['@type']).toBe('Place');
    expect(onsite.jobLocation[0].address).toMatchObject({
      '@type': 'PostalAddress', addressLocality: 'San Francisco', addressRegion: 'CA', addressCountry: 'US',
    });
    const hybrid = buildJobPostingLd({ ...live[0], location: 'Hybrid', workMode: 'Hybrid' }, SITE);
    expect(hybrid.jobLocation[0].address['@type']).toBe('PostalAddress');
    const remote = buildJobPostingLd({ ...live[0], location: 'Remote in the US, Canada', workMode: 'Remote' }, SITE);
    expect(remote.jobLocationType).toBe('TELECOMMUTE');
    expect(remote.applicantLocationRequirements.map((r) => r.name)).toEqual(['United States', 'Canada']);
    const htmlDesc = buildJobPostingLd({ ...live[0], summary: 'Build <b>agents</b> <a' }, SITE);
    expect(htmlDesc.description).not.toContain('<');
  });

  it('every job produces a complete, self-consistent JobPosting object', () => {
    const failures = [];
    for (const job of data.jobs) {
      const ld = buildJobPostingLd(job, SITE);
      if (ld['@context'] !== 'https://schema.org' || ld['@type'] !== 'JobPosting') failures.push(`${job.id}: type`);
      if (!ld.title || !ld.description || !ld.datePosted || !ld.employmentType) failures.push(`${job.id}: core fields`);
      if (!ld.hiringOrganization || ld.hiringOrganization.name !== job.company) failures.push(`${job.id}: org`);
      if (ld.url !== `${SITE}/jobs/${job.id}` || ld.mainEntityOfPage?.['@id'] !== ld.url) failures.push(`${job.id}: canonical`);
      if (ld.jobLocationType === 'TELECOMMUTE') {
        if (!Array.isArray(ld.applicantLocationRequirements) || !ld.applicantLocationRequirements.length) failures.push(`${job.id}: remote reqs`);
      } else if (!Array.isArray(ld.jobLocation) || !ld.jobLocation.length || ld.jobLocation.some((p) => p['@type'] !== 'Place' || p.address?.['@type'] !== 'PostalAddress')) {
        failures.push(`${job.id}: jobLocation`);
      }
      if (ld.datePosted !== String(job.publishedAt || job.firstSeenAt || job.verifiedAt).slice(0, 10)) failures.push(`${job.id}: datePosted`);
    }
    expect(failures, 'JobPosting defects').toEqual([]);
  });
});

describe('PostHog job_apply_clicked gating', () => {
  it('no-ops when NEXT_PUBLIC_POSTHOG_KEY is unset and captures when enabled', () => {
    const appJs = readFileSync('public/app.js', 'utf-8');
    const dom = new JSDOM(readFileSync('out/index.html', 'utf-8'), { url: SITE + '/', runScripts: 'outside-only' });
    const captured = [];
    dom.window.fetch = async () => ({ ok: true, status: 200, json: async () => domData });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {};
    dom.window.posthog = { capture: (ev, props) => captured.push([ev, props]) };
    dom.window.eval(appJs);
    dom.window.applyData(domData);

    const applyBtn = dom.window.document.querySelector('#list .btn-apply');
    expect(applyBtn).toBeTruthy();
    expect(applyBtn.getAttribute('data-apply-slug')).toBeTruthy();
    expect(applyBtn.getAttribute('data-apply-company')).toBeTruthy();

    applyBtn.click();
    expect(captured).toEqual([]);

    const meta = dom.window.document.createElement('meta');
    meta.name = 'aj-posthog';
    meta.content = '1';
    dom.window.document.head.appendChild(meta);
    applyBtn.click();
    expect(captured).toEqual([[
      'job_apply_clicked',
      {
        job_slug: applyBtn.getAttribute('data-apply-slug'),
        company: applyBtn.getAttribute('data-apply-company'),
      },
    ]]);
  });
});

describe('/regions index and region pages', () => {
  it('builds 12-20 region pages with counts matching data/jobs.json', () => {
    const regions = topRegions(live);
    expect(regions.length).toBeGreaterThanOrEqual(12);
    expect(regions.length).toBeLessThanOrEqual(20);
    expect(existsSync('out/regions/index.html')).toBe(true);

    const indexHtml = readFileSync('out/regions/index.html', 'utf-8');
    expect(indexHtml).toContain('<link rel="canonical" href="' + SITE + '/regions/"');

    for (const r of regions) {
      expect(indexHtml).toContain('/regions/' + r.slug + '/');
      const file = `out/regions/${r.slug}/index.html`;
      expect(existsSync(file), file).toBe(true);
      const html = readFileSync(file, 'utf-8');
      expect(html).toContain('<link rel="canonical" href="' + SITE + '/regions/' + r.slug + '/"');
      expect(html).toContain(String(jobsForRegion(r, live).length));
    }
  });
});
