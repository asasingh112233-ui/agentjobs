import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { resolveAnalyticsConfig } from '../lib/analytics-config.mjs';

const analyticsJs = readFileSync('public/analytics.js', 'utf-8');
const VALID_TOKEN = 'phc_TestToken1234567890abcdef';
const VALID_HOST = 'https://us.i.posthog.com';

function loadAnalytics({ meta = true, posthog = true, token = VALID_TOKEN, host = VALID_HOST } = {}) {
  const html = '<!doctype html><html><head>'
    + (meta ? `<meta name="aj-analytics-config" content='${JSON.stringify({ api_host: host, project_token: token })}'>` : '')
    + '</head><body>'
    + '<article class="card sq" data-id="job-1"><div class="co">Hugging Face</div><button data-star="job-1">Save</button>'
    + '<button data-details="job-1">Details</button><a class="btn btn-dark btn-sm" href="https://ats.example/1" target="_blank" rel="noopener noreferrer">Apply</a></article>'
    + '<ul><li data-job-id="job-2" data-company="Anthropic" data-company-slug="anthropic"><a href="/jobs/job-2">Role</a></li></ul>'
    + '<main data-job-id="job-3" data-job-company="OpenAI"><a class="btn" href="https://ats.example/3" data-apply-slug="job-3" data-apply-company="OpenAI">Apply at Ashby</a></main>'
    + '<input data-q type="search" placeholder="Search">'
    + '<select data-sort><option>new</option><option value="pay">pay</option></select>'
    + '<button data-mode="Remote">Remote</button>'
    + '<p id="freshbar"><a href="#7d" data-days="7">7 days</a></p>'
    + '</body></html>';
  const dom = new JSDOM(html, { url: 'https://agent-jobs.pages.dev/jobs/', runScripts: 'outside-only' });
  const { window } = dom;
  const calls = { init: [], capture: [] };
  if (posthog) {
    window.posthog = {
      init(...args) { calls.init.push(args); },
      capture(...args) { calls.capture.push(args); },
    };
  }
  window.eval(analyticsJs);
  return { window, document: window.document, calls };
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe('analytics config resolver: file is source of truth, default off', () => {
  it('ships a clearly marked disabled placeholder config', () => {
    const cfg = JSON.parse(readFileSync('config/analytics.json', 'utf-8'));
    expect(cfg.enabled).toBe(false);
    expect(cfg.project_token).toMatch(/^phc_/);
    expect(cfg.project_token).toMatch(/REPLACE/i);
    expect(cfg._README).toMatch(/PLACEHOLDER/);
    expect(cfg.api_host).toBe('https://us.i.posthog.com');
    expect(resolveAnalyticsConfig(cfg).enabled).toBe(false);
    expect(resolveAnalyticsConfig(cfg).project_token).toBe('');
  });

  it('treats absent, malformed, disabled or placeholder configs as disabled', () => {
    for (const raw of [
      null,
      undefined,
      'nope',
      {},
      { enabled: false, api_host: VALID_HOST, project_token: VALID_TOKEN },
      { enabled: 'true', api_host: VALID_HOST, project_token: VALID_TOKEN },
      { enabled: true, api_host: VALID_HOST, project_token: 'phc_REPLACE_WITH_REAL_PROJECT_TOKEN' },
      { enabled: true, api_host: VALID_HOST, project_token: 'not-a-posthog-token' },
      { enabled: true, api_host: 'javascript:alert(1)', project_token: VALID_TOKEN },
    ]) {
      expect(resolveAnalyticsConfig(raw).enabled, JSON.stringify(raw)).toBe(false);
    }
  });

  it('enables only when enabled:true plus a real token and http(s) host', () => {
    const cfg = resolveAnalyticsConfig({ enabled: true, api_host: VALID_HOST + '/', project_token: ' ' + VALID_TOKEN + ' ' });
    expect(cfg).toEqual({ enabled: true, api_host: VALID_HOST, project_token: VALID_TOKEN });
  });
});

describe('disabled analytics ships nothing (default state)', () => {
  it('renders no analytics meta/scripts on /, /jobs/, paged jobs and job detail pages', () => {
    const pages = [
      'out/index.html',
      'out/jobs.html',
      'out/jobs/index.html',
      'out/jobs/page/2.html',
      'out/jobs/anthropic-staff-research-engineer-multi-agent-scaling.html',
      'out/job-alerts.html',
    ];
    for (const file of pages) {
      const html = readFileSync(file, 'utf-8');
      expect(html, file).not.toContain('aj-analytics-config');
      expect(html, file).not.toContain('/vendor/posthog-js.js');
      expect(html, file).not.toContain('src="/analytics.js"');
      expect(html, file).not.toContain('us.i.posthog.com/array.js');
    }
  });

  it('bundles posthog-js from the installed package and includes its dependency', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
    expect(pkg.dependencies['posthog-js']).toMatch(/^\^?1\./);
    expect(existsSync('out/vendor/posthog-js.js')).toBe(true);
    expect(readFileSync('out/vendor/posthog-js.js', 'utf-8')).toBe(readFileSync('node_modules/posthog-js/dist/array.js', 'utf-8'));
    expect(existsSync('out/analytics.js')).toBe(true);
  });

  it('the client script silently no-ops without config or without posthog-js', () => {
    const noMeta = loadAnalytics({ meta: false });
    expect(noMeta.calls.init).toHaveLength(0);
    expect(noMeta.calls.capture).toHaveLength(0);
    const placeholder = loadAnalytics({ token: 'phc_REPLACE_WITH_REAL_PROJECT_TOKEN' });
    expect(placeholder.calls.init).toHaveLength(0);
    const noLib = loadAnalytics({ posthog: false });
    expect(noLib.calls.capture).toHaveLength(0);
  });
});

