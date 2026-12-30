import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { resolveAnalyticsConfig } from '../lib/analytics-config.mjs';
import { analyticsHintOrigins } from '../lib/perf-hosts.mjs';

const JOB_PAGES = [
  'out/jobs.html',
  'out/jobs/index.html',
  'out/jobs/page/2.html',
  'out/jobs/page/23.html',
  'out/jobs/anthropic-staff-research-engineer-multi-agent-scaling.html',
];

function headOf(html) {
  const end = html.indexOf('</head>');
  return end === -1 ? '' : html.slice(0, end);
}

function allFontFaces(css) {
  return [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0]);
}

describe('P5 performance hints on /jobs/, paged jobs and job detail pages', () => {
  it('copies the two self-hosted job-page webfonts into out/fonts byte-for-byte', () => {
    for (const f of ['ibm-plex-sans.woff2', 'newsreader.woff2']) {
      expect(existsSync(join('fonts', f)), f).toBe(true);
      expect(existsSync(join('out/fonts', f)), f).toBe(true);
      expect(readFileSync(join('out/fonts', f)).equals(readFileSync(join('fonts', f))), f).toBe(true);
    }
  });

  it('declares @font-face for IBM Plex Sans and Newsreader with font-display: swap', () => {
    const cssDir = 'out/_next/static/css';
    const cssFiles = readdirSync(cssDir).filter((f) => f.endsWith('.css'));
    const jobCssName = cssFiles.find((f) => readFileSync(join(cssDir, f), 'utf-8').includes('/fonts/ibm-plex-sans.woff2'));
    expect(jobCssName).toBeTruthy();
    const jobCss = readFileSync(join(cssDir, jobCssName), 'utf-8');
    const faces = allFontFaces(jobCss);
    expect(faces).toHaveLength(2);
    const plex = faces.find((f) => f.includes("font-family:IBM Plex Sans") || f.includes('font-family:"IBM Plex Sans"'));
    const news = faces.find((f) => f.includes('Newsreader'));
    expect(plex).toBeTruthy();
    expect(news).toBeTruthy();
    expect(plex).toContain('/fonts/ibm-plex-sans.woff2');
    expect(news).toContain('/fonts/newsreader.woff2');
    expect(plex).toContain('font-display:swap');
    expect(news).toContain('font-display:swap');

    // Every @font-face shipped anywhere in out CSS keeps font-display: swap.
    let total = 0;
    for (const f of cssFiles) {
      for (const face of allFontFaces(readFileSync(join(cssDir, f), 'utf-8'))) {
        total += 1;
        expect(face, f).toMatch(/font-display\s*:\s*swap/);
      }
    }
    expect(total).toBeGreaterThanOrEqual(5);
  });

  it('applies the webfont vars only inside job-page mains', () => {
    const cssDir = 'out/_next/static/css';
    const jobCssFile = readdirSync(cssDir).find((f) => readFileSync(join(cssDir, f), 'utf-8').includes('/fonts/ibm-plex-sans.woff2'));
    const jobCss = readFileSync(join(cssDir, jobCssFile), 'utf-8');
    expect(jobCss).toMatch(/main\.aj-jobs-fonts\s*\{[^}]*--sans:"?IBM Plex Sans/);
    expect(jobCss).toMatch(/main\.aj-jobs-fonts\s*\{[^}]*--serif:"?Newsreader/);
    for (const file of JOB_PAGES) {
      const html = readFileSync(file, 'utf-8');
      expect(html, file).toMatch(/<main[^>]*class="aj-jobs-fonts"/);
    }
    for (const file of ['out/index.html', 'out/companies/openai.html', 'out/job-alerts.html', 'out/jobs/remote.html']) {
      const html = readFileSync(file, 'utf-8');
      expect(html, file).not.toMatch(/<main[^>]*class="aj-jobs-fonts"/);
    }
  });

  it('preloads the primary webfont (IBM Plex Sans woff2) in <head> on job pages only', () => {
    for (const file of JOB_PAGES) {
      const html = readFileSync(file, 'utf-8');
      const head = headOf(html);
      const preloads = [...head.matchAll(/<link[^>]*rel="preload"[^>]*>/g)].map((m) => m[0]);
      const fontPreload = preloads.find((tag) => tag.includes('/fonts/ibm-plex-sans.woff2'));
      expect(fontPreload, file).toBeTruthy();
      expect(fontPreload, file).toContain('as="font"');
      expect(fontPreload, file).toContain('type="font/woff2"');
      expect(fontPreload, file).toContain('crossorigin');
      // Only the primary body face is preloaded; Newsreader is discovered via CSS.
      expect(preloads.some((tag) => tag.includes('/fonts/newsreader.woff2')), file).toBe(false);
      expect(preloads.filter((tag) => tag.includes('as="font"')), file).toHaveLength(1);
      expect((html.match(/rel="preload" href="\/fonts\/ibm-plex-sans\.woff2"/g) || []).length, file).toBe(1);
    }
    for (const file of ['out/index.html', 'out/companies/openai.html', 'out/job-alerts.html', 'out/jobs/remote.html']) {
      const html = readFileSync(file, 'utf-8');
      expect(html, file).not.toContain('rel="preload" href="/fonts/ibm-plex-sans.woff2"');
    }
  });

  it('does not hint hosts that job pages do not contact (analytics disabled placeholder)', () => {
    for (const file of JOB_PAGES) {
      const html = readFileSync(file, 'utf-8');
      expect(html, file).not.toMatch(/rel="(?:preconnect|dns-prefetch)"/);
      expect(html, file).not.toContain('fonts.gstatic.com');
      expect(html, file).not.toContain('fonts.googleapis.com');
    }
  });

  it('emits analytics preconnect/dns-prefetch hints only when analytics is actually enabled', () => {
    const placeholder = resolveAnalyticsConfig(JSON.parse(readFileSync('config/analytics.json', 'utf-8')));
    expect(analyticsHintOrigins(placeholder)).toEqual([]);
    const enabled = resolveAnalyticsConfig({
      enabled: true,
      api_host: 'https://us.i.posthog.com/',
      project_token: 'phc_TestToken1234567890abcdef',
    });
    expect(analyticsHintOrigins(enabled)).toEqual(['https://us.i.posthog.com']);
    expect(analyticsHintOrigins({ enabled: false, api_host: 'https://us.i.posthog.com' })).toEqual([]);
    expect(analyticsHintOrigins({ enabled: true, api_host: 'javascript:alert(1)' })).toEqual([]);
    const hintsSource = readFileSync('components/JobsPerfHints.js', 'utf-8');
    expect(hintsSource).toContain('rel="preconnect"');
    expect(hintsSource).toContain('rel="dns-prefetch"');
    expect(hintsSource).toContain('analyticsHintOrigins(loadAnalyticsConfig())');
  });
});
