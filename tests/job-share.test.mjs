import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const SITE = 'https://agent-jobs.pages.dev';
const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const script = readFileSync('public/job-share.js', 'utf-8');
const liveJob = data.jobs.find((j) => j.status !== 'closed');

function loadJobPage(jobId) {
  const html = readFileSync(`out/jobs/${jobId}.html`, 'utf-8');
  const dom = new JSDOM(html, { url: `${SITE}/jobs/${jobId}`, runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.eval(script);
  dom.window.__ajJobShare.wire();
  return dom;
}

function addPosthog(window) {
  const captured = [];
  const meta = window.document.createElement('meta');
  meta.name = 'aj-posthog';
  meta.content = '1';
  window.document.head.appendChild(meta);
  window.posthog = { capture: (ev, props) => captured.push([ev, props]) };
  return captured;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('native job-page share button', () => {
  it('ships the share button and deferred script on every job page', () => {
    expect(existsSync('out/job-share.js')).toBe(true);
    const failures = [];
    for (const job of data.jobs) {
      const html = readFileSync(`out/jobs/${job.id}.html`, 'utf-8');
      if (!html.includes('data-share-job')) failures.push(`${job.id}: no share button`);
      if (!html.includes('/job-share.js')) failures.push(`${job.id}: no share script`);
    }
    expect(failures).toEqual([]);

    const doc = new JSDOM(readFileSync(`out/jobs/${liveJob.id}.html`, 'utf-8')).window.document;
    const button = doc.querySelector('[data-share-job]');
    expect(button).toBeTruthy();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-job-slug')).toBe(liveJob.id);
    expect(button.getAttribute('data-job-company')).toBe(liveJob.company);
    expect(button.getAttribute('data-share-url')).toBe(`${SITE}/jobs/${encodeURIComponent(liveJob.id)}`);
    expect(button.getAttribute('data-share-title')).toContain(liveJob.company);
    expect(button.getAttribute('data-share-text')).toContain('Verified AI agent role on AgentJobs');
    expect(doc.querySelector('#share-status')?.getAttribute('role')).toBe('status');
  });

  it('opens the native share sheet and captures share with method native when PostHog is enabled', async () => {
    const dom = loadJobPage(liveJob.id);
    const w = dom.window;
    const button = w.document.querySelector('[data-share-job]');
    const shared = [];
    Object.defineProperty(w.navigator, 'share', {
      value: async (payload) => { shared.push(payload); },
      configurable: true,
    });

    button.click();
    await tick();
    expect(shared).toEqual([{
      title: button.getAttribute('data-share-title'),
      text: button.getAttribute('data-share-text'),
      url: `${SITE}/jobs/${encodeURIComponent(liveJob.id)}`,
    }]);
    expect(button.querySelector('[data-share-label]').textContent).toBe('Shared');
    expect(w.document.getElementById('share-status').textContent).toBe('Role shared');

    const captured = addPosthog(w);
    button.click();
    await tick();
    expect(captured).toEqual([[
      'share',
      { job_slug: liveJob.id, company: liveJob.company, method: 'native' },
    ]]);
    w.close();
  });

  it('falls back to copying the link on desktop and captures method copy', async () => {
    const dom = loadJobPage(liveJob.id);
    const w = dom.window;
    const button = w.document.querySelector('[data-share-job]');
    Object.defineProperty(w.navigator, 'share', { value: undefined, configurable: true });
    const copied = [];
    Object.defineProperty(w.navigator, 'clipboard', {
      value: { writeText: async (text) => { copied.push(text); } },
      configurable: true,
    });
    const captured = addPosthog(w);

    button.click();
    await tick();
    expect(copied).toEqual([`${SITE}/jobs/${encodeURIComponent(liveJob.id)}`]);
    expect(captured).toEqual([[
      'share',
      { job_slug: liveJob.id, company: liveJob.company, method: 'copy' },
    ]]);
    expect(button.querySelector('[data-share-label]').textContent).toBe('Link copied');
    expect(w.document.getElementById('share-status').textContent).toContain('Link copied to clipboard');
    w.close();
  });

  it('does not copy or capture when the native share sheet is cancelled', async () => {
    const dom = loadJobPage(liveJob.id);
    const w = dom.window;
    const button = w.document.querySelector('[data-share-job]');
    Object.defineProperty(w.navigator, 'share', {
      value: async () => {
        const err = new Error('cancelled');
        err.name = 'AbortError';
        throw err;
      },
      configurable: true,
    });
    const copied = [];
    Object.defineProperty(w.navigator, 'clipboard', {
      value: { writeText: async (text) => { copied.push(text); } },
      configurable: true,
    });
    const captured = addPosthog(w);

    button.click();
    await tick();
    expect(copied).toEqual([]);
    expect(captured).toEqual([]);
    expect(button.querySelector('[data-share-label]').textContent).toBe('Share role');
    w.close();
  });
});