describe('enabled analytics: autocapture off and only the three required events', () => {
  it('initializes posthog with autocapture/pageview/session recording off and self-hosted friendly config', () => {
    const { calls } = loadAnalytics();
    expect(calls.init).toHaveLength(1);
    const [token, options] = calls.init[0];
    expect(token).toBe(VALID_TOKEN);
    expect(options.api_host).toBe(VALID_HOST);
    expect(options.autocapture).toBe(false);
    expect(options.capture_pageview).toBe(false);
    expect(options.capture_pageleave).toBe(false);
    expect(options.disable_session_recording).toBe(true);
    expect(calls.capture).toHaveLength(0);
  });

  it('captures job_card_click on a browse card but not on its save button', () => {
    const { document, calls } = loadAnalytics();
    const card = document.querySelector('article.card');
    card.querySelector('h3') || card;
    card.querySelector('[data-details]').click();
    expect(calls.capture).toEqual([['job_card_click', { job_id: 'job-1', company_slug: 'hugging-face', surface: 'browse_card' }]]);
    calls.capture.length = 0;
    card.querySelector('[data-star]').click();
    expect(calls.capture).toHaveLength(0);
    document.querySelector('li[data-job-id]').click();
    expect(calls.capture).toEqual([['job_card_click', { job_id: 'job-2', company_slug: 'anthropic', surface: 'jobs_list' }]]);
  });

  it('captures apply_click on outbound apply links with job_id and company_slug', () => {
    const { document, calls } = loadAnalytics();
    document.querySelector('article.card a.btn-dark').click();
    expect(calls.capture.pop()).toEqual(['apply_click', { job_id: 'job-1', company_slug: 'hugging-face' }]);
    document.querySelector('main a[data-apply-slug]').click();
    expect(calls.capture.pop()).toEqual(['apply_click', { job_id: 'job-3', company_slug: 'openai' }]);
    // Clicking the card's apply link must not also count as a card click.
    expect(calls.capture).toHaveLength(0);
  });

  it('captures search_used on search input (debounced), filter selects and filter clicks', async () => {
    const { window, document, calls } = loadAnalytics();
    const input = document.querySelector('[data-q]');
    input.value = 'evals';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(calls.capture).toHaveLength(0);
    await tick(400);
    expect(calls.capture.pop()).toEqual(['search_used', { surface: 'search', query: 'evals' }]);

    const select = document.querySelector('select[data-sort]');
    select.value = 'pay';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(calls.capture.pop()).toEqual(['search_used', { surface: 'filter', filter: 'sort', value: 'pay' }]);

    document.querySelector('[data-mode="Remote"]').click();
    expect(calls.capture.pop()).toEqual(['search_used', { surface: 'filter', filter: 'mode', value: 'Remote' }]);

    document.querySelector('#freshbar a[data-days]').click();
    expect(calls.capture.pop()).toEqual(['search_used', { surface: 'filter', filter: 'verified_within_days', value: '7' }]);
  });

  it('never captures any event name outside the three allowed ones', () => {
    const { document, calls } = loadAnalytics();
    document.querySelectorAll('button, select, a').forEach((el) => el.click && el.click());
    for (const [name] of calls.capture) {
      expect(['job_card_click', 'apply_click', 'search_used']).toContain(name);
    }
  });
});
